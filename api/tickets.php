<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../config/db.php';

use MongoDB\BSON\ObjectId;
use MongoDB\BSON\UTCDateTime;

apply_cors();

$method = request_method();
$action = strtolower(trim((string) ($_GET['action'] ?? '')));
$id = (string) ($_GET['id'] ?? '');
$body = in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true) ? request_json() : [];

if ($action === '' && isset($body['action'])) {
    $action = strtolower(trim((string) $body['action']));
}
if ($id === '' && isset($body['id'])) {
    $id = (string) $body['id'];
}

const PRIORIDADES = ['critica', 'alta', 'media', 'baja'];
const ESTADOS = ['abierto', 'en_proceso', 'resuelto', 'cerrado'];

function sla_hours_for_priority(string $prioridad): int
{
    $map = [
        'critica' => (int) env_str('SLA_CRITICA_HORAS', '2'),
        'alta' => (int) env_str('SLA_ALTA_HORAS', '4'),
        'media' => (int) env_str('SLA_MEDIA_HORAS', '12'),
        'baja' => (int) env_str('SLA_BAJA_HORAS', '24'),
    ];
    return $map[$prioridad] ?? 24;
}

function utc_ms(?UTCDateTime $dt): ?int
{
    if (!$dt instanceof UTCDateTime) return null;
    return (int) (string) $dt;
}

/**
 * Calcula el estado del SLA para un ticket.
 */
function sla_info(array $t): array
{
    $limite = $t['fecha_limite_sla'] ?? null;
    $creado = $t['fecha_creacion'] ?? null;
    $horas = (int) ($t['sla_horas'] ?? 0);

    $limMs = utc_ms($limite);
    if ($limMs === null) {
        return ['estado_sla' => 'sin_sla', 'horas' => $horas];
    }

    $nowMs = (int) (microtime(true) * 1000);
    $creMs = utc_ms($creado) ?? ($limMs - ($horas * 3600 * 1000));
    $total = max(1, $limMs - $creMs);

    $estadoTicket = (string) ($t['estado'] ?? 'abierto');
    $finalizado = in_array($estadoTicket, ['resuelto', 'cerrado'], true);

    // Si ya se resolvió/cerró, el reloj se congela en la fecha de resolución.
    $fin = $t['fecha_resolucion'] ?? $t['fecha_cierre'] ?? null;
    $finMs = utc_ms($fin instanceof UTCDateTime ? $fin : null);
    $restante = $finalizado && $finMs !== null ? ($limMs - $finMs) : ($limMs - $nowMs);

    if ($finalizado) {
        $cumplido = $restante >= 0;
        $estadoSla = $cumplido ? 'cumplido' : 'incumplido';
    } elseif ($restante <= 0) {
        $estadoSla = 'vencido';
    } elseif ($restante <= (0.20 * $total)) {
        $estadoSla = 'por_vencer';
    } else {
        $estadoSla = 'en_tiempo';
    }

    return [
        'estado_sla' => $estadoSla,
        'horas' => $horas,
        'segundos_restantes' => (int) floor($restante / 1000),
        'porcentaje_restante' => round(($restante / $total) * 100, 1),
    ];
}

function serialize_comment(array $c): array
{
    return [
        'autor_id' => isset($c['autor_id']) ? (string) $c['autor_id'] : null,
        'autor_nombre' => $c['autor_nombre'] ?? '',
        'rol' => $c['rol'] ?? '',
        'mensaje' => $c['mensaje'] ?? '',
        'fecha' => bson_date_to_iso($c['fecha'] ?? null),
    ];
}

function serialize_ticket(array $t, bool $withComments = true): array
{
    $comentarios = $t['comentarios'] ?? [];
    $out = [
        'id' => isset($t['_id']) ? (string) $t['_id'] : null,
        'activo_id' => isset($t['activo_id']) ? (string) $t['activo_id'] : null,
        'activo_codigo' => $t['activo_codigo'] ?? '',
        'activo_tipo' => $t['activo_tipo'] ?? '',
        'activo_ubicacion' => $t['activo_ubicacion'] ?? '',
        'reportante_id' => isset($t['reportante_id']) ? (string) $t['reportante_id'] : null,
        'reportante_nombre' => $t['reportante_nombre'] ?? '',
        'tecnico_id' => isset($t['tecnico_id']) ? (string) $t['tecnico_id'] : null,
        'tecnico_nombre' => $t['tecnico_nombre'] ?? null,
        'titulo' => $t['titulo'] ?? '',
        'descripcion' => $t['descripcion'] ?? '',
        'prioridad' => $t['prioridad'] ?? '',
        'estado' => $t['estado'] ?? '',
        'sla_horas' => (int) ($t['sla_horas'] ?? 0),
        'fecha_creacion' => bson_date_to_iso($t['fecha_creacion'] ?? null),
        'fecha_limite_sla' => bson_date_to_iso($t['fecha_limite_sla'] ?? null),
        'fecha_resolucion' => bson_date_to_iso($t['fecha_resolucion'] ?? null),
        'fecha_cierre' => bson_date_to_iso($t['fecha_cierre'] ?? null),
        'sla' => sla_info($t),
        'comentarios_count' => is_array($comentarios) ? count($comentarios) : 0,
        'created_at' => bson_date_to_iso($t['created_at'] ?? null),
        'updated_at' => bson_date_to_iso($t['updated_at'] ?? null),
    ];

    if ($withComments) {
        $out['comentarios'] = array_map('serialize_comment', is_array($comentarios) ? $comentarios : []);
    }

    return $out;
}

