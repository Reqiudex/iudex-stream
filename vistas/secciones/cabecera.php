<?php
declare(strict_types=1);
/** @var bool $enVivo @var array $agenda @var int $hoyIndice */
$temaHoy = $agenda[$hoyIndice]['tema'] ?? 'Directo con la comunidad';
$diaHoy = $agenda[$hoyIndice]['dia'] ?? 'Hoy';
$horaHoy = $agenda[$hoyIndice]['hora'] ?? '21:00';
?>
<a class="saltar-contenido" href="#contenido">Saltar al contenido principal</a>

<!-- Escena atmosferica sutil dibujada en SVG puro (sin peticiones extra) -->
<div class="fondo-escena" aria-hidden="true">
    <svg class="fondo-escena-svg" viewBox="0 0 1440 460" preserveAspectRatio="xMidYMin slice" fill="none">
        <defs>
            <linearGradient id="gradCumbre" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="var(--acento)" stop-opacity="0.16"/>
                <stop offset="55%" stop-color="var(--turquesa)" stop-opacity="0.1"/>
                <stop offset="100%" stop-color="var(--acento)" stop-opacity="0"/>
            </linearGradient>
            <linearGradient id="gradLineaConst" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="var(--acento)" stop-opacity="0"/>
                <stop offset="35%" stop-color="var(--acento)" stop-opacity="0.45"/>
                <stop offset="70%" stop-color="var(--turquesa)" stop-opacity="0.45"/>
                <stop offset="100%" stop-color="var(--turquesa)" stop-opacity="0"/>
            </linearGradient>
        </defs>
        <!-- Lineas de constelacion andina -->
        <path d="M90 112L242 64L394 128L572 78L746 132L954 58L1142 118L1354 74" stroke="url(#gradLineaConst)" stroke-width="1.2" stroke-dasharray="4 6"/>
        <circle cx="242" cy="64" r="2.6" fill="var(--acento)" opacity="0.55"/>
        <circle cx="572" cy="78" r="2.2" fill="var(--turquesa)" opacity="0.5"/>
        <circle cx="954" cy="58" r="2.8" fill="var(--turquesa)" opacity="0.55"/>
        <circle cx="1142" cy="118" r="2.2" fill="var(--acento)" opacity="0.5"/>
        <!-- Chispas pixeladas -->
        <path d="M168 42h4v4h-4zm4-4h4v4h-4zm0 8h4v4h-4zm4-4h4v4h-4z" fill="var(--acento)" opacity="0.42"/>
        <path d="M1248 48h4v4h-4zm4-4h4v4h-4zm0 8h4v4h-4zm4-4h4v4h-4z" fill="var(--turquesa)" opacity="0.45"/>
        <path d="M718 40h3v3h-3zm3-3h3v3h-3zm0 6h3v3h-3zm3-3h3v3h-3z" fill="var(--dorado)" opacity="0.4"/>
        <!-- Silueta suave de cordillera -->
        <path d="M0 390L170 286L318 344L514 236L696 334L892 246L1078 326L1274 226L1440 318V460H0Z" fill="url(#gradCumbre)"/>
        <path d="M0 390L170 286L318 344L514 236L696 334L892 246L1078 326L1274 226L1440 318" stroke="url(#gradLineaConst)" stroke-width="1.3" opacity="0.55"/>
    </svg>
</div>

<header class="barra-superior">
    <div class="marco barra-interior">
        <a class="marca" href="#inicio">
            <img src="images/Mikuiudex.png" alt="" width="34" height="34" decoding="async" class="marca-pixel">
            <span class="marca-texto">
                <strong>Iudex</strong>
                <small>@reqiudex</small>
            </span>
        </a>

        <nav class="nav-escritorio" aria-label="Secciones principales">
            <a href="#inicio">Inicio</a>
            <a href="#horario">Horario</a>
            <a href="#juego">Valle Chispa</a>
            <a href="#comunidad">Comunidad</a>
            <a href="#galeria">Galería</a>
            <a href="#apoyar">Apoyar</a>
            <a href="#contacto">Contacto</a>
        </nav>

        <div class="barra-acciones">
            <a
                href="https://www.tiktok.com/@reqiudex/live"
                target="_blank"
                rel="noopener noreferrer"
                class="pildora-vivo-mini"
                id="pildoraVivoHeader"
                <?= $enVivo ? '' : 'hidden' ?>
            >
                <span class="punto-vivo" aria-hidden="true"></span>
                <span>EN VIVO</span>
            </a>

            <button
                type="button"
                class="btn-accion-barra"
                data-compartir="pagina"
                aria-label="Compartir esta página"
                title="Compartir página"
            >
                <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-compartir"/></svg>
            </button>

            <button
                type="button"
                class="btn-tema"
                id="themeToggle"
                aria-label="Cambiar entre tema oscuro y claro"
                aria-pressed="false"
                title="Cambiar tema (Alt+T)"
            >
                <svg class="ic ic-tema-sol" aria-hidden="true"><use href="#ic-sol"/></svg>
                <svg class="ic ic-tema-luna" aria-hidden="true"><use href="#ic-luna"/></svg>
            </button>
        </div>
    </div>
    <div class="barra-progreso" aria-hidden="true">
        <span class="barra-progreso-relleno" id="progresoLectura"></span>
    </div>
