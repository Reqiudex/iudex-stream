<?php
/** Pruebas de fanarts, catálogo, votación y botones: `php pruebas/fanart.php` (necesita gd). */
declare(strict_types=1);

$datos = sys_get_temp_dir() . '/iudex-prueba-' . bin2hex(random_bytes(4));
mkdir($datos);
putenv("IUDEX_DATOS=$datos");
putenv('AVISOS_SECRETO=');
require __DIR__ . '/../api/acciones-comun.php';

$fallas = 0;
function revisar(bool $bien, string $que): void
{
    global $fallas;
    echo ($bien ? 'ok   ' : 'FALLA') . " $que\n";
    $fallas += $bien ? 0 : 1;
}
function falla_con(string $clase, callable $fn): bool
{
    try {
        $fn();
    } catch (Throwable $e) {
        return $e instanceof $clase;
    }
    return false;
}
$avisos = [];
$enviar = function (array $c) use (&$avisos): bool {
    $avisos[] = $c;
    return true;
};

// --- Fanarts -------------------------------------------------------------
$png = "$datos/prueba.png";
$im = imagecreatetruecolor(2400, 1200);
imagefill($im, 0, 0, imagecolorallocate($im, 200, 40, 90));
imagepng($im, $png);
file_put_contents("$datos/no.png", '<?php echo 1;');

$t = strtotime('2026-12-28T16:00:00Z'); // lunes 12:00 en Bolivia
$a = fanart_agregar($png, "Ana\u{202E}", 'web', 'ip:1', $t);
$b = fanart_agregar($png, 'Beto', 'discord', 'discord:5', $t + 1);
revisar($a['nombre'] === 'Ana' && $a['ancho'] === FANART_LADO && $a['alto'] === 800, 'guarda reducida y con el nombre limpio');
revisar(count(fanart_lista('pendiente')) === 2 && fanart_lista('publicado') === [], 'entran como pendientes');
revisar(falla_con(InvalidArgumentException::class, fn () => fanart_agregar("$datos/no.png", 'x', 'web', 'ip:2', $t)), 'rechaza lo que no es imagen');
revisar(strlen(fanart_previa($a)) > 500 && getimagesizefromstring(fanart_previa($a))[0] === 1024, 'copia liviana para WhatsApp');

revisar(fanart_avisar($a, $t, $enviar) && fanart_avisar($b, $t + 1, $enviar), 'un aviso por cada fanart');
$botones = fn (int $i) => array_column($avisos[$i]['acciones']['botones'], 'id');
revisar($botones(0) === ["apr:fa-{$a['id']}:si", "apr:fa-{$a['id']}:no"] && $botones(1)[0] === "apr:fa-{$b['id']}:si", 'cada botón va atado a su fanart');
parse_str((string) parse_url($avisos[0]['enlace_panel'], PHP_URL_QUERY), $q);
revisar($q['fa'] === $a['id'] && firma_panel_valida($q['k'], $t + 60) && !firma_panel_valida($q['k'], $t + PANEL_VIGENCIA_S + 1), 'el enlace abre solo ese fanart y vence');

// Dos llegan a la vez y el dueño toca el primer mensaje: se publica el primero, no el segundo.
$r = acciones_boton("apr:fa-{$a['id']}:si", $t + 5);
revisar(str_contains($r[0]['texto'], '«Ana»') && fanart_buscar($a['id'])['estado'] === 'publicado' && fanart_buscar($b['id'])['estado'] === 'pendiente', 'el botón publica exactamente el suyo y lo dice');
$r = acciones_boton("apr:fa-{$a['id']}:no", $t + 6);
revisar(fanart_buscar($a['id'])['estado'] === 'publicado' && str_contains($r[0]['texto'], 'Ya estaba'), 'un botón viejo no pisa lo ya decidido');
acciones_boton("apr:fa-{$a['id']}:sacar", $t + 7);
$r = acciones_boton("apr:fa-{$a['id']}:deshacer", $t + 8);
revisar(fanart_buscar($a['id'])['estado'] === 'pendiente' && count($r[0]['botones']) === 2 && isset($r[0]['imagen']), 'quitar y deshacer con vuelta a preguntar');
acciones_boton("apr:fa-{$b['id']}:no", $t + 9);
revisar(count(acciones_pendientes($t + 10)) === 1, '«pendientes» trae solo lo que falta');
revisar(fanart_buscar($b['id'])['estado'] === 'rechazado' && is_file(fanart_ruta($b)), 'lo rechazado queda un rato en la papelera');
con_estado('fanart', FANART_BASE, function (array &$e) use ($t) { fanart_limpiar($e, $t + FANART_PAPELERA_S + 100); });
revisar(fanart_buscar($b['id']) === null && !is_file(fanart_ruta($b)), 'y después se borra');
revisar(acciones_boton('apr:fa-000000000000000000000000:si')[0]['texto'] === 'Ese fanart ya no existe.', 'un fanart inexistente no hace nada');

