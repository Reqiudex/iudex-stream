<?php
/**
 * Votación del juego del miércoles (web y Discord suman en la misma). Cierra el martes 21:00 —24 h
 * antes del directo— y reabre el miércoles. El dueño puede retirar juegos, limitar a los suyos o elegir.
 */
declare(strict_types=1);

require_once __DIR__ . '/catalogo-comun.php';

const VOTOS_BASE = ['ronda' => 0, 'opciones' => [], 'votos' => [], 'ips' => [], 'retirados' => [], 'modo' => 'todos',
    'mios' => [], 'elegido' => null, 'anterior' => null, 'aviso_dia' => '', 'cierre_avisado' => 0];
const VOTOS_POR_IP = 5;
const VOTOS_HORA_AVISO = 10;
/** Tras el directo, el juego de esa semana se sigue anunciando este rato. */
const DIRECTO_DURA_S = 10800;

/** `ronda` es la hora de cierre de la votación vigente; el directo es 24 h después. */
function votacion_calendario(int $ahora): array
{
    $cierre = (new DateTimeImmutable("@$ahora"))->setTimezone(new DateTimeZone('America/La_Paz'))->modify('tuesday this week')->setTime(21, 0);
    if ($cierre->getTimestamp() <= $ahora) {
        $cierre = $cierre->modify('+7 days');
    }
    $previo = $cierre->getTimestamp() - 604800;
    // Del martes 21:00 a la medianoche está cerrada; el miércoles empieza la siguiente.
    $cerrada = $ahora < $previo + 10800;
    $ronda = $cerrada ? $previo : $cierre->getTimestamp();
    return ['ronda' => $ronda, 'abierta' => !$cerrada, 'stream' => $ronda + 86400];
}

/** Los juegos con votos, del primero al último. No cuentan los retirados ni, en modo «mios», los ajenos. */
function votos_ranking(array $e): array
{
    $n = array_count_values($e['votos']);
    $lista = [];
    foreach ($e['opciones'] as $id => $o) {
        if (empty($n[$id]) || isset($e['retirados'][$id]) || ($e['modo'] === 'mios' && !isset($e['mios'][$id]))) {
            continue;
        }
        $lista[] = ['id' => (string) $id, 'nombre' => $o['nombre'], 'votos' => $n[$id], 'desde' => $o['desde']];
    }
    usort($lista, fn ($a, $b) => [$b['votos'], $a['desde']] <=> [$a['votos'], $b['desde']]);
    return $lista;
}

/** El que eligió el dueño o, si no eligió, el más votado. */
function votos_ganador(array $lista, ?array $elegido): ?array
{
    return $elegido ?? $lista[0] ?? null;
}

function con_votos(callable $fn, ?int $ahora = null): mixed
{
    $ahora ??= time();
    return con_estado('votos', VOTOS_BASE, function (array &$e) use ($fn, $ahora) {
        $ronda = votacion_calendario($ahora)['ronda'];
        if ($e['ronda'] !== $ronda) {
            if ($e['ronda'] > 0 && ($e['votos'] || $e['elegido'])) {
                $e['anterior'] = ['ronda' => $e['ronda'], 'lista' => votos_ranking($e), 'elegido' => $e['elegido']];
            }
            [$e['ronda'], $e['opciones'], $e['votos'], $e['ips'], $e['elegido']] = [$ronda, [], [], [], null];
        }
        return $fn($e);
    });
}

function anonimo(string $quien): string
{
    return substr(hash_hmac('sha256', $quien, secreto_panel()), 0, 20);
}

/** Un voto por persona y ronda; votar otra vez lo cambia. El mensaje de la excepción es para quien vota. */
function votar(string $id, string $quien, ?string $ip = null, ?int $ahora = null): string
{
    $ahora ??= time();
    if (!votacion_calendario($ahora)['abierta']) {
        throw new DomainException('La votación ya cerró. La siguiente empieza a medianoche.');
    }
    $delCatalogo = catalogo_nombre($id);
    $votante = anonimo($quien);
    return con_votos(function (array &$e) use ($id, $votante, $ip, $ahora, $delCatalogo): string {
        $nombre = $e['mios'][$id] ?? ($e['modo'] === 'mios' ? null : $delCatalogo);
        if ($nombre === null) {
            throw new DomainException($e['modo'] === 'mios' ? 'Esta semana solo se puede elegir entre los juegos de la casa.' : 'Elige un juego de la lista.');
        }
        if (isset($e['retirados'][$id])) {
            throw new DomainException("«{$nombre}» no está disponible. Elige otro.");
        }
        if ($ip !== null) {
            $red = anonimo("ip:$ip");
            $desde = $e['ips'][$red] ?? [];
            if (!in_array($votante, $desde, true)) {
                if (count($desde) >= VOTOS_POR_IP) {
                    throw new DomainException('Ya votaron varias personas desde tu conexión.');
                }
                $e['ips'][$red] = [...$desde, $votante];
            }
        }
        $e['opciones'][$id] ??= ['nombre' => $nombre, 'desde' => $ahora];
        $e['votos'][$votante] = $id;
        return $nombre;
    }, $ahora);
}

