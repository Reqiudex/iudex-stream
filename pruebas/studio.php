<?php
/** Pruebas de la conexión con Studio: `php pruebas/studio.php` (levanta su propio servidor). */
declare(strict_types=1);

$datos = sys_get_temp_dir() . '/iudex-prueba-' . bin2hex(random_bytes(4));
mkdir($datos);
putenv("IUDEX_DATOS=$datos");
require __DIR__ . '/../api/comun.php';

$fallas = 0;
function revisar(bool $bien, string $que): void
{
    global $fallas;
    echo ($bien ? 'ok   ' : 'FALLA') . " $que\n";
    $fallas += $bien ? 0 : 1;
}

// Agenda: el día es el de Bolivia, no el del servidor.
$domingo = strtotime('2026-12-28T02:00:00Z'); // En Bolivia todavía es domingo 27.
revisar(dia_de_hoy($domingo) === 6, 'el día sale de la hora de Bolivia');
$hoy = array_values(array_filter(agenda_para_studio($domingo), fn ($d) => $d['hoy']));
revisar(count($hoy) === 1 && $hoy[0]['dia'] === 'Domingo', 'la agenda marca un solo día');

// Vigencia del «en vivo».
guardar_foto(limpiar_foto(['version' => 1, 'en_vivo' => true]), 1000);
revisar(estado_publico(1000 + VIGENCIA_S - 1)['en_vivo'] === true, 'en vivo mientras Studio avisa');
$viejo = estado_publico(1000 + VIGENCIA_S);
revisar(!$viejo['en_vivo'] && !$viejo['conectado'], 'sin noticias se apaga');

// Aviso en Discord: uno por directo.
$enviados = [];
$discordAnda = true;
$enviar = function (string $url, string $texto) use (&$enviados, &$discordAnda): bool {
    $enviados[] = $texto;
    return $discordAnda;
};
$t = strtotime('2026-12-29T01:00:00Z'); // Lunes 21:00 en Bolivia.
putenv('DISCORD_WEBHOOK');
revisar(!avisar_directo(true, $t, $enviar), 'sin webhook no avisa');
foreach (['https://otro.sitio/api/webhooks/1/a', 'http://discord.com/api/webhooks/1/a', 'https://discord.com/api/webhooks/1/a@otro.sitio'] as $malo) {
    putenv("DISCORD_WEBHOOK=$malo");
    revisar(webhook_discord() === null, "no acepta $malo");
}
putenv('DISCORD_WEBHOOK=https://discord.com/api/webhooks/123/abc-DEF_9');
revisar(!avisar_directo(false, $t, $enviar) && $enviados === [], 'sin directo no avisa');
$discordAnda = false;
revisar(!avisar_directo(true, $t, $enviar) && count($enviados) === 1, 'si Discord falla, no se da por avisado');
avisar_directo(true, $t + 30, $enviar);
revisar(count($enviados) === 1, 'no insiste antes de un minuto');
$discordAnda = true;
revisar(avisar_directo(true, $t + 60, $enviar) && str_contains($enviados[1], 'Minecraft'), 'reintenta y dice el tema del día');
for ($i = 1; $i <= 300; $i++) {
    avisar_directo(true, $t + 60 + $i * 60, $enviar);
}
revisar(count($enviados) === 2, 'cinco horas de directo, un solo aviso');
$fin = $t + 60 + 300 * 60;
avisar_directo(true, $fin + PAUSA_AVISO_S - 1, $enviar);
revisar(count($enviados) === 2, 'un corte corto es el mismo directo');
revisar(avisar_directo(true, $fin + 86400, $enviar) && count($enviados) === 3, 'al día siguiente avisa otra vez');

// Resistencia ante datos corruptos y subcarpeta nueva en Studio / avisos.
file_put_contents("$datos/aviso.json", '{corrupto');
revisar(avisar_directo(true, $fin + 172800, $enviar) && count($enviados) === 4, 'aviso.json corrupto no rompe los avisos a Discord');
putenv('DISCORD_WEBHOOK');

