<?php
/**
 * Lo que el dueño hace desde WhatsApp: cada botón y cada comando. Devuelve los mensajes de respuesta
 * («texto» y, si toca, «botones», «lista» o «imagen») que MetaBot le manda.
 */
declare(strict_types=1);

require_once __DIR__ . '/fanart-comun.php';
require_once __DIR__ . '/votos-comun.php';

function dice(string $texto, array $botones = [], array $extra = []): array
{
    return [['texto' => $texto] + ($botones ? ['botones' => $botones] : []) + $extra];
}

/** Un botón tocado: `apr:<cosa>:<opción>`. La cosa va en el botón, así que no hay forma de cruzarlas. */
function acciones_boton(string $id, ?int $ahora = null): array
{
    if (!preg_match('/^apr:(fa|vo|ju-add|ju-del|ju-play|ju-undo|ju-modo|ju-mios)(?:-([\w]{1,24}))?:([a-z]{1,12})$/D', $id, $m)) {
        return dice('Ese botón ya no sirve.');
    }
    [, $que, $de, $opcion] = $m + [3 => ''];
    if ($que === 'fa') {
        return accion_fanart($de, $opcion, $ahora);
    }
    if ($que === 'ju-modo') {
        votos_modo($opcion === 'mios' ? 'mios' : 'todos', $ahora);
        return $opcion === 'mios'
            ? dice('💸 Listo: ahora solo se pueden votar *tus juegos*.', [boton('ju-modo', 'todos', '🌍 Todos los juegos')])
            : dice('🌍 Listo: se puede votar *cualquier juego*.', [boton('ju-modo', 'mios', '💸 Solo mis juegos')]);
    }
    if ($que === 'ju-mios') {
        return acciones_comando('mis juegos', $ahora);
    }
    $nombre = match ($que) {
        'vo', 'ju-del' => votos_quitar($de, $ahora),
        'ju-add' => votos_mios_agregar($de, $ahora),
        'ju-play' => votos_elegir($de, $ahora),
        'ju-undo' => votos_restaurar($de, $ahora),
    };
    if ($nombre === null) {
        return dice('Ese juego ya no está en la lista.');
    }
    if ($que === 'vo' || $que === 'ju-del') {
        $v = votos_publico($ahora);
        $sigue = $v['abierta'] ? ($v['opciones'][0]['nombre'] ?? null) : ($v['proximo']['juego']['nombre'] ?? null);
        return dice("🚫 Quité «{$nombre}» de la votación." . ($sigue ? " Ahora va primero «{$sigue}»." : ' No queda otro juego con votos.'), [boton("ju-undo-$de", 'si', '↩️ Deshacer')]);
    }
    return dice(match ($que) {
        'ju-add' => "✅ «{$nombre}» está en *tus juegos*.",
        'ju-play' => "🎮 Listo: en el próximo directo se juega «{$nombre}».",
        'ju-undo' => "↩️ «{$nombre}» vuelve a poder votarse.",
    });
}

function accion_fanart(string $id, string $opcion, ?int $ahora = null): array
{
    $item = fanart_buscar($id);
    if ($item === null) {
        return dice('Ese fanart ya no existe.');
    }
    $de = "el fanart de «{$item['nombre']}»";
    $ref = "fa-$id";
    if ($opcion === 'si' && fanart_cambiar($id, ['pendiente'], 'publicado', $ahora)) {
        return dice("✅ Publicado $de. Ya está en tu web.", [boton($ref, 'sacar', '🗑️ Quitarlo')]);
    }
    if (($opcion === 'no' && fanart_cambiar($id, ['pendiente'], 'rechazado', $ahora)) || ($opcion === 'sacar' && fanart_cambiar($id, ['publicado'], 'rechazado', $ahora))) {
        return dice("❌ No se publica $de.", [boton($ref, 'deshacer', '↩️ Deshacer')]);
    }
    if ($opcion === 'deshacer' && ($otra = fanart_cambiar($id, ['rechazado'], 'pendiente', $ahora))) {
        $aviso = fanart_aviso($otra, $ahora)['acciones'];
        return dice("↩️ Lo recuperé. ¿Publico $de?", $aviso['botones'], ['imagen' => $aviso['imagen']]);
    }
    return match (fanart_buscar($id)['estado'] ?? '') {
        'publicado' => dice("Ya estaba publicado $de.", [boton($ref, 'sacar', '🗑️ Quitarlo')]),
        'rechazado' => dice("Ya habías rechazado $de.", [boton($ref, 'deshacer', '↩️ Deshacer')]),
        default => dice("Sigue pendiente $de.", [boton($ref, 'si', '✅ Publicar'), boton($ref, 'no', '❌ No publicar')]),
    };
}

