<?php
declare(strict_types=1);

/**
 * Bootstrap común para API y scripts.
 * - Carga .env
 * - Configura zona horaria
 * - Inicia sesión
 * - Helpers de respuesta JSON / errores / auth
 */

$rootDir = dirname(__DIR__);
$autoload = $rootDir . '/vendor/autoload.php';

if (!file_exists($autoload)) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'ok' => false,
        'error' => [
            'code' => 'DEPENDENCIES_MISSING',
            'message' => 'Faltan dependencias. Ejecuta: composer install'
        ]
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once $autoload;

use Dotenv\Dotenv;

// Cargar .env (si existe)
if (file_exists($rootDir . '/.env')) {
    $dotenv = Dotenv::createImmutable($rootDir);
    $dotenv->safeLoad();
}

// Zona horaria
$tz = $_ENV['APP_TIMEZONE'] ?? $_SERVER['APP_TIMEZONE'] ?? 'America/Guayaquil';
date_default_timezone_set($tz);

// Cabeceras de seguridad básicas (mitigan XSS/clickjacking/sniffing)
if (PHP_SAPI !== 'cli' && !headers_sent()) {
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: no-referrer');
    // Evita que el navegador/Postman sirva respuestas API cacheadas
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
}

// Sesión endurecida (para auth local/túnel)
if (session_status() === PHP_SESSION_NONE) {
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.cookie_httponly', '1');

    $cookieSecure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => $cookieSecure,
    ]);
    session_start();
}

/**
 * CORS permisivo para entorno académico/local+túnel.
 */
function apply_cors(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Headers: Content-Type, Accept, Authorization, X-Requested-With');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('Access-Control-Max-Age: 86400');

    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

/**
 * Envía respuesta JSON uniforme y termina.
 */
function json_response(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_ok(mixed $data = null, int $status = 200): never
{
    json_response(['ok' => true, 'data' => $data], $status);
}

function json_error(string $code, string $message, mixed $details = null, int $status = 400): never
{
    $payload = [
        'ok' => false,
        'error' => [
            'code' => $code,
            'message' => $message,
        ],
    ];
    if ($details !== null) {
        $payload['error']['details'] = $details;
    }
    json_response($payload, $status);
}

/**
 * Lee body JSON (o form-data como fallback).
 * @return array<string,mixed>
 */
function request_json(): array
{
    $contentType = $_SERVER['CONTENT_TYPE'] ?? $_SERVER['HTTP_CONTENT_TYPE'] ?? '';
    $raw = file_get_contents('php://input');

    if (is_string($raw) && trim($raw) !== '') {
        $decoded = json_decode($raw, true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            return $decoded;
        }
        // Si dijo JSON pero está mal formado, error explícito
        if (stripos($contentType, 'application/json') !== false) {
            json_error('INVALID_JSON', 'El cuerpo de la petición no es JSON válido.', null, 400);
        }
    }

    // Fallback (form-data / x-www-form-urlencoded)
    if (!empty($_POST)) {
        return $_POST;
    }

    return [];
}

function request_method(): string
{
    return strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
}

function require_auth(): array
{
    $user = $_SESSION['user'] ?? null;
    if (!$user) {
        json_error('UNAUTHORIZED', 'Debes iniciar sesión.', null, 401);
    }

    // Expiración por inactividad (2 horas)
    $timeout = 2 * 60 * 60;
    $last = (int) ($_SESSION['last_activity'] ?? 0);
    if ($last > 0 && (time() - $last) > $timeout) {
        $_SESSION = [];
        session_destroy();
        json_error('SESSION_EXPIRED', 'La sesión expiró por inactividad. Inicia sesión de nuevo.', null, 401);
    }
    $_SESSION['last_activity'] = time();

    return $user;
}

function require_role(array $roles): array
{
    $user = require_auth();
    $rol = $user['rol'] ?? '';
    if (!in_array($rol, $roles, true)) {
        json_error('FORBIDDEN', 'No tienes permisos para esta acción.', ['rol_actual' => $rol], 403);
    }
    return $user;
}

function now_utc(): \MongoDB\BSON\UTCDateTime
{
    return new \MongoDB\BSON\UTCDateTime((int) (microtime(true) * 1000));
}

function env_str(string $key, string $default = ''): string
{
    $val = $_ENV[$key] ?? $_SERVER[$key] ?? getenv($key);
    if ($val === false || $val === null || $val === '') {
        return $default;
    }
    return (string) $val;
}

function env_bool(string $key, bool $default = false): bool
{
    $val = env_str($key, $default ? 'true' : 'false');
    return in_array(strtolower($val), ['1', 'true', 'yes', 'on'], true);
}

/**
 * Convierte un UTCDateTime de MongoDB a ISO-8601 (string) para respuestas JSON.
 */
function bson_date_to_iso(mixed $value): ?string
{
    if ($value instanceof \MongoDB\BSON\UTCDateTime) {
        $dt = $value->toDateTime();
        $dt->setTimezone(new DateTimeZone('UTC'));
        return $dt->format('Y-m-d\TH:i:s.v\Z');
    }
    return is_string($value) ? $value : null;
}

/**
 * Limpia texto de entrada: recorta, elimina caracteres de control y limita longitud.
 * No escapa HTML: el escapado se hace al renderizar en el frontend (evita XSS).
 */
function clean_text(string $value, int $max = 2000): string
{
    $value = trim($value);
    $value = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value) ?? '';
    if (mb_strlen($value) > $max) {
        $value = mb_substr($value, 0, $max);
    }
    return $value;
}

// Errores como JSON (útil para API; en scripts CLI también sirve)
set_exception_handler(function (Throwable $e): void {
    $debug = env_bool('APP_DEBUG', true);
    $details = $debug ? [
        'type' => get_class($e),
        'file' => $e->getFile(),
        'line' => $e->getLine(),
    ] : null;
    json_error('INTERNAL_ERROR', $e->getMessage(), $details, 500);
});