$fotoMala = limpiar_foto([
    'version' => 1,
    'en_vivo' => true,
    'ranking' => ['likes' => ['hoy' => [123, true, ['nombre' => 'Inf', 'valor' => INF, 'avatar' => "https://img.ejemplo/a.png\n"]]]],
    'regalos' => [999, ['regalo' => 'Rosa', 'diamantes' => INF, 'cantidad' => 1, 'que' => 'Efecto', 'imagen' => 'https://img.ejemplo/r.png']],
]);
revisar(
    $fotoMala !== null
    && $fotoMala['ranking']['likes']['hoy'] === []
    && count($fotoMala['regalos']) === 1
    && $fotoMala['regalos'][0]['diamantes'] === 0,
    'limpiar_foto descarta elementos no válidos y valores infinitos'
);

file_put_contents("$datos/studio.json", '{"recibido":0,"en_vivo":true,"ranking":"roto","regalos":"roto"}');
$roto = estado_publico(100);
revisar(!$roto['conectado'] && !$roto['en_vivo'] && $roto['ranking'] === null && $roto['regalos'] === [], 'estado_publico resiste studio.json corrupto');

$subdatos = "$datos/subcarpeta";
putenv("IUDEX_DATOS=$subdatos");
revisar(guardar_foto(limpiar_foto(['version' => 1, 'en_vivo' => true]), 2000), 'guardar_foto crea la carpeta si falta');
revisar(glob("$subdatos/*.tmp") === [], 'guardar_foto no deja temporales huérfanos');
array_map('unlink', glob("$subdatos/*") ?: []);
rmdir($subdatos);
putenv("IUDEX_DATOS=$datos");

// El servidor de verdad.
$clave = 'clave-de-prueba-de-32-caracteres';
function levantar(string $clave, int $puerto): mixed
{
    global $datos;
    $nada = ['file', PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null', 'w'];
    $p = proc_open([PHP_BINARY, '-S', "127.0.0.1:$puerto", '-t', dirname(__DIR__)], [1 => $nada, 2 => $nada], $t, null,
        ['IUDEX_CLAVE' => $clave, 'IUDEX_DATOS' => $datos] + getenv());
    for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $puerto); $i++) {
        usleep(100000);
    }
    return $p;
}
function pedir(int $puerto, string $metodo, string $ruta, string $cuerpo = '', string $clave = '', array $cabecerasExtra = []): array
{
    $cabeceras = ["Content-Type: application/json", "Authorization: Bearer $clave"];
    foreach ($cabecerasExtra as $k => $v) {
        $cabeceras[] = "$k: $v";
    }
    $r = file_get_contents("http://127.0.0.1:$puerto$ruta", false, stream_context_create(['http' => [
        'method' => $metodo, 'content' => $cuerpo, 'ignore_errors' => true,
        'header' => implode("\r\n", $cabeceras),
    ]]));
    preg_match('/ (\d{3})/', $http_response_header[0], $m);
    $mapaCab = [];
    foreach ($http_response_header as $linea) {
        if (str_contains($linea, ':')) {
            [$nombre, $valor] = explode(':', $linea, 2);
            $mapaCab[strtolower(trim($nombre))] = trim($valor);
        }
    }
    return [(int) $m[1], (string) $r, $mapaCab];
}
$a = random_int(20000, 40000);
$con = levantar($clave, $a);
$sin = levantar('', $a + 1);
$ruta = '/api/studio.php';
$gente = [
    ['puesto' => 1, 'nombre' => '<img src=x onerror=alert(1)>', 'usuario' => 'ana', 'valor' => 50, 'avatar' => 'javascript:alert(1)', 'puntos' => 9],
    ['puesto' => 2, 'nombre' => "Be\u{202E}to\n", 'valor' => 7, 'avatar' => 'https://img.ejemplo/a.png'],
    ['puesto' => 3, 'nombre' => 'Cero', 'valor' => 0],
    'basura',
];
$foto = json_encode([
    'version' => 1, 'en_vivo' => true, 'secreto' => 'x',
    'ranking' => ['likes' => ['hoy' => $gente, 'mes' => 'basura', 'total' => array_fill(0, 50, ['nombre' => 'a', 'valor' => 1])]],
    'regalos' => [['regalo' => 'Rosa', 'diamantes' => 1, 'cantidad' => 1, 'que' => 'Cae un creeper', 'imagen' => 'http://x/a.png'], ['regalo' => 'Sin acción']],
]);

