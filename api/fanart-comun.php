<?php
/**
 * Fanarts de la comunidad: llegan por la web o por Discord, esperan en una cola privada y solo se
 * publican cuando el dueño los aprueba desde WhatsApp o desde su panel.
 */
declare(strict_types=1);

require_once __DIR__ . '/dueno-comun.php';

const FANART_BASE = ['items' => [], 'usos' => [], 'avisos' => [], 'resumen' => 0];
const FANART_MAX_BYTES = 8388608;
const FANART_MAX_PIXELES = 16000000;
const FANART_LADO = 1600;
const FANART_MAX_PENDIENTES = 60;
const FANART_POR_HORA = 3;
const FANART_POR_DIA = 10;
const FANART_TOTAL_DIA = 150;
/** Con más avisos sueltos que esto en una hora, pasa a un resumen (no llenar el teléfono ni pagar de más). */
const FANART_AVISOS_HORA = 5;
const FANART_PAUSA_RESUMEN_S = 1800;
const FANART_CADUCA_S = 2592000;
/** Lo rechazado se guarda este rato, por si fue un toque equivocado. */
const FANART_PAPELERA_S = 259200;
const FANART_EXT = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'png'];

function fanart_carpeta(): string
{
    return carpeta_datos() . '/fanart';
}

function fanart_ruta(array $item): string
{
    return fanart_carpeta() . "/{$item['id']}.{$item['ext']}";
}

/** Del más nuevo al más viejo. */
function fanart_lista(string $estado, int $max = 100): array
{
    $lista = array_filter(leer_estado('fanart', FANART_BASE)['items'], fn ($i) => $i['estado'] === $estado);
    return array_slice(array_reverse(array_values($lista)), 0, $max);
}

function fanart_buscar(string $id): ?array
{
    foreach (leer_estado('fanart', FANART_BASE)['items'] as $i) {
        if ($i['id'] === $id) {
            return $i;
        }
    }
    return null;
}

/**
 * Vuelve a dibujar la imagen (sin metadatos, ubicación ni nada escondido) y la guarda.
 * Devuelve [extensión, ancho, alto]; el mensaje de InvalidArgumentException es para el visitante.
 */
function fanart_procesar(string $origen, string $destinoSinExt): array
{
    $peso = @filesize($origen);
    if (!$peso || $peso > FANART_MAX_BYTES) {
        throw new InvalidArgumentException('La imagen debe pesar menos de 8 MB.');
    }
    $info = @getimagesize($origen);
    $ext = FANART_EXT[$info['mime'] ?? ''] ?? null;
    if ($ext === null) {
        throw new InvalidArgumentException('Solo se aceptan imágenes PNG, JPG o WEBP.');
    }
    if ($info[0] < 64 || $info[1] < 64 || $info[0] * $info[1] > FANART_MAX_PIXELES) {
        throw new InvalidArgumentException('La imagen es demasiado pequeña o demasiado grande.');
    }
    $im = @imagecreatefromstring((string) file_get_contents($origen));
    if ($im === false) {
        throw new InvalidArgumentException('No se pudo leer la imagen.');
    }
    if ($ext === 'jpg' && function_exists('exif_read_data')) {
        $giro = [3 => 180, 6 => -90, 8 => 90][@exif_read_data($origen)['Orientation'] ?? 0] ?? 0;
        if ($giro !== 0) {
            $im = imagerotate($im, $giro, 0);
        }
    }
    $w = imagesx($im);
    $h = imagesy($im);
    $f = min(1, FANART_LADO / max($w, $h));
    $n = imagecreatetruecolor(max(1, (int) round($w * $f)), max(1, (int) round($h * $f)));
    imagealphablending($n, false);
    imagesavealpha($n, true);
    imagecopyresampled($n, $im, 0, 0, 0, 0, imagesx($n), imagesy($n), $w, $h);
    $ok = $ext === 'png' ? imagepng($n, "$destinoSinExt.png", 7) : imagejpeg($n, "$destinoSinExt.jpg", 88);
    if (!$ok) {
        throw new RuntimeException('No se pudo guardar la imagen');
    }
    return [$ext, imagesx($n), imagesy($n)];
}

/** Copia JPEG liviana para WhatsApp (que no acepta imágenes de más de 5 MB). */
function fanart_previa(array $item): string
{
    $im = imagecreatefromstring((string) file_get_contents(fanart_ruta($item)));
    $f = min(1, 1024 / max(imagesx($im), imagesy($im)));
    $n = imagecreatetruecolor(max(1, (int) round(imagesx($im) * $f)), max(1, (int) round(imagesy($im) * $f)));
    imagefill($n, 0, 0, imagecolorallocate($n, 255, 255, 255));
    imagecopyresampled($n, $im, 0, 0, 0, 0, imagesx($n), imagesy($n), imagesx($im), imagesy($im));
    ob_start();
    imagejpeg($n, null, 82);
    return (string) ob_get_clean();
}

/** Borra lo pendiente muy viejo y lo rechazado que ya salió de la papelera. */
function fanart_limpiar(array &$e, int $ahora): void
{
    foreach ($e['items'] as $k => $i) {
        $viejo = ($i['estado'] === 'pendiente' && $ahora - $i['fecha'] > FANART_CADUCA_S)
            || ($i['estado'] === 'rechazado' && $ahora - ($i['cambiado'] ?? $i['fecha']) > FANART_PAPELERA_S);
        if ($viejo) {
            @unlink(fanart_ruta($i));
            unset($e['items'][$k]);
        }
    }
    $e['items'] = array_values($e['items']);
}

