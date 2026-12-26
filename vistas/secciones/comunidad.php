<?php
declare(strict_types=1);
?>
<div class="separador-seccion" aria-hidden="true">
    <span class="separador-linea"></span>
    <svg class="separador-chispa" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.1 6.9L21 12l-6.9 3.1L12 22l-2.1-6.9L3 12l6.9-3.1L12 2z"/></svg>
    <span class="separador-linea"></span>
</div>

<section class="seccion tarjeta-seccion comunidad revelable" id="comunidad" aria-labelledby="titulo-comunidad">
    <div class="seccion-cabecera seccion-cabecera-con-estado">
        <div class="seccion-cabecera-izq">
            <span class="seccion-icono" aria-hidden="true">
                <svg class="ic"><use href="#ic-trofeo"/></svg>
            </span>
            <div>
                <span class="seccion-ceja">Comunidad en vivo</span>
                <h2 id="titulo-comunidad">Comunidad y regalos del directo</h2>
                <p class="seccion-desc">Rankings de apoyo y efectos de regalos sincronizados automáticamente desde Iudex Studio.</p>
            </div>
        </div>
        <span class="chip chip-neutro chip-sync" id="studioSyncChip">
            <span class="sync-punto" aria-hidden="true"></span>
            <span id="studioSyncTexto">Esperando directo</span>
        </span>
    </div>

    <!-- Vista cuidada mientras Iudex Studio aun no comparte rankings ni regalos -->
    <div class="comunidad-espera" id="comunidadEspera">
        <div class="comunidad-hub">
            <div class="comunidad-vitrina">
                <div class="comunidad-ilustracion" aria-hidden="true">
                    <svg viewBox="0 0 260 120" fill="none">
                        <!-- Constelacion y chispas -->
                        <circle cx="40" cy="24" r="2.2" fill="var(--acento)" opacity="0.65"/>
                        <circle cx="218" cy="28" r="2.4" fill="var(--turquesa)" opacity="0.7"/>
                        <path d="M126 12l2.2 5.8L134 20l-5.8 2.2L126 28l-2.2-5.8L118 20l5.8-2.2L126 12z" fill="var(--dorado)"/>
                        <!-- Podio estilizado 2 - 1 - 3 -->
                        <rect x="44" y="64" width="52" height="44" rx="10" fill="var(--superficie)" stroke="var(--borde)" stroke-width="1.6"/>
                        <rect x="104" y="42" width="52" height="66" rx="10" fill="var(--acento-suave)" stroke="var(--acento)" stroke-width="1.8"/>
                        <rect x="164" y="74" width="52" height="34" rx="10" fill="var(--superficie)" stroke="var(--borde)" stroke-width="1.6"/>
                        <text x="70" y="90" text-anchor="middle" fill="var(--texto-suave)" font-size="14" font-weight="800" font-family="monospace">2</text>
                        <text x="130" y="80" text-anchor="middle" fill="var(--acento)" font-size="18" font-weight="900" font-family="monospace">1</text>
                        <text x="190" y="96" text-anchor="middle" fill="var(--texto-suave)" font-size="14" font-weight="800" font-family="monospace">3</text>
                        <!-- Corazon y diamante flotando -->
                        <circle cx="70" cy="48" r="10" fill="var(--vivo-suave)" stroke="var(--vivo)" stroke-width="1.4"/>
                        <circle cx="190" cy="58" r="10" fill="var(--turquesa-suave)" stroke="var(--turquesa)" stroke-width="1.4"/>
                    </svg>
                </div>

                <div class="comunidad-vitrina-texto">
                    <h3>El podio se enciende en cada directo</h3>
                    <p>En cuanto arranca el stream, Iudex Studio actualiza aquí el Top de likes, los mayores regalos y qué efecto dispara cada uno en pantalla.</p>
                    <div class="comunidad-pildoras">
                        <span class="chip chip-acento">Top Likes</span>
                        <span class="chip chip-turquesa">Top Regalos</span>
                        <span class="chip chip-neutro">Acciones en vivo</span>
                    </div>
                    <a href="#horario" class="btn btn-secundario btn-compacto">
                        <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-calendario"/></svg>
                        <span>Ver próximo horario</span>
                    </a>
                </div>
            </div>

            <div class="comunidad-canales">
                <h3 class="subtitulo-bloque">Únete mientras tanto</h3>
                <a href="https://discord.gg/xwCzNw7set" target="_blank" rel="noopener noreferrer" class="canal-tarjeta canal-discord">
                    <span class="canal-icono" aria-hidden="true">
                        <svg class="ic"><use href="#ic-discord"/></svg>
                    </span>
                    <span class="canal-info">
                        <strong>Servidor de Discord</strong>
                        <small>Anuncios de directo, fanarts, roles y charla con la comunidad.</small>
                    </span>
                    <svg class="ic ic-peq canal-flecha" aria-hidden="true"><use href="#ic-externo"/></svg>
                </a>

                <a href="https://chat.whatsapp.com/CnbgpXwskoTD0s612dJrvs" target="_blank" rel="noopener noreferrer" class="canal-tarjeta canal-whatsapp">
                    <span class="canal-icono" aria-hidden="true">
                        <svg class="ic"><use href="#ic-whatsapp"/></svg>
                    </span>
                    <span class="canal-info">
                        <strong>Grupo de WhatsApp</strong>
                        <small>Avisos al instante cuando empieza el vivo y saludos del grupo.</small>
                    </span>
                    <svg class="ic ic-peq canal-flecha" aria-hidden="true"><use href="#ic-externo"/></svg>
                </a>

                <a href="#juego" class="canal-tarjeta canal-juego">
                    <span class="canal-icono" aria-hidden="true">
                        <svg class="ic"><use href="#ic-mando"/></svg>
                    </span>
                    <span class="canal-info">
                        <strong>Arena Valle Chispa</strong>
                        <small>Juega ahora en cooperativo y sube tu apodo al ranking semanal.</small>
                    </span>
                    <svg class="ic ic-peq canal-flecha" aria-hidden="true"><use href="#ic-flecha-der"/></svg>
                </a>
            </div>
        </div>
    </div>

    <div id="rankings" hidden>
        <div class="rankings-barra">
            <h3 class="bloque-titulo">
                <svg class="ic" aria-hidden="true"><use href="#ic-trofeo"/></svg>
                <span>Los que más apoyan</span>
            </h3>
            <div class="periodos" id="periodos" role="group" aria-label="Periodo del ranking"></div>
        </div>
        <div class="rankings">
            <div class="ranking-columna">
                <h4>
                    <svg class="ic ic-peq ic-corazon-acento" aria-hidden="true"><use href="#ic-corazon"/></svg>
                    <span>Más likes</span>
                </h4>
                <ol id="ranking-likes"></ol>
            </div>
            <div class="ranking-columna">
                <h4>
                    <svg class="ic ic-peq ic-diamante-acento" aria-hidden="true"><use href="#ic-diamante"/></svg>
                    <span>Más regalos</span>
                </h4>
                <ol id="ranking-diamantes"></ol>
            </div>
        </div>
    </div>

    <div id="regalos" hidden>
        <h3 class="bloque-titulo">
            <svg class="ic" aria-hidden="true"><use href="#ic-regalo"/></svg>
            <span>Qué hace cada regalo en el directo</span>
        </h3>
        <ul class="regalos" id="regalosLista"></ul>
    </div>
</section>
