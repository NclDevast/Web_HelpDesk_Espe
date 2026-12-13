<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../config/db.php';

apply_cors();

$method = request_method();
$action = $_GET['action'] ?? '';
$body = in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true) ? request_json() : [];
if ($action === '' && isset($body['action'])) {
    $action = (string) $body['action'];
}
$action = strtolower(trim((string) $action));

function public_user(array $user): array
{
    return [
        'id' => isset($user['_id']) ? (string) $user['_id'] : null,
        'nombre' => $user['nombre'] ?? '',
        'email' => $user['email'] ?? '',
        'rol' => $user['rol'] ?? '',
        'activo' => (bool) ($user['activo'] ?? false),
    ];
}

try {
    $db = mongo_db();
    $usuarios = $db->selectCollection('usuarios');

    if ($method === 'POST' && $action === 'login') {
        $email = strtolower(trim((string) ($body['email'] ?? '')));
        $password = (string) ($body['password'] ?? '');

        if ($email === '' || $password === '') {
            json_error('VALIDATION_ERROR', 'Email y password son obligatorios.', null, 400);
        }

        $user = $usuarios->findOne(['email' => $email]);
        if (!$user) {
            json_error('INVALID_CREDENTIALS', 'Credenciales inválidas.', null, 401);
        }
        if (!($user['activo'] ?? false)) {
            json_error('USER_INACTIVE', 'El usuario está inactivo.', null, 403);
        }
        if (!password_verify($password, (string) ($user['password_hash'] ?? ''))) {
            json_error('INVALID_CREDENTIALS', 'Credenciales inválidas.', null, 401);
        }

        session_regenerate_id(true);
        $_SESSION['user'] = public_user($user);
        $_SESSION['last_activity'] = time();

        json_ok([
            'message' => 'Login exitoso.',
            'user' => $_SESSION['user'],
        ], 200);
    }

    if ($method === 'POST' && $action === 'logout') {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', [
                'expires' => time() - 42000,
                'path' => $params['path'] ?? '/',
                'domain' => $params['domain'] ?? '',
                'secure' => (bool) ($params['secure'] ?? false),
                'httponly' => (bool) ($params['httponly'] ?? true),
                'samesite' => $params['samesite'] ?? 'Lax',
            ]);
        }
        session_destroy();
        json_ok(['message' => 'Sesión cerrada.'], 200);
    }

    if ($method === 'GET' && $action === 'me') {
        $user = $_SESSION['user'] ?? null;
        if (!$user) {
            json_error('UNAUTHORIZED', 'No hay sesión activa.', null, 401);
        }
        json_ok(['user' => $user], 200);
    }

    json_error('NOT_FOUND', 'Acción o método no soportado.', [
        'method' => $method,
        'action' => $action,
        'acciones_validas' => [
            'POST /api/auth.php?action=login',
            'POST /api/auth.php?action=logout',
            'GET  /api/auth.php?action=me',
        ],
    ], 404);
} catch (Throwable $e) {
    $debug = env_bool('APP_DEBUG', true);
    json_error('INTERNAL_ERROR', $e->getMessage(), $debug ? ['type' => get_class($e)] : null, 500);
}
