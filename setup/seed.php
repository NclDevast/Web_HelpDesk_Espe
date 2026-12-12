<?php
declare(strict_types=1);

/**
 * Carga datos semilla para HelpDesk.
 * Ejecutar: php setup/seed.php
 *
 * Crea:
 * - 2 usuarios (admin/técnico y usuario final)
 * - 10 activos (con QR generado)
 * - 15 tickets (con comentarios anidados y estados/prioridades variadas)
 *
 * Nota: por defecto limpia las colecciones y vuelve a insertar.
 */

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../config/db.php';

use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use chillerlan\QRCode\Output\QROutputInterface;
use MongoDB\BSON\ObjectId;
use MongoDB\BSON\UTCDateTime;

$isCli = (PHP_SAPI === 'cli');
$db = mongo_db();

// -----------------------------
// Helpers
// -----------------------------
function dt_from_string(string $str): UTCDateTime
{
    $tz = new DateTimeZone(env_str('APP_TIMEZONE', 'America/Guayaquil'));
    $d = new DateTime($str, $tz);
    return new UTCDateTime((int) ($d->format('Uv')));
}

function hours_to_ms(int $hours): int
{
    return $hours * 60 * 60 * 1000;
}

function qr_payload_for_code(string $codigo): string
{
    $base = rtrim(env_str('APP_URL', 'http://localhost:8000'), '/');
    // Payload URL (funciona con lector común de teléfono). También incluye codigo como query.
    return $base . '/public/scan.html?codigo=' . rawurlencode($codigo);
}

function generate_qr_file(string $payload, string $filePath): void
{
    $dir = dirname($filePath);
    if (!is_dir($dir)) {
        mkdir($dir, 0777, true);
    }

    $options = new QROptions();
    $options->outputBase64 = false;
    $options->scale = 6;
    $options->quietzoneSize = 2;

    // Prefer PNG (GD disponible en XAMPP). Fallback a SVG.
    if (extension_loaded('gd')) {
        $options->outputType = QROutputInterface::GDIMAGE_PNG;
        (new QRCode($options))->render($payload, $filePath);
        return;
    }

    $options->outputType = QROutputInterface::MARKUP_SVG;
    $svgPath = preg_replace('/\.png$/i', '.svg', $filePath) ?? ($filePath . '.svg');
    (new QRCode($options))->render($payload, $svgPath);
}

function ensure_qr_for_activo(array $activo): array
{
    $codigo = $activo['codigo'];
    $payload = qr_payload_for_code($codigo);
    $relativePng = 'public/uploads/qr/' . $codigo . '.png';
    $absolutePng = dirname(__DIR__) . '/' . $relativePng;

    try {
        generate_qr_file($payload, $absolutePng);
        // Si GD no estaba disponible, pudo haberse creado .svg
        if (!file_exists($absolutePng)) {
            $svg = preg_replace('/\.png$/i', '.svg', $absolutePng);
            if ($svg && file_exists($svg)) {
                $relativePng = preg_replace('/\.png$/i', '.svg', $relativePng);
            }
        }
    } catch (Throwable $e) {
        // No bloquear seed por QR; se puede regenerar luego
        $activo['qr_error'] = $e->getMessage();
    }

    $activo['qr_payload'] = $payload;
    $activo['qr_path'] = $relativePng;
    return $activo;
}

$nowMs = (int) (microtime(true) * 1000);
$now = new UTCDateTime($nowMs);

// -----------------------------
// Limpiar colecciones (seed reproducible)
// -----------------------------
$db->selectCollection('usuarios')->deleteMany([]);
$db->selectCollection('activos')->deleteMany([]);
$db->selectCollection('tickets')->deleteMany([]);

// -----------------------------
// Usuarios
// -----------------------------
$adminId = new ObjectId();
$userId = new ObjectId();

$usuarios = [
    [
        '_id' => $adminId,
        'nombre' => 'Admin Técnico',
        'email' => 'admin@espe.edu.ec',
        'password_hash' => password_hash('Admin123!', PASSWORD_DEFAULT),
        'rol' => 'admin_tecnico',
        'activo' => true,
        'created_at' => $now,
        'updated_at' => $now,
    ],
    [
        '_id' => $userId,
        'nombre' => 'Usuario Final',
        'email' => 'usuario@espe.edu.ec',
        'password_hash' => password_hash('Usuario123!', PASSWORD_DEFAULT),
        'rol' => 'usuario_final',
        'activo' => true,
        'created_at' => $now,
        'updated_at' => $now,
    ],
];

