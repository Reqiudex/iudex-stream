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

// Resistencia ante datos corruptos, desfase de reloj y subcarpeta nueva en Studio / avisos.
file_put_contents("$datos/aviso.json", '{corrupto');
revisar(avisar_directo(true, $fin + 172800, $enviar) && count($enviados) === 4, 'aviso.json corrupto no rompe los avisos a Discord');
file_put_contents("$datos/aviso.json", json_encode(['visto' => 0, 'intento' => $fin + 260000]));
revisar(avisar_directo(true, $fin + 259200, $enviar) && count($enviados) === 5, 'un retroceso de reloj no bloquea los reintentos de aviso a Discord');
file_put_contents("$datos/aviso.json", json_encode(['visto' => $fin + 400000, 'intento' => 0]));
revisar(avisar_directo(true, $fin + 345600, $enviar) && count($enviados) === 6, 'un visto muy en el futuro no silencia el aviso a Discord');
file_put_contents("$datos/aviso.json", json_encode(['visto' => $fin + 345630, 'intento' => $fin + 345600]));
revisar(!avisar_directo(true, $fin + 345600, $enviar) && count($enviados) === 6, 'un pequeño desfase de reloj no duplica el aviso en pleno directo');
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
file_put_contents("$datos/studio.json", '{"recibido":5000,"en_vivo":true,"ranking":null,"regalos":[]}');
$futuro = estado_publico(1000);
revisar(!$futuro['conectado'] && !$futuro['en_vivo'], 'estado_publico no deja EN VIVO pegado con recibido muy en el futuro');
$desfase = estado_publico(4970);
revisar($desfase['conectado'] && $desfase['en_vivo'], 'estado_publico tolera un desfase menor de reloj de hasta 60 s');
file_put_contents("$datos/studio.json", '{"recibido":1e30,"en_vivo":true,"ranking":null,"regalos":[]}');
$desborde = estado_publico(1000);
revisar(!$desborde['conectado'] && !$desborde['en_vivo'], 'estado_publico ignora recibido flotante fuera de rango');

$subdatos = "$datos/subcarpeta/anidada";
putenv("IUDEX_DATOS=$subdatos");
revisar(asegurar_carpeta($subdatos) && asegurar_carpeta($subdatos), 'asegurar_carpeta crea carpetas anidadas y tolera las existentes');
rmdir($subdatos);
rmdir("$datos/subcarpeta");
revisar(guardar_foto(limpiar_foto(['version' => 1, 'en_vivo' => true]), 2000), 'guardar_foto crea la carpeta si falta');
revisar(glob("$subdatos/*.tmp") === [], 'guardar_foto no deja temporales huérfanos');
array_map('unlink', glob("$subdatos/*") ?: []);
rmdir($subdatos);
putenv('DISCORD_WEBHOOK=https://discord.com/api/webhooks/123/abc-DEF_9');
revisar(avisar_directo(true, $fin + 432000, $enviar) && is_file("$subdatos/aviso.json"), 'avisar_directo crea la carpeta si falta y sincroniza aviso.json');
putenv('DISCORD_WEBHOOK');
array_map('unlink', glob("$subdatos/*") ?: []);
rmdir($subdatos);
rmdir("$datos/subcarpeta");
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
    preg_match('/<div class="contacto-rejilla">(.*?)<\/div>\s*<\/section>/s', $html, $mContacto) === 1
    && str_contains($mContacto[1], '<h3>Colaboraciones</h3>')
    && str_contains($mContacto[1], '<h3>Contacto</h3>')
    && substr_count($mContacto[1], 'class="btn-contacto"') === 4
    && substr_count($mContacto[1], 'https://wa.me/59178194737') === 4
    && substr_count($mContacto[1], 'contacto-icono-turquesa') === 2,
    'renderiza ambos grupos de contacto con sus 4 enlaces y estilos diferenciados'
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
    && str_contains($mCabLive[1], 'href="#comunidad"'),
    'evita botón duplicado en la cabina de directo'
);
revisar(
    str_contains($html, '¿Qué tal? Soy Iudex, con i latina, por si no sabían, esta es mi web y mi espacio seguro; aquí pueden ver mis otras redes y cuánto falta para el próximo directo. Mmm, pues, aparte de streamer porque me dio la gana, soy estudiante de ingeniería y hago mis propios programas, por ejemplo esta página hecha con código puro y mi propio servidor web en casa.'),
    'conserva intactas las palabras de la presentación'
);
revisar(
    str_contains($html, '<main id="contenido" tabindex="-1"')
    && str_contains($html, 'id="anunciadorSr" role="status" aria-live="polite" aria-atomic="true"')
    && str_contains($html, '<caption class="sr-only">Agenda semanal de directos de Iudex')
    && str_contains($html, 'aria-current="true"')
    && str_contains($html, 'id="juegoTutorial" role="dialog" aria-modal="true" aria-labelledby="tituloTutorial"')
    && str_contains($html, 'id="tab-btn-mejoras" data-tab="mejoras" aria-controls="tab-mejoras" aria-selected="true" tabindex="0"')
    && str_contains($html, 'id="tab-cuenta" role="tabpanel" aria-labelledby="tab-btn-cuenta"')
    && substr_count($html, 'role="progressbar"') === 3
    && preg_match('/id="tab-cuenta"[^>]*>(.*?)<\/section>/s', $html, $mCuenta) === 1
    && !str_contains($mCuenta[1], '<h4')
    && str_contains($mCuenta[1], '<h3>Cambiar apodo</h3>')
    && str_contains($html, 'aria-describedby="notaDonacionQr"')
    && !str_contains($html, '>America/La_Paz<'),
    'cumple accesibilidad semántica, teclado, lectores de pantalla y textos claros en el HTML'
);
revisar(
    str_contains($html, 'class="hero-portada" aria-hidden="true"')
    && str_contains($html, 'class="hero-portada-svg"')
    && str_contains($html, 'id="gradPortadaLinea"')
    && str_contains($html, 'id="gradPortadaPico"')
    && !str_contains($html, 'hero-adorno')
    && substr_count($html, 'data-dia="') === 7,
    'incluye la portada ilustrada del canal y los 7 días etiquetados sin clases obsoletas'
);
$posSeccionJuego = strpos($html, '<section id="juego"');
$posAnclaGames = strpos($html, 'id="games"');
revisar(
    $posSeccionJuego !== false
    && $posAnclaGames !== false
    && $posAnclaGames > $posSeccionJuego
    && str_contains($html, 'id="resumenAspectos" hidden')
    && str_contains($html, 'id="resumenRacha" hidden')
    && str_contains($html, 'id="rachaCalendario" role="region" aria-label="Recompensas de racha de 7 días" hidden')
    && str_contains($html, 'id="cofreDiarioCaja" hidden')
    && str_contains($html, 'id="resumenLogros" hidden')
    && str_contains($html, 'id="miPuestoNota" hidden')
    && substr_count($html, 'class="vacio-juego"') === 5,
    'muestra estados vacíos claros antes de entrar a Valle Chispa y ubica el ancla #games sin doble hueco'
);

