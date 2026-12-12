<?php
declare(strict_types=1);

use MongoDB\Client;
use MongoDB\Database;

/**
 * Retorna una instancia de MongoDB\Database usando .env.
 * Requiere: ext-mongodb + composer install (mongodb/mongodb).
 */
function mongo_db(): Database
{
    static $db = null;
    if ($db instanceof Database) {
        return $db;
    }

    if (!extension_loaded('mongodb')) {
        throw new RuntimeException(
            'La extensión PHP "mongodb" no está habilitada. ' .
            'Habilítala en php.ini (extension=mongodb) y reinicia Apache/PHP.'
        );
    }

    $uri = env_str('MONGODB_URI', 'mongodb://127.0.0.1:27017');
    $dbName = env_str('MONGODB_DB', 'helpdesk_espe');

    $client = new Client($uri, [], [
        'typeMap' => [
            'array' => 'array',
            'document' => 'array',
            'root' => 'array',
        ],
    ]);

    $db = $client->selectDatabase($dbName);
    return $db;
}

function mongo_client(): Client
{
    $uri = env_str('MONGODB_URI', 'mongodb://127.0.0.1:27017');
    return new Client($uri);
}
