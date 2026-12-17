<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../config/db.php';

use MongoDB\BSON\UTCDateTime;

apply_cors();

$method = request_method();
if ($method !== 'GET') {
    json_error('METHOD_NOT_ALLOWED', 'Este endpoint solo acepta GET.', null, 405);
}

require_auth();

$reporte = strtolower(trim((string) ($_GET['reporte'] ?? 'todos')));
$periodo = strtolower(trim((string) ($_GET['periodo'] ?? 'mes')));

if (!in_array($reporte, ['estado', 'tecnicos', 'sla', 'resumen', 'todos'], true)) {
    json_error('VALIDATION_ERROR', 'Reporte no válido.', [
        'permitidos' => ['estado', 'tecnicos', 'sla', 'resumen', 'todos'],
    ], 400);
}
if (!in_array($periodo, ['mes', 'semana'], true)) {
    json_error('VALIDATION_ERROR', 'Periodo no válido.', ['permitidos' => ['mes', 'semana']], 400);
}

$estadoLabels = [
    'abierto' => 'Abierto',
    'en_proceso' => 'En proceso',
    'resuelto' => 'Resuelto',
    'cerrado' => 'Cerrado',
];
$estadoColors = [
    'abierto' => '#85d5f6',
    'en_proceso' => '#bcfb89',
    'resuelto' => '#05c274',
    'cerrado' => '#6b8f88',
];

function porcentaje(int $parte, int $total): float
{
    return $total > 0 ? round(($parte / $total) * 100, 1) : 0.0;
}