revisar(pedir($a + 1, 'POST', $ruta, $foto, '')[0] === 503, 'sin IUDEX_CLAVE no acepta nada');
revisar(pedir($a, 'POST', $ruta, $foto, 'otra')[0] === 401, 'con otra clave, 401');
revisar(pedir($a, 'POST', $ruta, $foto)[0] === 401, 'sin clave, 401');
revisar(pedir($a, 'POST', $ruta, '{"version":2}', $clave)[0] === 400, 'lo que no es una foto, 400');
revisar(pedir($a, 'POST', $ruta, 'no es json', $clave)[0] === 400, 'lo que no es JSON, 400');
revisar(pedir($a, 'POST', $ruta, str_repeat('x', MAX_CUERPO + 1), $clave)[0] === 413, 'demasiado grande, 413');
revisar(pedir($a, 'DELETE', $ruta, '', $clave)[0] === 405, 'otro método, 405');
[$codigo, $r] = pedir($a, 'POST', $ruta, $foto, $clave);
$r = json_decode($r, true);
revisar($codigo === 200 && count($r['agenda']) === 7 && $r['agenda'][0]['tema'] === 'Minecraft', 'acepta la foto y devuelve la agenda');
[$codigo, $texto, $cabGet] = pedir($a, 'GET', $ruta);
$r = json_decode($texto, true);
$likes = $r['ranking']['likes'];
revisar($codigo === 200 && $r['en_vivo'] && $r['conectado'], 'el público ve el directo');
$etag1 = $cabGet['etag'] ?? '';
revisar($etag1 !== '' && str_starts_with($etag1, '"'), 'api/studio.php incluye ETag en GET');
revisar(($cabGet['cache-control'] ?? '') === 'no-cache', 'api/studio.php revalida siempre con Cache-Control: no-cache');
[$cod304, $cuerpo304] = pedir($a, 'GET', $ruta, '', '', ['If-None-Match' => $etag1]);
revisar($cod304 === 304 && $cuerpo304 === '', 'api/studio.php responde 304 sin cuerpo cuando el ETag coincide');
[$cod304W, $cuerpo304W] = pedir($a, 'GET', $ruta, '', '', ['If-None-Match' => "W/$etag1"]);
revisar($cod304W === 304 && $cuerpo304W === '', 'api/studio.php acepta ETag débil en If-None-Match');
revisar(count($likes['hoy']) === 2 && $likes['hoy'][1]['nombre'] === 'Be to', 'limpia nombres y descarta basura');
revisar($likes['hoy'][0]['avatar'] === null && $likes['hoy'][1]['avatar'] !== null, 'solo imágenes https');
revisar($likes['mes'] === [] && count($likes['total']) === MAX_PUESTOS, 'corta las listas');
revisar(count($r['regalos']) === 1 && $r['regalos'][0]['imagen'] === null, 'regalos sin explicación no salen');
revisar(!preg_match('/secreto|puntos|usuario|clave-de-prueba/', $texto), 'nada de más hacia afuera');

