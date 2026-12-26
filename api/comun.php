<?php
/**
 * Lo que comparten la página y la conexión con Iudex Studio: la agenda de la semana y la última
 * foto (en vivo, rankings y regalos) que mandó Studio.
 */
declare(strict_types=1);

/** Sin noticias de Studio por este rato, la página deja de decir «en vivo». */
const VIGENCIA_S = 180;
const MAX_CUERPO = 262144;
const MAX_PUESTOS = 10;
const MAX_REGALOS = 60;
/** Si el directo se corta y vuelve antes de esto, es el mismo: no se avisa otra vez. */
const PAUSA_AVISO_S = 7200;
const REINTENTO_AVISO_S = 60;

/** Única fuente de la agenda: la usan la tabla de la página y el overlay «Agenda» de Studio. */
function agenda_semanal(): array
{
    $hora = '21:00';
    return [
        ['dia' => 'Lunes', 'icono' => '🟫', 'tema' => 'Minecraft', 'hora' => $hora],
        ['dia' => 'Martes', 'icono' => '🟦', 'tema' => 'Roblox', 'hora' => $hora],
        ['dia' => 'Miércoles', 'icono' => '🎮', 'tema' => 'Juego a Elección del Público', 'hora' => $hora],
        ['dia' => 'Jueves', 'icono' => '💻', 'tema' => 'Programando', 'hora' => $hora],
        ['dia' => 'Viernes', 'icono' => '⚔️', 'tema' => 'Juego Competitivo', 'hora' => $hora],
        ['dia' => 'Sábado', 'icono' => '🤝', 'tema' => 'Colaboración o Evento Live', 'hora' => $hora],
        ['dia' => 'Domingo', 'icono' => '🤝', 'tema' => 'Watafak', 'hora' => $hora],
    ];
}

/** Lunes = 0, según la hora de Bolivia. */
function dia_de_hoy(?int $ahora = null): int
{
    $f = new DateTimeImmutable('@' . ($ahora ?? time()));
    return (int) $f->setTimezone(new DateTimeZone('America/La_Paz'))->format('N') - 1;
}

/** La agenda como la espera Studio. */
function agenda_para_studio(?int $ahora = null): array
{
    $hoy = dia_de_hoy($ahora);
    $lista = [];
    foreach (agenda_semanal() as $i => $d) {
        $lista[] = ['dia' => $d['dia'], 'tema' => $d['tema'], 'hora' => $d['hora'], 'hoy' => $i === $hoy];
    }
    return $lista;
}

function archivo_de_datos(): string
{
    $carpeta = getenv('IUDEX_DATOS') ?: '/var/lib/iudex';
    return rtrim($carpeta, '/') . '/studio.json';
}

function asegurar_carpeta(string $carpeta): bool
{
    return is_dir($carpeta) || @mkdir($carpeta, 0750, true) || is_dir($carpeta);
}

/** @param resource $fp */
function sincronizar_archivo($fp): bool
{
    $ok = @fflush($fp);
    if ($ok && function_exists('fsync')) {
        @fsync($fp);
    }
    return $ok;
}

function texto_limpio(mixed $v, int $max): string
{
    if (!is_string($v) || !mb_check_encoding($v, 'UTF-8')) {
        return '';
    }
    // Fuera controles y marcas invisibles que voltean el texto.
    $v = preg_replace('/[\p{Cc}\x{200B}\x{200E}\x{200F}\x{202A}-\x{202E}\x{2060}-\x{2069}\x{FEFF}]+/u', ' ', $v) ?? '';
    return trim(mb_substr(trim($v), 0, $max));
}

function entero_limpio(mixed $v): int
{
    if (is_int($v)) {
        return (int) max(0, min($v, 1000000000000000));
    }
    if (is_float($v) && is_finite($v)) {
        return (int) max(0, min($v, 1e15));
    }
    return 0;
}

