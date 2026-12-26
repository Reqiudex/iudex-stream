<?php
declare(strict_types=1);
/** @var bool $enVivo @var array $agenda @var int $hoyIndice */
$temaHoy = $agenda[$hoyIndice]['tema'] ?? 'Directo con la comunidad';
$diaHoy = $agenda[$hoyIndice]['dia'] ?? 'Hoy';
$horaHoy = $agenda[$hoyIndice]['hora'] ?? '21:00';
?>
<a class="saltar-contenido" href="#contenido">Saltar al contenido principal</a>

<!-- Escena atmosférica sutil dibujada en SVG puro (sin peticiones extra) -->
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
        <!-- Líneas de constelación andina -->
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
            <?php foreach (enlaces_navegacion() as $nav): ?>
            <a href="<?= e($nav['href']) ?>"><?= e($nav['texto']) ?></a>
            <?php endforeach; ?>
        </nav>

        <div class="barra-acciones">
            <a
                href="https://www.tiktok.com/@reqiudex/live"
                target="_blank"
                rel="noopener noreferrer"
                class="pildora-vivo-mini"
                id="pildoraVivoHeader"
                aria-label="En vivo ahora: entrar al directo en TikTok (abre en nueva pestaña)"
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
                aria-label="Tema claro"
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

<main id="contenido" tabindex="-1" class="marco contenido-principal">
    <div class="sr-only" id="anunciadorSr" role="status" aria-live="polite" aria-atomic="true"></div>
    <!-- Aviso grande de EN VIVO: aparece y desaparece solo según api/studio.php -->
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
                <span>Entrar al directo<span class="sr-only"> (abre en nueva pestaña)</span></span>
                <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-externo"/></svg>
            </a>
            <button
                type="button"
                class="btn-compartir-vivo"
                data-compartir="directo"
                aria-label="Compartir enlace del directo"
            >
                <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-compartir"/></svg>
                <span>Compartir</span>
            </button>
        </div>
    </section>

    <!-- Portada: identidad + cabina de directo + redes oficiales -->
    <section id="inicio" class="seccion hero-tarjeta" aria-labelledby="titulo-principal">
        <!-- Portada ilustrada del canal (SVG puro, sin peticiones extra) -->
        <div class="hero-portada" aria-hidden="true">
            <svg class="hero-portada-svg" viewBox="0 0 1120 120" preserveAspectRatio="xMidYMax slice" fill="none">
                <defs>
                    <radialGradient id="gradPortadaSol" cx="50%" cy="32%" r="46%">
                        <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.3"/>
                        <stop offset="52%" stop-color="#32dfd0" stop-opacity="0.14"/>
                        <stop offset="100%" stop-color="#0b1224" stop-opacity="0"/>
                    </radialGradient>
                    <linearGradient id="gradPortadaLinea" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stop-color="#ff8b26" stop-opacity="0.16"/>
                        <stop offset="28%" stop-color="#ff8b26" stop-opacity="0.88"/>
                        <stop offset="56%" stop-color="#fbbf24" stop-opacity="0.72"/>
                        <stop offset="80%" stop-color="#32dfd0" stop-opacity="0.92"/>
                        <stop offset="100%" stop-color="#32dfd0" stop-opacity="0.16"/>
                    </linearGradient>
                    <linearGradient id="gradPortadaPico" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#32dfd0" stop-opacity="0.28"/>
                        <stop offset="100%" stop-color="#0b1224" stop-opacity="0.06"/>
                    </linearGradient>
                </defs>
                <ellipse cx="560" cy="48" rx="220" ry="56" fill="url(#gradPortadaSol)"/>
                <path d="M192 28L316 24L406 24L480 36L616 20L690 26L784 32L854 26L948 22" stroke="url(#gradPortadaLinea)" stroke-width="1" stroke-dasharray="3 6" opacity="0.46"/>
                <path d="M0 98L128 52L232 82L368 38L492 78L624 34L766 76L912 40L1038 74L1120 56V120H0Z" fill="#070d1c" fill-opacity="0.54"/>
                <path d="M0 108L164 68L290 96L438 56L560 88L702 52L844 92L984 58L1120 86V120H0Z" fill="url(#gradPortadaPico)"/>
                <path d="M0 108L164 68L290 96L438 56L560 88L702 52L844 92L984 58L1120 86" stroke="url(#gradPortadaLinea)" stroke-width="1.7"/>
                <path d="M402 22h4v4h-4zm4-4h4v4h-4zm0 8h4v4h-4zm4-4h4v4h-4z" fill="#ff9c3b" opacity="0.92"/>
                <path d="M686 24h4v4h-4zm4-4h4v4h-4zm0 8h4v4h-4zm4-4h4v4h-4z" fill="#32dfd0" opacity="0.95"/>
                <path d="M188 26h4v4h-4zm4-4h4v4h-4zm0 8h4v4h-4zm4-4h4v4h-4z" fill="#32dfd0" opacity="0.72"/>
                <path d="M944 20h4v4h-4zm4-4h4v4h-4zm0 8h4v4h-4zm4-4h4v4h-4z" fill="#fbbf24" opacity="0.86"/>
                <rect x="478" y="34" width="4" height="4" fill="#ff4d94" opacity="0.86"/>
                <rect x="614" y="18" width="4" height="4" fill="#fbbf24" opacity="0.82"/>
                <rect x="782" y="30" width="4" height="4" fill="#ff4d94" opacity="0.78"/>
                <circle cx="316" cy="24" r="2" fill="#fbbf24" opacity="0.72"/>
                <circle cx="854" cy="26" r="2.2" fill="#32dfd0" opacity="0.78"/>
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
                                <span>Streamer y dev</span>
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
                    ¿Qué tal? Soy Iudex, con i latina, por si no sabían, esta es mi web y mi espacio seguro; aquí pueden ver mis otras redes y cuánto falta para el próximo directo. Mmm, pues, aparte de streamer porque me dio la gana, soy estudiante de ingeniería y hago mis propios programas, por ejemplo esta página hecha con código puro y mi propio servidor web en casa.
                </p>

                <div class="hero-ctas">
                    <a href="#juego" class="btn btn-primario">
                        <svg class="ic" aria-hidden="true"><use href="#ic-mando"/></svg>
                        <span>Jugar Valle Chispa</span>
                        <span class="cta-bono-vivo" aria-hidden="true">×2</span>
                    </a>
                    <a href="https://www.tiktok.com/@reqiudex" target="_blank" rel="noopener noreferrer" class="btn btn-secundario">
                        <svg class="ic" aria-hidden="true"><use href="#ic-tiktok"/></svg>
                        <span>Perfil TikTok<span class="sr-only"> (abre en nueva pestaña)</span></span>
                    </a>
                </div>
            </div>

            <!-- Columna derecha: cabina de directo + agenda de hoy + CERICE 360 -->
            <aside class="hero-cabina" aria-label="Estado del directo y aliado">
                <div class="cabina-tarjeta">
                    <div class="cabina-top">
                        <span class="cabina-sello">Cabina de directo</span>
                        <span class="cabina-zona"><span aria-hidden="true">21:00 BO</span><span class="sr-only">21:00, hora de Bolivia</span></span>
                    </div>

                    <div class="estado-compacto" id="estadoHero">
                        <span class="estado-punto<?= $enVivo ? ' es-vivo' : '' ?>" id="puntoEstadoHero" aria-hidden="true"></span>
                        <div class="estado-textos">
                            <strong id="textoEstadoHero"><?= $enVivo ? 'En directo ahora en TikTok' : 'Fuera de directo' ?></strong>
                            <span id="subEstadoHero"><?= $enVivo ? 'Confirmado por Studio · XP ×2 activo' : 'Próximo directo: 21:00 (hora de Bolivia)' ?></span>
                        </div>
                    </div>

                    <div class="cabina-hoy">
                        <div class="cabina-hoy-info">
                            <span class="cabina-hoy-etiqueta">Hoy en agenda · <span id="heroDiaHoy"><?= e($diaHoy) ?></span></span>
                            <strong id="heroTemaHoy"><?= e($temaHoy) ?></strong>
                        </div>
                        <a href="#horario" class="cabina-enlace-agenda" aria-label="Ver horario semanal (directos a las <?= e($horaHoy) ?>)">
                            <span><?= e($horaHoy) ?></span>
                            <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-flecha-der"/></svg>
                        </a>
                    </div>

                    <div class="cabina-acciones-live" id="cabinaAccionesLive" <?= $enVivo ? '' : 'hidden' ?>>
                        <a href="#comunidad" class="btn btn-secundario btn-compacto btn-ancho">
                            <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-trofeo"/></svg>
                            <span>Ver podio y regalos en vivo</span>
                        </a>
                    </div>
                </div>

                <!-- Enlace a CERICE 360 (fondo blanco propio en tema claro y oscuro) -->
                <a class="cerice-link" href="https://cerice360.com" target="_blank" rel="noopener noreferrer" aria-label="Visitar cerice360.com (abre en nueva pestaña)">
                    <img src="images/cerice360-horizontal.svg" alt="CERICE 360" width="104" height="36" decoding="async">
                    <span>Visitar <b>cerice360.com</b> &rarr;</span>
                </a>
            </aside>
        </div>

        <!-- Redes y plataformas -->
        <div class="redes-bloque" role="region" aria-labelledby="titulo-redes">
            <div class="redes-cabecera">
                <h2 id="titulo-redes" class="subtitulo-bloque">Mis redes y espacios</h2>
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
                        <strong><?= e($red['nombre']) ?><span class="sr-only">: </span></strong>
                        <small><?= e($red['detalle']) ?><?= $red['externo'] ? '<span class="sr-only"> (abre en nueva pestaña)</span>' : '' ?></small>
                    </span>
                    <svg class="ic ic-peq red-flecha" aria-hidden="true"><use href="#<?= $red['externo'] ? 'ic-externo' : 'ic-flecha-der' ?>"/></svg>
                </a>
                <?php endforeach; ?>
            </div>
        </div>
    </section>

    <?= separador_seccion() ?>
