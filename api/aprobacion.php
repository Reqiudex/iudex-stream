<?php
/** Entrada de MetaBot: los botones y comandos del dueño en WhatsApp. Firmada con AVISOS_SECRETO. */
declare(strict_types=1);

require __DIR__ . '/acciones-comun.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function contestar(int $codigo, array $v): never
{
    http_response_code($codigo);
    echo json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    contestar(405, ['error' => 'Método no permitido.']);
}
$crudo = (string) file_get_contents('php://input', false, null, 0, 65536);
$firma = preg_replace('/^sha256=/', '', (string) ($_SERVER['HTTP_X_FIRMA'] ?? ''));
if (secreto_avisos() === '' || !hash_equals(firma_metabot($crudo), (string) $firma)) {
    contestar(401, ['error' => 'Firma inválida.']);
}
$d = json_decode($crudo, true);
if (!is_array($d) || abs(time() - (int) ($d['t'] ?? 0)) > 600) {
    contestar(401, ['error' => 'Pedido vencido.']);
}
try {
    $mensajes = match ($d['accion'] ?? '') {
        'boton' => acciones_boton((string) ($d['id'] ?? '')),
        'comando' => acciones_comando(mb_substr((string) ($d['texto'] ?? ''), 0, 120)) ?? [],
        'pendientes' => acciones_pendientes(),
        default => [],
    };
} catch (Throwable $e) {
    error_log('iudex aprobación: ' . $e->getMessage());
    contestar(500, ['error' => 'No se pudo.']);
}
contestar(200, ['mensajes' => $mensajes]);
