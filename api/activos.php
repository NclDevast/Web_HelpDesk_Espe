<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/qr.php';

use MongoDB\BSON\ObjectId;
use MongoDB\BSON\UTCDateTime;

apply_cors();

$method = request_method();
$action = strtolower(trim((string) ($_GET['action'] ?? '')));
$id = (string) ($_GET['id'] ?? '');
$codigo = (string) ($_GET['codigo'] ?? '');
$body = in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true) ? request_json() : [];

if ($action === '' && isset($body['action'])) {
    $action = strtolower(trim((string) $body['action']));
}
if ($id === '' && isset($body['id'])) {
    $id = (string) $body['id'];
}
if ($codigo === '' && isset($body['codigo'])) {
    $codigo = (string) $body['codigo'];
}

function qr_url_for(array $activo): ?string
{
    $path = $activo['qr_path'] ?? '';
    if (!is_string($path) || $path === '') {
        return null;
    }
    $base = rtrim(env_str('APP_URL', 'http://localhost:8000'), '/');
    return $base . '/' . ltrim($path, '/');
}

function serialize_activo(array $a): array
{
    return [
        'id' => isset($a['_id']) ? (string) $a['_id'] : null,
        'codigo' => $a['codigo'] ?? '',
        'tipo' => $a['tipo'] ?? '',
        'marca' => $a['marca'] ?? '',
        'modelo' => $a['modelo'] ?? '',
        'serie' => $a['serie'] ?? '',
        'ubicacion' => $a['ubicacion'] ?? '',
        'estado' => $a['estado'] ?? '',
        'qr_payload' => $a['qr_payload'] ?? null,
        'qr_path' => $a['qr_path'] ?? null,
        'qr_url' => qr_url_for($a),
        'created_at' => $a['created_at'] ?? null,
        'updated_at' => $a['updated_at'] ?? null,
    ];
}

/**
 * Busca un activo por _id (24 hex) o por código (ACT-...).
 * Facilita el uso desde Postman y desde el flujo QR.
 */
function find_activo(\MongoDB\Collection $activos, string $id, string $codigo = ''): ?array
{
    $id = trim($id);
    $codigo = trim($codigo);

    if ($id !== '') {
        if (preg_match('/^[a-f0-9]{24}$/i', $id)) {
            return $activos->findOne(['_id' => new ObjectId($id)]);
        }
        return $activos->findOne(['codigo' => $id]);
    }

    if ($codigo !== '') {
        return $activos->findOne(['codigo' => $codigo]);
    }

    return null;
}