$db->selectCollection('usuarios')->insertMany($usuarios);

// -----------------------------
// Activos (10+)
// -----------------------------
$activosData = [
    ['codigo' => 'ACT-LAB01-001', 'tipo' => 'Laptop', 'marca' => 'Dell', 'modelo' => 'Latitude 5420', 'serie' => 'DL-5420-001', 'ubicacion' => 'Laboratorio 1', 'estado' => 'activo'],
    ['codigo' => 'ACT-LAB01-002', 'tipo' => 'Laptop', 'marca' => 'HP', 'modelo' => 'ProBook 440', 'serie' => 'HP-440-002', 'ubicacion' => 'Laboratorio 1', 'estado' => 'activo'],
    ['codigo' => 'ACT-LAB02-003', 'tipo' => 'Proyector', 'marca' => 'Epson', 'modelo' => 'PowerLite X49', 'serie' => 'EP-X49-003', 'ubicacion' => 'Laboratorio 2', 'estado' => 'activo'],
    ['codigo' => 'ACT-LAB02-004', 'tipo' => 'Impresora', 'marca' => 'HP', 'modelo' => 'LaserJet Pro M404', 'serie' => 'HP-M404-004', 'ubicacion' => 'Laboratorio 2', 'estado' => 'activo'],
    ['codigo' => 'ACT-OFI-005',   'tipo' => 'Laptop', 'marca' => 'Lenovo', 'modelo' => 'ThinkPad E14', 'serie' => 'LN-E14-005', 'ubicacion' => 'Oficina Docentes', 'estado' => 'activo'],
    ['codigo' => 'ACT-OFI-006',   'tipo' => 'Impresora', 'marca' => 'Brother', 'modelo' => 'HL-L2370DW', 'serie' => 'BR-2370-006', 'ubicacion' => 'Oficina Administrativa', 'estado' => 'activo'],
    ['codigo' => 'ACT-RED-007',   'tipo' => 'Switch', 'marca' => 'Cisco', 'modelo' => 'Catalyst 2960', 'serie' => 'CS-2960-007', 'ubicacion' => 'Rack Comunicaciones', 'estado' => 'activo'],
    ['codigo' => 'ACT-RED-008',   'tipo' => 'Switch', 'marca' => 'TP-Link', 'modelo' => 'TL-SG1024', 'serie' => 'TP-1024-008', 'ubicacion' => 'Rack Laboratorio 3', 'estado' => 'activo'],
    ['codigo' => 'ACT-AULA-009',  'tipo' => 'Proyector', 'marca' => 'BenQ', 'modelo' => 'MX560', 'serie' => 'BQ-560-009', 'ubicacion' => 'Aula 101', 'estado' => 'activo'],
    ['codigo' => 'ACT-LAB03-010', 'tipo' => 'Laptop', 'marca' => 'Acer', 'modelo' => 'TravelMate P2', 'serie' => 'AC-P2-010', 'ubicacion' => 'Laboratorio 3', 'estado' => 'activo'],
];

$activosDocs = [];
foreach ($activosData as $a) {
    $doc = $a + [
        '_id' => new ObjectId(),
        'created_at' => $now,
        'updated_at' => $now,
    ];
    $doc = ensure_qr_for_activo($doc);
    $activosDocs[] = $doc;
}

$db->selectCollection('activos')->insertMany($activosDocs);

$activosByCodigo = [];
foreach ($activosDocs as $a) {
    $activosByCodigo[$a['codigo']] = $a;
}

// -----------------------------
// Tickets (15) con SLA variado
// -----------------------------
$slaHoras = [
    'critica' => (int) env_str('SLA_CRITICA_HORAS', '2'),
    'alta' => (int) env_str('SLA_ALTA_HORAS', '4'),
    'media' => (int) env_str('SLA_MEDIA_HORAS', '12'),
    'baja' => (int) env_str('SLA_BAJA_HORAS', '24'),
];