try {
    $db = mongo_db();
    $tickets = $db->selectCollection('tickets');
    $now = now_utc();
    $result = [];

    // -----------------------------
    // Distribución por estado (dona)
    // -----------------------------
    if (in_array($reporte, ['estado', 'todos'], true)) {
        $pipeline = [
            ['$group' => ['_id' => '$estado', 'total' => ['$sum' => 1]]],
            ['$sort' => ['total' => -1]],
        ];
        $rows = $tickets->aggregate($pipeline)->toArray();

        $data = [];
        foreach ($rows as $row) {
            $key = (string) $row['_id'];
            $data[] = [
                'estado' => $key,
                'label' => $estadoLabels[$key] ?? ucfirst(str_replace('_', ' ', $key)),
                'total' => (int) $row['total'],
                'color' => $estadoColors[$key] ?? '#0dcaf0',
            ];
        }

        $result['estado'] = [
            'type' => 'doughnut',
            'data' => $data,
        ];
    }

    // -----------------------------
    // Carga por técnico (barras)
    // -----------------------------
    if (in_array($reporte, ['tecnicos', 'todos'], true)) {
        $pipeline = [
            ['$match' => ['tecnico_id' => ['$ne' => null]]],
            ['$group' => [
                '_id' => ['id' => '$tecnico_id', 'nombre' => '$tecnico_nombre'],
                'total' => ['$sum' => 1],
                'resueltos' => ['$sum' => ['$cond' => [['$in' => ['$estado', ['resuelto', 'cerrado']]], 1, 0]]],
                'abiertos' => ['$sum' => ['$cond' => [['$in' => ['$estado', ['abierto', 'en_proceso']]], 1, 0]]],
            ]],
            ['$sort' => ['total' => -1]],
        ];
        $rows = $tickets->aggregate($pipeline)->toArray();

        $data = [];
        foreach ($rows as $row) {
            $id = $row['_id']['id'] ?? null;
            $data[] = [
                'tecnico_id' => $id instanceof \MongoDB\BSON\ObjectId ? (string) $id : (string) ($id ?? ''),
                'nombre' => $row['_id']['nombre'] ?? 'Sin nombre',
                'total' => (int) $row['total'],
                'resueltos' => (int) $row['resueltos'],
                'abiertos' => (int) $row['abiertos'],
            ];
        }

        $result['tecnicos'] = [
            'type' => 'bar',
            'data' => $data,
        ];
    }

    // -----------------------------
    // Cumplimiento vs incumplimiento SLA por periodo
    // -----------------------------
    if (in_array($reporte, ['sla', 'todos'], true)) {
        $format = $periodo === 'semana' ? '%G-W%V' : '%Y-%m';
        $pipeline = [
            ['$match' => [
                'estado' => ['$in' => ['resuelto', 'cerrado']],
                'fecha_resolucion' => ['$ne' => null],
            ]],
            ['$addFields' => [
                'cumple_sla' => ['$lte' => ['$fecha_resolucion', '$fecha_limite_sla']],
            ]],
            ['$group' => [
                '_id' => ['$dateToString' => ['format' => $format, 'date' => '$fecha_creacion']],
                'total' => ['$sum' => 1],
                'cumplidos' => ['$sum' => ['$cond' => ['$cumple_sla', 1, 0]]],
            ]],
            ['$sort' => ['_id' => 1]],
        ];
        $rows = $tickets->aggregate($pipeline)->toArray();

        $data = [];
        foreach ($rows as $row) {
            $total = (int) $row['total'];
            $cumplidos = (int) $row['cumplidos'];
            $incumplidos = $total - $cumplidos;
            $data[] = [
                'periodo' => (string) $row['_id'],
                'total' => $total,
                'cumplidos' => $cumplidos,
                'incumplidos' => $incumplidos,
                'porcentaje_cumplimiento' => porcentaje($cumplidos, $total),
                'porcentaje_incumplimiento' => porcentaje($incumplidos, $total),
            ];
        }

        $result['sla'] = [
            'type' => 'bar',
            'periodo' => $periodo,
            'data' => $data,
        ];
    }

    // -----------------------------
    // Resumen / KPIs
    // -----------------------------
    if (in_array($reporte, ['resumen', 'todos'], true)) {
        $pipeline = [
            ['$group' => [
                '_id' => null,
                'total' => ['$sum' => 1],
                'abiertos' => ['$sum' => ['$cond' => [['$eq' => ['$estado', 'abierto']], 1, 0]]],
                'en_proceso' => ['$sum' => ['$cond' => [['$eq' => ['$estado', 'en_proceso']], 1, 0]]],
                'resueltos' => ['$sum' => ['$cond' => [['$eq' => ['$estado', 'resuelto']], 1, 0]]],
                'cerrados' => ['$sum' => ['$cond' => [['$eq' => ['$estado', 'cerrado']], 1, 0]]],
                'vencidos' => ['$sum' => ['$cond' => [
                    ['$and' => [
                        ['$in' => ['$estado', ['abierto', 'en_proceso']]],
                        ['$lt' => ['$fecha_limite_sla', $now]],
                    ]], 1, 0,
                ]]],
                'por_vencer' => ['$sum' => ['$cond' => [
                    ['$and' => [
                        ['$in' => ['$estado', ['abierto', 'en_proceso']]],
                        ['$gte' => ['$fecha_limite_sla', $now]],
                        ['$lte' => [
                            ['$subtract' => ['$fecha_limite_sla', $now]],
                            ['$multiply' => [0.2, '$sla_horas', 3600000]],
                        ]],
                    ]], 1, 0,
                ]]],
                'cumplidos' => ['$sum' => ['$cond' => [
                    ['$and' => [
                        ['$in' => ['$estado', ['resuelto', 'cerrado']]],
                        ['$lte' => ['$fecha_resolucion', '$fecha_limite_sla']],
                    ]], 1, 0,
                ]]],
                'incumplidos' => ['$sum' => ['$cond' => [
                    ['$and' => [
                        ['$in' => ['$estado', ['resuelto', 'cerrado']]],
                        ['$gt' => ['$fecha_resolucion', '$fecha_limite_sla']],
                    ]], 1, 0,
                ]]],
            ]],
        ];
        $rows = $tickets->aggregate($pipeline)->toArray();
        $r = $rows[0] ?? [];

        $total = (int) ($r['total'] ?? 0);
        $finalizados = (int) ($r['cumplidos'] ?? 0) + (int) ($r['incumplidos'] ?? 0);

        $result['resumen'] = [
            'total_tickets' => $total,
            'abiertos' => (int) ($r['abiertos'] ?? 0),
            'en_proceso' => (int) ($r['en_proceso'] ?? 0),
            'resueltos' => (int) ($r['resueltos'] ?? 0),
            'cerrados' => (int) ($r['cerrados'] ?? 0),
            'backlog' => (int) ($r['abiertos'] ?? 0) + (int) ($r['en_proceso'] ?? 0),
            'vencidos' => (int) ($r['vencidos'] ?? 0),
            'por_vencer' => (int) ($r['por_vencer'] ?? 0),
            'sla_cumplidos' => (int) ($r['cumplidos'] ?? 0),
            'sla_incumplidos' => (int) ($r['incumplidos'] ?? 0),
            'sla_evaluados' => $finalizados,
            'sla_pendientes' => $total - $finalizados,
            'porcentaje_cumplimiento_sla' => porcentaje((int) ($r['cumplidos'] ?? 0), $finalizados),
            'porcentaje_incumplimiento_sla' => porcentaje((int) ($r['incumplidos'] ?? 0), $finalizados),
        ];
    }

    json_ok($reporte === 'todos' ? $result : [$reporte => $result[$reporte]]);
} catch (Throwable $e) {
    $debug = env_bool('APP_DEBUG', true);
    json_error('INTERNAL_ERROR', $e->getMessage(), $debug ? ['type' => get_class($e)] : null, 500);
}
