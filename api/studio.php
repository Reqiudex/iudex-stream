<?php
/**
 * Conexión con Iudex Studio.
 *
 *   GET   lo que muestra la página: si hay directo, los rankings y qué hace cada regalo.
 *   POST  lo manda Studio con «Authorization: Bearer <IUDEX_CLAVE>»; contesta con la agenda.
 */
declare(strict_types=1);
require __DIR__ . '/comun.php';

header('Content-Type: application/json; charset=utf-8');

function responder(int $codigo, array $v): never
{
    http_response_code($codigo);
    echo json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($metodo === 'GET' || $metodo === 'HEAD') {
    header('Cache-Control: public, max-age=10');
    responder(200, estado_publico());
}
header('Cache-Control: no-store');
if ($metodo !== 'POST') {
    header('Allow: GET, HEAD, POST');
    responder(405, ['error' => 'Método no permitido.']);
}

$clave = (string) getenv('IUDEX_CLAVE');
if (strlen($clave) < 24) {
    responder(503, ['error' => 'La conexión con Studio no está configurada.']);
}
$cabeceras = array_change_key_case(function_exists('getallheaders') ? getallheaders() : []);
$autorizacion = (string) ($_SERVER['HTTP_AUTHORIZATION'] ?? $cabeceras['authorization'] ?? '');
if (!hash_equals('Bearer ' . $clave, $autorizacion)) {
    responder(401, ['error' => 'Clave incorrecta.']);
}

$cuerpo = (string) file_get_contents('php://input', false, null, 0, MAX_CUERPO + 1);
if (strlen($cuerpo) > MAX_CUERPO) {
    responder(413, ['error' => 'Demasiado grande.']);
}
$foto = limpiar_foto(json_decode($cuerpo, true, 12));
if ($foto === null) {
    responder(400, ['error' => 'No es una foto de Iudex Studio.']);
}
if (!guardar_foto($foto)) {
    error_log('iudex: no se pudo guardar en ' . archivo_de_datos());
    responder(500, ['error' => 'No se pudo guardar.']);
}
avisar_directo($foto['en_vivo']);
responder(200, ['ok' => true, 'agenda' => agenda_para_studio()]);