function ticket_doc(array $spec, array $activosByCodigo, ObjectId $adminId, ObjectId $userId, array $slaHoras, UTCDateTime $now): array
{
    $codigo = $spec['activo_codigo'];
    $activo = $activosByCodigo[$codigo] ?? null;
    if (!$activo) {
        throw new RuntimeException("Activo no encontrado para seed: {$codigo}");
    }

    $prioridad = $spec['prioridad'];
    $horas = $slaHoras[$prioridad] ?? 24;
    $created = dt_from_string($spec['fecha_creacion']);
    $createdMs = (int) ((string) $created);
    $limite = new UTCDateTime($createdMs + hours_to_ms($horas));

    $comentarios = [];
    foreach (($spec['comentarios'] ?? []) as $c) {
        $comentarios[] = [
            'autor_id' => $c['autor_rol'] === 'admin_tecnico' ? $adminId : $userId,
            'autor_nombre' => $c['autor_nombre'],
            'rol' => $c['autor_rol'],
            'mensaje' => $c['mensaje'],
            'fecha' => dt_from_string($c['fecha']),
        ];
    }

    $doc = [
        '_id' => new ObjectId(),
        'activo_id' => $activo['_id'],
        'activo_codigo' => $codigo,
        'activo_tipo' => $activo['tipo'],
        'activo_ubicacion' => $activo['ubicacion'],
        'reportante_id' => $userId,
        'reportante_nombre' => 'Usuario Final',
        'tecnico_id' => $spec['tecnico_asignado'] ? $adminId : null,
        'tecnico_nombre' => $spec['tecnico_asignado'] ? 'Admin Técnico' : null,
        'titulo' => $spec['titulo'],
        'descripcion' => $spec['descripcion'],
        'prioridad' => $prioridad,
        'estado' => $spec['estado'],
        'sla_horas' => $horas,
        'fecha_creacion' => $created,
        'fecha_limite_sla' => $limite,
        'fecha_resolucion' => isset($spec['fecha_resolucion']) ? dt_from_string($spec['fecha_resolucion']) : null,
        'fecha_cierre' => isset($spec['fecha_cierre']) ? dt_from_string($spec['fecha_cierre']) : null,
        'comentarios' => $comentarios,
        'created_at' => $created,
        'updated_at' => $now,
    ];

    return $doc;
}

