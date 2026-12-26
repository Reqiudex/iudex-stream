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

function etag_coincide(string $cabecera, string $etag): bool
{
    foreach (explode(',', $cabecera) as $parte) {
        $candidato = trim($parte);
        if ($candidato === '*') {
            return true;
        }
        if (str_starts_with($candidato, 'W/')) {
            $candidato = trim(substr($candidato, 2));
        }
        if ($candidato !== '' && hash_equals($etag, $candidato)) {
            return true;
        }
    }
    return false;
}

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$crudoCab = function_exists('getallheaders') ? getallheaders() : [];
$cabeceras = is_array($crudoCab) ? array_change_key_case($crudoCab) : [];

function cabecera_no_vacia(mixed ...$candidatos): string
{
    foreach ($candidatos as $c) {
        if (is_string($c) && $c !== '') {
            return $c;
        }
    }
    return '';
}

if ($metodo === 'GET' || $metodo === 'HEAD') {
    header('Cache-Control: no-cache');
    $json = json_encode(estado_publico(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        responder(500, ['error' => 'No se pudo preparar la respuesta.']);
    }
    $etag = '"' . substr(sha1($json), 0, 16) . '"';
    header('ETag: ' . $etag);
    $ifNoneMatch = trim(cabecera_no_vacia($_SERVER['HTTP_IF_NONE_MATCH'] ?? null, $cabeceras['if-none-match'] ?? null));
    if ($ifNoneMatch !== '' && etag_coincide($ifNoneMatch, $etag)) {
        http_response_code(304);
        exit;
    }
    http_response_code(200);
    if ($metodo !== 'HEAD') {
        echo $json;
    }
    exit;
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
$autorizacion = cabecera_no_vacia(
    $_SERVER['HTTP_AUTHORIZATION'] ?? null,
    $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null,
    $cabeceras['authorization'] ?? null
);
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
