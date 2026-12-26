<?php
declare(strict_types=1);
/** @var bool $enVivo */
?>
<section id="juego" class="seccion tarjeta-seccion seccion-juego" aria-labelledby="titulo-juego">
    <div id="games" class="ancla-salto" aria-hidden="true"></div>
    <div class="seccion-cabecera juego-cabecera">
        <div class="juego-cabecera-fila">
            <div class="seccion-cabecera-top">
                <span class="seccion-icono seccion-icono-turquesa" aria-hidden="true">
                    <svg class="ic"><use href="#ic-mando"/></svg>
                </span>
                <div class="seccion-titulos">
                    <span class="seccion-ceja">Arena cooperativa</span>
                    <h2 id="titulo-juego">Valle Chispa</h2>
                </div>
            </div>

            <div class="juego-herramientas">
                <button type="button" class="btn-icono" id="btnJuegoMusica" aria-label="Música ambiental" aria-pressed="true" title="Música ambiental (M)">
                    <svg class="ic ic-musica-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M9 18V5l12-2v13"/>
                        <circle cx="6" cy="18" r="3"/>
                        <circle cx="18" cy="16" r="3"/>
                    </svg>
                    <svg class="ic ic-musica-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M9 18V5l12-2v13"/>
                        <circle cx="6" cy="18" r="3"/>
                        <circle cx="18" cy="16" r="3"/>
                        <line x1="3" y1="3" x2="21" y2="21"/>
                    </svg>
                </button>
                <button type="button" class="btn-icono" id="btnJuegoSonido" aria-label="Efectos de sonido" aria-pressed="true" title="Efectos de sonido">
                    <svg class="ic ic-sonido-on" aria-hidden="true"><use href="#ic-sonido"/></svg>
                    <svg class="ic ic-sonido-off" aria-hidden="true"><use href="#ic-silencio"/></svg>
                </button>
                <button type="button" class="btn-icono" id="btnJuegoTutorial" aria-label="Ver tutorial rápido" title="Cómo jugar">
                    <svg class="ic" aria-hidden="true"><use href="#ic-ayuda"/></svg>
                </button>
                <button type="button" class="btn-icono" id="btnJuegoPantalla" aria-label="Pantalla completa del juego" aria-pressed="false" title="Pantalla completa">
                    <svg class="ic" aria-hidden="true"><use href="#ic-expandir"/></svg>
                </button>
            </div>
        </div>

        <div class="juego-chips-fila">
            <button type="button" class="chip chip-turquesa chip-online-btn" id="juegoOnlineChip" aria-expanded="false" aria-controls="juegoSalaPanel" title="Ver quién está jugando en la arena">
                <svg class="ic ic-mini" aria-hidden="true"><use href="#ic-grupo"/></svg>
                <span>En línea: <strong id="juegoOnline">—</strong></span>
            </button>
            <span class="chip chip-evento-juego" id="juegoEventoChip" hidden></span>
            <span class="chip chip-directo-juego" id="juegoBonoVivo" <?= $enVivo ? '' : 'hidden' ?>>
                <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-corona"/></svg>
                <span>XP ×2 · Jefe Dorado</span>
            </span>
        </div>

        <p class="seccion-desc">Juego multijugador cooperativo de la comunidad. Explora 5 zonas, elige tu estilo al nivel 5, cumple metas y vence al jefe gigante en equipo.</p>

        <div class="juego-sala-panel" id="juegoSalaPanel" role="region" aria-label="Jugadores en la arena" hidden>
            <div class="juego-sala-cab">
                <strong id="juegoSalaTitulo">En la arena ahora</strong>
                <button type="button" class="btn btn-secundario btn-compacto" id="btnRefrescarSala">Actualizar</button>
            </div>
            <p class="juego-sala-resumen" id="juegoSalaResumen" hidden></p>
            <ul class="juego-sala-lista" id="listaSalaJuego"></ul>
        </div>
    </div>

    <!-- Aviso de estado de conexión (la web sigue funcionando si el juego no responde) -->
    <div class="juego-alerta" id="juegoAvisoConexion" role="status" hidden>
        <div class="juego-alerta-texto">
            <strong id="juegoAvisoTitulo">Conectando con Valle Chispa…</strong>
            <span id="juegoAvisoDetalle">Si el servidor no responde, puedes seguir usando el resto de la web sin problema.</span>
        </div>
        <button type="button" class="btn btn-secundario btn-compacto" id="btnJuegoReintentar">Reintentar</button>
    </div>

    <!-- Escenario principal de juego -->
    <div class="escenario-juego" id="escenarioJuego">
        <canvas id="juegoCanvas" width="900" height="560" role="img" aria-label="Arena multijugador Valle Chispa. En celular arrastra con un dedo; en teclado usa WASD o flechas para moverte, Espacio para Impulso, E para Onda Chispa, R para respuesta rápida, M para música y teclas 1 a 8 para emotes."></canvas>

        <!-- HUD superior compacto -->
        <div class="hud-superior" id="juegoHud" hidden>
            <div class="hud-perfil">
                <span class="hud-nivel" id="hudNivel">Nv. 1</span>
                <div class="hud-barras">
                    <div class="barra-hud barra-vida" role="progressbar" aria-label="Vida" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100">
                        <span class="barra-relleno" id="hudVidaBarra" style="width:100%"></span>
                        <small id="hudVidaTexto">100/100</small>
                    </div>
                    <div class="barra-hud barra-xp" role="progressbar" aria-label="Experiencia" aria-valuemin="0" aria-valuemax="85" aria-valuenow="0">
                        <span class="barra-relleno" id="hudXpBarra" style="width:0%"></span>
                        <small id="hudXpTexto">0/85 XP</small>
                    </div>
                </div>
            </div>

            <div class="hud-centro">
                <div class="hud-jefe-espera" id="hudJefeEspera">
                    <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-corona"/></svg>
                    <span>Jefe en <strong id="hudJefeReloj">--:--</strong></span>
                </div>
                <div class="hud-jefe-vivo" id="hudJefeBarraCaja" hidden>
                    <div class="hud-jefe-nombre" id="hudJefeNombre">Coloso Umbral</div>
                    <div class="barra-hud barra-jefe" role="progressbar" aria-label="Vida del jefe" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100">
                        <span class="barra-relleno" id="hudJefeBarra" style="width:100%"></span>
                        <small id="hudJefeHp"></small>
                    </div>
                </div>
            </div>

            <div class="hud-derecha">
                <button type="button" class="hud-chispas" id="btnHudChispas" title="Chispas: toca para ver mejoras y estilo" aria-label="Ver mejoras y chispas">
                    <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-chispa"/></svg>
                    <strong id="hudChispas">0</strong>
                </button>
                <button type="button" class="hud-btn-salir-fs" id="btnSalirFs" aria-label="Salir de pantalla completa" hidden>
                    <svg class="ic" aria-hidden="true"><use href="#ic-cerrar"/></svg>
                </button>
            </div>
        </div>

        <!-- Fila compacta: objetivo activo, zona actual, meta en equipo, bono de equipo y combo -->
        <div class="hud-objetivo-fila" id="hudObjetivoCaja" hidden>
            <button type="button" class="hud-objetivo" id="hudObjetivoTexto"></button>
            <button type="button" class="hud-zona" id="hudZonaChip" title="Toca para ver el bono de esta zona" hidden>Plaza Central</button>
            <button type="button" class="hud-meta" id="hudMetaChip" title="Toca para ver la meta en equipo actual" hidden></button>
            <button type="button" class="hud-equipo" id="hudEquipoChip" title="Toca para ver con quién haces equipo" hidden></button>
            <span class="hud-combo" id="hudCombo" hidden></span>
        </div>

        <!-- Celebración de subida de nivel / cofre diario -->
        <div class="juego-celebracion" id="juegoCelebracion" role="status" aria-live="polite" hidden>
            <strong id="celebracionTitulo">¡NIVEL 2!</strong>
            <span id="celebracionSub">+19 chispas · Vida restaurada</span>
        </div>

        <!-- Notificaciones flotantes compactas con auto-cierre -->
        <div class="juego-avisos" id="juegoAvisos" role="status" aria-live="polite" aria-relevant="additions"></div>

        <!-- Pista breve para el primer movimiento de un jugador nuevo -->
        <div class="hud-pista-inicio" id="hudPistaInicio" role="status" aria-live="polite" hidden></div>

        <!-- Ayuda discreta de teclado (solo visible en escritorio con puntero fino) -->
        <div class="hud-teclas-ayuda" id="hudTeclas" aria-hidden="true" hidden>
            <span><kbd>WASD</kbd> / <kbd>↑↓←→</kbd> Mover</span>
            <span><kbd>Espacio</kbd> Impulso</span>
            <span><kbd>E</kbd> Onda</span>
            <span><kbd>1-8</kbd> Emotes</span>
            <span><kbd>M</kbd> Música</span>
        </div>

        <!-- Barra de emotes seguros (sin chat libre) y respuesta rápida de saludo -->
        <div class="hud-emotes" id="hudEmotesCaja" hidden>
            <div class="hud-emotes-fila">
                <button type="button" class="btn-emote-toggle" id="btnEmotesAbrir" aria-label="Emotes rápidos (teclas 1 a 8)" aria-controls="emotesBandeja" aria-expanded="false">
                    <svg class="ic" aria-hidden="true"><use href="#ic-cara"/></svg>
                    <kbd class="hab-tecla hab-tecla-emote" aria-hidden="true">1-8</kbd>
                </button>
                <button type="button" class="btn-saludo-rapido" id="btnSaludoRapido" hidden></button>
            </div>
            <div class="emotes-bandeja" id="emotesBandeja" role="group" aria-label="Frases de emotes rápidos" hidden></div>
        </div>

        <!-- Botones táctiles de habilidades (pulgar derecho) -->
        <div class="hud-habilidades" id="hudHabilidades" hidden>
            <button type="button" class="btn-habilidad btn-hab-impulso" id="btnHabImpulso" aria-label="Impulso (Espacio)">
                <svg class="ic" aria-hidden="true"><use href="#ic-rayo"/></svg>
                <span class="hab-nombre">Impulso</span>
                <kbd class="hab-tecla" aria-hidden="true">Espacio</kbd>
                <span class="hab-cd" id="cdImpulso" aria-hidden="true" hidden></span>
            </button>
            <button type="button" class="btn-habilidad btn-hab-nova" id="btnHabNova" aria-label="Onda Chispa (E)">
                <svg class="ic" aria-hidden="true"><use href="#ic-onda"/></svg>
                <span class="hab-nombre">Onda</span>
                <kbd class="hab-tecla" aria-hidden="true">E</kbd>
                <span class="hab-cd" id="cdNova" aria-hidden="true" hidden></span>
            </button>
        </div>

        <!-- Aviso de conexión visible también en pantalla completa -->
        <div class="juego-alerta-fs" id="juegoAvisoFs" role="status" hidden>
            <span id="juegoAvisoFsTexto">Sin conexión con Valle Chispa…</span>
            <button type="button" class="btn btn-secundario btn-compacto" id="btnJuegoReintentarFs">Reintentar</button>
        </div>

        <!-- Botón de salida de pantalla completa cuando el HUD está oculto o cubierto -->
        <button type="button" class="btn-salir-fs-capa" id="btnSalirFsCapa" aria-label="Salir de pantalla completa" hidden>
            <svg class="ic" aria-hidden="true"><use href="#ic-cerrar"/></svg>
        </button>

        <!-- Pantalla de entrada (apodo o recuperar cuenta) -->
        <div class="juego-capa" id="juegoEntrada">
            <div class="juego-modal-card">
                <div class="juego-modal-logo" aria-hidden="true">
                    <canvas id="previewEntrada" width="96" height="96"></canvas>
                </div>
                <h3>Entra a Valle Chispa</h3>
                <p id="ayudaEntradaJuego">Sin contraseñas ni correo. Elige un apodo amigable (3 a 16 caracteres) y juega al instante con la comunidad.</p>

                <form id="formEntrarJuego" class="juego-form" autocomplete="off">
                    <label for="inputApodoInicial" class="sr-only">Tu apodo</label>
                    <input
                        id="inputApodoInicial"
                        name="apodo"
                        type="text"
                        minlength="3"
                        maxlength="16"
                        placeholder="Tu apodo (ej. ChispaAndina)"
                        inputmode="text"
                        enterkeyhint="go"
                        spellcheck="false"
                        aria-describedby="ayudaEntradaJuego errorEntrada"
                    >
                    <p class="form-error" id="errorEntrada" role="alert" hidden></p>
                    <button type="submit" class="btn btn-primario btn-ancho" id="btnEntrarJuego">Jugar ahora</button>
                </form>

                <details class="recup-desplegable">
                    <summary>¿Ya jugabas en otro dispositivo? Usa tu código</summary>
                    <form id="formRecuperarInicial" class="juego-form" autocomplete="off">
                        <label for="inputCodigoInicial" class="sr-only">Código de recuperación</label>
                        <input
                            id="inputCodigoInicial"
                            type="text"
                            maxlength="32"
                            placeholder="XXXX-XXXX-XXXX"
                            autocapitalize="characters"
                            spellcheck="false"
                            aria-describedby="errorEntrada"
                        >
                        <button type="submit" class="btn btn-secundario btn-ancho">Recuperar progreso</button>
                    </form>
                </details>
            </div>
        </div>

        <!-- Tutorial rápido de 10 segundos (primera vez) -->
        <div class="juego-capa" id="juegoTutorial" role="dialog" aria-modal="true" aria-labelledby="tituloTutorial" hidden>
            <div class="juego-modal-card tutorial-card">
                <span class="chip chip-turquesa">Guía en 10 segundos</span>
                <h3 id="tituloTutorial">Cómo jugar Valle Chispa</h3>
                <ol class="tutorial-pasos">
                    <li>
                        <strong><span aria-hidden="true">1. </span>Muévete y explora el valle</strong>
                        <span>Arrastra con un dedo (en teclado usa WASD o flechas). Tu Chispín ataca solo y las 4 zonas exteriores dan bonos y <strong>Destellos</strong> dorados.</span>
                    </li>
                    <li>
                        <strong><span aria-hidden="true">2. </span>Impulso y Onda</strong>
                        <span><strong>Impulso</strong> (Espacio) esquiva ataques rojos con bono de <strong>Esquive</strong>; <strong>Onda</strong> (E) daña enemigos, cura y reanima aliados caídos con XP extra.</span>
                    </li>
                    <li>
                        <strong><span aria-hidden="true">3. </span>Mejora, equipa y juega en equipo</strong>
                        <span>Gasta chispas en mejoras y mascotas. Al nivel 5 eliges estilo; juega cerca de otros o responde emotes para ganar hasta <strong>+25% XP</strong> (<strong>×2</strong> en vivo).</span>
                    </li>
                </ol>
                <button type="button" class="btn btn-primario btn-ancho" id="btnCerrarTutorial">¡Entendido, a jugar!</button>
            </div>
        </div>
    </div>

    <!-- Panel inferior de progreso, mejoras, aspectos, misiones, logros, ranking y cuenta -->
    <div class="juego-panel-progreso" id="juegoPanelProgreso">
        <div class="juego-tabs" role="tablist" aria-label="Menú de progreso de Valle Chispa">
            <button type="button" role="tab" class="juego-tab" id="tab-btn-mejoras" data-tab="mejoras" aria-controls="tab-mejoras" aria-selected="true" tabindex="0"><svg class="ic ic-mini" aria-hidden="true"><use href="#ic-chispa"/></svg><span>Mejoras</span></button>
            <button type="button" role="tab" class="juego-tab" id="tab-btn-aspectos" data-tab="aspectos" aria-controls="tab-aspectos" aria-selected="false" tabindex="-1"><svg class="ic ic-mini" aria-hidden="true"><use href="#ic-paleta"/></svg><span>Aspectos</span></button>
            <button type="button" role="tab" class="juego-tab" id="tab-btn-misiones" data-tab="misiones" aria-controls="tab-misiones" aria-selected="false" tabindex="-1"><svg class="ic ic-mini" aria-hidden="true"><use href="#ic-calendario"/></svg><span>Misiones</span></button>
            <button type="button" role="tab" class="juego-tab" id="tab-btn-logros" data-tab="logros" aria-controls="tab-logros" aria-selected="false" tabindex="-1"><svg class="ic ic-mini" aria-hidden="true"><use href="#ic-trofeo"/></svg><span>Logros</span></button>
            <button type="button" role="tab" class="juego-tab" id="tab-btn-ranking" data-tab="ranking" aria-controls="tab-ranking" aria-selected="false" tabindex="-1"><svg class="ic ic-mini" aria-hidden="true"><use href="#ic-medalla"/></svg><span>Ranking</span></button>
            <button type="button" role="tab" class="juego-tab" id="tab-btn-cuenta" data-tab="cuenta" aria-controls="tab-cuenta" aria-selected="false" tabindex="-1"><svg class="ic ic-mini" aria-hidden="true"><use href="#ic-llave"/></svg><span>Cuenta</span></button>
        </div>

        <div class="juego-tab-cuerpo" id="tab-mejoras" role="tabpanel" aria-labelledby="tab-btn-mejoras">
            <div class="estilo-bloque" id="cajaEstiloJuego" hidden></div>
            <div class="atributos-resumen" id="resumenAtributosJuego" hidden></div>
            <div class="mejoras-lista" id="listaMejoras">
                <p class="vacio-juego">Entra a la arena para ver tus mejoras y chispas.</p>
            </div>
        </div>

        <div class="juego-tab-cuerpo" id="tab-aspectos" role="tabpanel" aria-labelledby="tab-btn-aspectos" hidden>
            <div class="aspectos-cabecera">
                <div class="aspectos-preview-col">
                    <div class="aspectos-preview">
                        <canvas id="previewAspecto" width="112" height="112" role="img" aria-label="Vista previa de tu Chispín"></canvas>
                    </div>
                    <small class="aspectos-preview-nota" id="previewAspectoNota">Tu Chispín</small>
                </div>
                <div class="aspectos-subtabs-col">
                    <div class="aspectos-subtabs" id="aspectosSubtabs" role="group" aria-label="Categorías de aspectos">
                        <button type="button" class="subtab-btn" data-cat="color" aria-pressed="true">Colores</button>
                        <button type="button" class="subtab-btn" data-cat="sombrero" aria-pressed="false">Sombreros</button>
                        <button type="button" class="subtab-btn" data-cat="aura" aria-pressed="false">Auras</button>
                        <button type="button" class="subtab-btn" data-cat="mascota" aria-pressed="false">Mascotas</button>
                    </div>
                    <p class="panel-resumen-conteo" id="resumenAspectos" hidden></p>
                </div>
            </div>
            <div class="aspectos-rejilla" id="listaAspectos">
                <p class="vacio-juego">Entra a la arena para ver y probar colores, sombreros, auras y mascotas.</p>
            </div>
        </div>

        <div class="juego-tab-cuerpo" id="tab-misiones" role="tabpanel" aria-labelledby="tab-btn-misiones" hidden>
            <div class="meta-equipo-caja" id="metaEquipoCaja" hidden></div>
            <div class="evento-semanal-caja" id="eventoSemanalCaja" hidden></div>
            <div class="racha-resumen" id="resumenRacha" hidden></div>
            <div class="racha-calendario" id="rachaCalendario" role="region" aria-label="Recompensas de racha de 7 días" hidden></div>
            <div class="cofre-diario-caja" id="cofreDiarioCaja" hidden></div>
            <div class="misiones-lista" id="listaMisiones">
                <p class="vacio-juego">Entra a la arena para ver tus misiones diarias, racha y cofre.</p>
            </div>
            <div class="zonas-mapa-guia" id="guiaZonasJuego" role="region" aria-label="Zonas y bonos del valle" hidden></div>
        </div>

        <div class="juego-tab-cuerpo" id="tab-logros" role="tabpanel" aria-labelledby="tab-btn-logros" hidden>
            <p class="panel-resumen-conteo" id="resumenLogros" hidden></p>
            <div class="logros-rejilla" id="listaLogros">
                <p class="vacio-juego">Entra a la arena para ver y desbloquear tus logros.</p>
            </div>
        </div>

        <div class="juego-tab-cuerpo" id="tab-ranking" role="tabpanel" aria-labelledby="tab-btn-ranking" hidden>
            <div class="ranking-juego-barra">
                <div class="ranking-juego-modos" role="group" aria-label="Tipo de ranking">
                    <button type="button" class="subtab-btn" data-rank="semanal" aria-pressed="true" aria-label="Ranking semanal (hora de Bolivia)">Semanal (BO)</button>
                    <button type="button" class="subtab-btn" data-rank="historico" aria-pressed="false">Histórico</button>
                </div>
                <button type="button" class="btn btn-secundario btn-compacto" id="btnRefrescarRanking">Actualizar</button>
            </div>
            <p class="mi-puesto-nota" id="miPuestoNota" hidden></p>
            <ol class="ranking-juego-lista" id="listaRankingJuego">
                <li class="vacio-juego">Entra a la arena para ver el ranking semanal y el histórico.</li>
            </ol>
        </div>

        <div class="juego-tab-cuerpo" id="tab-cuenta" role="tabpanel" aria-labelledby="tab-btn-cuenta" hidden>
            <div class="cuenta-rejilla">
                <div class="cuenta-bloque">
                    <h3>Cambiar apodo</h3>
                    <form id="formCambiarApodo" class="cuenta-form" autocomplete="off">
                        <label for="inputNuevoApodo" class="sr-only">Nuevo apodo</label>
                        <input id="inputNuevoApodo" type="text" minlength="3" maxlength="16" placeholder="Nuevo apodo" spellcheck="false" aria-describedby="ayudaApodoCuenta">
                        <button type="submit" class="btn btn-secundario btn-compacto">Guardar</button>
                    </form>
                    <p class="cuenta-ayuda" id="ayudaApodoCuenta">De 3 a 16 caracteres, sin correo ni contraseña. Protegemos a todos con filtro de apodos y emotes fijos.</p>
                </div>

                <div class="cuenta-bloque">
                    <h3>
                        <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-llave"/></svg>
                        <span>Código de recuperación</span>
                    </h3>
                    <p class="cuenta-ayuda">Guárdalo en un lugar seguro para llevar tu progreso a otro celular o navegador.</p>
                    <div class="codigo-caja" id="cajaCodigoRecup" hidden>
                        <code id="textoCodigoRecup">----</code>
                        <button type="button" class="btn btn-secundario btn-compacto" id="btnCopiarCodigo">Copiar</button>
                    </div>
                    <button type="button" class="btn btn-secundario btn-compacto" id="btnGenerarCodigo">Generar nuevo código</button>
                </div>

                <div class="cuenta-bloque">
                    <h3>Pasar progreso desde otro dispositivo</h3>
                    <form id="formRecuperarPanel" class="cuenta-form" autocomplete="off">
                        <label for="inputCodigoPanel" class="sr-only">Código de recuperación</label>
                        <input id="inputCodigoPanel" type="text" maxlength="32" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" spellcheck="false" aria-describedby="ayudaCodigoPanel">
                        <button type="submit" class="btn btn-primario btn-compacto">Cargar</button>
                    </form>
                    <p class="cuenta-ayuda" id="ayudaCodigoPanel">Escribe tu código de 12 caracteres (XXXX-XXXX-XXXX) para cargar tu avance en este dispositivo.</p>
                </div>
            </div>
        </div>
    </div>
</section>