/** Lo que ve la gente. */
function votos_publico(?int $ahora = null, ?string $quien = null): array
{
    $ahora ??= time();
    $cal = votacion_calendario($ahora);
    $yo = $quien === null ? null : anonimo($quien);
    return con_votos(function (array &$e) use ($ahora, $cal, $yo): array {
        $lista = votos_ranking($e);
        $proximo = null;
        if (!$cal['abierta']) {
            $proximo = ['juego' => votos_ganador($lista, $e['elegido']), 'stream' => $cal['stream']];
        } elseif ($e['anterior'] && $e['anterior']['ronda'] + 86400 + DIRECTO_DURA_S > $ahora) {
            $proximo = ['juego' => votos_ganador($e['anterior']['lista'], $e['anterior']['elegido']), 'stream' => $e['anterior']['ronda'] + 86400];
        } elseif ($e['elegido']) {
            $proximo = ['juego' => $e['elegido'], 'stream' => $cal['stream']];
        }
        if ($proximo && !$proximo['juego']) {
            $proximo = null;
        }
        $visible = fn (array $j): array => ['id' => $j['id'], 'nombre' => $j['nombre'], 'votos' => $j['votos'] ?? 0];
        return [
            'abierta' => $cal['abierta'], 'cierre' => $cal['ronda'], 'modo' => $e['modo'], 'total' => count($e['votos']),
            'opciones' => array_map($visible, array_slice($lista, 0, 12)),
            'tu_voto' => $yo === null ? null : ($e['votos'][$yo] ?? null),
            'proximo' => $proximo ? ['juego' => $visible($proximo['juego']), 'stream' => $proximo['stream']] : null,
            'retirados' => array_slice(array_values($e['retirados']), -5),
        ];
    }, $ahora);
}

/** Nombre de un código que el dueño ya conoce (suyo, votado, retirado o del catálogo). */
function juego_nombre(array $e, string $id): ?string
{
    return $e['mios'][$id] ?? $e['opciones'][$id]['nombre'] ?? $e['retirados'][$id]
        ?? array_column($e['anterior']['lista'] ?? [], 'nombre', 'id')[$id] ?? catalogo_nombre($id);
}

/** «No puedo conseguirlo»: sale de la votación (y del resultado pendiente) hasta que se restaure. */
function votos_quitar(string $id, ?int $ahora = null): ?string
{
    return con_votos(function (array &$e) use ($id): ?string {
        $nombre = juego_nombre($e, $id);
        if ($nombre === null) {
            return null;
        }
        $e['retirados'][$id] = $nombre;
        $e['votos'] = array_filter($e['votos'], fn ($v) => $v !== $id);
        if (($e['elegido']['id'] ?? null) === $id) {
            $e['elegido'] = null;
        }
        if ($e['anterior']) {
            $e['anterior']['lista'] = array_values(array_filter($e['anterior']['lista'], fn ($j) => $j['id'] !== $id));
            if (($e['anterior']['elegido']['id'] ?? null) === $id) {
                $e['anterior']['elegido'] = null;
            }
        }
        return $nombre;
    }, $ahora);
}

function votos_restaurar(string $id, ?int $ahora = null): ?string
{
    return con_votos(function (array &$e) use ($id): ?string {
        $nombre = $e['retirados'][$id] ?? null;
        unset($e['retirados'][$id]);
        return $nombre;
    }, $ahora);
}

function votos_modo(string $modo, ?int $ahora = null): void
{
    con_votos(function (array &$e) use ($modo): void {
        $e['modo'] = $modo === 'mios' ? 'mios' : 'todos';
    }, $ahora);
}

function votos_mios_agregar(string $id, ?int $ahora = null): ?string
{
    return con_votos(function (array &$e) use ($id): ?string {
        $nombre = juego_nombre($e, $id);
        if ($nombre !== null) {
            $e['mios'][$id] = $nombre;
            unset($e['retirados'][$id]);
        }
        return $nombre;
    }, $ahora);
}

function votos_mios_quitar(string $id, ?int $ahora = null): ?string
{
    return con_votos(function (array &$e) use ($id): ?string {
        $nombre = $e['mios'][$id] ?? null;
        unset($e['mios'][$id]);
        return $nombre;
    }, $ahora);
}

