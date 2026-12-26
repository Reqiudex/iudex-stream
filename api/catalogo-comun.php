<?php
/**
 * Catálogo de videojuegos para votar: se baja entero de Wikidata (libre y sin cuenta) una vez por
 * semana y el autocompletado busca en la copia local. Un juego = un código: no hay repetidos mal escritos.
 */
declare(strict_types=1);

require_once __DIR__ . '/dueno-comun.php';

const CATALOGO_CONSULTA = 'SELECT ?g ?gLabel ?s WHERE { ?g wdt:P31 wd:Q7889; wikibase:sitelinks ?s. FILTER(?s > 0) SERVICE wikibase:label { bd:serviceParam wikibase:language "es,mul,en". } }';
/** Una edición o un modo no es otro juego: «Fortnite: Battle Royale» se vota como «Fortnite». */
const CATALOGO_VARIANTES = '/^(battle royale|salvar el mundo|save the world|creative|creativo|max|deluxe|remastered|((bedrock|pocket|java|legacy console|definitive|game of the year) )?edition)$/';
const SIN_TILDE = ["'" => '', '’' => '', 'á' => 'a', 'à' => 'a', 'ä' => 'a', 'â' => 'a', 'ã' => 'a', 'å' => 'a', 'ā' => 'a', 'é' => 'e', 'è' => 'e', 'ë' => 'e', 'ê' => 'e', 'ē' => 'e',
    'í' => 'i', 'ì' => 'i', 'ï' => 'i', 'î' => 'i', 'ī' => 'i', 'ó' => 'o', 'ò' => 'o', 'ö' => 'o', 'ô' => 'o', 'õ' => 'o', 'ō' => 'o', 'ø' => 'o', 'ú' => 'u', 'ù' => 'u', 'ü' => 'u', 'û' => 'u', 'ū' => 'u',
    'ñ' => 'n', 'ç' => 'c', 'ß' => 'ss', 'æ' => 'ae', 'œ' => 'oe', 'ý' => 'y', 'š' => 's', 'ž' => 'z', 'ł' => 'l'];
const ROMANOS = ['2' => 'ii', '3' => 'iii', '4' => 'iv', '5' => 'v', '6' => 'vi', '7' => 'vii', '8' => 'viii', '9' => 'ix'];

function catalogo_archivo(): string
{
    return carpeta_datos() . '/catalogo.tsv';
}

function normalizar(string $t): string
{
    $t = strtr(mb_strtolower($t, 'UTF-8'), SIN_TILDE);
    return trim((string) preg_replace('/[^a-z0-9]+/', ' ', $t));
}

function siglas(string $norm): string
{
    $s = '';
    foreach (explode(' ', $norm) as $p) {
        if ($p !== '' && !ctype_digit($p)) {
            $s .= $p[0];
        }
    }
    return $s;
}

/** De la respuesta TSV de Wikidata a [normalizado => [código, nombre, popularidad]], uno por juego. */
function catalogo_leer_tsv(iterable $lineas): array
{
    $juegos = [];
    foreach ($lineas as $linea) {
        if (!preg_match('~/(Q\d+)>\t"(.*)"(?:@[\w-]+)?\t"?(\d+)~', $linea, $m)) {
            continue;
        }
        $nombre = texto_limpio(stripcslashes($m[2]), 80);
        $n = normalizar($nombre);
        if ($n === '' || preg_match('/^q\d+$/', $n) || preg_match('/hentai|erotic|porn|eroge/', $n)) {
            continue;
        }
        if (!isset($juegos[$n]) || $juegos[$n][2] < (int) $m[3]) {
            $juegos[$n] = [$m[1], $nombre, (int) $m[3]];
        }
    }
    foreach (array_keys($juegos) as $n) {
        $partes = explode(' ', (string) $n);
        for ($i = count($partes) - 1; $i > 0; $i--) {
            if (isset($juegos[implode(' ', array_slice($partes, 0, $i))]) && preg_match(CATALOGO_VARIANTES, implode(' ', array_slice($partes, $i)))) {
                unset($juegos[$n]);
                break;
            }
        }
    }
    return $juegos;
}

