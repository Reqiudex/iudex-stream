<?php
declare(strict_types=1);

/** Dibuja una mini-escena SVG propia por categoría de la vitrina. */
function arte_vitrina_svg(string $tipo): string
{
    return match ($tipo) {
        'fanart' => '<svg class="vitrina-svg" viewBox="0 0 220 120" fill="none" aria-hidden="true">'
            . '<rect x="52" y="18" width="116" height="84" rx="12" fill="#ffffff" fill-opacity="0.16" stroke="#ffffff" stroke-opacity="0.65" stroke-width="2"/>'
            . '<path d="M68 84l26-28 20 18 18-24 22 34H68z" fill="#ffffff" fill-opacity="0.28"/>'
            . '<circle cx="94" cy="42" r="9" fill="#ffffff" fill-opacity="0.78"/>'
            . '<path d="M168 22l18 18-32 32-22 4 4-22 32-32z" fill="#140a02" fill-opacity="0.45" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>'
            . '<path d="M32 36l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7z" fill="#ffffff" fill-opacity="0.85"/>'
            . '</svg>',
        'saludo' => '<svg class="vitrina-svg" viewBox="0 0 220 120" fill="none" aria-hidden="true">'
            . '<rect x="34" y="24" width="112" height="58" rx="16" fill="#ffffff" fill-opacity="0.18" stroke="#ffffff" stroke-opacity="0.72" stroke-width="2"/>'
            . '<path d="M58 82l-10 18 24-18" fill="#ffffff" fill-opacity="0.18" stroke="#ffffff" stroke-opacity="0.72" stroke-width="2" stroke-linejoin="round"/>'
            . '<path d="M56 46h64M56 60h42" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-opacity="0.85"/>'
            . '<rect x="118" y="48" width="68" height="44" rx="13" fill="#061c1a" fill-opacity="0.35" stroke="#ffffff" stroke-width="1.8"/>'
            . '<path d="M152 63c3.5-4.5 11-1.5 9.5 4.2-1.2 4.5-9.5 10.3-9.5 10.3s-8.3-5.8-9.5-10.3c-1.5-5.7 6-8.7 9.5-4.2z" fill="#ffffff"/>'
            . '</svg>',
        'pixel' => '<svg class="vitrina-svg" viewBox="0 0 220 120" fill="none" aria-hidden="true">'
            . '<g fill="#ffffff" fill-opacity="0.9">'
            . '<rect x="86" y="24" width="12" height="12" rx="2"/><rect x="122" y="24" width="12" height="12" rx="2"/>'
            . '<rect x="74" y="36" width="72" height="12" rx="2"/>'
            . '<rect x="62" y="48" width="96" height="24" rx="2" fill-opacity="0.88"/>'
            . '<rect x="74" y="72" width="72" height="12" rx="2"/>'
            . '<rect x="86" y="84" width="12" height="12" rx="2"/><rect x="122" y="84" width="12" height="12" rx="2"/>'
            . '</g>'
            . '<rect x="84" y="54" width="12" height="12" rx="2" fill="#2d0e5c" fill-opacity="0.75"/>'
            . '<rect x="124" y="54" width="12" height="12" rx="2" fill="#2d0e5c" fill-opacity="0.75"/>'
            . '<rect x="34" y="34" width="10" height="10" rx="1" fill="#ffffff" fill-opacity="0.45"/>'
            . '<rect x="176" y="72" width="10" height="10" rx="1" fill="#ffffff" fill-opacity="0.45"/>'
            . '</svg>',
        'momento' => '<svg class="vitrina-svg" viewBox="0 0 220 120" fill="none" aria-hidden="true">'
            . '<path d="M48 34V22h16M172 34V22h-16M48 86v12h16M172 86v12h-16" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>'
            . '<rect x="60" y="32" width="100" height="56" rx="10" fill="#ffffff" fill-opacity="0.16" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1.6"/>'
            . '<polygon points="103,47 129,60 103,73" fill="#ffffff"/>'
            . '<circle cx="74" cy="44" r="4" fill="#ffffff"/>'
            . '<path d="M84 44h16" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-opacity="0.72"/>'
            . '</svg>',
        default => '<svg class="vitrina-svg" viewBox="0 0 220 120" fill="none" aria-hidden="true">'
            . '<path d="M62 82l14-42 34 24 34-24 14 42H62z" fill="#ffffff" fill-opacity="0.25" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>'
            . '<rect x="60" y="86" width="100" height="10" rx="5" fill="#ffffff" fill-opacity="0.88"/>'
            . '<circle cx="110" cy="24" r="5" fill="#ffffff"/>'
            . '<circle cx="74" cy="34" r="3.5" fill="#ffffff" fill-opacity="0.8"/>'
            . '<circle cx="146" cy="34" r="3.5" fill="#ffffff" fill-opacity="0.8"/>'
            . '<path d="M36 58l2.5 5.5L44 66l-5.5 2.5L36 74l-2.5-5.5L28 66l5.5-2.5L36 58z" fill="#ffffff" fill-opacity="0.75"/>'
            . '<path d="M184 44l2.5 5.5L192 52l-5.5 2.5L184 60l-2.5-5.5L176 52l5.5-2.5L184 44z" fill="#ffffff" fill-opacity="0.75"/>'
            . '</svg>',
    };
}
?>
<section id="galeria" class="seccion tarjeta-seccion revelable" aria-labelledby="titulo-galeria">
    <div class="seccion-cabecera">
        <div class="seccion-cabecera-fila">
            <div class="seccion-cabecera-top">
                <span class="seccion-icono seccion-icono-turquesa" aria-hidden="true">
                    <svg class="ic"><use href="#ic-paleta"/></svg>
                </span>
                <div class="seccion-titulos">
                    <span class="seccion-ceja">Vitrina comunitaria</span>
                    <h2 id="titulo-galeria">Galería de fanarts y saludos</h2>
                </div>
            </div>
            <a href="#subir-fanart" class="btn btn-secundario btn-compacto">
                <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-enviar"/></svg>
                <span>Subir fanart</span>
            </a>
        </div>
        <p class="seccion-desc">Muro abierto para los dibujos, arte píxel, saludos y clips que la comunidad comparte en Discord y WhatsApp.</p>
    </div>

    <div class="galeria-tira" id="galleryContainer" role="list">
        <?php foreach (tarjetas_galeria() as $indice => $item): ?>
        <article class="galeria-tarjeta <?= e($item['tono']) ?><?= $indice < 2 ? ' galeria-destacada' : '' ?>" role="listitem">
            <a href="<?= e($item['url']) ?>" target="_blank" rel="noopener noreferrer" class="galeria-enlace">
                <div class="galeria-arte" aria-hidden="true">
                    <span class="galeria-trama"></span>
                    <?= arte_vitrina_svg($item['arte']) ?>
                    <span class="galeria-sello"><?= e($item['etiqueta']) ?></span>
                </div>
                <div class="galeria-pie">
                    <div class="galeria-titulo-fila">
                        <svg class="ic ic-peq galeria-icono-inline" aria-hidden="true"><use href="#<?= e($item['icono']) ?>"/></svg>
                        <strong><?= e($item['titulo']) ?></strong>
                    </div>
                    <p><?= e($item['sub']) ?></p>
                    <span class="galeria-accion">
                        <span><?= e($item['accion']) ?><span class="sr-only"> (abre en nueva pestaña)</span></span>
                        <svg class="ic ic-mini" aria-hidden="true"><use href="#ic-externo"/></svg>
                    </span>
                </div>
            </a>
        </article>
        <?php endforeach; ?>
    </div>

    <?php if ($aprobados = fanart_lista('publicado', 24)): ?>
    <h3 class="fanart-titulo">Fanarts de la comunidad</h3>
    <ul class="fanart-muro">
        <?php foreach ($aprobados as $f): ?>
        <li><a href="api/fanart.php?img=<?= e($f['id']) ?>" target="_blank" rel="noopener">
            <img src="api/fanart.php?img=<?= e($f['id']) ?>" alt="Fanart de <?= e($f['nombre']) ?>" width="<?= (int) $f['ancho'] ?>" height="<?= (int) $f['alto'] ?>" loading="lazy">
            <span><?= e($f['nombre']) ?></span>
        </a></li>
        <?php endforeach; ?>
    </ul>
    <?php endif; ?>

    <form id="subir-fanart" class="fanart-form" action="api/fanart.php" method="post" enctype="multipart/form-data">
        <h3>Sube tu fanart</h3>
        <p>Iudex revisa cada imagen antes de que aparezca aquí.<?php if (getenv('DISCORD_FANART_CANAL')): ?> También puedes mandarla en el canal de fanarts de <a href="https://discord.gg/xwCzNw7set" target="_blank" rel="noopener noreferrer">Discord</a>.<?php endif; ?></p>
        <label>Tu nombre o apodo <input type="text" name="nombre" maxlength="40" autocomplete="nickname"></label>
        <label>Imagen (PNG, JPG o WEBP, hasta 8 MB) <input type="file" name="archivo" accept="image/png,image/jpeg,image/webp" required></label>
        <input type="text" name="web" class="fanart-trampa" tabindex="-1" autocomplete="off" aria-hidden="true">
        <label class="fanart-acepto"><input type="checkbox" name="acepto" value="1" required> <span>Puedo compartir esta imagen y acepto que se muestre en la web.</span></label>
        <button type="submit" class="btn btn-primario btn-compacto">Enviar a revisión</button>
        <p class="fanart-estado" role="status"></p>
    </form>

    <div class="galeria-convocatoria">
        <p>
            <strong>¿Quieres salir en la vitrina?</strong> Manda tu dibujo, arte píxel o saludo en la comunidad oficial y lo sumamos al muro del canal.
        </p>
        <div class="galeria-convocatoria-botones">
            <a href="https://discord.gg/xwCzNw7set" target="_blank" rel="noopener noreferrer" class="btn btn-secundario btn-compacto" aria-label="Enviar aporte por Discord (abre en nueva pestaña)">
                <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-discord"/></svg>
                <span>Discord</span>
            </a>
            <a href="https://chat.whatsapp.com/CnbgpXwskoTD0s612dJrvs" target="_blank" rel="noopener noreferrer" class="btn btn-secundario btn-compacto" aria-label="Enviar aporte por WhatsApp (abre en nueva pestaña)">
                <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-whatsapp"/></svg>
                <span>WhatsApp</span>
            </a>
        </div>
    </div>
</section>