$n = count($avisos);
for ($i = 0; $i < 6; $i++) {
    fanart_avisar($a, $t + 100 + $i, $enviar);
}
revisar(count($avisos) === $n + 4 && str_contains(end($avisos)['resumen'], 'pendientes') && !isset(end($avisos)['acciones']), 'en una avalancha pasa a un resumen y no insiste');
for ($i = 0; $i < 3; $i++) {
    fanart_agregar($png, 'x', 'web', 'ip:7', $t);
}
revisar(falla_con(OverflowException::class, fn () => fanart_agregar($png, 'x', 'web', 'ip:7', $t + 60)), 'límite por persona en una hora');

// --- Catálogo ------------------------------------------------------------
$fila = fn (string $id, string $nombre, int $pop) => "<http://www.wikidata.org/entity/$id>\t\"$nombre\"@mul\t$pop";
$tsv = implode("\n", ['?g	?gLabel	?s', $fila('Q1', 'Minecraft', 150), $fila('Q2', 'Minecraft Bedrock Edition', 20), $fila('Q3', 'Minecraft Dungeons', 30),
    $fila('Q4', 'Fortnite', 70), $fila('Q5', 'Fortnite: Battle Royale', 40), $fila('Q6', 'Grand Theft Auto V', 97), $fila('Q7', 'League of Legends', 69),
    $fila('Q8', 'MINECRAFT', 1), $fila('Q9', 'Q9', 3), $fila('Q10', 'Pokémon Unite', 12), $fila('Q11', "Five Nights at Freddy's", 41)]);
revisar(catalogo_descargar(fn () => $tsv) === 7, 'sin repetidos por ediciones, modos ni mayúsculas');
$nombres = fn (string $q) => array_column(catalogo_buscar($q), 'nombre');
revisar($nombres('mine') === ['Minecraft', 'Minecraft Dungeons'], 'autocompleta por el comienzo, primero lo más conocido');
revisar($nombres('gta') === ['Grand Theft Auto V'] && $nombres('gta 5') === ['Grand Theft Auto V'] && $nombres('lol') === ['League of Legends'] && $nombres('fnaf') === ["Five Nights at Freddy's"], 'entiende siglas');
revisar($nombres('pokemon') === ['Pokémon Unite'] && $nombres('legends lea') === ['League of Legends'] && $nombres('zzz') === [], 'sin tildes y en cualquier orden');
revisar(catalogo_descargar(fn () => false) === 0 && catalogo_nombre('Q1') === 'Minecraft', 'si la descarga falla se conserva la copia');

// --- Votación ------------------------------------------------------------
$lunes = $t;
$martesNoche = strtotime('2026-12-30T01:30:00Z'); // martes 21:30 en Bolivia
$miercoles = strtotime('2026-12-30T14:00:00Z');   // miércoles 10:00
$cal = votacion_calendario($lunes);
revisar($cal['abierta'] && $cal['ronda'] === strtotime('2026-12-30T01:00:00Z') && $cal['stream'] === strtotime('2026-12-31T01:00:00Z'), 'cierra el martes 21:00, 24 h antes del directo');
revisar(!votacion_calendario($martesNoche)['abierta'] && votacion_calendario($miercoles)['abierta'] && votacion_calendario($miercoles)['ronda'] === strtotime('2027-01-06T01:00:00Z'), 'reabre el miércoles');

votar('Q1', 'web:aaa', '1.1.1.1', $lunes);
votar('Q4', 'web:bbb', '1.1.1.1', $lunes + 1);
votar('Q4', 'discord:9', null, $lunes + 2);
votar('Q1', 'web:aaa', '1.1.1.1', $lunes + 3);
votar('Q6', 'web:aaa', '1.1.1.1', $lunes + 4);
$v = votos_publico($lunes + 5, 'web:aaa');
revisar($v['opciones'][0] === ['id' => 'Q4', 'nombre' => 'Fortnite', 'votos' => 2] && $v['total'] === 3 && $v['tu_voto'] === 'Q6' && count($v['opciones']) === 2, 'web y Discord suman; cambiar el voto no lo duplica');
revisar(falla_con(DomainException::class, fn () => votar('Q999', 'web:ccc', null, $lunes)), 'solo se vota lo que está en la lista');
for ($i = 0; $i < 3; $i++) {
    votar('Q6', "web:red$i", '1.1.1.1', $lunes + 6);
}
revisar(falla_con(DomainException::class, fn () => votar('Q6', 'web:otro', '1.1.1.1', $lunes + 7)), 'tope de votantes por conexión');