/** Baja el catálogo. Si la respuesta llega mal o cortada, se queda la copia anterior y devuelve 0. */
function catalogo_descargar(?callable $traer = null): int
{
    $tsv = $traer ? $traer() : @file_get_contents('https://query.wikidata.org/sparql?query=' . rawurlencode(CATALOGO_CONSULTA), false, stream_context_create(['http' => [
        'header' => "Accept: text/tab-separated-values\r\nUser-Agent: game-vote-autocomplete/1.0", 'timeout' => 90,
    ]]));
    if (!is_string($tsv)) {
        return 0;
    }
    $juegos = catalogo_leer_tsv(explode("\n", $tsv));
    if (!$juegos || (!$traer && count($juegos) < 10000)) {
        return 0;
    }
    uasort($juegos, fn ($a, $b) => $b[2] <=> $a[2]);
    $salida = '';
    foreach ($juegos as $n => [$id, $nombre]) {
        $salida .= "$id\t$nombre\t$n\t" . siglas((string) $n) . "\n";
    }
    asegurar_carpeta(carpeta_datos());
    $tmp = catalogo_archivo() . '.tmp';
    return file_put_contents($tmp, $salida) !== false && rename($tmp, catalogo_archivo()) ? count($juegos) : 0;
}

/** 0 = no coincide. Sirve el comienzo, las palabras o las siglas («gta 5», «lol», «fnaf»). */
function puntaje_busqueda(string $q, string $norm, string $siglas): int
{
    if ($norm === $q) {
        return 6;
    }
    if (str_starts_with($norm, $q)) {
        return 5;
    }
    $partes = explode(' ', $q);
    $primera = $partes[0];
    if (strlen($primera) >= 3 && strlen($primera) <= 5 && str_starts_with($siglas, $primera)) {
        $resto = array_slice($partes, 1);
        $palabras = " $norm ";
        if (!array_filter($resto, fn ($p) => !str_contains($palabras, " $p ") && !str_contains($palabras, ' ' . (ROMANOS[$p] ?? $p) . ' '))) {
            return $resto ? 4 : 3;
        }
    }
    if (str_contains(" $norm", " $q")) {
        return 2;
    }
    foreach ($partes as $p) {
        if (!str_contains(" $norm", " $p")) {
            return 0;
        }
    }
    return 1;
}

/**
 * Busca juegos. `$mios` son los juegos propios (código => nombre), que pueden no estar en el catálogo;
 * con `$soloMios` no se busca en otra parte.
 */
function catalogo_buscar(string $q, int $max = 8, array $mios = [], bool $soloMios = false): array
{
    $q = normalizar($q);
    if (strlen($q) < 2) {
        return [];
    }
    $hallados = [];
    $vistos = [];
    foreach ($mios as $id => $nombre) {
        $n = normalizar($nombre);
        if ($p = puntaje_busqueda($q, $n, siglas($n))) {
            $hallados[] = [$p, ['id' => (string) $id, 'nombre' => $nombre]];
            $vistos[$n] = true;
        }
    }
    $f = $soloMios ? false : @fopen(catalogo_archivo(), 'r');
    if ($f !== false) {
        while (($linea = fgets($f)) !== false) {
            [$id, $nombre, $n, $s] = explode("\t", rtrim($linea, "\n")) + ['', '', '', ''];
            if (!isset($vistos[$n]) && ($p = puntaje_busqueda($q, $n, $s))) {
                $hallados[] = [$p, ['id' => $id, 'nombre' => $nombre]];
            }
        }
        fclose($f);
    }
    // El catálogo ya viene por popularidad: a igual puntaje se respeta ese orden.
    usort($hallados, fn ($a, $b) => $b[0] <=> $a[0]);
    return array_column(array_slice($hallados, 0, $max), 1);
}

function catalogo_nombre(string $id): ?string
{
    if (!preg_match('/^Q\d{1,12}$/D', $id) || ($f = @fopen(catalogo_archivo(), 'r')) === false) {
        return null;
    }
    $nombre = null;
    while (($linea = fgets($f)) !== false) {
        if (str_starts_with($linea, "$id\t")) {
            $nombre = explode("\t", $linea)[1];
            break;
        }
    }
    fclose($f);
    return $nombre;
}