preg_match_all('/<a\b[^>]*target="_blank"[^>]*>.*?<\/a>/s', $html, $enlacesExternos);
$externosSinAviso = array_filter($enlacesExternos[0], fn ($a) => !str_contains($a, 'abre en nueva pestaña'));
revisar(
    count($enlacesExternos[0]) >= 15
    && $externosSinAviso === []
    && str_contains($html, '<span class="insignia-hoy"><span class="sr-only">, </span>Hoy</span>')
    && str_contains($html, '<span class="tema-hora"><span class="sr-only">, a las </span>')
    && str_contains($html, '<span class="sr-only">21:00, hora de Bolivia</span>')
    && str_contains($html, 'id="hudPistaInicio" role="status" aria-live="polite"')
    && str_contains($html, 'id="cdImpulso" aria-hidden="true"')
    && str_contains($html, 'id="cdNova" aria-hidden="true"')
    && str_contains($html, 'id="ayudaCodigoPanel"')
    && str_contains($html, 'aria-describedby="ayudaCodigoPanel"')
    && str_contains($html, 'Pasar progreso desde otro dispositivo')
    && str_contains($html, '¿Ya jugabas en otro dispositivo? Usa tu código')
    && str_contains($html, 'vence al jefe gigante en equipo')
    && !str_contains($html, 'otro equipo'),
    'anuncia enlaces externos, separa lecturas de tabla/hora y aclara textos de Valle Chispa'
);

preg_match_all('/\bid="([^"]+)"/', $html, $idsHtml);
revisar(
    str_contains($html, 'id="gradPortadaSol"')
    && str_contains($html, '<span class="reloj-titulo">')
    && str_contains($html, '<span class="reloj-gmt">GMT-4</span>')
    && count($idsHtml[1]) === count(array_unique($idsHtml[1])),
    'refina portada, cabecera de reloj GMT-4 e IDs únicos'
);
revisar(
    preg_match('/class="juego-tabs"[^>]*>(.*?)<\/div>/s', $html, $mJuegoTabs) === 1
    && str_contains($mJuegoTabs[1], 'href="#ic-chispa"')
    && str_contains($mJuegoTabs[1], 'href="#ic-paleta"')
    && str_contains($mJuegoTabs[1], 'href="#ic-calendario"')
    && str_contains($mJuegoTabs[1], 'href="#ic-trofeo"')
    && str_contains($mJuegoTabs[1], 'href="#ic-medalla"')
    && str_contains($mJuegoTabs[1], 'href="#ic-llave"')
    && substr_count($mJuegoTabs[1], 'role="tab"') === 6
    && str_contains($html, 'id="juegoSalaResumen" hidden')
    && str_contains($html, 'cura y reanima aliados caídos')
    && preg_match('/id="inputCodigoInicial"[^>]*maxlength="32"/s', $html) === 1
    && preg_match('/id="inputCodigoPanel"[^>]*maxlength="32"/s', $html) === 1,
    'añade iconos del sprite local, resumen de sala y códigos de recuperación sin recorte'
);

foreach ([$con, $sin] as $p) {
    proc_terminate($p);
}
array_map('unlink', glob("$datos/*") ?: []);
rmdir($datos);
echo $fallas ? "\n$fallas fallas\n" : "\nTodo bien\n";
exit($fallas ? 1 : 0);
