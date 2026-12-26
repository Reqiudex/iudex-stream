<?php
/**
 * Tareas en segundo plano (docker/arranque.sh las corre cada 5 minutos).
 * `php tareas.php importar < lista.txt` agrega juegos propios, uno por línea.
 */
declare(strict_types=1);

require (getenv('IUDEX_API') ?: '/var/www/html/api') . '/acciones-comun.php';

if (($argv[1] ?? '') === 'importar') {
    echo votos_mios_importar(preg_split('/\R/', (string) stream_get_contents(STDIN)) ?: []), " juegos\n";
    exit;
}

// Catálogo de juegos: una vez por semana; si falla, se reintenta en una hora.
$edad = fn (string $f): int => is_file($f) ? time() - (int) filemtime($f) : PHP_INT_MAX;
$marca = carpeta_datos() . '/catalogo.intento';
if ($edad(catalogo_archivo()) > 604800 && $edad($marca) > 3600 && asegurar_carpeta(carpeta_datos())) {
    touch($marca);
    $n = catalogo_descargar();
    echo $n ? "iudex-tareas: catálogo con $n juegos\n" : "iudex-tareas: no se pudo bajar el catálogo\n";
}
votos_avisar();
con_estado('fanart', FANART_BASE, function (array &$e): void {
    fanart_limpiar($e, time());
});
