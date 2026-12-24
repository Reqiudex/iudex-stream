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
putenv('DISCORD_WEBHOOK');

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
function pedir(int $puerto, string $metodo, string $ruta, string $cuerpo = '', string $clave = ''): array
{
    $r = file_get_contents("http://127.0.0.1:$puerto$ruta", false, stream_context_create(['http' => [
        'method' => $metodo, 'content' => $cuerpo, 'ignore_errors' => true,
        'header' => "Content-Type: application/json\r\nAuthorization: Bearer $clave",
    ]]));
    preg_match('/ (\d{3})/', $http_response_header[0], $m);
    return [(int) $m[1], (string) $r];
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
[$codigo, $texto] = pedir($a, 'GET', $ruta);
$r = json_decode($texto, true);
$likes = $r['ranking']['likes'];
revisar($codigo === 200 && $r['en_vivo'] && $r['conectado'], 'el público ve el directo');
revisar(count($likes['hoy']) === 2 && $likes['hoy'][1]['nombre'] === 'Be to', 'limpia nombres y descarta basura');
revisar($likes['hoy'][0]['avatar'] === null && $likes['hoy'][1]['avatar'] !== null, 'solo imágenes https');
revisar($likes['mes'] === [] && count($likes['total']) === MAX_PUESTOS, 'corta las listas');
revisar(count($r['regalos']) === 1 && $r['regalos'][0]['imagen'] === null, 'regalos sin explicación no salen');
revisar(!preg_match('/secreto|puntos|usuario|clave-de-prueba/', $texto), 'nada de más hacia afuera');
[$codigo, $html] = pedir($a, 'GET', '/');
revisar($codigo === 200 && substr_count($html, '<td>') === 14 && str_starts_with($html, '<!DOCTYPE'), 'la página trae la agenda');

foreach ([$con, $sin] as $p) {
    proc_terminate($p);
}
array_map('unlink', glob("$datos/*") ?: []);
rmdir($datos);
echo $fallas ? "\n$fallas fallas\n" : "\nTodo bien\n";
exit($fallas ? 1 : 0);
