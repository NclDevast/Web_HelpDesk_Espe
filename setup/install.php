<?php
declare(strict_types=1);

/**
 * Crea colecciones, validadores e índices para el proyecto HelpDesk.
 * Ejecutar: php setup/install.php
 */

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../config/db.php';

$isCli = (PHP_SAPI === 'cli');
$db = mongo_db();
$dbName = $db->getDatabaseName();

function collection_exists(\MongoDB\Database $db, string $name): bool
{
    foreach ($db->listCollectionNames() as $n) {
        if ($n === $name) return true;
    }
    return false;
}

function ensure_collection(\MongoDB\Database $db, string $name, array $validator = []): void
{
    if (collection_exists($db, $name)) {
        // Intentar actualizar validador si se proporcionó
        if (!empty($validator)) {
            try {
                $db->command([
                    'collMod' => $name,
                    'validator' => $validator,
                    'validationLevel' => 'moderate',
                ]);
            } catch (Throwable $e) {
                // No bloquear la instalación si collMod falla (p.ej. permisos/versión)
            }
        }
        return;
    }

    $options = [];
    if (!empty($validator)) {
        $options['validator'] = $validator;
        $options['validationLevel'] = 'moderate';
    }
    $db->createCollection($name, $options);
}

$results = [];

// -----------------------------
// USUARIOS
// -----------------------------
ensure_collection($db, 'usuarios', [
    '$jsonSchema' => [
        'bsonType' => 'object',
        'required' => ['nombre', 'email', 'password_hash', 'rol', 'activo', 'created_at'],
        'properties' => [
            'nombre' => ['bsonType' => 'string'],
            'email' => ['bsonType' => 'string'],
            'password_hash' => ['bsonType' => 'string'],
            'rol' => ['bsonType' => 'string', 'enum' => ['admin_tecnico', 'usuario_final']],
            'activo' => ['bsonType' => 'bool'],
            'created_at' => ['bsonType' => 'date'],
            'updated_at' => ['bsonType' => 'date'],
        ],
    ],
]);
$usuarios = $db->selectCollection('usuarios');
$usuarios->createIndex(['email' => 1], ['unique' => true, 'name' => 'uniq_email']);
$results['usuarios'] = ['ok' => true, 'indexes' => ['uniq_email']];

// -----------------------------
// ACTIVOS
// -----------------------------
ensure_collection($db, 'activos', [
    '$jsonSchema' => [
        'bsonType' => 'object',
        'required' => ['codigo', 'tipo', 'marca', 'modelo', 'ubicacion', 'estado', 'created_at'],
        'properties' => [
            'codigo' => ['bsonType' => 'string'],
            'tipo' => ['bsonType' => 'string'],
            'marca' => ['bsonType' => 'string'],
            'modelo' => ['bsonType' => 'string'],
            'serie' => ['bsonType' => 'string'],
            'ubicacion' => ['bsonType' => 'string'],
            'estado' => ['bsonType' => 'string'],
            'qr_payload' => ['bsonType' => 'string'],
            'qr_path' => ['bsonType' => 'string'],
            'created_at' => ['bsonType' => 'date'],
            'updated_at' => ['bsonType' => 'date'],
        ],
    ],
]);
$activos = $db->selectCollection('activos');
$activos->createIndex(['codigo' => 1], ['unique' => true, 'name' => 'uniq_codigo']);
$activos->createIndex(['tipo' => 1], ['name' => 'idx_tipo']);
$activos->createIndex(['ubicacion' => 1], ['name' => 'idx_ubicacion']);
$results['activos'] = ['ok' => true, 'indexes' => ['uniq_codigo', 'idx_tipo', 'idx_ubicacion']];

// -----------------------------
// TICKETS
// -----------------------------
ensure_collection($db, 'tickets', [
    '$jsonSchema' => [
        'bsonType' => 'object',
        'required' => ['activo_codigo', 'reportante_id', 'titulo', 'descripcion', 'prioridad', 'estado', 'sla_horas', 'fecha_creacion', 'fecha_limite_sla', 'comentarios', 'created_at'],
        'properties' => [
            'activo_id' => ['bsonType' => ['objectId', 'string', 'null']],
            'activo_codigo' => ['bsonType' => 'string'],
            'reportante_id' => ['bsonType' => ['objectId', 'string']],
            'reportante_nombre' => ['bsonType' => 'string'],
            'tecnico_id' => ['bsonType' => ['objectId', 'string', 'null']],
            'tecnico_nombre' => ['bsonType' => ['string', 'null']],
            'titulo' => ['bsonType' => 'string'],
            'descripcion' => ['bsonType' => 'string'],
            'prioridad' => ['bsonType' => 'string', 'enum' => ['critica', 'alta', 'media', 'baja']],
            'estado' => ['bsonType' => 'string', 'enum' => ['abierto', 'en_proceso', 'resuelto', 'cerrado']],
            'sla_horas' => ['bsonType' => ['int', 'long', 'double']],
            'fecha_creacion' => ['bsonType' => 'date'],
            'fecha_limite_sla' => ['bsonType' => 'date'],
            'fecha_resolucion' => ['bsonType' => ['date', 'null']],
            'fecha_cierre' => ['bsonType' => ['date', 'null']],
            'comentarios' => [
                'bsonType' => 'array',
                'items' => [
                    'bsonType' => 'object',
                    'required' => ['autor_nombre', 'mensaje', 'fecha'],
                    'properties' => [
                        'autor_id' => ['bsonType' => ['objectId', 'string', 'null']],
                        'autor_nombre' => ['bsonType' => 'string'],
                        'rol' => ['bsonType' => 'string'],
                        'mensaje' => ['bsonType' => 'string'],
                        'fecha' => ['bsonType' => 'date'],
                    ],
                ],
            ],
            'created_at' => ['bsonType' => 'date'],
            'updated_at' => ['bsonType' => 'date'],
        ],
    ],
]);
$tickets = $db->selectCollection('tickets');
$tickets->createIndex(['estado' => 1], ['name' => 'idx_estado']);
$tickets->createIndex(['prioridad' => 1], ['name' => 'idx_prioridad']);
$tickets->createIndex(['tecnico_id' => 1], ['name' => 'idx_tecnico_id']);
$tickets->createIndex(['activo_codigo' => 1], ['name' => 'idx_activo_codigo']);
$tickets->createIndex(['fecha_creacion' => -1], ['name' => 'idx_fecha_creacion']);
$tickets->createIndex(['fecha_limite_sla' => 1], ['name' => 'idx_fecha_limite_sla']);
$results['tickets'] = ['ok' => true, 'indexes' => ['idx_estado','idx_prioridad','idx_tecnico_id','idx_activo_codigo','idx_fecha_creacion','idx_fecha_limite_sla']];

$payload = [
    'ok' => true,
    'message' => 'Instalación completada.',
    'database' => $dbName,
    'collections' => $results,
];

if ($isCli) {
    echo json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . PHP_EOL;
    exit(0);
}

json_ok($payload);