/** Deja un fanart en la cola. `$quien` (IP o usuario de Discord) solo sirve para los límites. */
function fanart_agregar(string $origen, string $nombre, string $via, string $quien, ?int $ahora = null): array
{
    $ahora ??= time();
    $nombre = texto_limpio($nombre, 40) ?: 'Anónimo';
    $clave = substr(hash_hmac('sha256', $quien, secreto_panel()), 0, 20);
    con_estado('fanart', FANART_BASE, function (array &$e) use ($clave, $ahora): void {
        $e['usos'] = array_values(array_filter($e['usos'], fn ($u) => $ahora - $u[1] < 86400));
        $propios = array_filter($e['usos'], fn ($u) => $u[0] === $clave);
        if (count($propios) >= FANART_POR_DIA || count(array_filter($propios, fn ($u) => $ahora - $u[1] < 3600)) >= FANART_POR_HORA) {
            throw new OverflowException('Ya enviaste varios. Prueba más tarde.');
        }
        $pendientes = count(array_filter($e['items'], fn ($i) => $i['estado'] === 'pendiente'));
        if ($pendientes >= FANART_MAX_PENDIENTES || count($e['usos']) >= FANART_TOTAL_DIA) {
            throw new OverflowException('Hay muchos fanarts esperando revisión. Prueba mañana.');
        }
        $e['usos'][] = [$clave, $ahora];
    });
    asegurar_carpeta(fanart_carpeta());
    $id = bin2hex(random_bytes(12));
    [$ext, $ancho, $alto] = fanart_procesar($origen, fanart_carpeta() . "/$id");
    $item = ['id' => $id, 'ext' => $ext, 'estado' => 'pendiente', 'nombre' => $nombre, 'via' => $via, 'fecha' => $ahora, 'ancho' => $ancho, 'alto' => $alto];
    con_estado('fanart', FANART_BASE, function (array &$e) use ($item, $ahora): void {
        fanart_limpiar($e, $ahora);
        $e['items'][] = $item;
    });
    return $item;
}

/**
 * Cambia de estado solo si todavía está en uno de `$desde`: así un botón viejo no pisa una decisión
 * posterior. Devuelve el fanart cambiado, o null si ya no correspondía.
 */
function fanart_cambiar(string $id, array $desde, string $a, ?int $ahora = null): ?array
{
    return con_estado('fanart', FANART_BASE, function (array &$e) use ($id, $desde, $a, $ahora): ?array {
        foreach ($e['items'] as $k => $i) {
            if ($i['id'] === $id && in_array($i['estado'], $desde, true)) {
                $e['items'][$k]['estado'] = $a;
                $e['items'][$k]['cambiado'] = $ahora ?? time();
                return $e['items'][$k];
            }
        }
        return null;
    });
}

/** El mensaje de WhatsApp de un fanart: su imagen y sus dos botones, atados a él. */
function fanart_aviso(array $item, ?int $ahora = null): array
{
    $ahora ??= time();
    $via = $item['via'] === 'discord' ? 'Discord' : 'la web';
    return [
        'evento' => 'aprobacion',
        'resumen' => "Fanart de «{$item['nombre']}», enviado desde $via. ¿Lo publico en tu web?",
        'enlace_panel' => enlace_panel(['fa' => $item['id']], $ahora),
        'acciones' => [
            'titulo' => '🎨 Fanart nuevo',
            'imagen' => sitio_url() . '/api/fanart.php?' . http_build_query(['img' => $item['id'], 'previa' => 1, 'k' => firma_panel($ahora + PANEL_VIGENCIA_S)]),
            'botones' => [boton("fa-{$item['id']}", 'si', '✅ Publicar'), boton("fa-{$item['id']}", 'no', '❌ No publicar')],
        ],
    ];
}

/** Un mensaje por fanart; en una avalancha, un resumen cada media hora. */
function fanart_avisar(array $item, ?int $ahora = null, ?callable $enviar = null): bool
{
    if ($enviar === null && secreto_avisos() === '') {
        return false;
    }
    $ahora ??= time();
    $tipo = con_estado('fanart', FANART_BASE, function (array &$e) use ($ahora): ?array {
        $e['avisos'] = array_values(array_filter($e['avisos'], fn ($t) => $ahora - $t < 3600));
        if (count($e['avisos']) < FANART_AVISOS_HORA) {
            $e['avisos'][] = $ahora;
            return ['suelto'];
        }
        if ($ahora - $e['resumen'] < FANART_PAUSA_RESUMEN_S) {
            return null;
        }
        $e['resumen'] = $ahora;
        return ['resumen', count(array_filter($e['items'], fn ($i) => $i['estado'] === 'pendiente'))];
    });
    if ($tipo === null) {
        return false;
    }
    $aviso = $tipo[0] === 'suelto' ? fanart_aviso($item, $ahora) : [
        'evento' => 'aprobacion',
        'resumen' => "Llegan muchos fanarts: hay {$tipo[1]} por revisar. Escríbeme «pendientes» para verlos uno por uno.",
        'enlace_panel' => enlace_panel([], $ahora),
    ];
    return ($enviar ?? enviar_a_metabot(...))($aviso);
}
