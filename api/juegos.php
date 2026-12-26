<?php
/** Autocompletado: GET ?q=mine → los juegos que se pueden votar ahora. */
declare(strict_types=1);

require __DIR__ . '/votos-comun.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$q = is_string($_GET['q'] ?? null) ? mb_substr($_GET['q'], 0, 60) : '';
$e = leer_estado('votos', VOTOS_BASE);
$juegos = array_values(array_filter(
    catalogo_buscar($q, 10, $e['mios'], $e['modo'] === 'mios'),
    fn ($j) => !isset($e['retirados'][$j['id']])
));
echo json_encode(['juegos' => $juegos, 'listo' => $e['modo'] === 'mios' || is_file(catalogo_archivo())], JSON_UNESCAPED_UNICODE);