</header>

<main id="contenido" class="marco contenido-principal">
    <!-- Aviso grande de EN VIVO: aparece y desaparece solo segun api/studio.php -->
    <section
        class="banner-vivo"
        id="avisoEnVivo"
        aria-live="polite"
        aria-label="Estado del directo"
        <?= $enVivo ? '' : 'hidden' ?>
    >
        <svg class="banner-vivo-ondas" viewBox="0 0 260 180" fill="none" aria-hidden="true">
            <circle cx="215" cy="90" r="36" stroke="currentColor" stroke-width="1.5" opacity="0.22"/>
            <circle cx="215" cy="90" r="68" stroke="currentColor" stroke-width="1.5" stroke-dasharray="6 6" opacity="0.18"/>
            <circle cx="215" cy="90" r="102" stroke="currentColor" stroke-width="1.5" opacity="0.12"/>
        </svg>

        <div class="banner-vivo-info">
            <div class="banner-vivo-etiqueta">
                <span class="punto-vivo" aria-hidden="true"></span>
                <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-vivo"/></svg>
                <span>EN VIVO AHORA EN TIKTOK</span>
            </div>
            <h2 class="banner-vivo-titulo">Iudex está en directo: <span id="temaEnVivo"><?= e($temaHoy) ?></span></h2>
            <p class="banner-vivo-sub">Bono activo en Valle Chispa: <strong>XP doble</strong>, <strong>Coloso Dorado</strong> y aspecto exclusivo del directo.</p>
        </div>

        <div class="banner-vivo-acciones">
            <a
                href="https://www.tiktok.com/@reqiudex/live"
                target="_blank"
                rel="noopener noreferrer"
                class="btn-entrar-directo"
            >
                <svg class="ic" aria-hidden="true"><use href="#ic-tiktok"/></svg>
                <span>Entrar al directo</span>
                <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-externo"/></svg>
            </a>
            <button
                type="button"
                class="btn-compartir-vivo"
                data-compartir="directo"
                aria-label="Compartir enlace del directo"
            >
                <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-compartir"/></svg>
                <span>Compartir directo</span>
            </button>
        </div>
    </section>

    <!-- Portada: identidad + cabina de directo + redes oficiales -->
    <section id="inicio" class="seccion hero-tarjeta" aria-labelledby="titulo-principal">
        <div class="hero-adorno" aria-hidden="true">
            <svg viewBox="0 0 420 220" fill="none">
                <path d="M40 36h6v6h-6zm6-6h6v6h-6zm0 12h6v6h-6zm6-6h6v6h-6z" fill="var(--acento)" opacity="0.45"/>
                <path d="M352 46h5v5h-5zm5-5h5v5h-5zm0 10h5v5h-5zm5-5h5v5h-5z" fill="var(--turquesa)" opacity="0.5"/>
                <circle cx="290" cy="30" r="2.5" fill="var(--dorado)" opacity="0.55"/>
                <path d="M170 0L420 142" stroke="var(--turquesa)" stroke-width="1" stroke-dasharray="4 7" opacity="0.22"/>
                <path d="M230 0L420 108" stroke="var(--acento)" stroke-width="1" opacity="0.2"/>
            </svg>
        </div>

        <div class="hero-rejilla">
            <!-- Columna izquierda: retrato, identidad y acciones -->
            <div class="hero-identidad">
                <div class="hero-cuerpo">
                    <div class="hero-avatar-caja">
                        <span class="avatar-halo" aria-hidden="true"></span>
                        <div class="avatar-marco">
                            <img src="images/avatar.jpeg" alt="Avatar de Iudex" width="124" height="124" class="avatar-img" fetchpriority="high" decoding="async">
                        </div>
                        <img src="images/Mikuiudex.png" alt="Personaje píxel de Iudex" width="42" height="42" decoding="async" class="avatar-insignia">
                    </div>

                    <div class="hero-texto">
                        <div class="hero-etiquetas">
                            <span class="chip chip-acento">
                                <svg class="ic ic-mini" aria-hidden="true"><use href="#ic-montana"/></svg>
                                <span>Bolivia · GMT-4</span>
                            </span>
                            <span class="chip chip-turquesa">
                                <svg class="ic ic-mini" aria-hidden="true"><use href="#ic-codigo"/></svg>
                                <span>Streamer &amp; Dev</span>
                            </span>
                            <span class="chip chip-neutro">
                                <svg class="ic ic-mini" aria-hidden="true"><use href="#ic-servidor"/></svg>
                                <span>Servidor propio</span>
                            </span>
                        </div>
                        <h1 id="titulo-principal">Iudex <span class="handle-titulo">/ Reqiudex</span></h1>
                    </div>
                </div>

                <p class="hero-bio">
                    Que tal? Soy Iudex, con i latina, por si no sabían, esta es mi web y mi espacio seguro, aqui pueden ver mis otras redes y cuanto falta para el próximo directo, mmm, pues, a parte de streamer por que me dio la gana, soy estudiante de ingeniería y hago mis propios programas, por ejemplo esta página hecha con codigo puro y mi propio sevidor web en casa.
                </p>

                <div class="hero-ctas">
                    <a href="#juego" class="btn btn-primario">
                        <svg class="ic" aria-hidden="true"><use href="#ic-mando"/></svg>
                        <span>Jugar Valle Chispa</span>
                    </a>
                    <a href="https://www.tiktok.com/@reqiudex" target="_blank" rel="noopener noreferrer" class="btn btn-secundario">
                        <svg class="ic" aria-hidden="true"><use href="#ic-tiktok"/></svg>
                        <span>Perfil TikTok</span>
                    </a>
                    <button type="button" class="btn btn-sutil" data-compartir="pagina">
                        <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-compartir"/></svg>
                        <span>Compartir</span>
                    </button>
                </div>
            </div>

            <!-- Columna derecha: cabina de directo + agenda de hoy + CERICE 360 -->
            <aside class="hero-cabina" aria-label="Estado del directo y aliado">
                <div class="cabina-tarjeta">
                    <div class="cabina-top">
                        <span class="cabina-sello">Cabina de directo</span>
                        <span class="cabina-zona">21:00 BO</span>
                    </div>

                    <div class="estado-compacto" id="estadoHero">
                        <span class="estado-punto<?= $enVivo ? ' es-vivo' : '' ?>" id="puntoEstadoHero" aria-hidden="true"></span>
                        <div class="estado-textos">
                            <strong id="textoEstadoHero"><?= $enVivo ? 'En vivo ahora en TikTok' : 'Próximo directo en agenda (21:00 BO)' ?></strong>
                            <span id="subEstadoHero"><?= $enVivo ? 'Confirmado por Iudex Studio · XP ×2' : 'Calculando cuenta atrás…' ?></span>
                        </div>
                    </div>

                    <div class="cabina-hoy">
                        <div class="cabina-hoy-info">
                            <span class="cabina-hoy-etiqueta">Hoy en agenda · <span id="heroDiaHoy"><?= e($diaHoy) ?></span></span>
                            <strong id="heroTemaHoy"><?= e($temaHoy) ?></strong>
                        </div>
                        <a href="#horario" class="cabina-enlace-agenda">
                            <span><?= e($horaHoy) ?></span>
                            <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-flecha-der"/></svg>
                        </a>
                    </div>

                    <div class="cabina-acciones-live" id="cabinaAccionesLive" <?= $enVivo ? '' : 'hidden' ?>>
                        <a href="https://www.tiktok.com/@reqiudex/live" target="_blank" rel="noopener noreferrer" class="btn btn-vivo-inline btn-compacto">
                            <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-vivo"/></svg>
                            <span>Entrar ahora</span>
                        </a>
                        <button type="button" class="btn btn-secundario btn-compacto" data-compartir="directo">
                            <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-compartir"/></svg>
                            <span>Compartir vivo</span>
                        </button>
                    </div>
                </div>

                <!-- Enlace a CERICE 360 (fondo blanco propio en tema claro y oscuro) -->
                <a class="cerice-link" href="https://cerice360.com" target="_blank" rel="noopener noreferrer" aria-label="Visitar cerice360.com">
                    <img src="images/cerice360-horizontal.svg" alt="CERICE 360" width="104" height="36" decoding="async">
                    <span>Visitar <b>cerice360.com</b> &rarr;</span>
                </a>
            </aside>
        </div>

        <!-- Redes y plataformas -->
        <div class="redes-bloque" aria-label="Redes oficiales de Iudex">
            <div class="redes-cabecera">
                <h2 class="subtitulo-bloque">Mis redes y espacios</h2>
                <span class="redes-nota">Todas las cuentas oficiales</span>
            </div>
            <div class="redes-rejilla">
                <?php foreach (redes_iudex() as $red): ?>
                <a
                    href="<?= e($red['url']) ?>"
                    class="tarjeta-red <?= e($red['clase']) ?>"
                    <?= $red['externo'] ? 'target="_blank" rel="noopener noreferrer"' : '' ?>
                >
                    <span class="red-icono-caja" aria-hidden="true">
                        <svg class="ic"><use href="#<?= e($red['icono']) ?>"/></svg>
                    </span>
                    <span class="red-textos">
                        <strong><?= e($red['nombre']) ?></strong>
                        <small><?= e($red['detalle']) ?></small>
                    </span>
                    <svg class="ic ic-peq red-flecha" aria-hidden="true"><use href="#<?= $red['externo'] ? 'ic-externo' : 'ic-flecha-der' ?>"/></svg>
                </a>
                <?php endforeach; ?>
            </div>
        </div>
    </section>

    <div class="separador-seccion" aria-hidden="true">
        <span class="separador-linea"></span>
        <svg class="separador-chispa" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.1 6.9L21 12l-6.9 3.1L12 22l-2.1-6.9L3 12l6.9-3.1L12 2z"/></svg>
        <span class="separador-linea"></span>
    </div>
