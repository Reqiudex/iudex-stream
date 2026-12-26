<?php
/** GET ?img= sirve un fanart (los no publicados, solo con el enlace de revisión). POST lo deja en la cola. */
declare(strict_types=1);

require __DIR__ . '/fanart-comun.php';

header('X-Content-Type-Options: nosniff');
$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function contestar(int $codigo, array $v): never
{
    http_response_code($codigo);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($v, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($metodo === 'GET' || $metodo === 'HEAD') {
    $id = $_GET['img'] ?? '';
    $item = is_string($id) && preg_match('/^[0-9a-f]{24}$/D', $id) ? fanart_buscar($id) : null;
    $publico = ($item['estado'] ?? '') === 'publicado';
    if ($item === null || (!$publico && !firma_panel_valida($_GET['k'] ?? null)) || !is_file(fanart_ruta($item))) {
        contestar(404, ['error' => 'No existe.']);
    }
    $previa = isset($_GET['previa']) ? fanart_previa($item) : null;
    header('Content-Type: ' . ($previa === null && $item['ext'] === 'png' ? 'image/png' : 'image/jpeg'));
    header('Cache-Control: ' . ($publico ? 'public, max-age=600' : 'no-store'));
    header('Content-Length: ' . ($previa === null ? filesize(fanart_ruta($item)) : strlen($previa)));
    if ($previa === null) {
        readfile(fanart_ruta($item));
    } else {
        echo $previa;
    }
    exit;
}
if ($metodo !== 'POST') {
    header('Allow: GET, HEAD, POST');
    contestar(405, ['error' => 'Método no permitido.']);
}

const RECIBIDO = '¡Recibido! Iudex lo revisa antes de publicarlo.';
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > FANART_MAX_BYTES + 65536) {
    contestar(413, ['error' => 'La imagen debe pesar menos de 8 MB.']);
}
// El bot de Discord corre en el mismo contenedor y usa una clave que se genera en cada arranque.
$interno = (string) getenv('IUDEX_INTERNO');
$esBot = $interno !== '' && hash_equals($interno, (string) ($_SERVER['HTTP_X_IUDEX_INTERNO'] ?? ''));
if (!$esBot) {
    $origen = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
    $propio = parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST);
    if ($origen !== '' && parse_url($origen, PHP_URL_HOST) !== $propio) {
        contestar(403, ['error' => 'Envíalo desde la página.']);
    }
    if (($_POST['web'] ?? '') !== '') {
        contestar(201, ['ok' => true, 'mensaje' => RECIBIDO]); // trampa para robots
    }
    if (($_POST['acepto'] ?? '') === '') {
        contestar(422, ['error' => 'Marca la casilla para confirmar que se puede mostrar.']);
    }
}
$archivo = $_FILES['archivo'] ?? null;
if (!is_array($archivo) || ($archivo['error'] ?? 1) !== UPLOAD_ERR_OK || !is_string($archivo['tmp_name']) || !is_uploaded_file($archivo['tmp_name'])) {
    contestar(422, ['error' => 'No llegó la imagen. Debe pesar menos de 8 MB.']);
}
$quien = $esBot
    ? 'discord:' . texto_limpio($_POST['quien'] ?? '', 40)
    : 'ip:' . ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '');
try {
    $item = fanart_agregar($archivo['tmp_name'], (string) (is_string($_POST['nombre'] ?? null) ? $_POST['nombre'] : ''), $esBot ? 'discord' : 'web', $quien);
} catch (InvalidArgumentException $e) {
    contestar(422, ['error' => $e->getMessage()]);
} catch (OverflowException $e) {
    contestar(429, ['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('iudex fanart: ' . $e->getMessage());
    contestar(500, ['error' => 'No se pudo guardar. Prueba de nuevo.']);
}
try {
    fanart_avisar($item);
} catch (Throwable $e) {
    error_log('iudex fanart aviso: ' . $e->getMessage());
}
contestar(201, ['ok' => true, 'mensaje' => RECIBIDO]);
