<?php
declare(strict_types=1);
require __DIR__ . '/api/comun.php';
require __DIR__ . '/api/fanart-comun.php';
require __DIR__ . '/api/votos-comun.php';
require __DIR__ . '/vistas/helpers.php';

$estadoStudio = estado_publico();
$enVivo = $estadoStudio['en_vivo'] === true;
$agenda = agenda_semanal();
$hoyIndice = dia_de_hoy();
?><!DOCTYPE html>
<html lang="es" data-theme="dark">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <link rel="icon" type="image/png" href="images/Mikuiudex.png">
    <title>Iudex Web Oficial</title>
    <meta name="description" content="Iudex (Reqiudex): streamer y desarrollador de Bolivia. Directos en TikTok, Twitch, Kick y YouTube, comunidad en Discord y WhatsApp, Valle Chispa y el próximo directo.">
    <meta property="og:type" content="website">
    <meta property="og:title" content="Iudex Web Oficial">
    <meta property="og:description" content="Iudex (Reqiudex): streamer y desarrollador de Bolivia. Directos en TikTok, Twitch, Kick y YouTube, comunidad en Discord y WhatsApp, Valle Chispa y el próximo directo.">
    <meta property="og:locale" content="es_BO">
    <meta name="twitter:card" content="summary">
    <meta name="theme-color" content="#080c16" id="metaThemeColor">
    <script>
        try {
            var d = document.documentElement;
            var t = null;
            try { t = localStorage.getItem('iudex_tema'); } catch (e) {}
            if (!t && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) t = 'light';
            if (t === 'light') {
                d.setAttribute('data-theme', 'light');
                var m = document.getElementById('metaThemeColor');
                if (m) m.setAttribute('content', '#f6f1e7');
            }
            if ('IntersectionObserver' in window) d.classList.add('con-revelado');
            // Si el script principal no llega a cargar, nada se queda oculto.
            setTimeout(function () { if (!window.iudexRevelado) d.classList.remove('con-revelado'); }, 3000);
        } catch (e) {}
    </script>
    <link rel="stylesheet" href="<?= e(version_recurso('css/base.css')) ?>">
    <link rel="stylesheet" href="<?= e(version_recurso('css/layout.css')) ?>">
    <link rel="stylesheet" href="<?= e(version_recurso('css/juego.css')) ?>">
    <link rel="stylesheet" href="<?= e(version_recurso('css/participa.css')) ?>">
</head>
<body data-en-vivo="<?= $enVivo ? '1' : '0' ?>">
<?php
require __DIR__ . '/vistas/iconos.php';
require __DIR__ . '/vistas/secciones/cabecera.php';
require __DIR__ . '/vistas/secciones/horario.php';
require __DIR__ . '/vistas/secciones/votacion.php';
require __DIR__ . '/vistas/secciones/juego.php';
require __DIR__ . '/vistas/secciones/comunidad.php';
require __DIR__ . '/vistas/secciones/galeria.php';
require __DIR__ . '/vistas/secciones/pie.php';
?>
    <button type="button" class="boton-sorpresa" id="btnSorpresa" hidden>🎉 Botón Sorpresa</button>
    <script src="<?= e(version_recurso('js/sitio.js')) ?>" defer></script>
    <script src="<?= e(version_recurso('js/comunidad.js')) ?>" defer></script>
    <script src="<?= e(version_recurso('js/votacion.js')) ?>" defer></script>
    <script src="<?= e(version_recurso('js/fanart.js')) ?>" defer></script>
    <script src="<?= e(version_recurso('js/juego/audio.js')) ?>" defer></script>
    <script src="<?= e(version_recurso('js/juego/arte.js')) ?>" defer></script>
    <script src="<?= e(version_recurso('js/juego/cliente.js')) ?>" defer></script>
</body>
</html>