function imagen_limpia(mixed $v): ?string
{
    if (!is_string($v) || strlen($v) > 2000 || !str_starts_with($v, 'https://') || preg_match('/[\p{Cc}\s]/u', $v) === 1) {
        return null;
    }
    return filter_var($v, FILTER_VALIDATE_URL) ? $v : null;
}

/** Deja pasar solo los campos conocidos. `null` si no es una foto de Studio. */
function limpiar_foto(mixed $v): ?array
{
    if (!is_array($v) || ($v['version'] ?? null) !== 1) {
        return null;
    }
    $foto = ['en_vivo' => ($v['en_vivo'] ?? false) === true, 'ranking' => [], 'regalos' => []];
    foreach (['likes', 'diamantes'] as $medida) {
        foreach (['hoy', 'semana', 'mes', 'total'] as $periodo) {
            $lista = [];
            $entra = (is_array($v['ranking'] ?? null) && is_array($v['ranking'][$medida] ?? null))
                ? ($v['ranking'][$medida][$periodo] ?? [])
                : [];
            foreach (array_slice(is_array($entra) ? array_values($entra) : [], 0, MAX_PUESTOS) as $x) {
                if (!is_array($x)) {
                    continue;
                }
                $nombre = texto_limpio($x['nombre'] ?? null, 40);
                $valor = entero_limpio($x['valor'] ?? null);
                if ($nombre === '' || $valor === 0) {
                    continue;
                }
                $lista[] = [
                    'puesto' => count($lista) + 1,
                    'nombre' => $nombre,
                    'plataforma' => texto_limpio($x['plataforma'] ?? null, 20),
                    'avatar' => imagen_limpia($x['avatar'] ?? null),
                    'valor' => $valor,
                ];
            }
            $foto['ranking'][$medida][$periodo] = $lista;
        }
    }
    $regalos = $v['regalos'] ?? [];
    foreach (array_slice(is_array($regalos) ? array_values($regalos) : [], 0, MAX_REGALOS) as $x) {
        if (!is_array($x)) {
            continue;
        }
        $regalo = texto_limpio($x['regalo'] ?? null, 60);
        $que = texto_limpio($x['que'] ?? null, 120);
        if ($regalo === '' || $que === '') {
            continue;
        }
        $foto['regalos'][] = [
            'regalo' => $regalo,
            'diamantes' => entero_limpio($x['diamantes'] ?? null),
            'imagen' => imagen_limpia($x['imagen'] ?? null),
            'cantidad' => max(1, entero_limpio($x['cantidad'] ?? null)),
            'que' => $que,
        ];
    }
    return $foto;
}

