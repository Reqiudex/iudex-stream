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
    return is_int($v) || is_float($v) ? (int) max(0, min($v, 1e15)) : 0;
}

function imagen_limpia(mixed $v): ?string
{
    if (!is_string($v) || strlen($v) > 2000 || !str_starts_with($v, 'https://')) {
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
            $entra = $v['ranking'][$medida][$periodo] ?? [];
            foreach (array_slice(is_array($entra) ? array_values($entra) : [], 0, MAX_PUESTOS) as $x) {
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

/** Guarda de una sola vez: quien lee nunca ve un archivo a medias. */
function guardar_foto(array $foto, ?int $ahora = null): bool
{
    $archivo = archivo_de_datos();
    $temporal = $archivo . '.' . bin2hex(random_bytes(6));
    $texto = json_encode(['recibido' => $ahora ?? time()] + $foto, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($texto === false || @file_put_contents($temporal, $texto) !== strlen($texto)) {
        @unlink($temporal);
        return false;
    }
    if (!@rename($temporal, $archivo)) {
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
    $conectado = $ahora - (int) ($v['recibido'] ?? 0) < VIGENCIA_S;
    return [
        'conectado' => $conectado,
        'en_vivo' => $conectado && ($v['en_vivo'] ?? false) === true,
        'ranking' => $v['ranking'] ?? null,
        'regalos' => $v['regalos'] ?? [],
    ];
}