function parse_object_id(string $id): ObjectId
{
    if (!preg_match('/^[a-f0-9]{24}$/i', $id)) {
        json_error('INVALID_ID', 'El id proporcionado no es válido.', null, 400);
    }
    return new ObjectId($id);
}

function find_ticket(\MongoDB\Collection $tickets, string $id): ?array
{
    return $tickets->findOne(['_id' => parse_object_id($id)]);
}

function system_comment(array $user, string $mensaje): array
{
    return [
        'autor_id' => $user['id'] ?? null,
        'autor_nombre' => $user['nombre'] ?? 'Sistema',
        'rol' => $user['rol'] ?? '',
        'mensaje' => $mensaje,
        'fecha' => now_utc(),
    ];
}

try {
    $authUser = require_auth();

    $db = mongo_db();
    $tickets = $db->selectCollection('tickets');
    $activos = $db->selectCollection('activos');
    $usuarios = $db->selectCollection('usuarios');

    // -----------------------------
    // GET: detalle
    // -----------------------------
    if ($method === 'GET' && $id !== '') {
        $ticket = find_ticket($tickets, $id);
        if (!$ticket) {
            json_error('NOT_FOUND', 'Ticket no encontrado.', null, 404);
        }
        json_ok(['ticket' => serialize_ticket($ticket, true)]);
    }

    // -----------------------------
    // GET: listado con filtros
    // -----------------------------
    if ($method === 'GET') {
        $filter = [];

        $estado = strtolower(trim((string) ($_GET['estado'] ?? '')));
        if ($estado !== '') {
            if (!in_array($estado, ESTADOS, true)) {
                json_error('VALIDATION_ERROR', 'Estado no válido.', ['permitidos' => ESTADOS], 400);
            }
            $filter['estado'] = $estado;
        }

        $prioridad = strtolower(trim((string) ($_GET['prioridad'] ?? '')));
        if ($prioridad !== '') {
            if (!in_array($prioridad, PRIORIDADES, true)) {
                json_error('VALIDATION_ERROR', 'Prioridad no válida.', ['permitidas' => PRIORIDADES], 400);
            }
            $filter['prioridad'] = $prioridad;
        }

        $activoCodigo = trim((string) ($_GET['activo_codigo'] ?? ''));
        if ($activoCodigo !== '') {
            $filter['activo_codigo'] = $activoCodigo;
        }

        $tecnicoId = trim((string) ($_GET['tecnico_id'] ?? ''));
        if ($tecnicoId !== '') {
            if (in_array(strtolower($tecnicoId), ['null', 'sin_asignar', 'ninguno'], true)) {
                $filter['tecnico_id'] = null;
            } else {
                $filter['tecnico_id'] = parse_object_id($tecnicoId);
            }
        }

        $q = trim((string) ($_GET['q'] ?? ''));
        if ($q !== '') {
            $rx = new \MongoDB\BSON\Regex(preg_quote($q, '/'), 'i');
            $filter['$or'] = [
                ['titulo' => $rx],
                ['descripcion' => $rx],
                ['activo_codigo' => $rx],
            ];
        }

        $limit = (int) ($_GET['limit'] ?? 100);
        $limit = max(1, min($limit, 500));
        $skip = max(0, (int) ($_GET['skip'] ?? 0));

        $count = $tickets->countDocuments($filter);
        $docs = $tickets->find($filter, [
            'sort' => ['fecha_creacion' => -1],
            'limit' => $limit,
            'skip' => $skip,
        ])->toArray();

        json_ok([
            'total' => $count,
            'limit' => $limit,
            'skip' => $skip,
            'tickets' => array_map(static fn(array $t): array => serialize_ticket($t, false), $docs),
        ]);
    }

    // -----------------------------
    // Acción: cambiar estado
    // -----------------------------
    if (in_array($action, ['estado', 'cambiar_estado'], true)) {
        require_role(['admin_tecnico']);
        if ($id === '') {
            json_error('VALIDATION_ERROR', 'Falta el parámetro id.', null, 400);
        }
        $ticket = find_ticket($tickets, $id);
        if (!$ticket) {
            json_error('NOT_FOUND', 'Ticket no encontrado.', null, 404);
        }

        $nuevo = strtolower(trim((string) ($body['estado'] ?? $_GET['estado'] ?? '')));
        if (!in_array($nuevo, ESTADOS, true)) {
            json_error('VALIDATION_ERROR', 'Estado no válido.', ['permitidos' => ESTADOS], 400);
        }

        $now = now_utc();
        $set = ['estado' => $nuevo, 'updated_at' => $now];

        if ($nuevo === 'en_proceso') {
            if (empty($ticket['tecnico_id'])) {
                $set['tecnico_id'] = isset($authUser['id']) ? new ObjectId((string) $authUser['id']) : null;
                $set['tecnico_nombre'] = $authUser['nombre'] ?? null;
            }
            if (empty($ticket['fecha_inicio_atencion'])) {
                $set['fecha_inicio_atencion'] = $now;
            }
        }
        if ($nuevo === 'resuelto' && empty($ticket['fecha_resolucion'])) {
            $set['fecha_resolucion'] = $now;
        }
        if ($nuevo === 'cerrado') {
            if (empty($ticket['fecha_resolucion'])) {
                $set['fecha_resolucion'] = $now;
            }
            $set['fecha_cierre'] = $now;
        }

        $tickets->updateOne(
            ['_id' => $ticket['_id']],
            [
                '$set' => $set,
                '$push' => [
                    'comentarios' => system_comment($authUser, "Estado cambiado a '{$nuevo}'."),
                ],
            ]
        );

        $updated = $tickets->findOne(['_id' => $ticket['_id']]);
        json_ok(['message' => 'Estado actualizado.', 'ticket' => serialize_ticket($updated, true)]);
    }

    // -----------------------------
    // Acción: asignar técnico
    // -----------------------------
    if ($action === 'asignar') {
        require_role(['admin_tecnico']);
        if ($id === '') {
            json_error('VALIDATION_ERROR', 'Falta el parámetro id.', null, 400);
        }
        $ticket = find_ticket($tickets, $id);
        if (!$ticket) {
            json_error('NOT_FOUND', 'Ticket no encontrado.', null, 404);
        }

        $tecnicoId = trim((string) ($body['tecnico_id'] ?? $_GET['tecnico_id'] ?? ''));
        if ($tecnicoId === '') {
            json_error('VALIDATION_ERROR', 'Falta tecnico_id.', null, 400);
        }
        $oid = parse_object_id($tecnicoId);
        $tecnico = $usuarios->findOne(['_id' => $oid]);
        if (!$tecnico) {
            json_error('NOT_FOUND', 'Técnico no encontrado.', null, 404);
        }
        if (($tecnico['rol'] ?? '') !== 'admin_tecnico') {
            json_error('VALIDATION_ERROR', 'El usuario asignado no es técnico.', null, 400);
        }

        $tickets->updateOne(
            ['_id' => $ticket['_id']],
            [
                '$set' => [
                    'tecnico_id' => $oid,
                    'tecnico_nombre' => $tecnico['nombre'] ?? '',
                    'updated_at' => now_utc(),
                ],
                '$push' => [
                    'comentarios' => system_comment($authUser, 'Ticket asignado a ' . ($tecnico['nombre'] ?? 'técnico') . '.'),
                ],
            ]
        );

        $updated = $tickets->findOne(['_id' => $ticket['_id']]);
        json_ok(['message' => 'Ticket asignado.', 'ticket' => serialize_ticket($updated, true)]);
    }

    // -----------------------------
    // Acción: agregar comentario
    // -----------------------------
    if ($action === 'comentario') {
        if ($id === '') {
            json_error('VALIDATION_ERROR', 'Falta el parámetro id.', null, 400);
        }
        $ticket = find_ticket($tickets, $id);
        if (!$ticket) {
            json_error('NOT_FOUND', 'Ticket no encontrado.', null, 404);
        }

        $mensaje = clean_text((string) ($body['mensaje'] ?? $body['comentario'] ?? $_GET['mensaje'] ?? ''), 1000);
        if ($mensaje === '') {
            json_error('VALIDATION_ERROR', 'El mensaje del comentario es obligatorio.', null, 400);
        }

        $comentario = [
            'autor_id' => isset($authUser['id']) ? new ObjectId((string) $authUser['id']) : null,
            'autor_nombre' => $authUser['nombre'] ?? '',
            'rol' => $authUser['rol'] ?? '',
            'mensaje' => $mensaje,
            'fecha' => now_utc(),
        ];

        $tickets->updateOne(
            ['_id' => $ticket['_id']],
            [
                '$push' => ['comentarios' => $comentario],
                '$set' => ['updated_at' => now_utc()],
            ]
        );

        json_ok([
            'message' => 'Comentario agregado.',
            'comentario' => serialize_comment($comentario),
        ], 201);
    }

    // -----------------------------
    // POST: crear ticket
    // -----------------------------
    if ($method === 'POST') {
        $activoCodigo = strtoupper(trim((string) ($body['activo_codigo'] ?? $body['codigo'] ?? '')));
        $activoId = trim((string) ($body['activo_id'] ?? ''));

        $activo = null;
        if ($activoCodigo !== '') {
            $activo = $activos->findOne(['codigo' => $activoCodigo]);
        } elseif ($activoId !== '' && preg_match('/^[a-f0-9]{24}$/i', $activoId)) {
            $activo = $activos->findOne(['_id' => new ObjectId($activoId)]);
        }
        if (!$activo) {
            json_error('ACTIVO_NOT_FOUND', 'El activo indicado no existe.', [
                'activo_codigo' => $activoCodigo,
                'activo_id' => $activoId,
            ], 404);
        }

        $titulo = clean_text((string) ($body['titulo'] ?? ''), 200);
        $descripcion = clean_text((string) ($body['descripcion'] ?? ''), 2000);
        $prioridad = strtolower(trim((string) ($body['prioridad'] ?? '')));

        $missing = [];
        if ($titulo === '') $missing[] = 'titulo';
        if ($descripcion === '') $missing[] = 'descripcion';
        if ($prioridad === '') $missing[] = 'prioridad';
        if ($missing) {
            json_error('VALIDATION_ERROR', 'Faltan campos obligatorios.', ['faltantes' => $missing], 400);
        }
        if (!in_array($prioridad, PRIORIDADES, true)) {
            json_error('VALIDATION_ERROR', 'Prioridad no válida.', ['permitidas' => PRIORIDADES], 400);
        }

        $horas = sla_hours_for_priority($prioridad);
        $now = now_utc();
        $nowMs = (int) (string) $now;

        $doc = [
            'activo_id' => $activo['_id'],
            'activo_codigo' => (string) $activo['codigo'],
            'activo_tipo' => (string) ($activo['tipo'] ?? ''),
            'activo_ubicacion' => (string) ($activo['ubicacion'] ?? ''),
            'reportante_id' => new ObjectId((string) $authUser['id']),
            'reportante_nombre' => (string) ($authUser['nombre'] ?? ''),
            'tecnico_id' => null,
            'tecnico_nombre' => null,
            'titulo' => $titulo,
            'descripcion' => $descripcion,
            'prioridad' => $prioridad,
            'estado' => 'abierto',
            'sla_horas' => $horas,
            'fecha_creacion' => $now,
            'fecha_limite_sla' => new UTCDateTime($nowMs + ($horas * 3600 * 1000)),
            'fecha_resolucion' => null,
            'fecha_cierre' => null,
            'comentarios' => [],
            'created_at' => $now,
            'updated_at' => $now,
        ];

        // Asignación opcional al crear (solo admin/técnico)
        $tecnicoId = trim((string) ($body['tecnico_id'] ?? ''));
        if ($tecnicoId !== '' && ($authUser['rol'] ?? '') === 'admin_tecnico') {
            $oid = parse_object_id($tecnicoId);
            $tecnico = $usuarios->findOne(['_id' => $oid]);
            if ($tecnico) {
                $doc['tecnico_id'] = $oid;
                $doc['tecnico_nombre'] = $tecnico['nombre'] ?? '';
            }
        }

        $result = $tickets->insertOne($doc);
        $doc['_id'] = $result->getInsertedId();

        json_ok(['message' => 'Ticket creado.', 'ticket' => serialize_ticket($doc, true)], 201);
    }

    json_error('NOT_FOUND', 'Acción o método no soportado.', [
        'method' => $method,
        'action' => $action,
        'acciones_validas' => [
            'GET    /api/tickets.php',
            'GET    /api/tickets.php?id=...',
            'POST   /api/tickets.php',
            'PATCH  /api/tickets.php?id=...&action=estado',
            'PATCH  /api/tickets.php?id=...&action=asignar',
            'POST   /api/tickets.php?id=...&action=comentario',
        ],
    ], 404);
} catch (Throwable $e) {
    $debug = env_bool('APP_DEBUG', true);
    json_error('INTERNAL_ERROR', $e->getMessage(), $debug ? ['type' => get_class($e)] : null, 500);
}
