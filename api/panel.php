<?php
/**
 * Panel del dueño (solo con el enlace firmado que llega a su WhatsApp): revisar fanarts de uno en
 * uno, mandar en la votación y llevar la lista de juegos propios.
 */
declare(strict_types=1);

require __DIR__ . '/acciones-comun.php';

header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');
header('X-Robots-Tag: noindex, nofollow');

$h = fn (mixed $t): string => htmlspecialchars((string) $t, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$k = $_GET['k'] ?? '';
$valido = firma_panel_valida($k);

if ($valido && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $accion = (string) ($_POST['accion'] ?? '');
    $id = (string) ($_POST['id'] ?? '');
    $vuelve = [];
    $dicho = null;
    if (in_array($accion, ['si', 'no', 'sacar', 'deshacer'], true)) {
        $dicho = accion_fanart($id, $accion)[0]['texto'];
        $vuelve = ['fa' => $id];
    } elseif ($accion === 'quitar') {
        $n = votos_quitar($id);
        $dicho = $n === null ? null : "Quité «{$n}» de la votación.";
    } elseif ($accion === 'restaurar') {
        votos_restaurar($id);
    } elseif ($accion === 'jugar') {
        $n = votos_elegir($id);
        $dicho = $n === null ? null : "En el próximo directo se juega «{$n}».";
    } elseif ($accion === 'modo') {
        votos_modo($id);
    } elseif ($accion === 'agregar') {
        $n = votos_mios_agregar($id);
        $dicho = $n === null ? null : "«{$n}» está en tus juegos.";
    } elseif ($accion === 'borrar-mio') {
        votos_mios_quitar($id);
    } elseif ($accion === 'importar') {
        $n = votos_mios_importar(array_slice(preg_split('/\R/', (string) ($_POST['lista'] ?? '')) ?: [], 0, 500));
        $dicho = "Agregué $n juegos.";
    }
    header('Location: panel.php?' . http_build_query(['k' => $k] + $vuelve + ($dicho ? ['m' => $dicho] : [])), true, 303);
    exit;
}
if (!$valido) {
    http_response_code(403);
}

/** Un botón que actúa sobre una sola cosa. */
$boton = function (string $accion, string $id, string $texto, string $clase = '') use ($h, $k): string {
    return '<form method="post" action="panel.php?k=' . $h(urlencode((string) $k)) . '"><input type="hidden" name="id" value="' . $h($id) . '">'
        . '<button class="' . $clase . '" name="accion" value="' . $h($accion) . '">' . $h($texto) . '</button></form>';
};
$enlace = fn (array $extra = []): string => $h('panel.php?' . http_build_query(['k' => $k] + $extra));
$imagen = fn (array $i): string => $h('fanart.php?' . http_build_query(['img' => $i['id'], 'k' => $k]));
$hora = fn (int $t): string => (new DateTimeImmutable("@$t"))->setTimezone(new DateTimeZone('America/La_Paz'))->format('d/m H:i');

$uno = null;
$pendientes = $publicados = [];
if ($valido) {
    $uno = is_string($_GET['fa'] ?? null) ? fanart_buscar($_GET['fa']) : null;
    $pendientes = array_reverse(fanart_lista('pendiente', 1000));
    $publicados = fanart_lista('publicado', 30);
}
?>
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Panel de Iudex</title>
<style>
body{margin:0 auto;padding:16px;max-width:560px;background:#080c16;color:#f4f7fc;font:16px/1.45 system-ui,sans-serif}
h1{font-size:1.3rem}h2{font-size:1.1rem;margin:28px 0 8px}a{color:#32dfd0}
p{margin:8px 0;color:#adb9d4;overflow-wrap:anywhere}
.aviso{background:#173b34;color:#b8f5df;border-radius:10px;padding:10px 12px;font-weight:600}
.foto{display:block;width:100%;height:auto;max-height:70vh;object-fit:contain;border-radius:12px;background:#111829}
.dos{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}
form{margin:0}button,.btn{display:block;width:100%;min-height:48px;box-sizing:border-box;border:0;border-radius:10px;padding:10px 14px;font:700 1rem system-ui,sans-serif;text-align:center;text-decoration:none;cursor:pointer;background:#26314d;color:#f4f7fc}
.si{background:#34d399;color:#052e1c}.no{background:#fb7185;color:#3b0711}
.fila{display:flex;gap:8px;align-items:center;border-bottom:1px solid #222c46;padding:8px 0}.fila span{flex:1;min-width:0;overflow-wrap:anywhere}
.fila button{width:auto;min-height:40px;font-size:.85rem}
.tira{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.tira img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px}
input[type=search],textarea{width:100%;box-sizing:border-box;min-height:44px;border-radius:10px;border:1px solid #2a3450;background:#111829;color:inherit;font:inherit;padding:9px 12px;margin-bottom:8px}
</style>
</head>
<body>
<?php if (!$valido): ?>
<h1>Enlace vencido</h1>
<p>Usa el último aviso que te llegó por WhatsApp, o escribe «juegos» al bot para recibir uno nuevo.</p>
<?php else: ?>
<?php if (is_string($_GET['m'] ?? null)): ?><p class="aviso"><?= $h($_GET['m']) ?></p><?php endif; ?>
<?php if ($uno): ?>
<h1>Fanart de «<?= $h($uno['nombre']) ?>»</h1>
<img class="foto" src="<?= $imagen($uno) ?>" width="<?= (int) $uno['ancho'] ?>" height="<?= (int) $uno['alto'] ?>" alt="Fanart de <?= $h($uno['nombre']) ?>">
<p><?= $uno['via'] === 'discord' ? 'Desde Discord' : 'Desde la web' ?> · <?= $hora((int) $uno['fecha']) ?> · <strong><?= ['pendiente' => 'sin revisar', 'publicado' => 'publicado', 'rechazado' => 'no se publica'][$uno['estado']] ?></strong></p>
<?php if ($uno['estado'] === 'pendiente'): ?>
<div class="dos"><?= $boton('si', $uno['id'], '✅ Publicar', 'si') . $boton('no', $uno['id'], '❌ No publicar', 'no') ?></div>
<?php elseif ($uno['estado'] === 'publicado'): ?>
<?= $boton('sacar', $uno['id'], '🗑️ Quitar de la web', 'no') ?>
<?php else: ?>
<?= $boton('deshacer', $uno['id'], '↩️ Deshacer') ?>
<?php endif; ?>
<?php $otros = array_values(array_filter($pendientes, fn ($i) => $i['id'] !== $uno['id'])); ?>
<?php if ($otros): ?><p><a class="btn" href="<?= $enlace(['fa' => $otros[0]['id']]) ?>">Ver el siguiente (quedan <?= count($otros) ?>)</a></p><?php endif; ?>
<p><a href="<?= $enlace() ?>">← Volver al panel</a></p>
<?php else:
    $v = votos_publico();
    $e = leer_estado('votos', VOTOS_BASE);
    $buscar = is_string($_GET['buscar'] ?? null) ? mb_substr($_GET['buscar'], 0, 60) : '';
    $mios = $e['mios'];
    natcasesort($mios);
?>
<h1>Fanarts por revisar: <?= count($pendientes) ?></h1>
<?php if ($pendientes): ?><p><a class="btn si" href="<?= $enlace(['fa' => $pendientes[0]['id']]) ?>">Revisar</a></p><?php endif; ?>
<?php if ($publicados): ?>
<p>Publicados (toca uno para quitarlo):</p>
<div class="tira"><?php foreach ($publicados as $i): ?><a href="<?= $enlace(['fa' => $i['id']]) ?>"><img src="<?= $imagen($i) ?>" alt="Fanart de <?= $h($i['nombre']) ?>" loading="lazy"></a><?php endforeach; ?></div>
<?php endif; ?>

<h2>Votación <?= $v['abierta'] ? 'abierta' : 'cerrada' ?></h2>
<?php if ($v['proximo']): ?><p class="aviso">Próximo directo: <?= $h($v['proximo']['juego']['nombre']) ?></p><?php endif; ?>
<?php foreach ($v['opciones'] as $j): ?>
<div class="fila"><span><?= $h($j['nombre']) ?> · <?= (int) $j['votos'] ?></span><?= $boton('jugar', $j['id'], 'Se juega') . $boton('quitar', $j['id'], 'No puedo', 'no') ?></div>
<?php endforeach; ?>
<?php if (!$v['opciones']): ?><p>Sin votos todavía.</p><?php endif; ?>
<?php if ($e['retirados']): ?>
<p>Retirados:</p>
<?php foreach ($e['retirados'] as $id => $n): ?><div class="fila"><span><?= $h($n) ?></span><?= $boton('restaurar', (string) $id, 'Restaurar') ?></div><?php endforeach; ?>
<?php endif; ?>
<p>Se puede votar: <strong><?= $v['modo'] === 'mios' ? 'solo tus juegos' : 'cualquier juego' ?></strong></p>
<?= $v['modo'] === 'mios' ? $boton('modo', 'todos', '🌍 Permitir cualquier juego') : $boton('modo', 'mios', '💸 Solo mis juegos') ?>

<h2>Mis juegos (<?= count($mios) ?>)</h2>
<form method="get" action="panel.php">
<input type="hidden" name="k" value="<?= $h($k) ?>">
<input type="search" name="buscar" value="<?= $h($buscar) ?>" placeholder="Buscar un juego para agregar" aria-label="Buscar un juego para agregar">
<button>Buscar</button>
</form>
<?php foreach ($buscar === '' ? [] : catalogo_buscar($buscar, 8) as $j): ?>
<div class="fila"><span><?= $h($j['nombre']) ?></span><?= isset($mios[$j['id']]) ? '<em>ya está</em>' : $boton('agregar', $j['id'], 'Agregar', 'si') ?></div>
<?php endforeach; ?>
<?php foreach ($mios as $id => $n): ?><div class="fila"><span><?= $h($n) ?></span><?= $boton('borrar-mio', (string) $id, 'Quitar') ?></div><?php endforeach; ?>
<details><summary>Agregar muchos de una vez</summary>
<form method="post" action="panel.php?k=<?= $h(urlencode((string) $k)) ?>">
<textarea name="lista" rows="8" placeholder="Un juego por línea" aria-label="Un juego por línea"></textarea>
<button name="accion" value="importar">Agregar todos</button>
</form>
</details>
<?php endif; ?>
<?php endif; ?>
</body>
</html>