/** Guarda de una sola vez con sincronización a disco: quien lee nunca ve un archivo a medias ni vacío tras reinicio. */
function guardar_foto(array $foto, ?int $ahora = null): bool
{
    $archivo = archivo_de_datos();
    if (!asegurar_carpeta(dirname($archivo))) {
        return false;
    }
    $temporal = $archivo . '.' . bin2hex(random_bytes(6)) . '.tmp';
    $texto = json_encode(['recibido' => $ahora ?? time()] + $foto, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($texto === false) {
        return false;
    }
    $fp = @fopen($temporal, 'wb');
    if ($fp === false) {
        return false;
    }
    $escrito = 0;
    $total = strlen($texto);
    $ok = true;
    while ($escrito < $total) {
        $n = @fwrite($fp, substr($texto, $escrito));
        if ($n === false || $n === 0) {
            $ok = false;
            break;
        }
        $escrito += $n;
    }
    if ($ok) {
        $ok = sincronizar_archivo($fp);
    }
    @fclose($fp);
    if (!$ok || !@rename($temporal, $archivo)) {
        @unlink($temporal);
        return false;
    }
    return true;
}

/** Lo que ve el público. */
function estado_publico(?int $ahora = null): array
{
    $ahora ??= time();
    $texto = @file_get_contents(archivo_de_datos());
    $v = $texto === false ? null : json_decode($texto, true);
    if (!is_array($v)) {
        return ['conectado' => false, 'en_vivo' => false, 'ranking' => null, 'regalos' => []];
    }
    $recibidoCrudo = $v['recibido'] ?? null;
    $recibido = (is_int($recibidoCrudo) || (is_float($recibidoCrudo) && is_finite($recibidoCrudo) && $recibidoCrudo >= 0 && $recibidoCrudo <= 1e15))
        ? (int) $recibidoCrudo
        : 0;
    $edad = $ahora - $recibido;
    $conectado = $recibido > 0 && $edad >= -60 && $edad < VIGENCIA_S;
    return [
        'conectado' => $conectado,
        'en_vivo' => $conectado && ($v['en_vivo'] ?? false) === true,
        'ranking' => is_array($v['ranking'] ?? null) ? $v['ranking'] : null,
        'regalos' => is_array($v['regalos'] ?? null) ? $v['regalos'] : [],
    ];
}

/** El webhook del canal de Discord, o `null` si no está puesto o no es de Discord. */
function webhook_discord(): ?string
{
    $url = trim((string) getenv('DISCORD_WEBHOOK'));
    return preg_match('~^https://discord\.com/api/webhooks/\d+/[\w-]+$~D', $url) ? $url : null;
}

function enviar_a_discord(string $url, string $texto): bool
{
    $cuerpo = json_encode(['content' => $texto, 'allowed_mentions' => ['parse' => []]], JSON_UNESCAPED_UNICODE);
    if ($cuerpo === false) {
        return false;
    }
    $r = @file_get_contents($url, false, stream_context_create(['http' => [
        'method' => 'POST', 'header' => 'Content-Type: application/json', 'content' => $cuerpo,
        'timeout' => 3, 'ignore_errors' => true, 'follow_location' => 0,
    ]]));
    return $r !== false && preg_match('/^HTTP\/\d+(?:\.\d+)? 2\d\d(?:\s|$)/', $http_response_header[0] ?? '') === 1;
}

/**
 * Avisa en Discord una sola vez por directo. Studio manda su foto a cada rato, así que se recuerda
 * cuándo se vio por última vez el directo ya avisado. Devuelve si avisó ahora.
 */
function avisar_directo(bool $enVivo, ?int $ahora = null, ?callable $enviar = null): bool
{
    $url = webhook_discord();
    if (!$enVivo || $url === null) {
        return false;
    }
    $ahora ??= time();
    $carpeta = dirname(archivo_de_datos());
    if (!asegurar_carpeta($carpeta)) {
        return false;
    }
    $f = @fopen($carpeta . '/aviso.json', 'c+');
    if ($f === false) {
        return false;
    }
    try {
        // Si otra petición está avisando, esta no espera ni repite.
        if (!flock($f, LOCK_EX | LOCK_NB)) {
            return false;
        }
        $v = json_decode((string) stream_get_contents($f), true);
        if (!is_array($v)) {
            $v = [];
        }
        $visto = (int) ($v['visto'] ?? 0);
        $intento = (int) ($v['intento'] ?? 0);
        $aviso = false;
        if ($visto > 0 && $visto <= $ahora + 300 && $ahora - $visto < PAUSA_AVISO_S) {
            $visto = $ahora;
        } elseif ($intento <= 0 || $ahora < $intento || $ahora - $intento >= REINTENTO_AVISO_S) {
            $intento = $ahora;
            $hoy = agenda_semanal()[dia_de_hoy($ahora)];
            $aviso = ($enviar ?? enviar_a_discord(...))($url, "🔴 **Iudex está en directo** · {$hoy['icono']} {$hoy['tema']}\n"
                . 'Agenda y rankings: https://iudexweb.cerice360.com');
            if ($aviso) {
                $visto = $ahora;
            } else {
                error_log('iudex: Discord no aceptó el aviso del directo');
            }
        }
        rewind($f);
        ftruncate($f, 0);
        fwrite($f, json_encode(['visto' => $visto, 'intento' => $intento]));
        sincronizar_archivo($f);
        flock($f, LOCK_UN);
        return $aviso;
    } finally {
        fclose($f);
    }
}