/** Agrega juegos propios por nombre (uno por línea); si no está en el catálogo, entra con ese nombre. */
function votos_mios_importar(array $nombres, ?int $ahora = null): int
{
    $nuevos = [];
    foreach ($nombres as $nombre) {
        $nombre = texto_limpio($nombre, 80);
        $n = normalizar($nombre);
        if ($n === '') {
            continue;
        }
        $mejor = catalogo_buscar($nombre, 1)[0] ?? null;
        if ($mejor && normalizar($mejor['nombre']) === $n) {
            $nuevos[$mejor['id']] = $mejor['nombre'];
        } else {
            $nuevos['m' . substr(sha1($n), 0, 10)] = $nombre;
        }
    }
    con_votos(function (array &$e) use ($nuevos): void {
        $e['mios'] += $nuevos;
    }, $ahora);
    return count($nuevos);
}

/** El dueño decide el juego del próximo directo, sin importar los votos. */
function votos_elegir(string $id, ?int $ahora = null): ?string
{
    $ahora ??= time();
    return con_votos(function (array &$e) use ($id, $ahora): ?string {
        $nombre = juego_nombre($e, $id);
        if ($nombre === null) {
            return null;
        }
        unset($e['retirados'][$id]);
        $juego = ['id' => $id, 'nombre' => $nombre];
        if ($e['anterior'] && $e['anterior']['ronda'] + 86400 + DIRECTO_DURA_S > $ahora) {
            $e['anterior']['elegido'] = $juego;
        } else {
            $e['elegido'] = $juego;
        }
        return $nombre;
    }, $ahora);
}

/** El aviso al dueño; los botones quedan atados al juego que nombra. */
function aviso_votacion(array $lista, array $ganador, string $modo, bool $cerrada, int $ahora): array
{
    $puestos = [];
    foreach (array_slice($lista, 1, 2) as $i => $j) {
        $puestos[] = ($i + 2) . "º {$j['nombre']} ({$j['votos']})";
    }
    $resumen = $cerrada
        ? "Cerró la votación: el miércoles a las 21:00 se juega «{$ganador['nombre']}»."
        : "Va ganando «{$ganador['nombre']}»" . (isset($ganador['votos']) ? " ({$ganador['votos']} " . ($ganador['votos'] === 1 ? 'voto' : 'votos') . ')' : ' (elegido por ti)') . '.'
            . ($puestos ? ' Siguen: ' . implode(', ', $puestos) . '.' : '') . ' Cierra el martes a las 21:00.';
    return [
        'evento' => 'aprobacion',
        'resumen' => $resumen . ' ¿No puedes conseguirlo? Quítalo y pasa el siguiente.',
        'enlace_panel' => enlace_panel([], $ahora),
        'acciones' => [
            'titulo' => $cerrada ? '🏆 Juego de la semana' : '🎮 Votación del juego',
            'botones' => [
                boton("vo-{$ganador['id']}", 'quitar', '🚫 No puedo: quitar'),
                boton('ju-modo', $modo === 'mios' ? 'todos' : 'mios', $modo === 'mios' ? '🌍 Todos los juegos' : '💸 Solo mis juegos'),
            ],
        ],
    ];
}

/** Una vez al día, desde las 10:00, quién va ganando; al cerrar, qué se juega. */
function votos_avisar(?int $ahora = null, ?callable $enviar = null): ?string
{
    $ahora ??= time();
    $cal = votacion_calendario($ahora);
    $local = (new DateTimeImmutable("@$ahora"))->setTimezone(new DateTimeZone('America/La_Paz'));
    $hoy = $local->format('Y-m-d');
    $pendiente = con_votos(function (array &$e) use ($cal, $local, $hoy, $ahora): ?array {
        $lista = votos_ranking($e);
        $ganador = votos_ganador($lista, $e['elegido']);
        $toca = $cal['abierta'] ? (int) $local->format('G') >= VOTOS_HORA_AVISO && $e['aviso_dia'] !== $hoy : $e['cierre_avisado'] !== $e['ronda'];
        return $ganador && $toca ? [aviso_votacion($lista, $ganador, $e['modo'], !$cal['abierta'], $ahora), $e['aviso_dia'], $e['cierre_avisado']] : null;
    }, $ahora);
    if (!$pendiente || !($enviar ?? enviar_a_metabot(...))($pendiente[0])) {
        return null;
    }
    con_votos(function (array &$e) use ($cal, $hoy): void {
        $e['aviso_dia'] = $hoy;
        if (!$cal['abierta']) {
            $e['cierre_avisado'] = $e['ronda'];
        }
    }, $ahora);
    return $cal['abierta'] ? 'diario' : 'cierre';
}