/** Los fanarts por revisar, cada uno con su imagen y sus botones. */
function acciones_pendientes(?int $ahora = null): array
{
    $mensajes = [];
    foreach (array_slice(array_reverse(fanart_lista('pendiente', 1000)), 0, 5) as $item) {
        $a = fanart_aviso($item, $ahora)['acciones'];
        $mensajes[] = ['texto' => "*Fanart de «{$item['nombre']}»*\n¿Lo publico?", 'botones' => $a['botones'], 'imagen' => $a['imagen']];
    }
    return $mensajes;
}

/** Lista para tocar: así no hace falta escribir bien el nombre. */
function lista_de_juegos(string $texto, string $que, array $juegos): array
{
    return [['texto' => $texto, 'lista' => ['boton' => 'Elegir juego', 'opciones' => array_map(
        fn ($j) => ['id' => "apr:$que-{$j['id']}:si", 'titulo' => mb_substr($j['nombre'], 0, 24), 'detalle' => mb_substr($j['nombre'], 0, 72)],
        array_slice($juegos, 0, 10)
    )]]];
}

/** «juegos», «agregar X», «quitar X», «jugar X», «sin plata»… Devuelve null si no es un comando de juegos. */
function acciones_comando(string $texto, ?int $ahora = null): ?array
{
    $ahora ??= time();
    $t = normalizar($texto);
    if (in_array($t, ['sin plata', 'con plata'], true)) {
        return acciones_boton('apr:ju-modo:' . ($t === 'sin plata' ? 'mios' : 'todos'), $ahora);
    }
    $e = leer_estado('votos', VOTOS_BASE);
    if ($t === 'mis juegos') {
        $mios = array_values($e['mios']);
        natcasesort($mios);
        return dice($mios ? '*Tus juegos* (' . count($mios) . "):\n" . mb_substr(implode("\n", array_map(fn ($n) => "• $n", $mios)), 0, 3500) : 'Todavía no hay juegos en tu lista. Escribe «agregar» y el nombre.');
    }
    if (preg_match('/^(juegos?|votacion)$/', $t)) {
        $v = votos_publico($ahora);
        $puestos = [];
        foreach (array_slice($v['opciones'], 0, 5) as $i => $j) {
            $puestos[] = ($i + 1) . "º {$j['nombre']} ({$j['votos']})";
        }
        $cuerpo = "*Votación del juego* " . ($v['abierta'] ? '(abierta hasta el martes 21:00)' : '(cerrada)') . "\n"
            . ($puestos ? implode("\n", $puestos) : 'Todavía sin votos.')
            . ($v['proximo'] ? "\n\nPróximo directo: *{$v['proximo']['juego']['nombre']}*" : '')
            . "\n\nPuedes escribir: «agregar Minecraft», «quitar Roblox» o «jugar Valorant».\n" . enlace_panel([], $ahora);
        return dice($cuerpo, [
            boton('ju-mios', 'ver', '📋 Mis juegos'),
            boton('ju-modo', $v['modo'] === 'mios' ? 'todos' : 'mios', $v['modo'] === 'mios' ? '🌍 Todos los juegos' : '💸 Solo mis juegos'),
        ]);
    }
    if (!preg_match('/^(agregar|quitar|jugar)(?: (.*))?$/', $t, $m)) {
        return null;
    }
    [, $verbo] = $m;
    $busca = trim((string) preg_replace('/^\s*\S+\s*/u', '', trim($texto)));
    if (strlen(normalizar($busca)) < 2) {
        return dice("Escribe el juego después: «$verbo Minecraft».");
    }
    $conocidos = $e['mios'] + array_column(votos_ranking($e), 'nombre', 'id') + array_column($e['anterior']['lista'] ?? [], 'nombre', 'id');
    $juegos = $verbo === 'agregar' ? [] : catalogo_buscar($busca, 10, $conocidos, true);
    $juegos = $juegos ?: catalogo_buscar($busca, 10, $e['mios']);
    if (!$juegos) {
        return dice("No encontré «{$busca}». Prueba con otra parte del nombre.");
    }
    return match ($verbo) {
        'agregar' => lista_de_juegos("¿Cuál agrego a *tus juegos*?", 'ju-add', $juegos),
        'quitar' => lista_de_juegos("¿Cuál quito de la votación?", 'ju-del', $juegos),
        'jugar' => lista_de_juegos("¿Cuál se juega en el próximo directo?", 'ju-play', $juegos),
    };
}
