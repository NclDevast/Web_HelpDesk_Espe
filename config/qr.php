<?php
declare(strict_types=1);

/**
 * Utilidades de QR compartidas (seed y API).
 */

use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use chillerlan\QRCode\Output\QROutputInterface;

function qr_payload_for_code(string $codigo): string
{
    $base = rtrim(env_str('APP_URL', 'http://localhost:8000'), '/');
    return $base . '/public/scan.html?codigo=' . rawurlencode($codigo);
}

/**
 * Genera un archivo QR para el activo.
 * Retorna la ruta relativa (desde la raíz del proyecto) del archivo generado.
 */
function generate_qr_for_activo(string $codigo): array
{
    $payload = qr_payload_for_code($codigo);
    $relativeDir = 'public/uploads/qr';
    $absoluteDir = dirname(__DIR__) . '/' . $relativeDir;
    if (!is_dir($absoluteDir)) {
        mkdir($absoluteDir, 0777, true);
    }

    $options = new QROptions();
    $options->outputBase64 = false;
    $options->scale = 6;
    $options->quietzoneSize = 2;

    if (extension_loaded('gd')) {
        $options->outputType = QROutputInterface::GDIMAGE_PNG;
        $relativePath = $relativeDir . '/' . $codigo . '.png';
        (new QRCode($options))->render($payload, dirname(__DIR__) . '/' . $relativePath);
        return ['payload' => $payload, 'path' => $relativePath, 'format' => 'png'];
    }

    $options->outputType = QROutputInterface::MARKUP_SVG;
    $relativePath = $relativeDir . '/' . $codigo . '.svg';
    (new QRCode($options))->render($payload, dirname(__DIR__) . '/' . $relativePath);
    return ['payload' => $payload, 'path' => $relativePath, 'format' => 'svg'];
}