// Al cambiar el estado de Studio, el ETag cambia y el cliente recibe 200 con la foto nueva.
pedir($a, 'POST', $ruta, json_encode(['version' => 1, 'en_vivo' => false]), $clave);
[$codCambio, $textoCambio, $cabCambio] = pedir($a, 'GET', $ruta, '', '', ['If-None-Match' => $etag1]);
revisar(
    $codCambio === 200 && ($cabCambio['etag'] ?? '') !== $etag1 && json_decode($textoCambio, true)['en_vivo'] === false,
    'api/studio.php invalida el ETag cuando cambia el estado de Studio'
);

[$codigo, $html] = pedir($a, 'GET', '/');
revisar($codigo === 200 && substr_count($html, '<td>') === 14 && str_starts_with($html, '<!DOCTYPE'), 'la página trae la agenda');
$posAudio = strpos($html, '<script src="js/juego/audio.js?v=');
$posArte = strpos($html, '<script src="js/juego/arte.js?v=');
$posCliente = strpos($html, '<script src="js/juego/cliente.js?v=');
revisar(
    $posAudio !== false
    && $posArte !== false
    && $posCliente !== false
    && $posAudio < $posArte
    && $posArte < $posCliente
    && !str_contains($html, 'data-juego-scripts=')
    && preg_match('/<script src="js\/juego\/audio\.js\?v=\d+" defer><\/script>/', $html) === 1
    && preg_match('/<script src="js\/juego\/arte\.js\?v=\d+" defer><\/script>/', $html) === 1
    && preg_match('/<script src="js\/juego\/cliente\.js\?v=\d+" defer><\/script>/', $html) === 1,
    'la página carga los scripts de Valle Chispa con defer y en orden sin bloquear la interacción'
);
revisar(
    str_contains($html, '¿Qué tal?') && str_contains($html, 'código puro') && str_contains($html, 'servidor web en casa'),
    'la presentación conserva español con tildes'
);
revisar(
    str_contains($html, 'images/QR.jpeg')
    && str_contains($html, 'https://wa.me/59178194737')
    && str_contains($html, 'https://cerice360.com')
    && str_contains($html, 'https://www.tiktok.com/@reqiudex')
    && str_contains($html, 'https://discord.gg/xwCzNw7set')
    && str_contains($html, 'https://chat.whatsapp.com/CnbgpXwskoTD0s612dJrvs')
    && !str_contains($html, 'fonts.googleapis'),
    'conserva QR, enlaces oficiales y sin servicios externos'
);
revisar(
    substr_count($html, 'class="separador-seccion"') === 3
    && preg_match('/<nav class="nav-escritorio"[^>]*>(.*?)<\/nav>/s', $html, $mNavCab) === 1
    && preg_match('/<nav class="pie-enlaces"[^>]*>(.*?)<\/nav>/s', $html, $mNavPie) === 1
    && preg_replace('/\s+/', ' ', trim($mNavCab[1])) === preg_replace('/\s+/', ' ', trim($mNavPie[1]))
    && !str_contains($html, 'id="ic-copiar"')
    && !str_contains($html, 'id="ic-check"')
    && !str_contains($html, 'seccion-cabecera-con-estado')
    && !str_contains($html, 'recup-form'),
    'mantiene navegación y separadores unificados sin iconos ni clases muertas'
);
revisar(
    str_contains($html, 'class="cta-bono-vivo"')
    && preg_match('/id="cabinaAccionesLive"[^>]*>(.*?)<\/div>/s', $html, $mCabLive) === 1
    && !str_contains($mCabLive[1], 'href="#juego"')
    && str_contains($mCabLive[1], 'href="#comunidad"')
    && !preg_match('/\b(inteligencia artificial|ChatGPT|OpenAI|Claude|Gemini)\b/i', $html),
    'evita botón duplicado en la cabina de directo y mantiene la página sin menciones a IA'
);

foreach ([$con, $sin] as $p) {
    proc_terminate($p);
}
array_map('unlink', glob("$datos/*") ?: []);
rmdir($datos);
echo $fallas ? "\n$fallas fallas\n" : "\nTodo bien\n";
exit($fallas ? 1 : 0);