$avisos = [];
revisar(votos_avisar($lunes, $enviar) === 'diario' && votos_avisar($lunes + 600, $enviar) === null, 'un solo aviso al día');
revisar(str_contains($avisos[0]['resumen'], 'Va ganando «Grand Theft Auto V»') && array_column($avisos[0]['acciones']['botones'], 'id')[0] === 'apr:vo-Q6:quitar', 'dice quién va ganando y el botón lleva ese juego');
$r = acciones_boton('apr:vo-Q6:quitar', $lunes + 700);
revisar(str_contains($r[0]['texto'], 'Grand Theft Auto V') && str_contains($r[0]['texto'], 'Fortnite') && votos_publico($lunes + 701)['retirados'] === ['Grand Theft Auto V'], 'quitarlo deja primero al siguiente');
revisar(falla_con(DomainException::class, fn () => votar('Q6', 'web:zzz', null, $lunes + 702)), 'lo retirado no se puede volver a votar');
acciones_boton('apr:ju-undo-Q6:si', $lunes + 703);
revisar(votos_publico($lunes + 704)['retirados'] === [], 'y se puede deshacer');
votar('Q6', 'discord:10', null, $lunes + 705);

revisar(votos_avisar($martesNoche, $enviar) === 'cierre' && votos_avisar($martesNoche + 300, $enviar) === null, 'al cerrar avisa una vez qué se juega');
revisar(falla_con(DomainException::class, fn () => votar('Q1', 'web:aaa', null, $martesNoche)), 'cerrada no recibe votos');
$v = votos_publico($miercoles);
revisar($v['abierta'] && $v['opciones'] === [] && $v['proximo']['juego']['nombre'] === 'Fortnite', 'el miércoles se anuncia el ganador y la nueva votación está vacía');
acciones_boton('apr:vo-Q4:quitar', $miercoles + 1);
revisar(votos_publico($miercoles + 2)['proximo']['juego']['nombre'] === 'Grand Theft Auto V', 'si no puede conseguir el ganador, pasa el siguiente');

// Juegos propios, modo «sin plata» y comandos de WhatsApp.
revisar(votos_mios_importar(['Minecraft', 'Mi Juego Raro', '', 'minecraft'], $miercoles) === 2, 'importa la lista propia sin duplicar');
acciones_comando('sin plata', $miercoles);
votar('Q1', 'web:aaa', null, $miercoles);
revisar(falla_con(DomainException::class, fn () => votar('Q4', 'web:bbb', null, $miercoles)), 'sin plata solo se votan los juegos propios');
revisar(array_column(catalogo_buscar('raro', 5, leer_estado('votos', VOTOS_BASE)['mios'], true), 'nombre') === ['Mi Juego Raro'], 'los propios que no están en el catálogo también se encuentran');
acciones_comando('con plata', $miercoles);
$r = acciones_comando('agregar minecraft dun', $miercoles);
revisar($r[0]['lista']['opciones'][0]['id'] === 'apr:ju-add-Q3:si', '«agregar» ofrece una lista para tocar');
acciones_boton('apr:ju-add-Q3:si', $miercoles);
revisar(isset(leer_estado('votos', VOTOS_BASE)['mios']['Q3']), 'y al tocar queda en sus juegos');
acciones_boton('apr:ju-play-Q3:si', $miercoles + 86400);
revisar(votos_publico($miercoles + 86401)['proximo']['juego']['nombre'] === 'Minecraft Dungeons', 'puede elegir él el juego del directo');
revisar(str_contains(acciones_comando('juegos', $miercoles)[0]['texto'], 'Minecraft (1)') && acciones_comando('hola', $miercoles) === null, '«juegos» resume; lo demás no es cosa suya');

$borrar = function (string $d) use (&$borrar) {
    foreach (glob("$d/*") ?: [] as $f) {
        is_dir($f) ? $borrar($f) : unlink($f);
    }
    rmdir($d);
};
$borrar($datos);
echo $fallas ? "\n$fallas pruebas fallaron\n" : "\nTodo bien\n";
exit($fallas ? 1 : 0);