$ticketSpecs = [
    [
        'activo_codigo' => 'ACT-LAB01-001', 'prioridad' => 'alta', 'estado' => 'abierto', 'tecnico_asignado' => false,
        'titulo' => 'Laptop no enciende', 'descripcion' => 'El equipo no responde al presionar el botón de encendido.',
        'fecha_creacion' => '2026-12-11 08:00:00',
        'comentarios' => [
            ['autor_nombre' => 'Usuario Final', 'autor_rol' => 'usuario_final', 'mensaje' => 'Se probó con otro cargador y tampoco enciende.', 'fecha' => '2026-12-11 08:10:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-LAB02-003', 'prioridad' => 'critica', 'estado' => 'en_proceso', 'tecnico_asignado' => true,
        'titulo' => 'Proyector sin imagen', 'descripcion' => 'El proyector enciende pero no proyecta imagen.',
        'fecha_creacion' => '2026-12-11 09:30:00',
        'comentarios' => [
            ['autor_nombre' => 'Usuario Final', 'autor_rol' => 'usuario_final', 'mensaje' => 'Ocurrió antes de la clase de las 10h00.', 'fecha' => '2026-12-11 09:35:00'],
            ['autor_nombre' => 'Admin Técnico', 'autor_rol' => 'admin_tecnico', 'mensaje' => 'Revisando cable HDMI y lámpara.', 'fecha' => '2026-12-11 09:50:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-LAB02-004', 'prioridad' => 'media', 'estado' => 'resuelto', 'tecnico_asignado' => true,
        'titulo' => 'Impresora atascada', 'descripcion' => 'Se atora el papel en la bandeja principal.',
        'fecha_creacion' => '2026-12-10 14:00:00', 'fecha_resolucion' => '2026-12-10 18:00:00',
        'comentarios' => [
            ['autor_nombre' => 'Admin Técnico', 'autor_rol' => 'admin_tecnico', 'mensaje' => 'Se retiró papel atascado y se limpió rodillo.', 'fecha' => '2026-12-10 17:45:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-OFI-005', 'prioridad' => 'baja', 'estado' => 'cerrado', 'tecnico_asignado' => true,
        'titulo' => 'Solicitud de instalación de software', 'descripcion' => 'Instalar lector PDF y actualizaciones de Office.',
        'fecha_creacion' => '2026-12-08 10:00:00', 'fecha_resolucion' => '2026-12-08 16:00:00', 'fecha_cierre' => '2026-12-08 17:00:00',
        'comentarios' => [
            ['autor_nombre' => 'Admin Técnico', 'autor_rol' => 'admin_tecnico', 'mensaje' => 'Software instalado y verificado.', 'fecha' => '2026-12-08 16:00:00'],
            ['autor_nombre' => 'Usuario Final', 'autor_rol' => 'usuario_final', 'mensaje' => 'Todo funciona correctamente.', 'fecha' => '2026-12-08 16:30:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-RED-007', 'prioridad' => 'critica', 'estado' => 'abierto', 'tecnico_asignado' => false,
        'titulo' => 'Switch sin conectividad', 'descripcion' => 'No hay red en los puestos del laboratorio 1.',
        'fecha_creacion' => '2026-12-11 07:50:00',
        'comentarios' => [
            ['autor_nombre' => 'Usuario Final', 'autor_rol' => 'usuario_final', 'mensaje' => 'Afecta a toda la sala.', 'fecha' => '2026-12-11 07:55:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-RED-008', 'prioridad' => 'alta', 'estado' => 'en_proceso', 'tecnico_asignado' => true,
        'titulo' => 'Puertos del switch intermitentes', 'descripcion' => 'Algunos puertos pierden enlace de forma aleatoria.',
        'fecha_creacion' => '2026-12-10 09:00:00',
        'comentarios' => [
            ['autor_nombre' => 'Admin Técnico', 'autor_rol' => 'admin_tecnico', 'mensaje' => 'Se revisa configuración y cableado.', 'fecha' => '2026-12-10 09:40:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-OFI-006', 'prioridad' => 'media', 'estado' => 'abierto', 'tecnico_asignado' => false,
        'titulo' => 'Impresora imprime borroso', 'descripcion' => 'Las hojas salen con manchas y texto tenue.',
        'fecha_creacion' => '2026-12-11 06:30:00',
        'comentarios' => [
            ['autor_nombre' => 'Usuario Final', 'autor_rol' => 'usuario_final', 'mensaje' => 'Se cambió el tóner pero sigue igual.', 'fecha' => '2026-12-11 06:45:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-AULA-009', 'prioridad' => 'baja', 'estado' => 'resuelto', 'tecnico_asignado' => true,
        'titulo' => 'Control remoto del proyector no funciona', 'descripcion' => 'El control no responde, se sospecha de baterías.',
        'fecha_creacion' => '2026-12-09 11:00:00', 'fecha_resolucion' => '2026-12-09 12:00:00',
        'comentarios' => [
            ['autor_nombre' => 'Admin Técnico', 'autor_rol' => 'admin_tecnico', 'mensaje' => 'Se reemplazaron baterías y se probó.', 'fecha' => '2026-12-09 11:50:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-LAB03-010', 'prioridad' => 'alta', 'estado' => 'cerrado', 'tecnico_asignado' => true,
        'titulo' => 'Pantalla con parpadeo', 'descripcion' => 'La pantalla parpadea al mover la tapa.',
        'fecha_creacion' => '2026-12-07 15:00:00', 'fecha_resolucion' => '2026-12-07 17:30:00', 'fecha_cierre' => '2026-12-07 18:00:00',
        'comentarios' => [
            ['autor_nombre' => 'Admin Técnico', 'autor_rol' => 'admin_tecnico', 'mensaje' => 'Se ajustó conector de video interno.', 'fecha' => '2026-12-07 17:20:00'],
            ['autor_nombre' => 'Usuario Final', 'autor_rol' => 'usuario_final', 'mensaje' => 'Confirmo que ya no parpadea.', 'fecha' => '2026-12-07 17:50:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-LAB01-002', 'prioridad' => 'media', 'estado' => 'en_proceso', 'tecnico_asignado' => true,
        'titulo' => 'Laptop lenta', 'descripcion' => 'El equipo tarda mucho en iniciar y abrir aplicaciones.',
        'fecha_creacion' => '2026-12-10 08:30:00',
        'comentarios' => [
            ['autor_nombre' => 'Admin Técnico', 'autor_rol' => 'admin_tecnico', 'mensaje' => 'Se realiza diagnóstico de disco y memoria.', 'fecha' => '2026-12-10 09:00:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-LAB01-001', 'prioridad' => 'baja', 'estado' => 'abierto', 'tecnico_asignado' => false,
        'titulo' => 'Teclado con teclas dañadas', 'descripcion' => 'Varias teclas no responden correctamente.',
        'fecha_creacion' => '2026-12-09 13:00:00',
        'comentarios' => [
            ['autor_nombre' => 'Usuario Final', 'autor_rol' => 'usuario_final', 'mensaje' => 'Afecta la escritura en prácticas.', 'fecha' => '2026-12-09 13:05:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-LAB02-003', 'prioridad' => 'alta', 'estado' => 'resuelto', 'tecnico_asignado' => true,
        'titulo' => 'Proyector se apaga solo', 'descripcion' => 'Se apaga después de 10 minutos de uso.',
        'fecha_creacion' => '2026-12-06 09:00:00', 'fecha_resolucion' => '2026-12-06 11:00:00',
        'comentarios' => [
            ['autor_nombre' => 'Admin Técnico', 'autor_rol' => 'admin_tecnico', 'mensaje' => 'Se limpió filtro y se revisó temperatura.', 'fecha' => '2026-12-06 10:45:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-RED-007', 'prioridad' => 'media', 'estado' => 'cerrado', 'tecnico_asignado' => true,
        'titulo' => 'Actualización de firmware de switch', 'descripcion' => 'Se requiere actualizar firmware por recomendación.',
        'fecha_creacion' => '2026-12-05 10:00:00', 'fecha_resolucion' => '2026-12-05 15:00:00', 'fecha_cierre' => '2026-12-05 15:30:00',
        'comentarios' => [
            ['autor_nombre' => 'Admin Técnico', 'autor_rol' => 'admin_tecnico', 'mensaje' => 'Firmware actualizado sin incidentes.', 'fecha' => '2026-12-05 15:00:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-OFI-005', 'prioridad' => 'critica', 'estado' => 'en_proceso', 'tecnico_asignado' => true,
        'titulo' => 'Laptop con posible malware', 'descripcion' => 'Se detectan ventanas emergentes y lentitud extrema.',
        'fecha_creacion' => '2026-12-11 10:15:00',
        'comentarios' => [
            ['autor_nombre' => 'Usuario Final', 'autor_rol' => 'usuario_final', 'mensaje' => 'Aparecieron avisos al abrir el navegador.', 'fecha' => '2026-12-11 10:20:00'],
            ['autor_nombre' => 'Admin Técnico', 'autor_rol' => 'admin_tecnico', 'mensaje' => 'Se aísla equipo y se inicia escaneo.', 'fecha' => '2026-12-11 10:35:00'],
        ],
    ],
    [
        'activo_codigo' => 'ACT-AULA-009', 'prioridad' => 'media', 'estado' => 'abierto', 'tecnico_asignado' => false,
        'titulo' => 'Proyector con imagen desalineada', 'descripcion' => 'La imagen se ve inclinada y fuera de foco.',
        'fecha_creacion' => '2026-12-11 07:00:00',
        'comentarios' => [
            ['autor_nombre' => 'Usuario Final', 'autor_rol' => 'usuario_final', 'mensaje' => 'Se intentó ajustar manualmente sin éxito.', 'fecha' => '2026-12-11 07:10:00'],
        ],
    ],
];

$ticketDocs = [];
foreach ($ticketSpecs as $spec) {
    $ticketDocs[] = ticket_doc($spec, $activosByCodigo, $adminId, $userId, $slaHoras, $now);
}

$db->selectCollection('tickets')->insertMany($ticketDocs);

// -----------------------------
// Resumen
// -----------------------------
$payload = [
    'ok' => true,
    'message' => 'Seed completado.',
    'database' => $db->getDatabaseName(),
    'counts' => [
        'usuarios' => count($usuarios),
        'activos' => count($activosDocs),
        'tickets' => count($ticketDocs),
    ],
    'usuarios_demo' => [
        ['email' => 'admin@espe.edu.ec', 'password' => 'Admin123!', 'rol' => 'admin_tecnico'],
        ['email' => 'usuario@espe.edu.ec', 'password' => 'Usuario123!', 'rol' => 'usuario_final'],
    ],
    'qr' => [
        'base_url' => env_str('APP_URL', 'http://localhost:8000'),
        'ejemplo_payload' => qr_payload_for_code('ACT-LAB01-001'),
        'carpeta' => 'public/uploads/qr/',
    ],
];

if ($isCli) {
    echo json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . PHP_EOL;
    exit(0);
}

json_ok($payload);
