<?php
/**
 * Lo del dueño: datos con candado, el enlace firmado de su panel y los avisos a su WhatsApp por
 * MetaBot, que devuelve a api/aprobacion.php los botones que él toque.
 */
declare(strict_types=1);

require_once __DIR__ . '/comun.php';

const PANEL_VIGENCIA_S = 604800;

function carpeta_datos(): string
{
    return dirname(archivo_de_datos());
}

function leer_estado(string $nombre, array $base): array
{
    $e = json_decode((string) @file_get_contents(carpeta_datos() . "/$nombre.json"), true);
    return (is_array($e) ? $e : []) + $base;
}

/** Lee y cambia un JSON de los datos con candado. `$fn` recibe el contenido por referencia. */
function con_estado(string $nombre, array $base, callable $fn): mixed
{
    $carpeta = carpeta_datos();
    if (!asegurar_carpeta($carpeta)) {
        throw new RuntimeException('No se puede escribir en los datos');
    }
    $candado = fopen("$carpeta/$nombre.candado", 'c');
    if ($candado === false || !flock($candado, LOCK_EX)) {
        throw new RuntimeException('No se pudo bloquear el estado');
    }
    try {
        $e = leer_estado($nombre, $base);
        $antes = $e;
        $r = $fn($e);
        if ($e !== $antes) {
            $archivo = "$carpeta/$nombre.json";
            if (file_put_contents("$archivo.tmp", json_encode($e, JSON_UNESCAPED_UNICODE)) === false || !rename("$archivo.tmp", $archivo)) {
                throw new RuntimeException('No se pudo guardar el estado');
            }
        }
        return $r;
    } finally {
        flock($candado, LOCK_UN);
        fclose($candado);
    }
}

/** Clave de la casa (enlaces del panel y anonimato de votantes): se crea sola en el volumen. */
function secreto_panel(): string
{
    $archivo = carpeta_datos() . '/secreto';
    $s = @file_get_contents($archivo);
    if (is_string($s) && strlen($s) === 64) {
        return $s;
    }
    asegurar_carpeta(carpeta_datos());
    $f = @fopen($archivo, 'x');
    if ($f !== false) {
        fwrite($f, bin2hex(random_bytes(32)));
        fclose($f);
        @chmod($archivo, 0600);
    }
    $s = (string) @file_get_contents($archivo);
    if (strlen($s) !== 64) {
        throw new RuntimeException('No hay dónde guardar la clave del panel');
    }
    return $s;
}

function firma_panel(int $caduca): string
{
    return $caduca . '.' . hash_hmac('sha256', "panel|$caduca", secreto_panel());
}

function firma_panel_valida(mixed $k, ?int $ahora = null): bool
{
    if (!is_string($k) || !preg_match('/^(\d{1,12})\.[0-9a-f]{64}$/D', $k, $m)) {
        return false;
    }
    return (int) $m[1] > ($ahora ?? time()) && hash_equals(firma_panel((int) $m[1]), $k);
}

function sitio_url(): string
{
    return rtrim((string) getenv('SITIO_URL') ?: 'https://iudexweb.cerice360.com', '/');
}

function enlace_panel(array $extra = [], ?int $ahora = null): string
{
    return sitio_url() . '/api/panel.php?' . http_build_query(['k' => firma_panel(($ahora ?? time()) + PANEL_VIGENCIA_S)] + $extra);
}

function secreto_avisos(): string
{
    return trim((string) getenv('AVISOS_SECRETO'));
}

function firma_metabot(string $cuerpo): string
{
    return hash_hmac('sha256', $cuerpo, secreto_avisos());
}

/** Entrega un aviso a MetaBot, que lo manda al WhatsApp del dueño. */
function enviar_a_metabot(array $aviso): bool
{
    if (secreto_avisos() === '') {
        return false;
    }
    $cuerpo = (string) json_encode($aviso + ['origen' => 'iudexweb'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $url = (string) getenv('AVISOS_URL') ?: 'https://metabot.cerice360.com/api/avisos';
    $r = @file_get_contents($url, false, stream_context_create(['http' => [
        'method' => 'POST', 'header' => "Content-Type: application/json\r\nX-Firma: " . firma_metabot($cuerpo),
        'content' => $cuerpo, 'timeout' => 6, 'ignore_errors' => true, 'follow_location' => 0,
    ]]));
    $ok = $r !== false && preg_match('/^HTTP\/\d+(?:\.\d+)? 2\d\d(?:\s|$)/', $http_response_header[0] ?? '') === 1;
    if (!$ok) {
        error_log('iudex: MetaBot no aceptó el aviso');
    }
    return $ok;
}

/** Botón de WhatsApp atado a una cosa concreta: tocarlo nunca actúa sobre otra. */
function boton(string $ref, string $opcion, string $titulo): array
{
    return ['id' => "apr:$ref:$opcion", 'titulo' => $titulo];
}