try {
    require_auth();

    $db = mongo_db();
    $activos = $db->selectCollection('activos');
    $tickets = $db->selectCollection('tickets');

    // -----------------------------
    // GET: búsqueda por código (flujo QR)
    // -----------------------------
    if ($method === 'GET' && $codigo !== '' && $id === '') {
        $activo = $activos->findOne(['codigo' => $codigo]);
        if (!$activo) {
            json_error('NOT_FOUND', 'Activo no encontrado.', ['codigo' => $codigo], 404);
        }

        $historial = $tickets->find(
            ['activo_codigo' => $codigo],
            [
                'sort' => ['fecha_creacion' => -1],
                'limit' => 20,
                'projection' => [
                    'titulo' => 1, 'estado' => 1, 'prioridad' => 1,
                    'fecha_creacion' => 1, 'fecha_limite_sla' => 1,
                    'tecnico_nombre' => 1,
                ],
            ]
        )->toArray();

        json_ok([
            'activo' => serialize_activo($activo),
            'historial' => $historial,
        ]);
    }

    // -----------------------------
    // GET: detalle por id o código
    // -----------------------------
    if ($method === 'GET' && ($id !== '' || $codigo !== '')) {
        $activo = find_activo($activos, $id, $codigo);
        if (!$activo) {
            json_error('NOT_FOUND', 'Activo no encontrado.', ['id' => $id, 'codigo' => $codigo], 404);
        }
        json_ok(['activo' => serialize_activo($activo)]);
    }

    // -----------------------------
    // GET: listado con filtros
    // -----------------------------
    if ($method === 'GET') {
        $filter = [];
        $q = trim((string) ($_GET['q'] ?? ''));
        if ($q !== '') {
            $rx = new \MongoDB\BSON\Regex(preg_quote($q, '/'), 'i');
            $filter['$or'] = [
                ['codigo' => $rx],
                ['marca' => $rx],
                ['modelo' => $rx],
                ['serie' => $rx],
                ['ubicacion' => $rx],
            ];
        }
        foreach (['tipo', 'ubicacion', 'estado'] as $f) {
            $val = trim((string) ($_GET[$f] ?? ''));
            if ($val !== '') {
                $filter[$f] = $val;
            }
        }

        $docs = $activos->find($filter, ['sort' => ['codigo' => 1], 'limit' => 500])->toArray();
        json_ok([
            'total' => count($docs),
            'activos' => array_map('serialize_activo', $docs),
        ]);
    }

    // -----------------------------
    // POST: regenerar QR
    // -----------------------------
    if ($method === 'POST' && $action === 'regenerar_qr') {
        require_role(['admin_tecnico']);
        if ($id === '' && $codigo === '') {
            json_error('VALIDATION_ERROR', 'Falta el parámetro id (o codigo).', null, 400);
        }
        $activo = find_activo($activos, $id, $codigo);
        if (!$activo) {
            json_error('NOT_FOUND', 'Activo no encontrado.', ['id' => $id, 'codigo' => $codigo], 404);
        }
        $oid = $activo['_id'];

        $qr = generate_qr_for_activo((string) $activo['codigo']);
        $activos->updateOne(['_id' => $oid], ['$set' => [
            'qr_payload' => $qr['payload'],
            'qr_path' => $qr['path'],
            'updated_at' => now_utc(),
        ]]);

        $updated = $activos->findOne(['_id' => $oid]);
        json_ok(['message' => 'QR regenerado.', 'activo' => serialize_activo($updated)]);
    }

    // -----------------------------
    // POST: crear activo
    // -----------------------------
    if ($method === 'POST') {
        require_role(['admin_tecnico']);

        $codigoNuevo = strtoupper(trim((string) ($body['codigo'] ?? '')));
        $tipo = trim((string) ($body['tipo'] ?? ''));
        $marca = trim((string) ($body['marca'] ?? ''));
        $modelo = trim((string) ($body['modelo'] ?? ''));
        $serie = trim((string) ($body['serie'] ?? ''));
        $ubicacion = trim((string) ($body['ubicacion'] ?? ''));
        $estado = trim((string) ($body['estado'] ?? 'activo'));

        $missing = [];
        foreach (['codigo' => $codigoNuevo, 'tipo' => $tipo, 'marca' => $marca, 'modelo' => $modelo, 'ubicacion' => $ubicacion] as $k => $v) {
            if ($v === '') $missing[] = $k;
        }
        if ($missing) {
            json_error('VALIDATION_ERROR', 'Faltan campos obligatorios.', ['faltantes' => $missing], 400);
        }

        if ($activos->findOne(['codigo' => $codigoNuevo])) {
            json_error('DUPLICATE_CODE', 'Ya existe un activo con ese código.', ['codigo' => $codigoNuevo], 409);
        }

        $now = now_utc();
        $doc = [
            'codigo' => $codigoNuevo,
            'tipo' => $tipo,
            'marca' => $marca,
            'modelo' => $modelo,
            'serie' => $serie,
            'ubicacion' => $ubicacion,
            'estado' => $estado !== '' ? $estado : 'activo',
            'created_at' => $now,
            'updated_at' => $now,
        ];

        $qrWarning = null;
        try {
            $qr = generate_qr_for_activo($codigoNuevo);
            $doc['qr_payload'] = $qr['payload'];
            $doc['qr_path'] = $qr['path'];
        } catch (Throwable $e) {
            $qrWarning = $e->getMessage();
            $doc['qr_payload'] = qr_payload_for_code($codigoNuevo);
            $doc['qr_path'] = '';
        }

        $result = $activos->insertOne($doc);
        $doc['_id'] = $result->getInsertedId();

        $payload = ['message' => 'Activo creado.', 'activo' => serialize_activo($doc)];
        if ($qrWarning) {
            $payload['warning'] = 'QR no generado: ' . $qrWarning;
        }
        json_ok($payload, 201);
    }

    // -----------------------------
    // PATCH/PUT: actualizar activo
    // -----------------------------
    if ($method === 'PATCH' || $method === 'PUT') {
        require_role(['admin_tecnico']);
        if ($id === '' && $codigo === '') {
            json_error('VALIDATION_ERROR', 'Falta el parámetro id (o codigo).', null, 400);
        }
        $activo = find_activo($activos, $id, $codigo);
        if (!$activo) {
            json_error('NOT_FOUND', 'Activo no encontrado.', ['id' => $id, 'codigo' => $codigo], 404);
        }
        $oid = $activo['_id'];

        $allowed = ['tipo', 'marca', 'modelo', 'serie', 'ubicacion', 'estado'];
        $set = [];
        foreach ($allowed as $f) {
            if (array_key_exists($f, $body)) {
                $set[$f] = trim((string) $body[$f]);
            }
        }

        $codigoNuevo = isset($body['codigo']) ? strtoupper(trim((string) $body['codigo'])) : '';
        if ($codigoNuevo !== '' && $codigoNuevo !== (string) $activo['codigo']) {
            if ($activos->findOne(['codigo' => $codigoNuevo])) {
                json_error('DUPLICATE_CODE', 'Ya existe un activo con ese código.', null, 409);
            }
            $set['codigo'] = $codigoNuevo;
            try {
                $qr = generate_qr_for_activo($codigoNuevo);
                $set['qr_payload'] = $qr['payload'];
                $set['qr_path'] = $qr['path'];
            } catch (Throwable $e) {
                // continuar sin bloquear
            }
        }

        if (empty($set)) {
            json_error('VALIDATION_ERROR', 'No se enviaron campos para actualizar.', null, 400);
        }
        $set['updated_at'] = now_utc();

        $activos->updateOne(['_id' => $oid], ['$set' => $set]);
        $updated = $activos->findOne(['_id' => $oid]);
        json_ok(['message' => 'Activo actualizado.', 'activo' => serialize_activo($updated)]);
    }

    // -----------------------------
    // DELETE: eliminar activo
    // -----------------------------
    if ($method === 'DELETE') {
        require_role(['admin_tecnico']);
        if ($id === '' && $codigo === '') {
            json_error('VALIDATION_ERROR', 'Falta el parámetro id (o codigo).', null, 400);
        }
        $activo = find_activo($activos, $id, $codigo);
        if (!$activo) {
            json_error('NOT_FOUND', 'Activo no encontrado.', ['id' => $id, 'codigo' => $codigo], 404);
        }
        $oid = $activo['_id'];

        $force = in_array(strtolower((string) ($_GET['force'] ?? $body['force'] ?? '')), ['1', 'true', 'yes'], true);
        $ticketCount = $tickets->countDocuments(['activo_codigo' => (string) $activo['codigo']]);
        if ($ticketCount > 0 && !$force) {
            json_error(
                'ACTIVO_CON_TICKETS',
                'El activo tiene tickets asociados. Usa force=1 para eliminar de todos modos.',
                ['tickets' => $ticketCount],
                409
            );
        }

        $activos->deleteOne(['_id' => $oid]);
        $path = (string) ($activo['qr_path'] ?? '');
        if ($path !== '' && str_starts_with($path, 'public/uploads/qr/')) {
            $abs = dirname(__DIR__) . '/' . $path;
            if (is_file($abs)) {
                @unlink($abs);
            }
        }

        json_ok(['message' => 'Activo eliminado.', 'id' => (string) $oid]);
    }

    json_error('NOT_FOUND', 'Acción o método no soportado.', [
        'method' => $method,
        'action' => $action,
    ], 404);
} catch (Throwable $e) {
    $debug = env_bool('APP_DEBUG', true);
    json_error('INTERNAL_ERROR', $e->getMessage(), $debug ? ['type' => get_class($e)] : null, 500);
}
