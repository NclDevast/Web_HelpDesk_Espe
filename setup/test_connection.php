<?php
declare(strict_types=1);

/**
 * Prueba de conexión a MongoDB.
 * Ejecutar: php setup/test_connection.php
 */

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../config/db.php';

$isCli = (PHP_SAPI === 'cli');

try {
    $db = mongo_db();
    // ping
    $result = $db->command(['ping' => 1])->toArray()[0] ?? [];
    $collections = [];
    foreach ($db->listCollectionNames() as $name) {
        $collections[] = $name;
    }

    $payload = [
        'ok' => true,
        'message' => 'Conexión a MongoDB exitosa.',
        'database' => $db->getDatabaseName(),
        'ping' => $result,
        'collections' => $collections,
        'uri' => preg_replace('#://([^:@/]+):([^@/]+)@#', '://$1:***@', env_str('MONGODB_URI', 'mongodb://127.0.0.1:27017')),
    ];

    if ($isCli) {
        echo json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . PHP_EOL;
        exit(0);
    }
    json_ok($payload);
} catch (Throwable $e) {
    $payload = [
        'ok' => false,
        'message' => 'No se pudo conectar a MongoDB.',
        'error' => $e->getMessage(),
        'hint' => 'Verifica que MongoDB esté corriendo y que ext-mongodb esté habilitada en PHP.',
    ];
    if ($isCli) {
        echo json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . PHP_EOL;
        exit(1);
    }
    json_response($payload, 500);
}
