<?php
/** GET: cómo va la votación. POST juego=Q…: vota (desde la web o desde el bot de Discord). */
declare(strict_types=1);

require __DIR__ . '/votos-comun.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function contestar(int $codigo, array $v): never
{
    http_response_code($codigo);
    echo json_encode($v, JSON_UNESCAPED_UNICODE);
    exit;
}

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$interno = (string) getenv('IUDEX_INTERNO');
$esBot = $interno !== '' && hash_equals($interno, (string) ($_SERVER['HTTP_X_IUDEX_INTERNO'] ?? ''));
$galleta = (string) ($_COOKIE['voto'] ?? '');
$galleta = preg_match('/^[0-9a-f]{32}$/D', $galleta) ? $galleta : null;

if ($metodo === 'GET' || $metodo === 'HEAD') {
    contestar(200, votos_publico(null, $galleta === null ? null : "web:$galleta"));
}
if ($metodo !== 'POST') {
    header('Allow: GET, HEAD, POST');
    contestar(405, ['error' => 'Método no permitido.']);
}

$ip = null;
if ($esBot) {
    $quien = 'discord:' . texto_limpio($_POST['quien'] ?? '', 40);
} else {
    $origen = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($origen !== '' && parse_url($origen, PHP_URL_HOST) !== parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST)) {
        contestar(403, ['error' => 'Vota desde la página.']);
    }
    if ($galleta === null) {
        $galleta = bin2hex(random_bytes(16));
        setcookie('voto', $galleta, ['expires' => time() + 31536000, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax',
            'secure' => ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https']);
    }
    $quien = "web:$galleta";
    $ip = (string) ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '');
}
$juego = is_string($_POST['juego'] ?? null) ? $_POST['juego'] : '';
try {
    $nombre = votar($juego, $quien, $ip);
} catch (DomainException $e) {
    contestar(422, ['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('iudex votos: ' . $e->getMessage());
    contestar(500, ['error' => 'No se pudo votar. Prueba de nuevo.']);
}
contestar(201, ['mensaje' => "✅ Tu voto: $nombre.", 'tu_voto' => $juego] + votos_publico(null, $quien));
