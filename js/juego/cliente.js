// Cliente multijugador en tiempo real de Valle Chispa (interpolacion, joystick tactil,
// zonas, estilo Nv.5, mascotas con efecto, eventos semanales, musica ambiental y HUD compacto).
(() => {
    'use strict';

    const canvas = document.getElementById('juegoCanvas');
    const escenario = document.getElementById('escenarioJuego');
    if (!canvas || !escenario || !window.ValleArte) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const Arte = window.ValleArte;
    const AudioFx = window.ValleAudio || {
        activar() {},
        estaActivo: () => false,
        activarMusica() {},
        estaMusicaActiva: () => false,
        iniciarMusica() {},
        detenerMusica() {},
        pausarMusica() {},
        fijarAmbiente() {},
        desbloquear() {},
        tocar() {},
    };

    const CLAVE_TOKEN = 'valle_chispa_token';
    const CLAVE_TUTORIAL = 'valle_chispa_tutorial';
    const esDispositivoModesto = Boolean(
        typeof navigator !== 'undefined' && (
            (navigator.deviceMemory > 0 && navigator.deviceMemory <= 3)
            || (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4)
            || (navigator.connection && navigator.connection.saveData)
        )
    );
    const MAX_DPR = esDispositivoModesto ? 1.25 : 1.5;
    const MAX_PARTICULAS = esDispositivoModesto ? 55 : 90;
    const MAX_MOTAS = esDispositivoModesto ? 8 : 14;
    const DASH_VACIO = [];
    const DASH_10_7 = [10, 7];
    const DASH_8_6 = [8, 6];
    const DASH_6_6 = [6, 6];
    const DIR_ZONAS = ['Centro', '↖ NO', '↗ NE', '↙ SO', '↘ SE'];

    // Elementos de interfaz
    const elOnline = document.getElementById('juegoOnline');
    const elBonoVivo = document.getElementById('juegoBonoVivo');
    const elEventoChip = document.getElementById('juegoEventoChip');
    const elAvisoConexion = document.getElementById('juegoAvisoConexion');
    const elAvisoTitulo = document.getElementById('juegoAvisoTitulo');
    const elAvisoDetalle = document.getElementById('juegoAvisoDetalle');
    const btnReintentar = document.getElementById('btnJuegoReintentar');
    const elAvisoFs = document.getElementById('juegoAvisoFs');
    const elAvisoFsTexto = document.getElementById('juegoAvisoFsTexto');
    const btnReintentarFs = document.getElementById('btnJuegoReintentarFs');

    const elHud = document.getElementById('juegoHud');
    const elNivel = document.getElementById('hudNivel');
    const elVidaBarra = document.getElementById('hudVidaBarra');
    const elVidaTexto = document.getElementById('hudVidaTexto');
    const elXpBarra = document.getElementById('hudXpBarra');
    const elXpTexto = document.getElementById('hudXpTexto');
    const elChispas = document.getElementById('hudChispas');
    const btnHudChispas = document.getElementById('btnHudChispas');
    const elJefeEspera = document.getElementById('hudJefeEspera');
    const elJefeReloj = document.getElementById('hudJefeReloj');
    const elJefeBarraCaja = document.getElementById('hudJefeBarraCaja');
    const elJefeNombre = document.getElementById('hudJefeNombre');
    const elJefeBarra = document.getElementById('hudJefeBarra');
    const elJefeHp = document.getElementById('hudJefeHp');

    const elObjetivoCaja = document.getElementById('hudObjetivoCaja');
    const elObjetivoTexto = document.getElementById('hudObjetivoTexto');
    const elZonaChip = document.getElementById('hudZonaChip');
    const elEquipoChip = document.getElementById('hudEquipoChip');
    const elCombo = document.getElementById('hudCombo');
    const elTeclasAyuda = document.getElementById('hudTeclas');

    const elCelebracion = document.getElementById('juegoCelebracion');
    const elCelebracionTitulo = document.getElementById('celebracionTitulo');
    const elCelebracionSub = document.getElementById('celebracionSub');

    const elAvisos = document.getElementById('juegoAvisos');
    const elPistaInicio = document.getElementById('hudPistaInicio');

    const elEmotesCaja = document.getElementById('hudEmotesCaja');
    const btnEmotesAbrir = document.getElementById('btnEmotesAbrir');
    const elEmotesBandeja = document.getElementById('emotesBandeja');

    const elHabilidades = document.getElementById('hudHabilidades');
    const btnHabImpulso = document.getElementById('btnHabImpulso');
    const btnHabNova = document.getElementById('btnHabNova');
    const elCdImpulso = document.getElementById('cdImpulso');
    const elCdNova = document.getElementById('cdNova');

    const elEntrada = document.getElementById('juegoEntrada');
    const formEntrar = document.getElementById('formEntrarJuego');
    const inputApodoIni = document.getElementById('inputApodoInicial');
    const errorEntrada = document.getElementById('errorEntrada');
    const formRecupIni = document.getElementById('formRecuperarInicial');
    const inputCodigoIni = document.getElementById('inputCodigoInicial');

    const elTutorial = document.getElementById('juegoTutorial');
    const btnCerrarTutorial = document.getElementById('btnCerrarTutorial');
    const btnAbrirTutorial = document.getElementById('btnJuegoTutorial');
    const btnSonido = document.getElementById('btnJuegoSonido');
    const btnMusica = document.getElementById('btnJuegoMusica');
    const btnPantalla = document.getElementById('btnJuegoPantalla');
    const btnSalirFs = document.getElementById('btnSalirFs');
    const btnSalirFsCapa = document.getElementById('btnSalirFsCapa');

    const previewEntrada = document.getElementById('previewEntrada');
    const previewAspecto = document.getElementById('previewAspecto');
    const elPreviewNota = document.getElementById('previewAspectoNota');
    const elResumenAspectos = document.getElementById('resumenAspectos');
    const elResumenLogros = document.getElementById('resumenLogros');

    // Estado de red y del mundo
    const TIMEOUT_CONEXION_MS = 10000;
    const TIMEOUT_SILENCIO_WS_MS = 12000;
    const WS_CLOSING = typeof WebSocket !== 'undefined' && typeof WebSocket.CLOSING === 'number' ? WebSocket.CLOSING : 2;
    let ws = null;
    let conectado = false;
    let autenticado = false;
    let tokenSesion = '';
    let esperaReconexionMs = 1500;
    let reconexionPendiente = false;
    let pausaManualPorCodigo = false;
    let estuvoOffline = false;
    let ultimoMensajeServidorMs = 0;
    let graciaConexionHastaMs = 0;
    let timerReconexion = null;
    let timerVigilia = null;
    let timerCelebracion = null;
    let timerAjusteFs = null;
    let timerOrientacion1 = null;
    let timerOrientacion2 = null;
    let rafAjusteCanvas = 0;
    let pausadoEnServidor = false;
    let eraActivoVisual = false;
    let modoEntradaPendiente = null; // { tipo: 'hola'|'recuperar', ... }
    const miniAspectoCache = new Map();

    let catalogo = null;
    let perfil = null;
    let rankings = null;
    let enVivoJuego = document.body.dataset.enVivo === '1';
    let mapaRadio = 1150;
    let tabActivo = 'mejoras';
    const panelesSucios = new Set(['mejoras', 'aspectos', 'misiones', 'logros', 'ranking']);
    let catAspectoActual = 'color';
    let modoRankingActual = 'semanal';
    let ultimoCodigoMostrado = '';
    let ultimoAvisoTexto = '';
    let ultimoAvisoMs = 0;
    let snapSeq = 0;
    let ultimoEventoSemId = '';
    const hudCache = Object.create(null);
    const optsRemoto = {
        id: 0, apodo: '', nivel: 1, colorIdx: 0, sombreroIdx: 0, auraIdx: 0, mascotaIdx: 0,
        hp: 1, mhp: 1, flags: 0, dirX: 0, dirY: 0, mov: 0, emoteTexto: '',
    };

    const yo = {
        x: 0,
        y: 0,
        tx: 0,
        ty: 0,
        dirX: 0,
        dirY: 0,
        mov: 0,
        hp: 100,
        mhp: 100,
        cd1: 0,
        cd2: 0,
        flags: 0,
        combo: 0,
        aliadosCerca: 0,
        zonaIdx: 0,
        listo: false,
    };
    const camara = { x: 0, y: 0 };
    const metas = new Map(); // id -> { apodo, nivel, colorIdx, sombreroIdx, auraIdx, mascotaIdx }
    const remotos = new Map(); // id -> { x, y, tx, ty, dirX, dirY, mov, hp, mhp, flags, visto }
    const lejanos = []; // [x, y] de aliados fuera del AOI para el radar del minimapa
    const monstruos = new Map(); // id -> { tipo, x, y, tx, ty, hp, mhp, flags, visto }
    const cristales = new Map(); // id -> { tipo, x, y }
    const proyectiles = new Map(); // id -> { x, y, tx, ty, vx, vy, dorado, visto }
    const emotesActivos = new Map(); // pid -> { texto, hasta }
    const efectos = []; // rayos, ondas, numeros de dano, telegrafos
    const particulas = []; // chispas y confeti locales (acotadas a 90)
    const motasAmbiente = []; // motitas ambientales ligeras por zona (acotadas a 14)
    let jefe = null;
    let jefeAnteriorActivo = false;
    let jefeAnteriorFuria = false;
    let destello = null;
    let destelloAnteriorZona = -1;
    let tutorialAbierto = false;
    let avisoTrasTutorial = '';
    const colaCelebraciones = [];
    let pistaInicioActiva = false;
    let origenPistaListo = false;
    let origenPistaX = 0;
    let origenPistaY = 0;
    let objetivoTabAccion = '';
    let previewAspectoTemp = null;
    let afkAvisado = false;
    let danoFlashHasta = 0;
    let sacudidaHasta = 0;
    let sacudidaAmp = 0;
    let comboHastaMs = 0;
    let koHastaMs = 0;
    let timerSaludoEmote = null;
    let zonaAnteriorIdx = -1;
    let ultimoAvisoZonaMs = 0;
    let timerPreviewEntrada = null;

    // Controles (teclado + joystick tactil)
    const teclas = new Set();
    const joy = { activo: false, pointerId: null, origenX: 0, origenY: 0, puntaX: 0, puntaY: 0, radio: 52, dx: 0, dy: 0 };
    let ultimoEnvioInMs = 0;
    let ultDx = 0;
    let ultDy = 0;

    // Bucle y tamano
    let enPantalla = false;
    let animId = 0;
    let ultimoFrameMs = 0;
    let anchoLogico = 900;
    let altoLogico = 500;
    let dprActual = 1;
    let hudAbajoPx = 68;
    let emotesMapa = new Map();

    const EQUIPO_ENTRADA = { color: 'turquesa', sombrero: 'chullo', aura: 'brisa', mascota: 'estrella' };

    function prefiereMenosMovimiento() {
        return Boolean(typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function detenerPreviewEntrada() {
        if (timerPreviewEntrada) {
            clearInterval(timerPreviewEntrada);
            timerPreviewEntrada = null;
        }
    }

    function sincronizarPreviewEntrada() {
        const visible = Boolean(previewEntrada && elEntrada && !elEntrada.hidden && !autenticado && !document.hidden && (enPantalla || expandido));
        if (!visible || prefiereMenosMovimiento()) {
            detenerPreviewEntrada();
            return;
        }
        if (timerPreviewEntrada) return;
        timerPreviewEntrada = setInterval(() => {
            if (!elEntrada || elEntrada.hidden || autenticado || document.hidden || (!enPantalla && !expandido)) {
                detenerPreviewEntrada();
                return;
            }
            Arte.dibujarPreviewChispin(previewEntrada, EQUIPO_ENTRADA, performance.now() / 1000);
        }, 90);
    }

    function activarSacudida(amp, durMs = 180) {
        if (!debeEstarActivo() || prefiereMenosMovimiento()) return;
        const ahora = performance.now();
        sacudidaAmp = Math.min(6, Math.max(sacudidaAmp, amp));
        sacudidaHasta = Math.max(sacudidaHasta, ahora + durMs);
    }

    // Dibujo inicial de la criatura de entrada
    Arte.dibujarPreviewChispin(previewEntrada, EQUIPO_ENTRADA, 0);

    // Desbloqueo continuo de WebAudio tras interrupciones en iOS / TikTok WebView
    const desbloquearAudioUsuario = () => AudioFx.desbloquear();
    window.addEventListener('touchstart', desbloquearAudioUsuario, { passive: true });
    window.addEventListener('pointerdown', desbloquearAudioUsuario, { passive: true });

    function leerTokenGuardado() {
        if (tokenSesion) return tokenSesion;
        try {
            tokenSesion = localStorage.getItem(CLAVE_TOKEN) || '';
        } catch {
            tokenSesion = '';
        }
        return tokenSesion;
    }

    function guardarToken(token) {
        tokenSesion = String(token || '');
        try {
            localStorage.setItem(CLAVE_TOKEN, tokenSesion);
        } catch {
            // WebView sin almacenamiento persistente: se conserva en memoria de sesión.
        }
    }

    function tieneSesionPendiente() {
        return Boolean(leerTokenGuardado() || modoEntradaPendiente);
    }

    function limpiarTimerReconexion() {
        if (timerReconexion) {
            clearTimeout(timerReconexion);
            timerReconexion = null;
        }
    }

    function cerrarEmotes() {
        if (elEmotesBandeja && !elEmotesBandeja.hidden) {
            elEmotesBandeja.hidden = true;
            if (btnEmotesAbrir) btnEmotesAbrir.setAttribute('aria-expanded', 'false');
        }
    }

    function textoSeguro(valor, maxLen = 160) {
        return String(valor ?? '')
            .replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, '')
            .slice(0, maxLen);
    }

    function colorCssSeguro(hex, respaldo = '#2dd4c5') {
        return typeof hex === 'string' && /^#[0-9a-f]{3,8}$/i.test(hex) ? hex : respaldo;
    }

    function nodo(tag, clase, texto) {
        const n = document.createElement(tag);
        if (clase) n.className = clase;
        if (texto !== undefined) n.textContent = textoSeguro(texto, 240);
        return n;
    }

    function iconoSvg(id, clase = 'ic ic-peq') {
        if (typeof document.createElementNS !== 'function') return nodo('span', clase);
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('class', clase);
        svg.setAttribute('aria-hidden', 'true');
        const use = document.createElementNS(ns, 'use');
        use.setAttribute('href', `#${id}`);
        svg.append(use);
        return svg;
    }

    function limpiarVisualesTransitorios() {
        efectos.length = 0;
        particulas.length = 0;
        motasAmbiente.length = 0;
        emotesActivos.clear();
        danoFlashHasta = 0;
        sacudidaHasta = 0;
        sacudidaAmp = 0;
    }

    function limpiarEstadoMundo() {
        yo.listo = false;
        yo.dirX = 0;
        yo.dirY = 0;
        yo.mov = 0;
        yo.combo = 0;
        yo.flags = 0;
        yo.aliadosCerca = 0;
        yo.zonaIdx = 0;
        zonaAnteriorIdx = -1;
        ultimoAvisoZonaMs = 0;
        afkAvisado = false;
        comboHastaMs = 0;
        koHastaMs = 0;
        if (timerSaludoEmote) {
            clearTimeout(timerSaludoEmote);
            timerSaludoEmote = null;
        }
        if (btnEmotesAbrir && btnEmotesAbrir.classList) btnEmotesAbrir.classList.remove('con-saludo');
        if (elHabilidades && elHabilidades.classList) elHabilidades.classList.remove('en-ko');
        ultimoEventoSemId = '';
        for (const k in hudCache) delete hudCache[k];
        pausadoEnServidor = false;
        eraActivoVisual = false;
        remotos.clear();
        lejanos.length = 0;
        monstruos.clear();
        cristales.clear();
        proyectiles.clear();
        metas.clear();
        limpiarVisualesTransitorios();
        jefe = null;
        jefeAnteriorActivo = false;
        jefeAnteriorFuria = false;
        destello = null;
        destelloAnteriorZona = -1;
        avisoTrasTutorial = '';
        colaCelebraciones.length = 0;
        if (timerCelebracion) {
            clearTimeout(timerCelebracion);
            timerCelebracion = null;
        }
        if (elCelebracion) elCelebracion.hidden = true;
        pistaInicioActiva = false;
        origenPistaListo = false;
        if (elPistaInicio) {
            elPistaInicio.hidden = true;
            elPistaInicio.classList.remove('oculto-por-aviso');
        }
        if (elAvisos) elAvisos.replaceChildren();
        cerrarEmotes();
        if (elCdImpulso) elCdImpulso.hidden = true;
        if (elCdNova) elCdNova.hidden = true;
        if (btnHabImpulso && btnHabImpulso.classList) {
            btnHabImpulso.classList.remove('en-recarga', 'recien-lista');
        }
        if (btnHabNova && btnHabNova.classList) {
            btnHabNova.classList.remove('en-recarga', 'recien-lista');
        }
        previewAspectoTemp = null;
        ultDx = 0;
        ultDy = 0;
        teclas.clear();
        if (joy.pointerId !== null && typeof canvas.releasePointerCapture === 'function') {
            try { canvas.releasePointerCapture(joy.pointerId); } catch { /* ignore */ }
        }
        joy.activo = false;
        joy.pointerId = null;
        joy.dx = 0;
        joy.dy = 0;
    }

    function mostrarAvisoFlotante(texto) {
        if (!elAvisos || !texto || document.hidden || (!enPantalla && !expandido)) return;
        const limpio = textoSeguro(texto, 110);
        if (!limpio) return;

        const ahora = performance.now();
        // Evitar duplicados seguidos que tapan la pantalla
        if (limpio === ultimoAvisoTexto && ahora - ultimoAvisoMs < 2400) {
            return;
        }
        ultimoAvisoTexto = limpio;
        ultimoAvisoMs = ahora;

        const maxAvisos = anchoLogico < 580 ? 1 : 2;
        while (elAvisos.children.length >= maxAvisos) {
            elAvisos.firstElementChild.remove();
        }

        const item = nodo('div', 'juego-aviso-item', limpio);
        elAvisos.append(item);
        if (elPistaInicio) elPistaInicio.classList.add('oculto-por-aviso');
        let tid = null;
        const quitar = () => {
            if (tid) {
                clearTimeout(tid);
                tid = null;
            }
            if (item.parentNode) item.remove();
            if (elPistaInicio && elAvisos.children.length === 0) {
                elPistaInicio.classList.remove('oculto-por-aviso');
            }
        };
        if (!prefiereMenosMovimiento()) {
            item.addEventListener('animationend', quitar, { once: true });
        }
        tid = setTimeout(quitar, 2750);
    }

    function estaEscenarioVisible() {
        if (expandido) return true;
        const rect = escenario.getBoundingClientRect();
        return rect.height > 0 && rect.bottom > 24 && rect.top < window.innerHeight - 24;
    }

    function drenarCelebraciones() {
        if (timerCelebracion || !colaCelebraciones.length || !elCelebracion) return;
        if (document.hidden || tutorialAbierto || (!enPantalla && !expandido)) return;
        const sig = colaCelebraciones.shift();
        if (!sig) return;
        if (sig.sonido) AudioFx.tocar(sig.sonido);
        if (elCelebracionTitulo) elCelebracionTitulo.textContent = textoSeguro(sig.titulo, 64);
        if (elCelebracionSub) elCelebracionSub.textContent = textoSeguro(sig.sub, 96);
        elCelebracion.hidden = false;
        const dur = colaCelebraciones.length > 0 ? 1850 : 2300;
        timerCelebracion = setTimeout(() => {
            timerCelebracion = null;
            if (elCelebracion) elCelebracion.hidden = true;
            drenarCelebraciones();
        }, dur);
    }

    function mostrarCelebracion(titulo, sub, sonido = '') {
        if (!elCelebracion) return;
        if (colaCelebraciones.length >= 3) colaCelebraciones.shift();
        colaCelebraciones.push({ titulo, sub, sonido });
        drenarCelebraciones();
    }

    function mostrarEstadoConexion(visible, titulo, detalle) {
        if (elAvisoConexion) {
            elAvisoConexion.hidden = !visible;
            if (titulo && elAvisoTitulo) elAvisoTitulo.textContent = titulo;
            if (detalle && elAvisoDetalle) elAvisoDetalle.textContent = detalle;
        }
        if (elAvisoFs) {
            elAvisoFs.hidden = !visible;
            if (elAvisoFsTexto && (titulo || detalle)) {
                elAvisoFsTexto.textContent = titulo || detalle;
            }
        }
    }

    function actualizarBotonSonido() {
        if (!btnSonido) return;
        btnSonido.setAttribute('aria-pressed', String(AudioFx.estaActivo()));
    }

    function actualizarBotonMusica() {
        if (!btnMusica) return;
        btnMusica.setAttribute('aria-pressed', String(AudioFx.estaMusicaActiva()));
    }

    actualizarBotonSonido();
    actualizarBotonMusica();

    if (btnSonido) {
        btnSonido.addEventListener('click', () => {
            AudioFx.activar(!AudioFx.estaActivo());
            actualizarBotonSonido();
        });
    }

    function alternarMusica() {
        const nuevo = !AudioFx.estaMusicaActiva();
        AudioFx.activarMusica(nuevo);
        actualizarBotonMusica();
        if (autenticado) {
            mostrarAvisoFlotante(nuevo ? 'Música ambiental activada' : 'Música ambiental silenciada');
        }
    }

    if (btnMusica) {
        btnMusica.addEventListener('click', alternarMusica);
    }

    let expandido = false;
    let margenDerMinimapa = 0;
    let scrollAntesFs = 0;
    let ultimoHudAbajoPx = -1;

    function medirHudAbajo() {
        if (!elHud || elHud.hidden) {
            hudAbajoPx = 46;
            margenDerMinimapa = 0;
        } else {
            hudAbajoPx = Math.max(42, Math.round(elHud.offsetTop + elHud.offsetHeight + 4));
            if (expandido && Number.isFinite(elHud.offsetLeft) && Number.isFinite(elHud.offsetWidth)) {
                const der = anchoLogico - (elHud.offsetLeft + elHud.offsetWidth) - 6;
                margenDerMinimapa = Math.max(0, Math.min(72, Math.round(der)));
            } else {
                margenDerMinimapa = 0;
            }
        }
        if (hudAbajoPx !== ultimoHudAbajoPx) {
            ultimoHudAbajoPx = hudAbajoPx;
            escenario.style.setProperty('--hud-abajo', `${hudAbajoPx}px`);
        }
    }

    // --- Pantalla completa (con respaldo CSS + visualViewport para TikTok / iOS) ---

    function obtenerFullscreenElement() {
        return document.fullscreenElement || document.webkitFullscreenElement || null;
    }

    function debeEstarActivo() {
        return autenticado && !document.hidden && (enPantalla || expandido);
    }

    function actualizarBotonesSalidaFs() {
        const hudOcultoOCubierto = !elHud || elHud.hidden || tutorialAbierto;
        if (btnSalirFs) btnSalirFs.hidden = !expandido || hudOcultoOCubierto;
        if (btnSalirFsCapa) btnSalirFsCapa.hidden = !expandido || !hudOcultoOCubierto;
    }

    function sincronizarViewportFullscreen() {
        if (expandido && !obtenerFullscreenElement() && window.visualViewport) {
            const vv = window.visualViewport;
            if (vv.width > 100 && vv.height > 100) {
                escenario.style.setProperty('--vv-ancho', `${Math.round(vv.width)}px`);
                escenario.style.setProperty('--vv-alto', `${Math.round(vv.height)}px`);
                escenario.style.setProperty('--vv-top', `${Math.max(0, Math.round(vv.offsetTop || 0))}px`);
                escenario.style.setProperty('--vv-left', `${Math.max(0, Math.round(vv.offsetLeft || 0))}px`);
                return;
            }
        }
        escenario.style.removeProperty('--vv-ancho');
        escenario.style.removeProperty('--vv-alto');
        escenario.style.removeProperty('--vv-top');
        escenario.style.removeProperty('--vv-left');
    }

    function sincronizarEstadoActivo(forzarEnvio = false) {
        const activoVisual = debeEstarActivo();
        const debePausarServidor = !activoVisual || tutorialAbierto;

        if (!activoVisual) {
            eraActivoVisual = false;
            teclas.clear();
            soltarJoystick(null);
            cerrarEmotes();
            detenerBucle();
            AudioFx.pausarMusica(true);
        } else {
            if (!eraActivoVisual) {
                limpiarVisualesTransitorios();
                eraActivoVisual = true;
            }
            AudioFx.pausarMusica(false);
            pedirAjusteCanvas();
            iniciarBucle();
            if (!tutorialAbierto) drenarCelebraciones();
        }

        if (autenticado && (forzarEnvio || debePausarServidor !== pausadoEnServidor)) {
            pausadoEnServidor = debePausarServidor;
            enviar({ t: 'pausa', v: debePausarServidor });
        }
        sincronizarPreviewEntrada();
    }

    function aplicarClasesFullscreen() {
        escenario.classList.toggle('pantalla-completa', expandido);
        document.documentElement.classList.toggle('juego-expandido', expandido);
        document.body.classList.toggle('juego-expandido', expandido);
        if (btnPantalla) btnPantalla.setAttribute('aria-pressed', String(expandido));
        actualizarBotonesSalidaFs();
        sincronizarViewportFullscreen();
    }

    function restaurarScrollTrasFs() {
        if (scrollAntesFs > 0 && typeof window.scrollTo === 'function') {
            try { window.scrollTo(0, scrollAntesFs); } catch { /* ignore */ }
        }
    }

    function fijarPantallaCompleta(estado) {
        const nuevo = Boolean(estado);
        if (nuevo === expandido) {
            actualizarBotonesSalidaFs();
            return;
        }
        if (nuevo) {
            scrollAntesFs = window.scrollY || window.pageYOffset || 0;
        }
        expandido = nuevo;
        soltarJoystick(null);
        aplicarClasesFullscreen();

        const fsActual = obtenerFullscreenElement();
        const pedirFs = escenario.requestFullscreen || escenario.webkitRequestFullscreen;
        const salirFs = document.exitFullscreen || document.webkitExitFullscreen;
        if (expandido && !fsActual && typeof pedirFs === 'function') {
            try {
                const p = pedirFs.call(escenario);
                if (p && typeof p.catch === 'function') p.catch(() => {});
            } catch {
                // Respaldo CSS para navegadores sin Fullscreen API (TikTok / iOS).
            }
        } else if (!expandido && fsActual && typeof salirFs === 'function') {
            try {
                const p = salirFs.call(document);
                if (p && typeof p.catch === 'function') p.catch(() => {});
            } catch {
                // Ignora errores al salir de pantalla completa nativa.
            }
        }

        if (!expandido) {
            restaurarScrollTrasFs();
            enPantalla = estaEscenarioVisible();
            pintarPanelActivoSiSucio();
        }
        sincronizarEstadoActivo();
        if (timerAjusteFs) clearTimeout(timerAjusteFs);
        timerAjusteFs = setTimeout(() => {
            timerAjusteFs = null;
            ajustarTamanoCanvas();
        }, 60);
    }

    function alCambiarFullscreen() {
        if (!obtenerFullscreenElement() && expandido) {
            expandido = false;
            soltarJoystick(null);
            aplicarClasesFullscreen();
            restaurarScrollTrasFs();
            enPantalla = estaEscenarioVisible();
            pintarPanelActivoSiSucio();
            sincronizarEstadoActivo();
        } else {
            sincronizarViewportFullscreen();
        }
        if (timerAjusteFs) clearTimeout(timerAjusteFs);
        timerAjusteFs = setTimeout(() => {
            timerAjusteFs = null;
            ajustarTamanoCanvas();
        }, 60);
    }

    if (btnPantalla) btnPantalla.addEventListener('click', () => fijarPantallaCompleta(!expandido));
    if (btnSalirFs) btnSalirFs.addEventListener('click', () => fijarPantallaCompleta(false));
    if (btnSalirFsCapa) btnSalirFsCapa.addEventListener('click', () => fijarPantallaCompleta(false));
    document.addEventListener('fullscreenchange', alCambiarFullscreen);
    document.addEventListener('webkitfullscreenchange', alCambiarFullscreen);

    // --- Tutorial de 10 segundos (pausa al jugador para que nunca reciba dano mientras lee) ---
    function abrirTutorial() {
        tutorialAbierto = true;
        cerrarEmotes();
        if (elTutorial) elTutorial.hidden = false;
        if (elPistaInicio) elPistaInicio.hidden = true;
        actualizarBotonesSalidaFs();
        if (autenticado) {
            teclas.clear();
            soltarJoystick(null);
            sincronizarEstadoActivo();
        }
    }

    function cerrarTutorial() {
        tutorialAbierto = false;
        if (elTutorial) elTutorial.hidden = true;
        try {
            localStorage.setItem(CLAVE_TUTORIAL, '1');
        } catch {
            // Sin almacenamiento.
        }
        actualizarBotonesSalidaFs();
        if (pistaInicioActiva && elPistaInicio) {
            elPistaInicio.hidden = false;
        }
        if (avisoTrasTutorial) {
            const pend = avisoTrasTutorial;
            avisoTrasTutorial = '';
            mostrarAvisoFlotante(pend);
        }
        sincronizarEstadoActivo();
    }

    if (btnAbrirTutorial) btnAbrirTutorial.addEventListener('click', abrirTutorial);
    if (btnCerrarTutorial) btnCerrarTutorial.addEventListener('click', cerrarTutorial);

    // --- Conexion WebSocket, deteccion de socket colgado y reconexion automatica ---
    function urlWs() {
        const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${proto}//${location.host}/ws`;
    }

    function enviar(obj) {
        if (ws && ws.readyState === WebSocket.OPEN) {
            try {
                ws.send(JSON.stringify(obj));
                return true;
            } catch {
                return false;
            }
        }
        return false;
    }

    function detenerVigilia() {
        if (timerVigilia) {
            clearInterval(timerVigilia);
            timerVigilia = null;
        }
    }

    function cerrarSocketActual(codigo = 1000, razon = 'Reconexion') {
        const anterior = ws;
        ws = null;
        conectado = false;
        autenticado = false;
        detenerVigilia();
        if (anterior) {
            try { anterior.close(codigo, razon); } catch { /* ignore */ }
        }
    }

    function reconectarPorFallo(titulo, detalle) {
        cerrarSocketActual(4008, 'Tiempo agotado');
        detenerBucle();
        AudioFx.detenerMusica();
        limpiarEstadoMundo();
        if (elOnline) elOnline.textContent = '—';
        mostrarEstadoConexion(true, titulo, detalle);
        programarReconexion();
    }

    function iniciarVigilia() {
        if (timerVigilia) return;
        timerVigilia = setInterval(() => {
            if (!ws) {
                detenerVigilia();
                return;
            }
            const ahora = performance.now();
            if (ws.readyState === WebSocket.CONNECTING) {
                if (ahora - ultimoMensajeServidorMs > TIMEOUT_CONEXION_MS) {
                    reconectarPorFallo('Conexión tardando demasiado…', 'Reintentando automáticamente con Valle Chispa.');
                }
                return;
            }
            if (ws.readyState === WebSocket.CLOSED || (ws.readyState === WS_CLOSING && ahora - ultimoMensajeServidorMs > TIMEOUT_CONEXION_MS)) {
                if (!document.hidden) {
                    reconectarPorFallo('Conexión interrumpida', 'Reconectando automáticamente con Valle Chispa…');
                }
                return;
            }
            if (
                ws.readyState === WebSocket.OPEN
                && !autenticado
                && tieneSesionPendiente()
                && !document.hidden
                && ahora > graciaConexionHastaMs
                && ahora - ultimoMensajeServidorMs > TIMEOUT_CONEXION_MS
            ) {
                reconectarPorFallo('Conexión sin respuesta', 'Reconectando automáticamente con Valle Chispa…');
                return;
            }
            if (
                ws.readyState === WebSocket.OPEN
                && autenticado
                && !document.hidden
                && ahora > graciaConexionHastaMs
                && ahora - ultimoMensajeServidorMs > TIMEOUT_SILENCIO_WS_MS
            ) {
                reconectarPorFallo('Conexión interrumpida', 'Reconectando automáticamente con Valle Chispa…');
            }
        }, 3000);
    }

    function programarReconexion() {
        if (pausaManualPorCodigo) return;
        if (document.hidden || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
            reconexionPendiente = true;
            limpiarTimerReconexion();
            return;
        }
        if (timerReconexion) return;
        reconexionPendiente = false;
        const espera = Math.round(esperaReconexionMs * (0.9 + Math.random() * 0.2));
        esperaReconexionMs = Math.min(15000, Math.round(esperaReconexionMs * 1.6));
        timerReconexion = setTimeout(() => {
            timerReconexion = null;
            conectar(false);
        }, espera);
    }

    function conectar(forzar = false) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            reconexionPendiente = !pausaManualPorCodigo && tieneSesionPendiente();
            mostrarEstadoConexion(true, 'Sin conexión a internet', 'Volveremos a conectar automáticamente apenas regrese la señal.');
            return;
        }
        if (!forzar && ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
            return;
        }
        if (forzar && ws) {
            cerrarSocketActual(1000, 'Reintento');
            detenerBucle();
            AudioFx.detenerMusica();
            limpiarEstadoMundo();
        }
        limpiarTimerReconexion();
        reconexionPendiente = false;
        pausaManualPorCodigo = false;
        estuvoOffline = false;

        let socket;
        try {
            socket = new WebSocket(urlWs());
        } catch {
            mostrarEstadoConexion(true, 'Servidor del juego no disponible', 'El resto de la web funciona con normalidad. Puedes reintentar en unos segundos.');
            programarReconexion();
            return;
        }
        ws = socket;
        ultimoMensajeServidorMs = performance.now();
        graciaConexionHastaMs = ultimoMensajeServidorMs + 6000;
        iniciarVigilia();

        socket.addEventListener('open', () => {
            if (socket !== ws) return;
            conectado = true;
            esperaReconexionMs = 1500;
            ultimoMensajeServidorMs = performance.now();
            graciaConexionHastaMs = ultimoMensajeServidorMs + 6000;
            mostrarEstadoConexion(false);
            if (modoEntradaPendiente) {
                enviar(modoEntradaPendiente);
            } else {
                const token = leerTokenGuardado();
                if (token) {
                    enviar({ t: 'hola', token });
                }
            }
        });

        socket.addEventListener('message', (ev) => {
            if (socket !== ws) return;
            estuvoOffline = false;
            ultimoMensajeServidorMs = performance.now();
            let msg;
            try {
                msg = JSON.parse(ev.data);
            } catch {
                return;
            }
            manejarMensajeServidor(msg);
        });

        socket.addEventListener('close', (ev) => {
            if (socket !== ws) return;
            conectado = false;
            autenticado = false;
            ws = null;
            detenerVigilia();
            detenerBucle();
            AudioFx.detenerMusica();
            limpiarEstadoMundo();
            if (elOnline) elOnline.textContent = '—';
            if (ev.code === 4000) {
                pausaManualPorCodigo = true;
                mostrarEstadoConexion(
                    true,
                    'Cuenta abierta en otra pestaña',
                    'Para evitar conflictos se pausó esta pestaña. Toca «Reintentar» si quieres jugar aquí.'
                );
                return;
            }
            if (ev.code === 4002) {
                pausaManualPorCodigo = true;
                mostrarEstadoConexion(
                    true,
                    'Pausado por inactividad',
                    'Tu progreso quedó guardado. Toca «Reintentar» cuando quieras volver a Valle Chispa.'
                );
                return;
            }
            if ((ev.code === 4001 || ev.code === 1008) && !tieneSesionPendiente()) {
                return;
            }
            if (tieneSesionPendiente()) {
                const sinRed = typeof navigator !== 'undefined' && navigator.onLine === false;
                mostrarEstadoConexion(
                    true,
                    sinRed ? 'Sin conexión a internet' : 'Sin conexión con Valle Chispa',
                    sinRed
                        ? 'Volveremos a conectar automáticamente apenas regrese la señal.'
                        : 'Reintentando automáticamente… La página principal, el horario y los enlaces siguen funcionando.'
                );
                programarReconexion();
            } else {
                mostrarEstadoConexion(
                    true,
                    'El servidor del juego no responde ahora',
                    'Puedes seguir usando toda la web y tocar «Reintentar» cuando quieras jugar.'
                );
            }
        });

        socket.addEventListener('error', () => {
            // El evento close maneja la reconexion y el aviso.
        });
    }

    function reintentarManual() {
        esperaReconexionMs = 1500;
        pausaManualPorCodigo = false;
        mostrarEstadoConexion(true, 'Conectando con Valle Chispa…', 'Estableciendo conexión con la arena.');
        conectar(true);
    }

    if (btnReintentar) btnReintentar.addEventListener('click', reintentarManual);
    if (btnReintentarFs) btnReintentarFs.addEventListener('click', reintentarManual);

    // --- Particulas y efectos locales ligeros ---
    function agregarEfecto(ef) {
        if (!debeEstarActivo()) return;
        while (efectos.length >= 100) efectos.shift();
        efectos.push(ef);
    }

    function emitirParticulas(x, y, cantidad, colores, velMin = 45, velMax = 140, dur = 520, forma = 'punto') {
        if (!debeEstarActivo() || !Number.isFinite(x) || !Number.isFinite(y)) return;
        const ahora = performance.now();
        const total = esDispositivoModesto ? Math.max(1, Math.ceil(cantidad * 0.65)) : cantidad;
        for (let i = 0; i < total; i++) {
            if (particulas.length >= MAX_PARTICULAS) particulas.shift();
            const ang = Math.random() * Math.PI * 2;
            const vel = velMin + Math.random() * (velMax - velMin);
            const f = forma === 'mixto' ? (i % 3 === 0 ? 'estrella' : i % 3 === 1 ? 'rombo' : 'punto') : forma;
            particulas.push({
                x,
                y,
                vx: Math.cos(ang) * vel,
                vy: Math.sin(ang) * vel,
                r: 2 + Math.random() * 3,
                col: colores[i % colores.length],
                forma: f,
                rot: Math.random() * Math.PI * 2,
                ini: ahora,
                dur: dur * (0.7 + Math.random() * 0.5),
            });
        }
    }

    function actualizarEventoSemanal() {
        const evSem = (perfil && perfil.eventoSemanal) || (catalogo && catalogo.eventoSemanal) || null;
        const claveEv = evSem ? `${evSem.id || ''}|${evSem.nombre || ''}|${evSem.etiquetaCorta || ''}` : '';
        if (claveEv === ultimoEventoSemId) return;
        ultimoEventoSemId = claveEv;
        if (elEventoChip) {
            if (evSem && evSem.etiquetaCorta) {
                elEventoChip.textContent = `Semana: ${textoSeguro(evSem.etiquetaCorta, 44)}`;
                elEventoChip.hidden = false;
            } else {
                elEventoChip.hidden = true;
            }
        }
        const caja = document.getElementById('eventoSemanalCaja');
        if (caja) {
            if (evSem) {
                caja.hidden = false;
                const titulo = nodo('strong', 'caja-titulo-ic');
                titulo.append(iconoSvg('ic-estrella', 'ic ic-peq'), document.createTextNode(`Evento semanal: ${textoSeguro(evSem.nombre, 60)}`));
                caja.replaceChildren(
                    titulo,
                    nodo('span', '', `${evSem.desc} · Cambia cada lunes 00:00 BO`)
                );
            } else {
                caja.hidden = true;
            }
        }
    }

    // --- Manejo de mensajes del servidor ---
    function manejarMensajeServidor(msg) {
        if (!msg || typeof msg !== 'object') return;
        switch (msg.t) {
            case 'bienvenida': {
                limpiarEstadoMundo();
                autenticado = true;
                modoEntradaPendiente = null;
                catalogo = msg.catalogo;
                mapaRadio = (catalogo && catalogo.mapaRadio) || 1150;
                perfil = msg.perfil;
                rankings = msg.rankings;
                enVivoJuego = Boolean(msg.enVivo);
                if (msg.token) guardarToken(msg.token);

                let debeMostrarTutorial = false;
                try {
                    debeMostrarTutorial = localStorage.getItem(CLAVE_TUTORIAL) !== '1';
                } catch {
                    debeMostrarTutorial = false;
                }

                if (msg.codigoRecuperacion) {
                    ultimoCodigoMostrado = msg.codigoRecuperacion;
                    mostrarCodigoRecuperacion(msg.codigoRecuperacion);
                    if (debeMostrarTutorial) {
                        avisoTrasTutorial = 'Cuenta lista. Guarda tu código en Cuenta.';
                    } else {
                        mostrarAvisoFlotante('Cuenta lista. Guarda tu código en Cuenta.');
                    }
                } else {
                    ultimoCodigoMostrado = '';
                    if (cajaCodigoRecup) cajaCodigoRecup.hidden = true;
                }

                if (perfil && perfil.stats && perfil.stats.cristales === 0 && perfil.stats.monstruos === 0) {
                    pistaInicioActiva = true;
                    origenPistaListo = false;
                    if (elPistaInicio) {
                        const esEscritorio = Boolean(window.matchMedia && window.matchMedia('(pointer: fine)').matches);
                        elPistaInicio.textContent = esEscritorio
                            ? 'Muévete con WASD o flechas · Espacio: Impulso'
                            : 'Arrastra en cualquier parte para moverte';
                    }
                }

                construirEmotes();
                detenerPreviewEntrada();
                const cerrandoTeclado = Boolean(elEntrada && !elEntrada.hidden && document.activeElement && typeof document.activeElement.blur === 'function');
                if (cerrandoTeclado) {
                    document.activeElement.blur();
                }
                if (elEntrada) elEntrada.hidden = true;
                if (elHud) elHud.hidden = false;
                if (elObjetivoCaja) elObjetivoCaja.hidden = false;
                if (elEmotesCaja) elEmotesCaja.hidden = false;
                if (elHabilidades) elHabilidades.hidden = false;
                if (elTeclasAyuda) elTeclasAyuda.hidden = false;
                if (errorEntrada) errorEntrada.hidden = true;
                actualizarBotonesSalidaFs();

                enPantalla = estaEscenarioVisible();
                actualizarEventoSemanal();
                actualizarHudPerfil();
                actualizarObjetivoEnPantalla();
                pintarPaneles();
                ajustarTamanoCanvas();
                if (cerrandoTeclado) {
                    if (timerAjusteFs) clearTimeout(timerAjusteFs);
                    timerAjusteFs = setTimeout(() => {
                        timerAjusteFs = null;
                        ajustarTamanoCanvas();
                    }, 240);
                }

                AudioFx.fijarAmbiente({ enVivo: enVivoJuego, jefe: false });
                AudioFx.iniciarMusica();

                if (debeMostrarTutorial) {
                    abrirTutorial();
                } else {
                    tutorialAbierto = false;
                    if (elTutorial) elTutorial.hidden = true;
                    actualizarBotonesSalidaFs();
                    if (pistaInicioActiva && elPistaInicio) elPistaInicio.hidden = false;
                }

                if (msg.avisoRacha && perfil && perfil.racha) {
                    const d = perfil.racha.actual || 1;
                    mostrarCelebracion(`¡RACHA DE ${d} DÍA${d === 1 ? '' : 'S'}!`, msg.avisoRacha, 'mision');
                }

                sincronizarEstadoActivo(true);
                break;
            }
            case 'w': {
                procesarInstantanea(msg);
                break;
            }
            case 'perfil': {
                const nivelAntes = perfil ? perfil.nivel : 1;
                perfil = msg.perfil;
                if (perfil.nivel > nivelAntes && debeEstarActivo()) {
                    AudioFx.tocar('nivel');
                }
                actualizarEventoSemanal();
                actualizarHudPerfil();
                actualizarObjetivoEnPantalla();
                pintarPaneles();
                break;
            }
            case 'ranking': {
                rankings = msg.rankings;
                marcarPanelesSucios(['ranking']);
                pintarPanelActivoSiSucio();
                break;
            }
            case 'codigo': {
                if (msg.codigoRecuperacion) {
                    ultimoCodigoMostrado = msg.codigoRecuperacion;
                    mostrarCodigoRecuperacion(msg.codigoRecuperacion);
                    mostrarAvisoFlotante('Nuevo código de recuperación generado.');
                }
                break;
            }
            case 'aviso': {
                mostrarAvisoFlotante(msg.texto);
                break;
            }
            case 'error': {
                modoEntradaPendiente = null;
                if (errorEntrada && elEntrada && !elEntrada.hidden) {
                    errorEntrada.textContent = textoSeguro(msg.texto || 'No se pudo completar la acción.', 140);
                    errorEntrada.hidden = false;
                } else {
                    mostrarAvisoFlotante(msg.texto || 'No se pudo completar la acción.');
                }
                break;
            }
            default:
                break;
        }
    }

    function procesarInstantanea(msg) {
        const ahora = performance.now();
        enVivoJuego = msg.lv === 1;
        if (elBonoVivo && hudCache.bonoVivo !== enVivoJuego) {
            hudCache.bonoVivo = enVivoJuego;
            elBonoVivo.hidden = !enVivoJuego;
        }
        const onlineStr = String(msg.on || 1);
        if (elOnline && hudCache.online !== onlineStr) {
            hudCache.online = onlineStr;
            elOnline.textContent = onlineStr;
        }

        // Latido ligero en pausa: actualiza estado mínimo sin tocar ni borrar entidades del mundo
        if (msg.p === 1) {
            const bossEnSeg = msg.bi || 0;
            if (bossEnSeg > 0 && jefe) {
                jefe = null;
                jefeAnteriorActivo = false;
                jefeAnteriorFuria = false;
                if (hudCache.jefeActivo !== false) {
                    hudCache.jefeActivo = false;
                    if (elJefeBarraCaja) elJefeBarraCaja.hidden = true;
                    if (elJefeEspera) elJefeEspera.hidden = false;
                }
                actualizarObjetivoEnPantalla();
            }
            AudioFx.fijarAmbiente({ enVivo: enVivoJuego, jefe: Boolean(jefe) });
            if (!document.hidden && !jefe) {
                actualizarRelojJefe(bossEnSeg);
            }
            return;
        }

        // Metadatos nuevos de otros jugadores
        if (Array.isArray(msg.pm)) {
            for (const m of msg.pm) {
                metas.set(m[0], {
                    apodo: textoSeguro(m[1], 16),
                    nivel: m[2],
                    colorIdx: m[3],
                    sombreroIdx: m[4],
                    auraIdx: m[5],
                    mascotaIdx: m[6],
                });
            }
        }

        // Estado propio
        if (Array.isArray(msg.me)) {
            const comboAntes = yo.combo;
            const koAntes = Boolean(yo.flags & 1);
            const [x, y, hp, mhp, cd1, cd2, flags, combo = 0, aliadosCerca = 0, zonaIdx = 0] = msg.me;
            if (Number.isFinite(x) && Number.isFinite(y)) {
                if (!yo.listo || Math.hypot(x - yo.x, y - yo.y) > 280) {
                    yo.x = x;
                    yo.y = y;
                    camara.x = x;
                    camara.y = y;
                    yo.listo = true;
                }
                yo.tx = x;
                yo.ty = y;
            }
            yo.hp = hp;
            yo.mhp = mhp;
            yo.cd1 = cd1;
            yo.cd2 = cd2;
            yo.flags = flags;
            yo.combo = combo || 0;
            yo.aliadosCerca = aliadosCerca || 0;
            yo.zonaIdx = zonaIdx || 0;
            if (yo.combo > comboAntes) {
                comboHastaMs = ahora + 7500;
            } else if (yo.combo === 0) {
                comboHastaMs = 0;
                hudCache.comboPct = null;
            }
            const koAhora = Boolean(yo.flags & 1);
            if (koAhora && !koAntes) {
                koHastaMs = ahora + 3000;
            } else if (!koAhora) {
                koHastaMs = 0;
            }
        }

        const seq = ++snapSeq;

        // Radar ligero de aliados fuera del AOI (cuantizado a 10 px)
        lejanos.length = 0;
        if (Array.isArray(msg.mp)) {
            for (let i = 0; i < msg.mp.length; i++) {
                const pt = msg.mp[i];
                if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
                    lejanos.push([pt[0] * 10, pt[1] * 10]);
                }
            }
        }

        // Otros jugadores cercanos (admite tuplas compactas de 3, 5 o 6 elementos)
        if (Array.isArray(msg.ps)) {
            for (const p of msg.ps) {
                const id = p[0];
                const x = p[1];
                const y = p[2];
                if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
                const hp = p.length > 3 ? p[3] : 1;
                const mhp = p.length > 4 ? p[4] : 1;
                const flags = p.length > 5 ? p[5] : 0;
                let ent = remotos.get(id);
                if (!ent || Math.hypot(x - ent.x, y - ent.y) > 280) {
                    ent = { x, y, tx: x, ty: y, dirX: 0, dirY: 0, mov: 0, hp, mhp, flags, vistoSeq: seq };
                    remotos.set(id, ent);
                } else {
                    ent.tx = x;
                    ent.ty = y;
                    ent.hp = hp;
                    ent.mhp = mhp;
                    ent.flags = flags;
                    ent.vistoSeq = seq;
                }
            }
        }
        for (const [id, ent] of remotos.entries()) {
            if (ent.vistoSeq !== seq) remotos.delete(id);
        }
        if (metas.size > 200) {
            for (const id of metas.keys()) {
                if (!remotos.has(id)) metas.delete(id);
            }
        }

        // Monstruos cercanos (admite tuplas compactas de 4, 6 o 7 elementos)
        if (Array.isArray(msg.ms)) {
            for (const m of msg.ms) {
                const id = m[0];
                const tipo = m[1];
                const x = m[2];
                const y = m[3];
                if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
                const hp = m.length > 4 ? m[4] : 1;
                const mhp = m.length > 5 ? m[5] : 1;
                const flags = m.length > 6 ? m[6] : 0;
                let ent = monstruos.get(id);
                if (!ent) {
                    ent = { tipo, x, y, tx: x, ty: y, hp, mhp, flags, vistoSeq: seq };
                    monstruos.set(id, ent);
                } else {
                    ent.tipo = tipo;
                    ent.tx = x;
                    ent.ty = y;
                    ent.hp = hp;
                    ent.mhp = mhp;
                    ent.flags = flags;
                    ent.vistoSeq = seq;
                }
            }
        }
        for (const [id, ent] of monstruos.entries()) {
            if (ent.vistoSeq !== seq) monstruos.delete(id);
        }

        // Cristales: protocolo delta (ca añadidos / cr retirados) o lista completa compatible (cs)
        if (Array.isArray(msg.cs)) {
            for (const c of msg.cs) {
                if (!Number.isFinite(c[2]) || !Number.isFinite(c[3])) continue;
                const id = c[0];
                let ent = cristales.get(id);
                if (!ent) {
                    cristales.set(id, { tipo: c[1], x: c[2], y: c[3], vistoSeq: seq });
                } else {
                    ent.tipo = c[1];
                    ent.x = c[2];
                    ent.y = c[3];
                    ent.vistoSeq = seq;
                }
            }
            for (const [id, ent] of cristales.entries()) {
                if (ent.vistoSeq !== seq) cristales.delete(id);
            }
        } else {
            if (Array.isArray(msg.cr)) {
                for (let i = 0; i < msg.cr.length; i++) {
                    cristales.delete(msg.cr[i]);
                }
            }
            if (Array.isArray(msg.ca)) {
                for (let i = 0; i < msg.ca.length; i++) {
                    const c = msg.ca[i];
                    if (!Number.isFinite(c[2]) || !Number.isFinite(c[3])) continue;
                    cristales.set(c[0], { tipo: c[1], x: c[2], y: c[3], vistoSeq: seq });
                }
                while (cristales.size > 160) {
                    const viejo = cristales.keys().next().value;
                    if (viejo === undefined) break;
                    cristales.delete(viejo);
                }
            }
        }

        // Proyectiles enemigos (admite tuplas compactas de 3 o 4 elementos)
        if (Array.isArray(msg.prs)) {
            for (const p of msg.prs) {
                const id = p[0];
                const x = p[1];
                const y = p[2];
                if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
                const dorado = p[3] === 1;
                let ent = proyectiles.get(id);
                if (!ent) {
                    ent = { x, y, tx: x, ty: y, vx: 0, vy: 0, dorado, vistoSeq: seq };
                    proyectiles.set(id, ent);
                } else {
                    const dvx = x - ent.tx;
                    const dvy = y - ent.ty;
                    if (dvx * dvx + dvy * dvy > 0.25) {
                        ent.vx = dvx;
                        ent.vy = dvy;
                    }
                    ent.tx = x;
                    ent.ty = y;
                    ent.dorado = dorado;
                    ent.vistoSeq = seq;
                }
            }
        }
        for (const [id, ent] of proyectiles.entries()) {
            if (ent.vistoSeq !== seq) proyectiles.delete(id);
        }

        // Jefe gigante
        const jefeAntes = Boolean(jefe);
        if (Array.isArray(msg.j) && Number.isFinite(msg.j[2]) && Number.isFinite(msg.j[3])) {
            const [id, dorado, x, y, hp, mhp, flags] = msg.j;
            if (!jefe || jefe.id !== id) {
                jefe = { id, dorado: dorado === 1, x, y, tx: x, ty: y, hp, mhp, flags: flags || 0 };
            } else {
                jefe.dorado = dorado === 1;
                jefe.tx = x;
                jefe.ty = y;
                jefe.hp = hp;
                jefe.mhp = mhp;
                jefe.flags = flags || 0;
            }
            if (!jefeAnteriorActivo) {
                jefeAnteriorActivo = true;
                if (debeEstarActivo()) AudioFx.tocar('jefe');
            }
            const enFuria = Boolean(jefe.flags & 2);
            if (enFuria && !jefeAnteriorFuria) {
                if (debeEstarActivo()) {
                    AudioFx.tocar('jefe');
                    agregarEfecto({ tipo: 'jn', x: jefe.x, y: jefe.y, r: 165, dorado: jefe.dorado ? 1 : 0, ini: ahora, dur: 520 });
                    emitirParticulas(jefe.x, jefe.y, 18, jefe.dorado ? ['#fde047', '#ffffff'] : ['#fb7185', '#a78bfa'], 75, 195, 520);
                }
            }
            jefeAnteriorFuria = enFuria;
        } else {
            jefe = null;
            jefeAnteriorActivo = false;
            jefeAnteriorFuria = false;
        }

        // Destello de Zona entre jefes
        const destelloAntes = Boolean(destello);
        const destelloSegAntes = destello ? destello.seg : -1;
        if (Array.isArray(msg.dz) && Number.isFinite(msg.dz[1]) && Number.isFinite(msg.dz[2])) {
            const [zonaIdx, dx, dy, seg] = msg.dz;
            const zInfo = catalogo && Array.isArray(catalogo.zonas) ? catalogo.zonas[zonaIdx] : null;
            destello = {
                zonaIdx,
                x: dx,
                y: dy,
                seg,
                nombre: zInfo ? zInfo.nombre : 'Zona',
                color: zInfo ? zInfo.color : '#fde047',
            };
            if (destelloAnteriorZona !== zonaIdx) {
                destelloAnteriorZona = zonaIdx;
                if (debeEstarActivo()) AudioFx.tocar('destello');
            }
        } else {
            destello = null;
            destelloAnteriorZona = -1;
        }

        AudioFx.fijarAmbiente({ enVivo: enVivoJuego, jefe: Boolean(jefe) });

        if (!document.hidden && Array.isArray(msg.me)) {
            actualizarHudDinamico(msg.bi || 0);
        }
        if (jefeAntes !== Boolean(jefe) || destelloAntes !== Boolean(destello) || (destello && destello.seg !== destelloSegAntes)) {
            actualizarObjetivoEnPantalla();
            if (!document.hidden && jefeAntes !== Boolean(jefe)) medirHudAbajo();
        }

        // Eventos visuales / sonoros
        if (Array.isArray(msg.ev)) {
            for (const ev of msg.ev) {
                procesarEvento(ev, ahora);
            }
        }
    }

    function procesarEvento(ev, ahora) {
        if (!ev || typeof ev.tipo !== 'string') return;
        const esPropio = Boolean(perfil && (ev.pid === perfil.id || ev.pid2 === perfil.id));
        const activoVisual = debeEstarActivo();

        switch (ev.tipo) {
            case 'b':
                if (!activoVisual) break;
                agregarEfecto({ tipo: 'b', x1: ev.x, y1: ev.y, x2: ev.tx, y2: ev.ty, c: ev.c, ini: ahora, dur: 170 });
                if (esPropio) AudioFx.tocar('disparo');
                break;
            case 'h':
                if (esPropio && jefe && yo.combo >= 2) {
                    comboHastaMs = ahora + 7500;
                }
                if (!activoVisual) break;
                agregarEfecto({ tipo: 'h', x: ev.x, y: ev.y, d: ev.d, crit: ev.crit, ini: ahora, dur: 680 });
                emitirParticulas(
                    ev.x, ev.y + 8,
                    ev.crit ? 7 : 3,
                    ev.crit ? ['#fde047', '#ff8419', '#ffffff'] : ['#ffffff', '#cbd5e1'],
                    35, 105, 340,
                    ev.crit ? 'estrella' : 'punto'
                );
                if (esPropio) AudioFx.tocar('golpe');
                break;
            case 'hd':
                if (!activoVisual) break;
                agregarEfecto({ tipo: 'hd', x: ev.x, y: ev.y, d: ev.d, ini: ahora, dur: 650 });
                if (esPropio) {
                    danoFlashHasta = ahora + 260;
                    activarSacudida(2.2, 120);
                    AudioFx.tocar('dano');
                }
                break;
            case 'hl':
                if (!activoVisual) break;
                agregarEfecto({ tipo: 'hl', x: ev.x, y: ev.y, v: ev.v, ini: ahora, dur: 720 });
                if (esPropio) AudioFx.tocar('curar');
                break;
            case 'hlb':
                if (!activoVisual || !esPropio) break;
                agregarEfecto({ tipo: 'hlb', x: ev.x, y: ev.y, xp: ev.xp || 0, ch: ev.ch || 0, ini: ahora, dur: 860 });
                emitirParticulas(ev.x, ev.y + 12, 8, ['#34d399', '#a7f3d0', '#fef08a'], 40, 115, 420, 'estrella');
                break;
            case 'esq':
                if (!activoVisual || !esPropio) break;
                agregarEfecto({ tipo: 'esq', x: ev.x, y: ev.y, xp: ev.xp || 0, ch: ev.ch || 0, ini: ahora, dur: 880 });
                emitirParticulas(ev.x, ev.y + 16, 12, ['#38bdf8', '#fde047', '#ffffff'], 50, 150, 440, 'estrella');
                AudioFx.tocar('esquive');
                break;
            case 'sal':
                if (!activoVisual) break;
                agregarEfecto({ tipo: 'sal', x1: ev.x, y1: ev.y, x2: ev.tx, y2: ev.ty, ini: ahora, dur: 650 });
                emitirParticulas(ev.x, ev.y, 10, ['#2dd4c5', '#fde047', '#ffffff'], 45, 130, 460, 'estrella');
                emitirParticulas(ev.tx, ev.ty, 10, ['#2dd4c5', '#fde047', '#ffffff'], 45, 130, 460, 'estrella');
                if (esPropio) {
                    agregarEfecto({
                        tipo: 'saltxt',
                        x: Math.round((ev.x + ev.tx) / 2),
                        y: Math.round((ev.y + ev.ty) / 2) - 24,
                        xp: ev.xp || 0,
                        ch: ev.ch || 0,
                        ini: ahora,
                        dur: 960,
                    });
                    AudioFx.tocar('saludo');
                }
                break;
            case 'dzcoop':
                if (!activoVisual || !esPropio) break;
                agregarEfecto({ tipo: 'dzcooptxt', x: ev.x, y: ev.y, xp: ev.xp || 0, ch: ev.ch || 0, ini: ahora, dur: 880 });
                emitirParticulas(ev.x, ev.y + 16, 10, ['#fde047', '#2dd4c5', '#ffffff'], 45, 135, 440, 'estrella');
                break;
            case 'mk': {
                if (!activoVisual) break;
                if (!ev.as) {
                    const pal = ev.tm === 4 ? ['#fde047', '#67e8f9', '#ffffff'] : ['#fb7185', '#a78bfa', '#fde047'];
                    emitirParticulas(ev.x, ev.y, ev.tm === 4 ? 18 : 10, pal, 50, 145, 480, ev.tm === 4 ? 'estrella' : 'rombo');
                }
                if (esPropio) {
                    if (ev.xp || ev.ch) {
                        agregarEfecto({ tipo: 'mktxt', x: ev.x, y: ev.y - 10, xp: ev.xp || 0, ch: ev.ch || 0, ini: ahora, dur: 760 });
                    }
                    AudioFx.tocar('muerteMonstruo', yo.combo);
                }
                break;
            }
            case 'ko':
                if (!activoVisual) break;
                emitirParticulas(ev.x, ev.y, 16, ['#fb7185', '#ffffff', '#ff8419'], 55, 160, 560, 'mixto');
                if (esPropio) {
                    danoFlashHasta = ahora + 340;
                    activarSacudida(4.5, 220);
                    AudioFx.tocar('ko');
                    mostrarAvisoFlotante('¡Caíste! Reapareciendo en 3s en la Plaza…');
                }
                break;
            case 'dz': {
                if (!activoVisual) break;
                const zCol = catalogo && Array.isArray(catalogo.zonas) && catalogo.zonas[ev.z]
                    ? catalogo.zonas[ev.z].color
                    : '#fde047';
                agregarEfecto({ tipo: 'dz', x: ev.x, y: ev.y, r: Math.max(40, Number(ev.r) || 160), col: zCol, ini: ahora, dur: 650 });
                emitirParticulas(ev.x, ev.y, 14, ['#fde047', zCol, '#ffffff'], 55, 165, 580, 'estrella');
                break;
            }
            case 'dzin':
                if (!activoVisual) break;
                emitirParticulas(ev.x, ev.y, 14, ['#fde047', '#2dd4c5', '#ffffff'], 50, 145, 520, 'estrella');
                if (esPropio) {
                    agregarEfecto({ tipo: 'dztxt', x: ev.x, y: ev.y, xp: ev.xp || 0, ch: ev.ch || 0, ini: ahora, dur: 940 });
                    AudioFx.tocar('destello');
                }
                break;
            case 'cb':
                if (esPropio) {
                    comboHastaMs = ahora + 7500;
                    if (activoVisual) {
                        agregarEfecto({ tipo: 'cb', x: ev.x, y: ev.y, n: ev.n, ini: ahora, dur: 820 });
                    }
                }
                break;
            case 'n':
                if (!activoVisual) break;
                agregarEfecto({ tipo: 'n', x: ev.x, y: ev.y, r: Math.max(10, Number(ev.r) || 195), rc: Number(ev.rc) || 0, ini: ahora, dur: 460 });
                emitirParticulas(ev.x, ev.y, 14, ['#2dd4c5', '#99f6e4', '#38bdf8'], 75, 175, 450, 'rombo');
                if (esPropio) AudioFx.tocar('nova');
                break;
            case 'd':
                if (!activoVisual) break;
                agregarEfecto({ tipo: 'd', x: ev.x, y: ev.y, ini: ahora, dur: 320 });
                emitirParticulas(ev.x, ev.y, 7, ['#ff8419', '#fde047'], 40, 110, 320, 'rombo');
                if (esPropio) AudioFx.tocar('impulso');
                break;
            case 'c':
                if (!activoVisual) break;
                agregarEfecto({ tipo: 'c', x: ev.x, y: ev.y, xp: ev.xp, ch: ev.ch, propio: esPropio, ini: ahora, dur: 560 });
                emitirParticulas(ev.x, ev.y, 6, ['#2dd4c5', '#fde047', '#ffffff'], 35, 95, 360, 'rombo');
                if (esPropio) AudioFx.tocar('cristal', yo.combo);
                break;
            case 't':
                if (!activoVisual) break;
                agregarEfecto({
                    tipo: 't',
                    x: ev.x,
                    y: ev.y,
                    r: Math.max(12, Number(ev.r) || 74),
                    dorado: ev.dorado,
                    ini: ahora,
                    dur: Math.max(150, Number(ev.ms) || 1200),
                });
                AudioFx.tocar('avisoJefe');
                break;
            case 'tl':
                if (!activoVisual) break;
                agregarEfecto({
                    tipo: 'tl',
                    x1: ev.x,
                    y1: ev.y,
                    x2: ev.tx,
                    y2: ev.ty,
                    w: Math.max(16, Number(ev.w) || 40),
                    dorado: ev.dorado,
                    ini: ahora,
                    dur: Math.max(150, Number(ev.ms) || 1000),
                });
                AudioFx.tocar('avisoJefe');
                break;
            case 'jn':
                if (!activoVisual) break;
                agregarEfecto({ tipo: 'jn', x: ev.x, y: ev.y, r: Math.max(12, Number(ev.r) || 120), dorado: ev.dorado, ini: ahora, dur: 460 });
                emitirParticulas(ev.x, ev.y, 12, ev.dorado ? ['#fde047', '#f59e0b'] : ['#fb7185', '#f97316'], 70, 175, 450, 'rombo');
                if (Math.hypot((ev.x || 0) - camara.x, (ev.y || 0) - camara.y) < 380) {
                    activarSacudida(3.4, 160);
                }
                break;
            case 'jko':
                if (!activoVisual) break;
                agregarEfecto({ tipo: 'jko', x: ev.x, y: ev.y, dorado: ev.dorado, ini: ahora, dur: 940 });
                emitirParticulas(ev.x, ev.y, 28, ['#fde047', '#2dd4c5', '#ff8419', '#ffffff'], 85, 225, 780, 'mixto');
                activarSacudida(5.5, 260);
                AudioFx.tocar('jefeVencido');
                break;
            case 'jwin':
                if (esPropio) {
                    const titulo = ev.dorado ? '¡COLOSO DORADO!' : '¡COLOSO VENCIDO!';
                    const equipoTxt = ev.eq >= 2 ? ` · En equipo (×${ev.eq})` : '';
                    const extra = ev.corona ? ' · ¡Corona y Halo!' : '';
                    mostrarCelebracion(titulo, `+${ev.xp || 0} XP · +${ev.ch || 0} ✨${equipoTxt}${extra}`);
                }
                break;
            case 'rc':
                if (esPropio) {
                    const d = ev.d || 1;
                    const partes = [`+${ev.ch || 0} ✨`];
                    if (ev.xp) partes.push(`+${ev.xp} XP`);
                    if (ev.asp) partes.push(ev.asp);
                    mostrarCelebracion(`¡RACHA DE ${d} DÍA${d === 1 ? '' : 'S'}!`, partes.join(' · '), 'mision');
                }
                break;
            case 'lv':
                if (activoVisual) {
                    agregarEfecto({ tipo: 'lv', x: ev.x, y: ev.y, ini: ahora, dur: 840 });
                    emitirParticulas(ev.x, ev.y, 24, ['#fde047', '#ff8419', '#2dd4c5', '#a78bfa'], 70, 190, 740, 'estrella');
                }
                if (esPropio) {
                    if (activoVisual) {
                        activarSacudida(2.8, 170);
                        AudioFx.tocar('nivel');
                    }
                    const lvNum = ev.lv || (perfil ? perfil.nivel : '');
                    const nuevosTxt = Array.isArray(ev.nuevos) && ev.nuevos.length
                        ? ` · Nuevo: ${ev.nuevos.join(', ')}`
                        : '';
                    const sub = lvNum === 5
                        ? `+${ev.bono || 25} ✨ · ¡Elige tu estilo en Mejoras!`
                        : `+${ev.bono || 17} ✨${nuevosTxt || ' · Vida restaurada'}`;
                    mostrarCelebracion(`¡NIVEL ${lvNum}!`, sub);
                }
                break;
            case 'ms':
                if (activoVisual) {
                    emitirParticulas(ev.x, ev.y, 14, ['#34d399', '#fde047', '#ffffff'], 55, 140, 560, 'estrella');
                    if (esPropio) AudioFx.tocar('mision');
                }
                break;
            case 'cf':
                if (activoVisual) {
                    emitirParticulas(ev.x, ev.y, 24, ['#fde047', '#ff8419', '#34d399', '#ffffff'], 70, 190, 750, 'mixto');
                }
                if (esPropio) {
                    mostrarCelebracion('¡COFRE DIARIO!', '+60 ✨ y +120 XP', 'jefeVencido');
                }
                break;
            case 'e': {
                if (!activoVisual) break;
                const texto = emotesMapa.get(ev.id);
                if (texto) {
                    if (emotesActivos.size >= 40) {
                        for (const [k, v] of emotesActivos.entries()) {
                            if (v.hasta <= ahora) emotesActivos.delete(k);
                        }
                        if (emotesActivos.size >= 40) {
                            const primero = emotesActivos.keys().next().value;
                            if (primero !== undefined) emotesActivos.delete(primero);
                        }
                    }
                    emotesActivos.set(ev.pid, { texto, hasta: ahora + 3000 });
                    AudioFx.tocar('emote');
                    if (!esPropio && btnEmotesAbrir && btnEmotesAbrir.classList && Number.isFinite(ev.x) && Number.isFinite(ev.y)) {
                        if (Math.hypot(ev.x - yo.x, ev.y - yo.y) <= 280) {
                            btnEmotesAbrir.classList.add('con-saludo');
                            if (timerSaludoEmote) clearTimeout(timerSaludoEmote);
                            timerSaludoEmote = setTimeout(() => {
                                timerSaludoEmote = null;
                                if (btnEmotesAbrir && btnEmotesAbrir.classList) btnEmotesAbrir.classList.remove('con-saludo');
                            }, 4200);
                        }
                    }
                }
                break;
            }
            default:
                break;
        }
    }

    // --- HUD y objetivo compacto en pantalla ---
    function dibujarPreviewActual() {
        if (!perfil) return;
        const eq = previewAspectoTemp
            ? { ...perfil.equipado, [previewAspectoTemp.cat]: previewAspectoTemp.id }
            : perfil.equipado;
        Arte.dibujarPreviewChispin(previewAspecto, eq, performance.now() / 1000);
        if (elPreviewNota) {
            if (previewAspectoTemp) {
                elPreviewNota.textContent = `Vista previa: ${previewAspectoTemp.nombre}`;
                elPreviewNota.classList.add('en-preview');
            } else {
                elPreviewNota.textContent = 'Tu Chispín';
                elPreviewNota.classList.remove('en-preview');
            }
        }
    }

    function actualizarHudPerfil() {
        if (!perfil) return;
        if (elNivel) elNivel.textContent = `Nv. ${perfil.nivel}`;
        if (elChispas) elChispas.textContent = perfil.chispas.toLocaleString('es-BO');
        const xpPct = Math.max(0, Math.min(100, (perfil.xp / Math.max(1, perfil.xpSiguiente)) * 100));
        if (elXpBarra) elXpBarra.style.width = `${xpPct.toFixed(1)}%`;
        if (elXpTexto) elXpTexto.textContent = `${perfil.xp}/${perfil.xpSiguiente} XP`;
        if (
            previewAspectoTemp
            && perfil.desbloqueados
            && Array.isArray(perfil.desbloqueados[previewAspectoTemp.cat])
            && perfil.desbloqueados[previewAspectoTemp.cat].includes(previewAspectoTemp.id)
        ) {
            previewAspectoTemp = null;
        }
        if (tabActivo === 'aspectos' && !document.hidden && !expandido) {
            dibujarPreviewActual();
        }
    }

    function elegirProximoLogro() {
        if (!catalogo || !perfil || !Array.isArray(catalogo.logros)) return null;
        let mejor = null;
        let mejorScore = -1;
        for (const l of catalogo.logros) {
            if (perfil.logros.includes(l.id)) continue;
            if (l.campo === 'jefesDorados' && !enVivoJuego) continue;
            const meta = Math.max(1, Number(l.meta) || 1);
            const actual = Math.min(meta, valorProgresoLogro(l));
            const ratio = actual / meta;
            const score = ratio + (actual > 0 ? 0.25 : 0);
            if (score > mejorScore) {
                mejorScore = score;
                mejor = { logro: l, actual, meta };
            }
        }
        return mejor;
    }

    function fijarAccionObjetivo(tabId) {
        objetivoTabAccion = tabId || '';
        if (elObjetivoTexto) {
            elObjetivoTexto.classList.toggle('es-accionable', Boolean(objetivoTabAccion));
            elObjetivoTexto.disabled = !objetivoTabAccion;
        }
    }

    function actualizarObjetivoEnPantalla() {
        if (!elObjetivoTexto || !perfil) return;
        elObjetivoTexto.classList.remove('es-jefe', 'es-completo', 'es-destello', 'ocultar-movil-jefe');

        if (jefe) {
            fijarAccionObjetivo('');
            elObjetivoTexto.classList.add('es-jefe', 'ocultar-movil-jefe');
            elObjetivoTexto.textContent = jefe.dorado
                ? 'Vence al Coloso Dorado en equipo'
                : 'Derrota al Coloso Umbral en equipo';
            return;
        }

        if (destello) {
            fijarAccionObjetivo('');
            elObjetivoTexto.classList.add('es-destello');
            const dentroDz = yo.listo && Math.hypot(yo.x - destello.x, yo.y - destello.y) <= 170;
            elObjetivoTexto.textContent = dentroDz
                ? `En Destello (${destello.seg}s) · ¡Gemas y bono en equipo!`
                : `Destello en ${destello.nombre} (${destello.seg}s) · ¡Gemas doradas!`;
            return;
        }

        if (catalogo && perfil.nivel >= (catalogo.nivelEstilo || 5) && !perfil.estilo) {
            fijarAccionObjetivo('mejoras');
            elObjetivoTexto.textContent = '¡Elige tu estilo Nv. 5 en Mejoras!';
            return;
        }

        const pendientes = (perfil.misiones || []).filter((m) => !m.completada);
        if (pendientes.length > 0) {
            fijarAccionObjetivo('misiones');
            const m = pendientes.find((x) => x.id !== 'jefe_danio') || pendientes[0];
            elObjetivoTexto.textContent = `${m.titulo} ${m.actual}/${m.meta} · +${m.chispas}✨`;
            return;
        }

        const proxLogro = elegirProximoLogro();
        if (proxLogro) {
            fijarAccionObjetivo('logros');
            elObjetivoTexto.classList.add('es-completo');
            const { logro, actual, meta } = proxLogro;
            elObjetivoTexto.textContent = meta > 1
                ? `Logro: ${logro.titulo} ${actual}/${meta} · +${logro.chispas}✨`
                : `Logro: ${logro.titulo} · +${logro.chispas}✨`;
        } else {
            fijarAccionObjetivo('ranking');
            elObjetivoTexto.classList.add('es-completo');
            elObjetivoTexto.textContent = '¡Misiones y logros al día!';
        }
    }

    function actualizarRelojJefe(bossEnSeg) {
        if (!elJefeReloj) return;
        const m = Math.floor(bossEnSeg / 60);
        const s = bossEnSeg % 60;
        const relojTxt = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        if (hudCache.bossReloj !== relojTxt) {
            hudCache.bossReloj = relojTxt;
            elJefeReloj.textContent = relojTxt;
        }
    }

    function actualizarCooldownBoton(elCd, btn, valor, claveCache) {
        if (!elCd || !btn || hudCache[claveCache] === valor) return;
        const prev = hudCache[claveCache] || 0;
        hudCache[claveCache] = valor;
        const enCd = valor > 0;
        elCd.hidden = !enCd;
        btn.classList.toggle('en-recarga', enCd);
        if (enCd) {
            elCd.textContent = `${(valor / 10).toFixed(1)}`;
        } else if (prev > 0 && debeEstarActivo()) {
            btn.classList.remove('recien-lista');
            void btn.offsetWidth;
            btn.classList.add('recien-lista');
        }
    }

    function actualizarHudDinamico(bossEnSeg) {
        const hpPct = Math.max(0, Math.min(100, (yo.hp / Math.max(1, yo.mhp)) * 100));
        const hpWidth = `${hpPct.toFixed(1)}%`;
        const hpCritica = hpPct <= 32 && !(yo.flags & 1);
        if (elVidaBarra) {
            if (hudCache.hpWidth !== hpWidth) {
                hudCache.hpWidth = hpWidth;
                elVidaBarra.style.width = hpWidth;
            }
            if (hudCache.hpCritica !== hpCritica && elVidaBarra.parentElement && elVidaBarra.parentElement.classList) {
                hudCache.hpCritica = hpCritica;
                elVidaBarra.parentElement.classList.toggle('critica', hpCritica);
            }
        }
        const esKo = Boolean(yo.flags & 1);
        const koSeg = esKo && koHastaMs > performance.now() ? Math.max(1, Math.ceil((koHastaMs - performance.now()) / 1000)) : 0;
        const vidaTxt = esKo ? (koSeg > 0 ? `Reaparece (${koSeg}s)` : 'Reapareciendo…') : `${yo.hp}/${yo.mhp}`;
        if (elVidaTexto && hudCache.vidaTxt !== vidaTxt) {
            hudCache.vidaTxt = vidaTxt;
            elVidaTexto.textContent = vidaTxt;
        }
        if (elHabilidades && elHabilidades.classList && hudCache.esKo !== esKo) {
            hudCache.esKo = esKo;
            elHabilidades.classList.toggle('en-ko', esKo);
        }

        const esAfk = Boolean(yo.flags & 16);
        if (esAfk && !afkAvisado) {
            afkAvisado = true;
            mostrarAvisoFlotante('En descanso: muévete para atacar y recoger cristales.');
        } else if (!esAfk) {
            afkAvisado = false;
        }

        if (elZonaChip && catalogo && Array.isArray(catalogo.zonas)) {
            const z = catalogo.zonas[yo.zonaIdx] || catalogo.zonas[0];
            if (z) {
                if (elZonaChip.hidden) elZonaChip.hidden = false;
                if (yo.zonaIdx !== zonaAnteriorIdx) {
                    const huboCambio = zonaAnteriorIdx >= 0;
                    zonaAnteriorIdx = yo.zonaIdx;
                    elZonaChip.textContent = textoSeguro(z.nombre, 24);
                    elZonaChip.style.borderColor = colorCssSeguro(z.color, '#2dd4c5');
                    const ahoraZona = performance.now();
                    if (huboCambio && ahoraZona - ultimoAvisoZonaMs > 4000) {
                        ultimoAvisoZonaMs = ahoraZona;
                        mostrarAvisoFlotante(`${z.nombre}: ${z.efecto}`);
                    }
                    if (huboCambio && tabActivo === 'misiones' && !document.hidden && !expandido) {
                        pintarGuiaZonas();
                    }
                }
            }
        }

        if (elEquipoChip) {
            const bono = catalogo && Array.isArray(catalogo.bonoEquipo)
                ? catalogo.bonoEquipo[Math.min(3, yo.aliadosCerca)]
                : null;
            const eqTxt = yo.aliadosCerca > 0 && bono && bono.etiqueta ? bono.etiqueta : '';
            if (hudCache.eqTxt !== eqTxt) {
                hudCache.eqTxt = eqTxt;
                elEquipoChip.hidden = !eqTxt;
                if (eqTxt) elEquipoChip.textContent = eqTxt;
            }
        }

        if (elCombo) {
            const comboTxt = yo.combo >= 2 ? `×${yo.combo}` : '';
            if (hudCache.comboTxt !== comboTxt) {
                hudCache.comboTxt = comboTxt;
                elCombo.hidden = !comboTxt;
                if (comboTxt) elCombo.textContent = comboTxt;
            }
        }

        actualizarCooldownBoton(elCdImpulso, btnHabImpulso, yo.cd1, 'cd1');
        actualizarCooldownBoton(elCdNova, btnHabNova, yo.cd2, 'cd2');

        if (jefe) {
            if (hudCache.jefeActivo !== true) {
                hudCache.jefeActivo = true;
                if (elJefeEspera) elJefeEspera.hidden = true;
                if (elJefeBarraCaja) elJefeBarraCaja.hidden = false;
            }
            const furia = Boolean(jefe.flags & 2);
            const jefeEstado = `${jefe.dorado ? 1 : 0}:${furia ? 1 : 0}`;
            if (hudCache.jefeEstado !== jefeEstado) {
                hudCache.jefeEstado = jefeEstado;
                if (elJefeBarraCaja) {
                    elJefeBarraCaja.classList.toggle('es-dorado', jefe.dorado);
                    elJefeBarraCaja.classList.toggle('en-furia', furia);
                }
                if (elJefeNombre) {
                    elJefeNombre.textContent = `${jefe.dorado ? 'Coloso Dorado' : 'Coloso Umbral'}${furia ? ' · FURIA' : ''}`;
                }
            }
            const jefeHpTxt = `${jefe.hp}/${jefe.mhp}`;
            if (hudCache.jefeHpTxt !== jefeHpTxt) {
                hudCache.jefeHpTxt = jefeHpTxt;
                if (elJefeBarra) {
                    const pct = Math.max(0, Math.min(100, (jefe.hp / Math.max(1, jefe.mhp)) * 100));
                    elJefeBarra.style.width = `${pct.toFixed(1)}%`;
                }
                if (elJefeHp) elJefeHp.textContent = jefeHpTxt;
            }
        } else {
            if (hudCache.jefeActivo !== false) {
                hudCache.jefeActivo = false;
                if (elJefeBarraCaja) elJefeBarraCaja.hidden = true;
                if (elJefeEspera) elJefeEspera.hidden = false;
            }
            const pronto = bossEnSeg > 0 && bossEnSeg <= 10;
            if (elJefeEspera && hudCache.bossPronto !== pronto) {
                hudCache.bossPronto = pronto;
                elJefeEspera.classList.toggle('pronto', pronto);
            }
            actualizarRelojJefe(bossEnSeg);
        }
    }

    // --- Emotes fijos ---
    function construirEmotes() {
        if (!catalogo || !elEmotesBandeja) return;
        emotesMapa = new Map(catalogo.emotes.map((e) => [e.id, e.texto]));
        elEmotesBandeja.replaceChildren(...catalogo.emotes.map((em) => {
            const b = nodo('button', 'btn-emote-frase', em.texto);
            b.type = 'button';
            b.addEventListener('click', () => {
                AudioFx.desbloquear();
                enviar({ t: 'emote', id: em.id });
                cerrarEmotes();
            });
            return b;
        }));
    }

    if (btnEmotesAbrir && elEmotesBandeja) {
        btnEmotesAbrir.addEventListener('click', () => {
            AudioFx.desbloquear();
            const abrir = elEmotesBandeja.hidden;
            elEmotesBandeja.hidden = !abrir;
            btnEmotesAbrir.setAttribute('aria-expanded', String(abrir));
        });
    }

    // --- Formularios de entrada y cuenta ---
    function iniciarEntrada(payload, detalleConexion) {
        AudioFx.desbloquear();
        if (errorEntrada) errorEntrada.hidden = true;
        modoEntradaPendiente = payload;
        esperaReconexionMs = 1500;
        pausaManualPorCodigo = false;
        if (conectado && enviar(modoEntradaPendiente)) {
            ultimoMensajeServidorMs = performance.now();
            graciaConexionHastaMs = ultimoMensajeServidorMs + 6000;
        } else {
            mostrarEstadoConexion(true, 'Conectando con Valle Chispa…', detalleConexion);
            conectar(Boolean(ws && ws.readyState !== WebSocket.CONNECTING));
        }
    }

    if (formEntrar) {
        formEntrar.addEventListener('submit', (e) => {
            e.preventDefault();
            const apodo = (inputApodoIni ? inputApodoIni.value : '').trim();
            iniciarEntrada({ t: 'hola', apodo }, 'Entrando a la arena.');
        });
    }

    if (formRecupIni) {
        formRecupIni.addEventListener('submit', (e) => {
            e.preventDefault();
            const codigo = (inputCodigoIni ? inputCodigoIni.value : '').trim();
            if (!codigo) {
                if (errorEntrada) {
                    errorEntrada.textContent = 'Escribe tu código de recuperación.';
                    errorEntrada.hidden = false;
                }
                return;
            }
            iniciarEntrada({ t: 'recuperar', codigo }, 'Recuperando tu progreso.');
        });
    }

    // --- Panel inferior de progreso (pestanas) ---
    const tabs = [...document.querySelectorAll('.juego-tab')];
    function abrirTabProgreso(tabId, desplazar = true) {
        if (!tabId) return;
        const boton = tabs.find((t) => t.dataset.tab === tabId);
        if (boton) boton.click();
        const salioDeNativa = Boolean(expandido && obtenerFullscreenElement());
        if (expandido) fijarPantallaCompleta(false);
        if (desplazar) {
            const desplazarPanel = () => {
                const panel = document.getElementById('juegoPanelProgreso');
                if (panel && typeof panel.scrollIntoView === 'function') {
                    panel.scrollIntoView({ behavior: prefiereMenosMovimiento() ? 'auto' : 'smooth', block: 'nearest' });
                }
            };
            if (salioDeNativa) setTimeout(desplazarPanel, 80);
            else desplazarPanel();
        }
    }

    if (btnHudChispas) {
        btnHudChispas.addEventListener('click', () => {
            if (autenticado) abrirTabProgreso('mejoras', true);
        });
    }
    if (elObjetivoTexto) {
        elObjetivoTexto.addEventListener('click', () => {
            if (autenticado && objetivoTabAccion) abrirTabProgreso(objetivoTabAccion, true);
        });
    }
    if (elZonaChip) {
        elZonaChip.addEventListener('click', () => {
            if (!autenticado || !catalogo || !Array.isArray(catalogo.zonas)) return;
            const z = catalogo.zonas[yo.zonaIdx] || catalogo.zonas[0];
            if (z) mostrarAvisoFlotante(`${z.nombre}: ${z.efecto}`);
        });
    }

    tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            const objetivo = tab.dataset.tab || 'mejoras';
            tabActivo = objetivo;
            tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
            document.querySelectorAll('.juego-tab-cuerpo').forEach((panel) => {
                panel.hidden = panel.id !== `tab-${objetivo}`;
            });
            if (objetivo === 'ranking' && autenticado) {
                enviar({ t: 'ranking' });
            }
            pintarPanelPorId(objetivo);
            if (objetivo === 'aspectos' && perfil) {
                dibujarPreviewActual();
            }
        });
    });

    document.querySelectorAll('#aspectosSubtabs .subtab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            catAspectoActual = btn.dataset.cat || 'color';
            previewAspectoTemp = null;
            document.querySelectorAll('#aspectosSubtabs .subtab-btn').forEach((b) => {
                b.setAttribute('aria-pressed', String(b === btn));
            });
            pintarAspectos();
        });
    });

    document.querySelectorAll('.ranking-juego-modos .subtab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            modoRankingActual = btn.dataset.rank || 'semanal';
            document.querySelectorAll('.ranking-juego-modos .subtab-btn').forEach((b) => {
                b.setAttribute('aria-pressed', String(b === btn));
            });
            pintarRanking();
        });
    });

    const btnRefrescarRanking = document.getElementById('btnRefrescarRanking');
    if (btnRefrescarRanking) {
        btnRefrescarRanking.addEventListener('click', () => {
            if (autenticado) enviar({ t: 'ranking' });
        });
    }

    const formCambiarApodo = document.getElementById('formCambiarApodo');
    const inputNuevoApodo = document.getElementById('inputNuevoApodo');
    if (formCambiarApodo && inputNuevoApodo) {
        formCambiarApodo.addEventListener('submit', (e) => {
            e.preventDefault();
            const apodo = inputNuevoApodo.value.trim();
            if (!apodo || !autenticado) return;
            enviar({ t: 'apodo', apodo });
            inputNuevoApodo.value = '';
        });
    }

    const cajaCodigoRecup = document.getElementById('cajaCodigoRecup');
    const textoCodigoRecup = document.getElementById('textoCodigoRecup');
    const btnCopiarCodigo = document.getElementById('btnCopiarCodigo');
    const btnGenerarCodigo = document.getElementById('btnGenerarCodigo');

    function mostrarCodigoRecuperacion(codigo) {
        if (!cajaCodigoRecup || !textoCodigoRecup) return;
        textoCodigoRecup.textContent = textoSeguro(codigo, 20);
        cajaCodigoRecup.hidden = false;
    }

    async function copiarCodigoSeguro(texto) {
        if (typeof window.iudexCopiarTexto === 'function') {
            return window.iudexCopiarTexto(texto);
        }
        if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(texto);
                return true;
            } catch {
                return false;
            }
        }
        return false;
    }

    if (btnCopiarCodigo) {
        btnCopiarCodigo.addEventListener('click', async () => {
            if (!ultimoCodigoMostrado) return;
            const copiado = await copiarCodigoSeguro(ultimoCodigoMostrado);
            mostrarAvisoFlotante(copiado ? 'Código copiado.' : 'Selecciona y copia el código manualmente.');
        });
    }

    if (btnGenerarCodigo) {
        btnGenerarCodigo.addEventListener('click', () => {
            if (!autenticado) return;
            enviar({ t: 'rotar_codigo' });
        });
    }

    const formRecuperarPanel = document.getElementById('formRecuperarPanel');
    const inputCodigoPanel = document.getElementById('inputCodigoPanel');
    if (formRecuperarPanel && inputCodigoPanel) {
        formRecuperarPanel.addEventListener('submit', (e) => {
            e.preventDefault();
            const codigo = inputCodigoPanel.value.trim();
            if (!codigo || !autenticado) return;
            enviar({ t: 'recuperar', codigo });
            inputCodigoPanel.value = '';
        });
    }

    function fijarBadgeBoton(boton, texto, claseExtra = '') {
        if (!boton) return;
        let badge = boton.querySelector('.tab-badge');
        if (!texto) {
            if (badge) badge.remove();
            return;
        }
        if (!badge) {
            badge = nodo('span', 'tab-badge');
            boton.append(badge);
        }
        badge.className = claseExtra ? `tab-badge ${claseExtra}` : 'tab-badge';
        badge.textContent = textoSeguro(texto, 16);
    }

    function actualizarBadgesTabs() {
        if (!catalogo || !perfil) return;
        const tabMejoras = document.querySelector('.juego-tab[data-tab="mejoras"]');
        const tabAspectos = document.querySelector('.juego-tab[data-tab="aspectos"]');
        const tabMisiones = document.querySelector('.juego-tab[data-tab="misiones"]');
        const subMascota = document.querySelector('#aspectosSubtabs .subtab-btn[data-cat="mascota"]');

        const faltaEstilo = perfil.nivel >= (catalogo.nivelEstilo || 5) && !perfil.estilo;
        let comprablesMejora = 0;
        for (const m of catalogo.mejoras || []) {
            const nv = perfil.mejoras[m.id] || 0;
            if (nv < m.maxNivel && perfil.chispas >= m.costos[nv]) {
                comprablesMejora++;
            }
        }
        if (faltaEstilo) {
            fijarBadgeBoton(tabMejoras, '¡Estilo!', 'es-estilo');
        } else if (comprablesMejora > 0) {
            fijarBadgeBoton(tabMejoras, String(comprablesMejora));
        } else {
            fijarBadgeBoton(tabMejoras, '');
        }
        if (btnHudChispas) {
            btnHudChispas.classList.toggle('con-mejora', faltaEstilo || comprablesMejora > 0);
        }

        const mascDesb = (perfil.desbloqueados && perfil.desbloqueados.mascota) || [];
        const sombDesb = (perfil.desbloqueados && perfil.desbloqueados.sombrero) || [];
        const auraDesb = (perfil.desbloqueados && perfil.desbloqueados.aura) || [];
        const tieneMascotaLibre = mascDesb.length > 1 && perfil.equipado.mascota === 'ninguna';
        const tieneCosmeticoLibre = (sombDesb.length > 1 && perfil.equipado.sombrero === 'ninguno')
            || (auraDesb.length > 1 && perfil.equipado.aura === 'ninguna');

        fijarBadgeBoton(subMascota, tieneMascotaLibre ? '!' : '', 'es-turquesa');
        fijarBadgeBoton(tabAspectos, (tieneMascotaLibre || tieneCosmeticoLibre) ? 'Nuevo' : '', 'es-turquesa');

        if (perfil.cofreDiario) {
            const c = perfil.cofreDiario;
            fijarBadgeBoton(tabMisiones, c.reclamado ? '✓' : `${c.completadas}/${c.total}`, c.reclamado ? 'es-ok' : '');
        }
    }

    function marcarPanelesSucios(lista = ['mejoras', 'aspectos', 'misiones', 'logros', 'ranking']) {
        for (const id of lista) panelesSucios.add(id);
    }

    function pintarPanelPorId(id) {
        if (!panelesSucios.has(id)) return;
        panelesSucios.delete(id);
        if (id === 'mejoras') {
            pintarEstiloJuego();
            pintarMejoras();
        } else if (id === 'aspectos') {
            pintarAspectos();
        } else if (id === 'misiones') {
            pintarMisiones();
        } else if (id === 'logros') {
            pintarLogros();
        } else if (id === 'ranking') {
            pintarRanking();
        }
    }

    function pintarPanelActivoSiSucio() {
        if (!perfil || document.hidden || expandido) return;
        pintarPanelPorId(tabActivo);
    }

    function pintarPaneles() {
        actualizarBadgesTabs();
        marcarPanelesSucios();
        pintarPanelActivoSiSucio();
    }

    function pintarEstiloJuego() {
        const cont = document.getElementById('cajaEstiloJuego');
        if (!cont || !catalogo || !perfil || !Array.isArray(catalogo.estilos)) return;
        cont.hidden = false;

        const nivelReq = catalogo.nivelEstilo || 5;
        const costoCambio = catalogo.costoCambioEstilo || 40;
        const desbloqueado = perfil.nivel >= nivelReq;
        const estiloActual = perfil.estilo || null;

        const cab = nodo('div', 'estilo-cabecera');
        const subtitulo = !desbloqueado
            ? `Se desbloquea al nivel ${nivelReq} (te falta${nivelReq - perfil.nivel === 1 ? '' : 'n'} ${nivelReq - perfil.nivel})`
            : estiloActual
                ? `Puedes cambiar de estilo cuando quieras (${costoCambio} chispas)`
                : '¡Primera elección GRATIS! Define cómo juegas';
        cab.append(
            nodo('strong', '', 'Estilo de juego (Nivel 5)'),
            nodo('span', '', subtitulo)
        );

        const iconosEstilo = { cazador: 'ic-espadas', guardian: 'ic-escudo', explorador: 'ic-rayo' };
        const rejilla = nodo('div', 'estilo-rejilla');
        for (const est of catalogo.estilos) {
            const esActivo = estiloActual === est.id;
            const btn = nodo('button', `estilo-card${esActivo ? ' activo' : ''}`);
            btn.type = 'button';
            btn.disabled = !desbloqueado || (!esActivo && Boolean(estiloActual) && perfil.chispas < costoCambio);
            if (btn.style && typeof btn.style.setProperty === 'function') {
                btn.style.setProperty('--estilo-col', colorCssSeguro(est.color, '#2dd4c5'));
            }

            const top = nodo('div', 'estilo-card-top');
            const icEst = nodo('span', 'estilo-icono-caja');
            icEst.append(iconoSvg(iconosEstilo[est.id] || 'ic-chispa', 'ic ic-mini'));
            const tituloEst = nodo('span', 'estilo-titulo');
            tituloEst.append(icEst, nodo('strong', '', est.nombre));
            top.append(
                tituloEst,
                nodo('span', 'estilo-rol', est.rol || '')
            );

            let accionTxt = `Nivel ${nivelReq}`;
            if (esActivo) accionTxt = 'Activo';
            else if (desbloqueado) accionTxt = estiloActual ? `Cambiar · ${costoCambio} ✨` : 'Elegir gratis';

            btn.append(top, nodo('small', '', est.desc), nodo('span', 'estilo-accion', accionTxt));
            btn.addEventListener('click', () => {
                if (!desbloqueado || esActivo) return;
                AudioFx.tocar('compra');
                enviar({ t: 'estilo', id: est.id });
            });
            rejilla.append(btn);
        }

        cont.replaceChildren(cab, rejilla);
    }

    function textoBonoMejora(m, nv) {
        if (nv <= 0) return m.desc;
        if (m.id === 'fuerza') return `Actual: +${Math.round(nv * m.porNivel * 100)}% daño · ${m.desc}`;
        if (m.id === 'vitalidad') return `Actual: +${nv * m.porNivel} vida · ${m.desc}`;
        if (m.id === 'agilidad') return `Actual: +${Math.round(nv * m.porNivel * 100)}% vel. · ${m.desc}`;
        if (m.id === 'iman') return `Actual: +${nv * m.porNivel} alcance · ${m.desc}`;
        if (m.id === 'recarga') return `Actual: -${Math.round(nv * m.porNivel * 100)}% espera · ${m.desc}`;
        return m.desc;
    }

    function pintarMejoras() {
        const cont = document.getElementById('listaMejoras');
        const attrsEl = document.getElementById('resumenAtributosJuego');
        if (!cont || !catalogo || !perfil) return;

        if (attrsEl && perfil.atributos) {
            const a = perfil.atributos;
            attrsEl.hidden = false;
            const fichas = [
                ['Daño', String(a.danio)],
                ['Vida', String(a.maxHp)],
                ['Velocidad', String(a.velocidad)],
                ['Imán', String(a.iman)],
                ['Recarga', `-${a.recargaPct}%`],
            ];
            attrsEl.replaceChildren(...fichas.map(([etq, val]) => {
                const chip = nodo('span', 'atributo-chip');
                chip.append(document.createTextNode(`${etq} `), nodo('strong', '', val));
                return chip;
            }));
        }

        const iconosMejora = {
            fuerza: 'ic-espadas',
            vitalidad: 'ic-corazon',
            agilidad: 'ic-rayo',
            iman: 'ic-chispa',
            recarga: 'ic-reloj',
        };

        cont.replaceChildren(...catalogo.mejoras.map((m) => {
            const nv = perfil.mejoras[m.id] || 0;
            const alMax = nv >= m.maxNivel;
            const costo = alMax ? 0 : m.costos[nv];

            const card = nodo('div', `mejora-card${alMax ? ' al-maximo' : ''}`);
            card.setAttribute('data-mejora', textoSeguro(m.id, 20));
            const izq = nodo('div', 'mejora-izq');
            const icCaja = nodo('span', `mejora-icono mejora-icono-${textoSeguro(m.id, 20)}`);
            icCaja.append(iconoSvg(iconosMejora[m.id] || 'ic-chispa', 'ic ic-peq'));

            const info = nodo('div', 'mejora-info');
            info.append(
                nodo('strong', '', `${m.nombre} (Nv. ${nv}/${m.maxNivel})`),
                nodo('small', '', alMax ? textoBonoMejora(m, nv).split(' · ')[0] : textoBonoMejora(m, nv))
            );
            const pips = nodo('div', 'mejora-pips');
            for (let i = 0; i < m.maxNivel; i++) {
                pips.append(nodo('span', i < nv ? 'mejora-pip lleno' : 'mejora-pip'));
            }
            info.append(pips);
            izq.append(icCaja, info);

            const btn = nodo('button', alMax ? 'btn btn-secundario btn-compacto' : 'btn btn-primario btn-compacto', alMax ? 'Máximo' : `${costo} ✨`);
            btn.type = 'button';
            btn.disabled = alMax || perfil.chispas < costo;
            btn.addEventListener('click', () => {
                AudioFx.tocar('compra');
                enviar({ t: 'mejora', id: m.id });
            });

            card.append(izq, btn);
            return card;
        }));
    }

    function pintarAspectos() {
        const cont = document.getElementById('listaAspectos');
        if (!cont || !catalogo || !perfil) return;
        const lista = catalogo.aspectos[catAspectoActual] || [];
        const desb = perfil.desbloqueados[catAspectoActual] || [];
        const eq = perfil.equipado[catAspectoActual];

        if (elResumenAspectos) {
            let totalCat = 0;
            let totalDesb = 0;
            for (const [cat, items] of Object.entries(catalogo.aspectos || {})) {
                const reales = items.filter((x) => x.id !== 'ninguno' && x.id !== 'ninguna');
                const propios = perfil.desbloqueados[cat] || [];
                totalCat += reales.length;
                totalDesb += reales.filter((x) => propios.includes(x.id)).length;
            }
            elResumenAspectos.textContent = `Colección: ${totalDesb}/${totalCat} desbloqueados · Toca cualquiera para probarlo`;
        }

        cont.replaceChildren(...lista.map((a) => {
            const yaTiene = desb.includes(a.id);
            const listoPorReq = (a.req.tipo === 'nivel' && perfil.nivel >= a.req.valor)
                || (a.req.tipo === 'racha' && perfil.racha && perfil.racha.mejor >= a.req.valor);
            const disponible = yaTiene || listoPorReq;
            const puesto = eq === a.id;
            const esDirecto = a.req.tipo === 'directo' || a.req.tipo === 'directo_jefe';
            const comprable = !disponible && a.req.tipo === 'chispas' && perfil.chispas >= a.req.valor;
            const bloqueado = !disponible && !comprable;
            const enPreview = Boolean(previewAspectoTemp && previewAspectoTemp.cat === catAspectoActual && previewAspectoTemp.id === a.id);

            let estado = 'Tocar para equipar';
            if (puesto) estado = 'Equipado';
            else if (comprable) estado = `Comprar · ${a.req.valor} ✨`;
            else if (bloqueado) {
                if (a.req.tipo === 'chispas') estado = `${a.req.valor} chispas`;
                else if (a.req.tipo === 'nivel') {
                    const falta = Math.max(1, a.req.valor - perfil.nivel);
                    estado = `Nivel ${a.req.valor} (te falta${falta === 1 ? '' : 'n'} ${falta})`;
                } else if (a.req.tipo === 'racha') estado = `Racha ${a.req.valor} días`;
                else if (a.req.tipo === 'directo') estado = 'Juega en directo';
                else if (a.req.tipo === 'directo_jefe') estado = 'Coloso Dorado en vivo';
            }

            let clases = 'aspecto-card';
            if (puesto) clases += ' equipado';
            else if (disponible) clases += ' disponible';
            else if (comprable) clases += ' comprable';
            else clases += ' bloqueado';
            if (enPreview) clases += ' en-preview';
            if (esDirecto) clases += ' directo-exclusivo';

            const btn = nodo('button', clases);
            btn.type = 'button';
            const top = nodo('div', 'aspecto-top');
            if (a.hex) {
                const muestra = nodo('span', 'muestra-color');
                const hex1 = colorCssSeguro(a.hex);
                const hex2 = a.hex2 ? colorCssSeguro(a.hex2, hex1) : hex1;
                muestra.style.background = `linear-gradient(135deg, ${hex1} 15%, ${hex2} 95%)`;
                top.append(muestra);
            } else if (typeof Arte.dibujarMiniAspecto === 'function') {
                const miniCaja = nodo('span', 'aspecto-mini');
                const claveMini = `${catAspectoActual}:${a.id}`;
                let miniCanvas = miniAspectoCache.get(claveMini);
                if (!miniCanvas) {
                    miniCanvas = document.createElement('canvas');
                    miniCanvas.width = 44;
                    miniCanvas.height = 44;
                    miniCanvas.className = 'aspecto-mini-canvas';
                    miniCanvas.setAttribute('aria-hidden', 'true');
                    Arte.dibujarMiniAspecto(miniCanvas, catAspectoActual, a.id, 0.8);
                    miniAspectoCache.set(claveMini, miniCanvas);
                }
                miniCaja.append(miniCanvas);
                top.append(miniCaja);
            }
            top.append(nodo('strong', '', a.nombre));
            btn.append(top);
            if (a.efectoTexto) {
                btn.append(nodo('span', 'aspecto-efecto', a.efectoTexto));
            }
            btn.append(nodo('span', 'aspecto-estado', estado));
            btn.addEventListener('click', () => {
                if (puesto) {
                    previewAspectoTemp = null;
                    dibujarPreviewActual();
                    return;
                }
                if (bloqueado) {
                    previewAspectoTemp = { cat: catAspectoActual, id: a.id, nombre: a.nombre };
                    pintarAspectos();
                    return;
                }
                previewAspectoTemp = null;
                AudioFx.tocar('compra');
                enviar({ t: 'aspecto', cat: catAspectoActual, id: a.id });
            });
            return btn;
        }));
        if (tabActivo === 'aspectos' && !document.hidden && !expandido) {
            dibujarPreviewActual();
        }
    }

    function textoReinicioDiarioBo() {
        const boSeg = Math.floor((Date.now() - 4 * 3600 * 1000) / 1000);
        const segRest = Math.max(60, 86400 - (((boSeg % 86400) + 86400) % 86400));
        const h = Math.floor(segRest / 3600);
        const m = Math.floor((segRest % 3600) / 60);
        return h > 0 ? `en ${h}h ${m}m` : `en ${m}m`;
    }

    function pintarGuiaZonas() {
        const cont = document.getElementById('guiaZonasJuego');
        if (!cont || !catalogo || !Array.isArray(catalogo.zonas) || !perfil) return;
        const vistas = new Set((perfil.stats && perfil.stats.zonasVistas) || []);
        const cab = nodo('div', 'zonas-guia-cab');
        cab.append(
            nodo('strong', '', `Zonas del valle (${vistas.size}/${catalogo.zonas.length})`),
            nodo('span', '', 'Cada zona da un bono al instante')
        );
        const rejilla = nodo('div', 'zonas-guia-rejilla');
        for (const z of catalogo.zonas) {
            const esActual = yo.zonaIdx === z.idx;
            const visitada = vistas.has(z.id);
            const card = nodo('div', `zona-guia-card${esActual ? ' actual' : ''}${visitada ? ' visitada' : ''}`);
            if (card.style && typeof card.style.setProperty === 'function') {
                card.style.setProperty('--zona-col', colorCssSeguro(z.color, '#2dd4c5'));
            }
            const top = nodo('div', 'zona-guia-top');
            const dir = DIR_ZONAS[z.idx] || '';
            const marca = esActual ? 'Aquí' : visitada ? `${dir} ✓` : dir;
            top.append(nodo('strong', '', z.nombre), nodo('span', 'zona-guia-dir', marca));
            card.append(top, nodo('small', '', z.efecto));
            rejilla.append(card);
        }
        cont.hidden = false;
        cont.replaceChildren(cab, rejilla);
    }

    function pintarMisiones() {
        const res = document.getElementById('resumenRacha');
        const cal = document.getElementById('rachaCalendario');
        const cofreEl = document.getElementById('cofreDiarioCaja');
        const cont = document.getElementById('listaMisiones');
        if (!cont || !perfil) return;

        actualizarEventoSemanal();

        const rachaActual = perfil.racha.actual || 1;
        const sig = perfil.siguienteRacha;
        const reinicioTxt = textoReinicioDiarioBo();
        if (res) {
            res.replaceChildren(
                nodo('strong', '', `Racha actual: ${rachaActual} día${rachaActual === 1 ? '' : 's'} (mejor: ${perfil.racha.mejor})`),
                nodo('span', '', sig ? `Mañana (${reinicioTxt}): ${sig.etiqueta}` : `Nuevas misiones ${reinicioTxt}`)
            );
        }

        if (cal && catalogo && Array.isArray(catalogo.rachaRecompensas)) {
            const diaTope = Math.min(7, rachaActual);
            const mananaDia = rachaActual < 7 ? rachaActual + 1 : 7;
            cal.replaceChildren(...catalogo.rachaRecompensas.map((r) => {
                let clase = 'racha-dia';
                if (r.dia < diaTope) clase += ' hecho';
                else if (r.dia === diaTope) clase += ' actual';
                else if (r.dia === mananaDia) clase += ' manana';
                if (r.aspecto) clase += ' hito';

                const celda = nodo('div', clase);
                const yaTieneAsp = Boolean(
                    r.aspecto
                    && perfil.desbloqueados
                    && Array.isArray(perfil.desbloqueados[r.aspecto.cat])
                    && perfil.desbloqueados[r.aspecto.cat].includes(r.aspecto.id)
                );
                const etiquetaDia = yaTieneAsp && r.xp > 0
                    ? `+${r.chispas} ✨ · +${r.xp} XP`
                    : r.etiqueta;
                celda.append(
                    nodo('strong', '', r.dia === diaTope ? `Día ${r.dia} ✓` : `Día ${r.dia}`),
                    nodo('span', '', etiquetaDia)
                );
                return celda;
            }));
        }

        if (cofreEl && perfil.cofreDiario) {
            const c = perfil.cofreDiario;
            cofreEl.className = `cofre-diario-caja${c.reclamado ? ' abierto' : ''}`;
            const tituloCofre = nodo('strong', 'caja-titulo-ic');
            tituloCofre.append(
                iconoSvg('ic-regalo', 'ic ic-peq'),
                document.createTextNode(c.reclamado ? 'Cofre Diario abierto hoy' : `Cofre Diario (${c.completadas}/${c.total} misiones)`)
            );
            cofreEl.replaceChildren(
                tituloCofre,
                nodo('span', '', c.reclamado ? '¡Bien hecho! Vuelve mañana por otro cofre' : `Premio: +${c.chispas} ✨ y +${c.xp} XP`)
            );
        }

        cont.replaceChildren(...(perfil.misiones || []).map((m) => {
            const pct = Math.min(100, Math.round((m.actual / Math.max(1, m.meta)) * 100));
            const card = nodo('div', `mision-card${m.completada ? ' lista' : ''}`);
            const fila = nodo('div', 'mision-fila');
            fila.append(
                nodo('strong', '', m.titulo),
                nodo('span', '', m.completada ? 'Completada' : `${m.actual}/${m.meta} · +${m.chispas} chispas`)
            );
            const barra = nodo('div', 'mision-barra');
            const relleno = nodo('span');
            relleno.style.width = `${pct}%`;
            barra.append(relleno);
            card.append(fila, barra);
            return card;
        }));
        pintarGuiaZonas();
    }

    function valorProgresoLogro(logro) {
        if (!perfil || !logro) return 0;
        if (logro.campo === 'nivel') return perfil.nivel || 1;
        if (logro.campo === 'mejorRacha') return (perfil.racha && perfil.racha.mejor) || 1;
        if (logro.campo === 'tieneEstilo') return perfil.estilo ? 1 : 0;
        if (logro.campo === 'zonasExploradas') return (perfil.stats && perfil.stats.zonasExploradas) || 0;
        return (perfil.stats && perfil.stats[logro.campo]) || 0;
    }

    function pintarLogros() {
        const cont = document.getElementById('listaLogros');
        if (!cont || !catalogo || !perfil) return;
        if (elResumenLogros) {
            elResumenLogros.textContent = `Logros completados: ${perfil.logros.length}/${catalogo.logros.length}`;
        }
        cont.replaceChildren(...catalogo.logros.map((l) => {
            const tiene = perfil.logros.includes(l.id);
            const card = nodo('div', `logro-card${tiene ? ' lista' : ''}`);
            const fila = nodo('div', 'mision-fila');
            const tituloLogro = nodo('strong', 'caja-titulo-ic');
            tituloLogro.append(
                iconoSvg(tiene ? 'ic-trofeo' : 'ic-medalla', 'ic ic-mini'),
                document.createTextNode(textoSeguro(l.titulo, 64))
            );
            fila.append(
                tituloLogro,
                nodo('span', tiene ? 'logro-estado-ok' : '', tiene ? 'Desbloqueado' : `+${l.chispas} ✨`)
            );
            card.append(fila, nodo('small', '', l.desc));
            if (!tiene && l.campo && l.meta > 1) {
                const actual = Math.min(l.meta, valorProgresoLogro(l));
                const pct = Math.min(100, Math.round((actual / Math.max(1, l.meta)) * 100));
                const progFila = nodo('div', 'logro-progreso-fila');
                const barra = nodo('div', 'mision-barra');
                const relleno = nodo('span');
                relleno.style.width = `${pct}%`;
                barra.append(relleno);
                progFila.append(barra, nodo('small', '', `${actual}/${l.meta}`));
                card.append(progFila);
            }
            return card;
        }));
    }

    function pintarRanking() {
        const lista = document.getElementById('listaRankingJuego');
        const nota = document.getElementById('miPuestoNota');
        if (!lista || !rankings) return;

        const filas = modoRankingActual === 'semanal' ? rankings.semanal : rankings.historico;
        const miPos = modoRankingActual === 'semanal' ? rankings.miPosSemanal : rankings.miPosHistorica;

        if (nota) {
            const prefijo = modoRankingActual === 'semanal' ? `Semana ${rankings.semana} (Bolivia)` : 'Ranking histórico total';
            let metaTxt = '';
            if (miPos === 1) {
                metaTxt = ' · ¡Líder de la tabla!';
            } else if (miPos && miPos > 1 && filas && filas[miPos - 2] && filas[miPos - 1]) {
                const falta = Math.max(1, Number(filas[miPos - 2].xp || 0) - Number(filas[miPos - 1].xp || 0) + 1);
                metaTxt = ` · Te faltan ${falta.toLocaleString('es-BO')} XP para #${miPos - 1}`;
            } else if (miPos && filas && filas.length > 0 && miPos > filas.length) {
                const corte = Number(filas[filas.length - 1].xp || 0);
                const miXp = perfil ? Number(modoRankingActual === 'semanal' ? perfil.semanalXp : perfil.xpTotal) : NaN;
                if (Number.isFinite(miXp) && corte >= miXp) {
                    const faltaTop = Math.max(1, corte - miXp + 1);
                    metaTxt = ` · Te faltan ${faltaTop.toLocaleString('es-BO')} XP para el Top ${filas.length}`;
                } else {
                    metaTxt = ` · Top ${filas.length} desde ${corte.toLocaleString('es-BO')} XP`;
                }
            }
            nota.textContent = miPos ? `${prefijo} · Tu puesto: #${miPos}${metaTxt}` : `${prefijo} · Recoge cristales o vence monstruos para entrar.`;
        }

        if (!filas || !filas.length) {
            lista.replaceChildren(nodo('li', 'vacio-juego', 'Todavía no hay puntajes registrados en este periodo.'));
            return;
        }

        lista.replaceChildren(...filas.map((f) => {
            const esYo = perfil && f.id === perfil.id;
            const podioClase = f.puesto >= 1 && f.puesto <= 3 ? ` puesto-${f.puesto}` : '';
            const li = nodo('li', `ranking-juego-item${podioClase}${esYo ? ' es-yo' : ''}`);
            const muestra = nodo('span', 'muestra-color');
            const col = Arte.COLORES[Arte.indiceColor(f.color)];
            const h1 = colorCssSeguro(col ? col.hex : '#2dd4c5');
            const h2 = colorCssSeguro(col && col.hex2 ? col.hex2 : h1);
            muestra.style.background = `linear-gradient(135deg, ${h1} 15%, ${h2} 95%)`;
            li.append(
                nodo('span', 'ranking-juego-puesto', `#${f.puesto}`),
                muestra,
                nodo('span', 'ranking-juego-nombre', `${textoSeguro(f.apodo, 16)} (Nv.${f.nivel})`),
                nodo('span', 'ranking-juego-xp', `${Number(f.xp || 0).toLocaleString('es-BO')} XP`)
            );
            return li;
        }));
    }

    // --- Controles tactiles (joystick flotante con un dedo) y teclado ---
    function posicionLocal(ev) {
        const rect = canvas.getBoundingClientRect();
        return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    }

    canvas.addEventListener('pointerdown', (ev) => {
        if (!autenticado) return;
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        if (!Number.isFinite(ev.clientX) || !Number.isFinite(ev.clientY)) return;
        if (ev.pointerType !== 'mouse') ev.preventDefault();
        AudioFx.desbloquear();
        cerrarEmotes();
        if (
            document.activeElement
            && document.activeElement !== document.body
            && document.activeElement !== canvas
            && typeof document.activeElement.blur === 'function'
        ) {
            document.activeElement.blur();
        }
        if (joy.activo) return;
        const p = posicionLocal(ev);
        joy.activo = true;
        joy.pointerId = ev.pointerId;
        joy.origenX = p.x;
        joy.origenY = p.y;
        joy.puntaX = p.x;
        joy.puntaY = p.y;
        joy.dx = 0;
        joy.dy = 0;
        try { canvas.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
    });

    function actualizarJoystick(ev) {
        if (!joy.activo || ev.pointerId !== joy.pointerId) return;
        if (ev.pointerType === 'mouse' && ev.buttons === 0) {
            soltarJoystick(ev);
            return;
        }
        if (!Number.isFinite(ev.clientX) || !Number.isFinite(ev.clientY)) return;
        const p = posicionLocal(ev);
        const vx = p.x - joy.origenX;
        const vy = p.y - joy.origenY;
        const dist = Math.hypot(vx, vy);
        const clamped = Math.min(joy.radio, dist);
        if (dist > 4) {
            joy.puntaX = joy.origenX + (vx / dist) * clamped;
            joy.puntaY = joy.origenY + (vy / dist) * clamped;
            joy.dx = (vx / dist) * (clamped / joy.radio);
            joy.dy = (vy / dist) * (clamped / joy.radio);
        } else {
            joy.puntaX = joy.origenX;
            joy.puntaY = joy.origenY;
            joy.dx = 0;
            joy.dy = 0;
        }
    }

    canvas.addEventListener('pointermove', actualizarJoystick);
    window.addEventListener('pointermove', (ev) => {
        if (ev && ev.target === canvas) return;
        actualizarJoystick(ev);
    });

    function soltarJoystick(ev) {
        if (!joy.activo || (ev && ev.pointerId !== undefined && ev.pointerId !== joy.pointerId)) return;
        const pid = joy.pointerId;
        joy.activo = false;
        joy.pointerId = null;
        joy.dx = 0;
        joy.dy = 0;
        if (pid !== null && typeof canvas.releasePointerCapture === 'function') {
            try { canvas.releasePointerCapture(pid); } catch { /* ignore */ }
        }
        enviarEntradaSiCambio(true);
    }

    canvas.addEventListener('pointerup', soltarJoystick);
    canvas.addEventListener('pointercancel', soltarJoystick);
    canvas.addEventListener('lostpointercapture', soltarJoystick);
    canvas.addEventListener('contextlost', (e) => {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        detenerBucle();
    });
    canvas.addEventListener('contextrestored', () => {
        pedirAjusteCanvas();
        if (debeEstarActivo()) iniciarBucle();
    });
    window.addEventListener('pointerup', soltarJoystick);
    window.addEventListener('pointercancel', soltarJoystick);
    canvas.addEventListener('touchmove', (e) => {
        if (joy.activo) e.preventDefault();
    }, { passive: false });
    escenario.addEventListener('contextmenu', (e) => {
        const tag = e.target && e.target.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault();
    });

    function vincularBotonHabilidad(btn, idHab) {
        if (!btn) return;
        btn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            AudioFx.desbloquear();
            if (autenticado) enviar({ t: 'hab', id: idHab });
        });
        btn.addEventListener('click', (e) => {
            if (e.detail !== 0 && 'PointerEvent' in window) return;
            AudioFx.desbloquear();
            if (autenticado) enviar({ t: 'hab', id: idHab });
        });
    }

    vincularBotonHabilidad(btnHabImpulso, 'impulso');
    vincularBotonHabilidad(btnHabNova, 'nova');

    document.addEventListener('keydown', (e) => {
        if (document.body && document.body.classList && document.body.classList.contains('modal-abierto')) {
            return;
        }
        if (tutorialAbierto) {
            if (e.key === 'Escape' || e.key === 'Enter') {
                e.preventDefault();
                cerrarTutorial();
            }
            return;
        }
        if (e.key === 'Escape') {
            if (elEmotesBandeja && !elEmotesBandeja.hidden) {
                cerrarEmotes();
                return;
            }
            if (expandido) {
                fijarPantallaCompleta(false);
                return;
            }
        }
        if (!autenticado || e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;

        const k = e.key.toLowerCase();
        if (k === ' ' && (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY')) return;
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
            if (k.startsWith('arrow') && enPantalla) e.preventDefault();
            AudioFx.desbloquear();
            teclas.add(k);
        } else if (k === ' ' || k === 'shift') {
            if (k === ' ' && enPantalla) e.preventDefault();
            AudioFx.desbloquear();
            enviar({ t: 'hab', id: 'impulso' });
        } else if (k === 'e' || k === 'f') {
            AudioFx.desbloquear();
            enviar({ t: 'hab', id: 'nova' });
        } else if (k === 'm') {
            alternarMusica();
        } else if (catalogo && k >= '1' && k <= '8') {
            const em = catalogo.emotes[Number(k) - 1];
            if (em) enviar({ t: 'emote', id: em.id });
        }
    });

    document.addEventListener('keyup', (e) => {
        teclas.delete(e.key.toLowerCase());
    });

    window.addEventListener('blur', () => {
        teclas.clear();
        soltarJoystick(null);
        enviarEntradaSiCambio(true);
    });

    function calcularEntrada() {
        if (joy.activo) {
            return [joy.dx, joy.dy];
        }
        let dx = 0;
        let dy = 0;
        if (teclas.has('a') || teclas.has('arrowleft')) dx -= 1;
        if (teclas.has('d') || teclas.has('arrowright')) dx += 1;
        if (teclas.has('w') || teclas.has('arrowup')) dy -= 1;
        if (teclas.has('s') || teclas.has('arrowdown')) dy += 1;
        const mag = Math.hypot(dx, dy);
        if (mag > 1) return [dx / mag, dy / mag];
        return [dx, dy];
    }

    function enviarEntradaSiCambio(forzar = false) {
        if (!autenticado || document.hidden) return;
        const ahora = performance.now();
        const [dx, dy] = calcularEntrada();
        const qx = Math.round(dx * 100) / 100;
        const qy = Math.round(dy * 100) / 100;
        const cambio = Math.abs(qx - ultDx) > 0.06 || Math.abs(qy - ultDy) > 0.06;
        const seDetuvo = qx === 0 && qy === 0 && (ultDx !== 0 || ultDy !== 0);
        const transcurrido = ahora - ultimoEnvioInMs;
        if (!forzar && !seDetuvo) {
            if (qx === 0 && qy === 0 && ultDx === 0 && ultDy === 0) return;
            if (cambio) {
                if (transcurrido < 65) return;
            } else if (transcurrido < 1500) {
                return;
            }
        }
        ultimoEnvioInMs = ahora;
        ultDx = qx;
        ultDy = qy;
        enviar({ t: 'in', dx: qx, dy: qy });
    }

    // --- Tamano responsivo con DPR acotado (adaptado a Android modesto), sin reasignar GPU si no cambia ---
    function ajustarTamanoCanvas() {
        sincronizarViewportFullscreen();
        const rect = escenario.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10) return;
        const nuevoDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        const nuevoAncho = Math.round(rect.width);
        const nuevoAlto = Math.round(rect.height);
        const nuevoW = Math.round(nuevoAncho * nuevoDpr);
        const nuevoH = Math.round(nuevoAlto * nuevoDpr);
        dprActual = nuevoDpr;
        anchoLogico = nuevoAncho;
        altoLogico = nuevoAlto;
        if (canvas.width !== nuevoW || canvas.height !== nuevoH) {
            canvas.width = nuevoW;
            canvas.height = nuevoH;
        }
        ctx.setTransform(dprActual, 0, 0, dprActual, 0, 0);
        if (!document.hidden) medirHudAbajo();
    }

    function pedirAjusteCanvas() {
        if (rafAjusteCanvas) return;
        rafAjusteCanvas = requestAnimationFrame(() => {
            rafAjusteCanvas = 0;
            ajustarTamanoCanvas();
        });
    }

    function manejarCambioOrientacion() {
        soltarJoystick(null);
        pedirAjusteCanvas();
        if (timerOrientacion1) clearTimeout(timerOrientacion1);
        if (timerOrientacion2) clearTimeout(timerOrientacion2);
        timerOrientacion1 = setTimeout(() => {
            timerOrientacion1 = null;
            ajustarTamanoCanvas();
        }, 150);
        timerOrientacion2 = setTimeout(() => {
            timerOrientacion2 = null;
            ajustarTamanoCanvas();
        }, 360);
    }

    ajustarTamanoCanvas();
    window.addEventListener('resize', pedirAjusteCanvas, { passive: true });
    window.addEventListener('orientationchange', manejarCambioOrientacion);
    if (window.screen && window.screen.orientation && typeof window.screen.orientation.addEventListener === 'function') {
        window.screen.orientation.addEventListener('change', manejarCambioOrientacion);
    }
    if (window.visualViewport) {
        const ajustarSiExpandido = () => {
            if (expandido) pedirAjusteCanvas();
        };
        window.visualViewport.addEventListener('resize', ajustarSiExpandido);
        window.visualViewport.addEventListener('scroll', ajustarSiExpandido);
    }
    if ('ResizeObserver' in window) {
        const ro = new ResizeObserver(pedirAjusteCanvas);
        ro.observe(escenario);
    }

    // Pausar automáticamente al ocultar pestaña, salir de vista, pasar a bfcache o perder red
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            if (timerReconexion) {
                limpiarTimerReconexion();
                if (!pausaManualPorCodigo && tieneSesionPendiente()) {
                    reconexionPendiente = true;
                }
            }
            sincronizarEstadoActivo();
        } else {
            graciaConexionHastaMs = performance.now() + 6000;
            enPantalla = estaEscenarioVisible();
            if (!pausaManualPorCodigo && reconexionPendiente && !ws && tieneSesionPendiente()) {
                esperaReconexionMs = 1500;
                conectar(false);
                return;
            }
            sincronizarEstadoActivo();
            pintarPanelActivoSiSucio();
        }
    });

    window.addEventListener('offline', () => {
        estuvoOffline = true;
        limpiarTimerReconexion();
        if (ws || reconexionPendiente || tieneSesionPendiente()) {
            reconexionPendiente = !pausaManualPorCodigo && tieneSesionPendiente();
            mostrarEstadoConexion(true, 'Sin conexión a internet', 'Volveremos a conectar automáticamente apenas regrese la señal.');
        }
    });

    window.addEventListener('online', () => {
        graciaConexionHastaMs = performance.now() + 6000;
        const socketMuerto = !ws
            || ws.readyState === WebSocket.CLOSED
            || ws.readyState === WS_CLOSING
            || estuvoOffline;
        if (!pausaManualPorCodigo && socketMuerto && (reconexionPendiente || tieneSesionPendiente())) {
            if (document.hidden) {
                if (ws) {
                    cerrarSocketActual(4008, 'Cambio de red');
                    detenerBucle();
                    AudioFx.detenerMusica();
                    limpiarEstadoMundo();
                }
                reconexionPendiente = true;
                estuvoOffline = false;
                return;
            }
            estuvoOffline = false;
            esperaReconexionMs = 1500;
            mostrarEstadoConexion(true, 'Señal recuperada', 'Reconectando con Valle Chispa…');
            conectar(Boolean(ws));
            return;
        }
        estuvoOffline = false;
    });

    window.addEventListener('pagehide', (ev) => {
        limpiarTimerReconexion();
        if (rafAjusteCanvas) {
            cancelAnimationFrame(rafAjusteCanvas);
            rafAjusteCanvas = 0;
        }
        if (timerAjusteFs) { clearTimeout(timerAjusteFs); timerAjusteFs = null; }
        if (timerOrientacion1) { clearTimeout(timerOrientacion1); timerOrientacion1 = null; }
        if (timerOrientacion2) { clearTimeout(timerOrientacion2); timerOrientacion2 = null; }
        if (timerSaludoEmote) { clearTimeout(timerSaludoEmote); timerSaludoEmote = null; }
        if (timerCelebracion) {
            clearTimeout(timerCelebracion);
            timerCelebracion = null;
            if (elCelebracion) elCelebracion.hidden = true;
        }
        teclas.clear();
        soltarJoystick(null);
        cerrarEmotes();
        detenerBucle();
        detenerPreviewEntrada();
        AudioFx.pausarMusica(true);
        if (autenticado && !pausadoEnServidor) {
            pausadoEnServidor = true;
            enviar({ t: 'pausa', v: true });
        }
        if (!ev || !ev.persisted) {
            if (ws && ws.readyState === WebSocket.OPEN) {
                cerrarSocketActual(1000, 'Salida');
            } else {
                ws = null;
                conectado = false;
                autenticado = false;
                detenerVigilia();
            }
        }
    });

    window.addEventListener('pageshow', (ev) => {
        graciaConexionHastaMs = performance.now() + 6000;
        enPantalla = estaEscenarioVisible();
        pedirAjusteCanvas();
        if (ev && ev.persisted && !pausaManualPorCodigo && tieneSesionPendiente()) {
            if (!ws || ws.readyState !== WebSocket.OPEN) {
                esperaReconexionMs = 1500;
                conectar(true);
                return;
            }
        }
        if (!document.hidden && !pausaManualPorCodigo && reconexionPendiente && !ws && tieneSesionPendiente()) {
            esperaReconexionMs = 1500;
            conectar(false);
            return;
        }
        sincronizarEstadoActivo();
        pintarPanelActivoSiSucio();
    });

    if ('IntersectionObserver' in window) {
        const obs = new IntersectionObserver(
            (entradas) => {
                enPantalla = Boolean(entradas[0] && entradas[0].isIntersecting);
                sincronizarEstadoActivo();
            },
            { threshold: 0.05 }
        );
        obs.observe(escenario);
    } else {
        enPantalla = true;
        sincronizarPreviewEntrada();
    }

    function iniciarBucle() {
        if (animId || !debeEstarActivo()) return;
        ultimoFrameMs = performance.now();
        animId = requestAnimationFrame(cuadro);
    }

    function detenerBucle() {
        if (animId) {
            cancelAnimationFrame(animId);
            animId = 0;
        }
    }

    function dibujarTextoFlotante(texto, x, y, color, fuente = '800 12px system-ui, sans-serif') {
        ctx.font = fuente;
        ctx.textAlign = 'center';
        if (typeof ctx.strokeText === 'function') {
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.74)';
            ctx.lineWidth = 3;
            ctx.strokeText(texto, x, y);
        }
        ctx.fillStyle = color;
        ctx.fillText(texto, x, y);
    }

    function lineaEnVista(x1, y1, x2, y2, pad, vMinX, vMaxX, vMinY, vMaxY) {
        return !(
            Math.max(x1, x2) + pad < vMinX || Math.min(x1, x2) - pad > vMaxX
            || Math.max(y1, y2) + pad < vMinY || Math.min(y1, y2) - pad > vMaxY
        );
    }

    function dibujarTelegrafoLinea(ef, prog) {
        const dx = ef.x2 - ef.x1;
        const dy = ef.y2 - ef.y1;
        const largo = Math.hypot(dx, dy);
        if (!Number.isFinite(largo) || largo < 4) return;
        const ang = Math.atan2(dy, dx);
        const w = Math.max(12, Number(ef.w) || 40);

        ctx.translate(ef.x1, ef.y1);
        ctx.rotate(ang);

        ctx.fillStyle = ef.dorado ? 'rgba(251, 191, 36, 0.14)' : 'rgba(239, 68, 68, 0.14)';
        ctx.fillRect(0, -w / 2, largo, w);

        ctx.fillStyle = ef.dorado ? 'rgba(253, 224, 71, 0.36)' : 'rgba(251, 113, 133, 0.34)';
        ctx.fillRect(0, -w / 2, largo * prog, w);

        // Flechas direccionales animadas para anticipar la embestida al instante
        const pasoChev = 36;
        const despl = (prog * 72) % pasoChev;
        ctx.strokeStyle = ef.dorado ? 'rgba(254, 240, 138, 0.72)' : 'rgba(255, 228, 230, 0.72)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let cx = despl; cx < largo - 10; cx += pasoChev) {
            const h = Math.min(w * 0.28, 12);
            ctx.moveTo(cx - 5, -h);
            ctx.lineTo(cx + 5, 0);
            ctx.lineTo(cx - 5, h);
        }
        ctx.stroke();

        ctx.strokeStyle = ef.dorado ? '#fbbf24' : '#fb7185';
        ctx.lineWidth = 2.2;
        ctx.setLineDash(DASH_8_6);
        ctx.strokeRect(0, -w / 2, largo, w);
    }

    function coloresAmbienteZona(zonaIdx) {
        if (enVivoJuego && zonaIdx === 0) return ['#fde047', '#ff9f43'];
        if (zonaIdx === 1) return ['#99f6e4', '#fde047'];
        if (zonaIdx === 2) return ['#fb923c', '#fde047'];
        if (zonaIdx === 3) return ['#ddd6fe', '#ffffff'];
        if (zonaIdx === 4) return ['#bae6fd', '#67e8f9'];
        return ['#fed7aa', '#99f6e4'];
    }

    function actualizarMotasAmbiente(dt, escalaCamara, t) {
        if (prefiereMenosMovimiento()) return;
        const vistaW = anchoLogico / escalaCamara + 100;
        const vistaH = altoLogico / escalaCamara + 100;
        const pals = coloresAmbienteZona(yo.zonaIdx);
        while (motasAmbiente.length < MAX_MOTAS) {
            motasAmbiente.push({
                x: camara.x + (Math.random() - 0.5) * vistaW,
                y: camara.y + (Math.random() - 0.5) * vistaH,
                vx: (Math.random() - 0.5) * 14,
                vy: -6 - Math.random() * 14,
                r: 1.4 + Math.random() * 1.8,
                fase: Math.random() * Math.PI * 2,
                col: pals[motasAmbiente.length % pals.length],
            });
        }
        const halfW = vistaW * 0.55;
        const halfH = vistaH * 0.55;
        for (let i = 0; i < motasAmbiente.length; i++) {
            const m = motasAmbiente[i];
            m.x += (m.vx + Math.sin(t * 1.4 + m.fase) * 6) * dt;
            m.y += m.vy * dt;
            if (Math.abs(m.x - camara.x) > halfW || Math.abs(m.y - camara.y) > halfH) {
                m.x = camara.x + (Math.random() - 0.5) * vistaW;
                m.y = camara.y + (Math.random() - 0.5) * vistaH;
                m.col = pals[i % pals.length];
            }
        }
    }

    // --- Bucle de renderizado 60fps con interpolacion suave y escala responsiva ---
    function cuadro() {
        animId = 0;
        if (!debeEstarActivo()) return;

        const ahora = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (ahora - ultimoFrameMs) / 1000));
        ultimoFrameMs = ahora;
        const t = ahora / 1000;

        try {
            ctx.setTransform(dprActual, 0, 0, dprActual, 0, 0);
            enviarEntradaSiCambio(false);

            const factorLerp = 1 - Math.exp(-13 * dt);
            const escalaCamara = Math.max(0.76, Math.min(1.0, Math.min(anchoLogico, altoLogico) / 425));

            const pasoYoX = (yo.tx - yo.x) * factorLerp;
            const pasoYoY = (yo.ty - yo.y) * factorLerp;
            yo.x += pasoYoX;
            yo.y += pasoYoY;
            const [inDx, inDy] = calcularEntrada();
            const magIn = Math.hypot(inDx, inDy);
            const velYo = Math.hypot(pasoYoX, pasoYoY) / Math.max(0.001, dt);
            if (magIn > 0.1) {
                yo.dirX += (inDx / magIn - yo.dirX) * factorLerp;
                yo.dirY += (inDy / magIn - yo.dirY) * factorLerp;
                yo.mov += (1 - yo.mov) * factorLerp;
            } else if (velYo > 18) {
                yo.dirX += (pasoYoX / Math.max(0.001, Math.hypot(pasoYoX, pasoYoY)) - yo.dirX) * factorLerp;
                yo.dirY += (pasoYoY / Math.max(0.001, Math.hypot(pasoYoX, pasoYoY)) - yo.dirY) * factorLerp;
                yo.mov += (Math.min(1, velYo / 140) - yo.mov) * factorLerp;
            } else {
                yo.mov *= Math.max(0, 1 - 10 * dt);
            }

            const factorCam = 1 - Math.exp(-11 * dt);
            camara.x += (yo.x - camara.x) * factorCam;
            camara.y += (yo.y - camara.y) * factorCam;

            // Micro-sacudida sutil de impacto (nunca afecta HUD ni minimapa)
            let camOffX = 0;
            let camOffY = 0;
            if (sacudidaHasta > ahora) {
                const dec = Math.min(1, (sacudidaHasta - ahora) / 220);
                const amp = sacudidaAmp * dec;
                camOffX = Math.sin(ahora * 0.09) * amp;
                camOffY = Math.cos(ahora * 0.11) * amp;
            } else {
                sacudidaAmp = 0;
            }

            if (pistaInicioActiva && yo.listo) {
                if (!origenPistaListo) {
                    origenPistaX = yo.x;
                    origenPistaY = yo.y;
                    origenPistaListo = true;
                } else {
                    const pdx = yo.x - origenPistaX;
                    const pdy = yo.y - origenPistaY;
                    if (joy.activo || pdx * pdx + pdy * pdy >= 1600) {
                        pistaInicioActiva = false;
                        if (elPistaInicio) elPistaInicio.hidden = true;
                    }
                }
            }
            if ((yo.flags & 2) && Math.random() < 0.65) {
                const palDash = perfil && perfil.estilo === 'explorador'
                    ? ['#38bdf8', '#bae6fd']
                    : perfil && perfil.estilo === 'guardian'
                        ? ['#34d399', '#a7f3d0']
                        : ['#ff8419', '#fde047'];
                emitirParticulas(yo.x, yo.y, 1, palDash, 15, 52, 240, 'rombo');
            }

            for (const p of remotos.values()) {
                const px = (p.tx - p.x) * factorLerp;
                const py = (p.ty - p.y) * factorLerp;
                p.x += px;
                p.y += py;
                const distP = Math.hypot(px, py);
                const velP = distP / Math.max(0.001, dt);
                if (velP > 18 && distP > 0.05) {
                    p.dirX += (px / distP - (p.dirX || 0)) * factorLerp;
                    p.dirY += (py / distP - (p.dirY || 0)) * factorLerp;
                    p.mov = (p.mov || 0) + (Math.min(1, velP / 140) - (p.mov || 0)) * factorLerp;
                } else {
                    p.mov = (p.mov || 0) * Math.max(0, 1 - 10 * dt);
                }
            }
            for (const m of monstruos.values()) {
                m.x += (m.tx - m.x) * factorLerp;
                m.y += (m.ty - m.y) * factorLerp;
            }
            for (const pr of proyectiles.values()) {
                pr.x += (pr.tx - pr.x) * factorLerp;
                pr.y += (pr.ty - pr.y) * factorLerp;
            }
            if (jefe) {
                jefe.x += (jefe.tx - jefe.x) * factorLerp;
                jefe.y += (jefe.ty - jefe.y) * factorLerp;
            }

            for (const [pid, em] of emotesActivos.entries()) {
                if (em.hasta <= ahora) emotesActivos.delete(pid);
            }

            actualizarMotasAmbiente(dt, escalaCamara, t);

            const vistaCamX = camara.x + camOffX;
            const vistaCamY = camara.y + camOffY;
            const halfVisW = anchoLogico / (2 * escalaCamara);
            const halfVisH = altoLogico / (2 * escalaCamara);
            const vMinX = vistaCamX - halfVisW;
            const vMaxX = vistaCamX + halfVisW;
            const vMinY = vistaCamY - halfVisH;
            const vMaxY = vistaCamY + halfVisH;
            const enVista = (px, py, pad) =>
                px + pad >= vMinX && px - pad <= vMaxX && py + pad >= vMinY && py - pad <= vMaxY;

            // 1. Fondo del mundo (con las 5 zonas distintas)
            ctx.save();
            try {
                Arte.dibujarFondoMundo(ctx, vistaCamX, vistaCamY, anchoLogico, altoLogico, mapaRadio, t, enVivoJuego, escalaCamara);
            } catch { /* ignore */ } finally {
                ctx.restore();
            }

            // Capa del mundo con camara centrada y recorte por vista (culling)
            ctx.save();
            try {
                ctx.translate(anchoLogico / 2, altoLogico / 2);
                ctx.scale(escalaCamara, escalaCamara);
                ctx.translate(-vistaCamX, -vistaCamY);

                // 1b. Motitas ambientales suaves por zona
                if (motasAmbiente.length > 0 && typeof Arte.arcSeguro === 'function') {
                    ctx.save();
                    try {
                        for (let i = 0; i < motasAmbiente.length; i++) {
                            const m = motasAmbiente[i];
                            if (!enVista(m.x, m.y, 12)) continue;
                            ctx.globalAlpha = 0.25 + Math.sin(t * 2.5 + m.fase) * 0.16;
                            ctx.fillStyle = m.col;
                            ctx.beginPath();
                            Arte.arcSeguro(ctx, m.x, m.y, m.r);
                            ctx.fill();
                        }
                    } catch { /* ignore */ } finally {
                        ctx.restore();
                    }
                }

                // 2. Telegrafos de ataque en el suelo
                for (let i = efectos.length - 1; i >= 0; i--) {
                    const ef = efectos[i];
                    const dur = Math.max(1, Number(ef.dur) || 1);
                    const progRaw = (ahora - ef.ini) / dur;
                    if (progRaw >= 1) {
                        efectos.splice(i, 1);
                        continue;
                    }
                    const prog = Math.max(0, Math.min(1, progRaw));
                    if (ef.tipo === 't') {
                        const rBase = Math.max(1, Number(ef.r) || 1);
                        if (!enVista(ef.x, ef.y, rBase + 16)) continue;
                        ctx.save();
                        try {
                            const rProg = Math.max(0.5, rBase * prog);
                            ctx.beginPath();
                            Arte.arcSeguro(ctx, ef.x, ef.y, rBase);
                            ctx.fillStyle = ef.dorado ? 'rgba(251, 191, 36, 0.14)' : 'rgba(239, 68, 68, 0.14)';
                            ctx.fill();
                            ctx.strokeStyle = ef.dorado ? '#fbbf24' : '#fb7185';
                            ctx.lineWidth = 2.5;
                            ctx.setLineDash(DASH_10_7);
                            ctx.stroke();
                            ctx.setLineDash(DASH_VACIO);

                            ctx.beginPath();
                            Arte.arcSeguro(ctx, ef.x, ef.y, rProg);
                            ctx.fillStyle = ef.dorado ? 'rgba(253, 224, 71, 0.24)' : 'rgba(251, 113, 133, 0.24)';
                            ctx.fill();
                            ctx.strokeStyle = ef.dorado ? 'rgba(254, 240, 138, 0.9)' : 'rgba(255, 228, 230, 0.85)';
                            ctx.lineWidth = 2;
                            ctx.stroke();

                            if (prog > 0.6) {
                                ctx.fillStyle = ef.dorado ? '#fef08a' : '#fff1f2';
                                ctx.beginPath();
                                Arte.arcSeguro(ctx, ef.x, ef.y, 4 + (prog - 0.6) * 10);
                                ctx.fill();
                            }
                        } catch { /* ignore */ } finally {
                            ctx.restore();
                        }
                    } else if (ef.tipo === 'tl') {
                        const padL = Math.max(30, Number(ef.w) || 40);
                        if (!lineaEnVista(ef.x1, ef.y1, ef.x2, ef.y2, padL, vMinX, vMaxX, vMinY, vMaxY)) continue;
                        ctx.save();
                        try {
                            dibujarTelegrafoLinea(ef, prog);
                        } catch { /* ignore */ } finally {
                            ctx.restore();
                        }
                    }
                }

                // 2b. Baliza de Destello de Zona (en el suelo)
                if (destello && enVista(destello.x, destello.y, 190)) {
                    ctx.save();
                    try {
                        Arte.dibujarDestelloZona(ctx, destello.x, destello.y, destello.color, destello.seg, t);
                    } catch { /* ignore */ } finally {
                        ctx.restore();
                    }
                }

                // 3. Cristales (solo visibles en pantalla)
                for (const c of cristales.values()) {
                    if (!enVista(c.x, c.y, 36)) continue;
                    ctx.save();
                    try {
                        Arte.dibujarCristal(ctx, c.x, c.y, c.tipo, t);
                    } catch { /* ignore */ } finally {
                        ctx.restore();
                    }
                }

                // 4. Monstruos (solo visibles en pantalla)
                for (const m of monstruos.values()) {
                    if (!enVista(m.x, m.y, 64)) continue;
                    ctx.save();
                    try {
                        Arte.dibujarMonstruo(ctx, m.x, m.y, m.tipo, m.hp, m.mhp, m.flags, t);
                    } catch { /* ignore */ } finally {
                        ctx.restore();
                    }
                }

                // 5. Jefe Gigante
                if (jefe && enVista(jefe.x, jefe.y, 130)) {
                    ctx.save();
                    try {
                        Arte.dibujarJefe(ctx, jefe.x, jefe.y, jefe.dorado, jefe.hp, jefe.mhp, jefe.flags, t);
                    } catch { /* ignore */ } finally {
                        ctx.restore();
                    }
                }

                // 6. Proyectiles enemigos (solo visibles en pantalla)
                const tieneDibujarProy = typeof Arte.dibujarProyectil === 'function';
                for (const pr of proyectiles.values()) {
                    if (!enVista(pr.x, pr.y, 32)) continue;
                    ctx.save();
                    try {
                        if (tieneDibujarProy) {
                            Arte.dibujarProyectil(ctx, pr.x, pr.y, pr.vx, pr.vy, pr.dorado, t);
                        } else {
                            ctx.beginPath();
                            Arte.arcSeguro(ctx, pr.x, pr.y, 7.5);
                            ctx.fillStyle = pr.dorado ? '#fde047' : '#fb7185';
                            ctx.fill();
                            ctx.strokeStyle = '#ffffff';
                            ctx.lineWidth = 1.6;
                            ctx.stroke();
                        }
                    } catch { /* ignore */ } finally {
                        ctx.restore();
                    }
                }

                // Barra de tiempo restante en la pastilla de combo (sin escrituras DOM redundantes)
                if (elCombo && yo.combo >= 2 && comboHastaMs > 0) {
                    const pctCombo = Math.max(0, Math.min(100, Math.round(((comboHastaMs - ahora) / 7500) * 100)));
                    if (hudCache.comboPct !== pctCombo) {
                        hudCache.comboPct = pctCombo;
                        if (elCombo.style && typeof elCombo.style.setProperty === 'function') {
                            elCombo.style.setProperty('--combo-pct', `${pctCombo}%`);
                        }
                    }
                }

                // 7. Vínculos cooperativos sutiles con aliados cercanos (muestra el alcance del bono de equipo)
                if (yo.aliadosCerca > 0 && !(yo.flags & 1) && typeof ctx.moveTo === 'function' && typeof ctx.lineTo === 'function') {
                    let enlaces = 0;
                    ctx.save();
                    try {
                        ctx.strokeStyle = 'rgba(45, 212, 197, 0.34)';
                        ctx.lineWidth = 2;
                        if (typeof ctx.setLineDash === 'function') ctx.setLineDash(DASH_6_6);
                        ctx.beginPath();
                        for (const p of remotos.values()) {
                            if (p.flags & 5) continue;
                            const dx = p.x - yo.x;
                            const dy = p.y - yo.y;
                            if (dx * dx + dy * dy <= 195 * 195) {
                                ctx.moveTo(yo.x, yo.y + 8);
                                ctx.lineTo(p.x, p.y + 8);
                                enlaces++;
                                if (enlaces >= 3) break;
                            }
                        }
                        if (enlaces > 0) ctx.stroke();
                        if (typeof ctx.setLineDash === 'function') ctx.setLineDash(DASH_VACIO);
                    } catch { /* ignore */ } finally {
                        ctx.restore();
                    }
                }

                // 7b. Otros jugadores (solo visibles en pantalla, reutilizando optsRemoto sin crear basura)
                for (const [id, p] of remotos.entries()) {
                    if (!enVista(p.x, p.y, 92)) continue;
                    const meta = metas.get(id);
                    const em = emotesActivos.get(id);
                    optsRemoto.id = id;
                    optsRemoto.apodo = meta ? meta.apodo : 'Chispa';
                    optsRemoto.nivel = meta ? meta.nivel : 1;
                    optsRemoto.colorIdx = meta ? meta.colorIdx : 0;
                    optsRemoto.sombreroIdx = meta ? meta.sombreroIdx : 0;
                    optsRemoto.auraIdx = meta ? meta.auraIdx : 0;
                    optsRemoto.mascotaIdx = meta ? meta.mascotaIdx : 0;
                    optsRemoto.hp = p.hp;
                    optsRemoto.mhp = p.mhp;
                    optsRemoto.flags = p.flags;
                    optsRemoto.dirX = p.dirX || 0;
                    optsRemoto.dirY = p.dirY || 0;
                    optsRemoto.mov = p.mov || 0;
                    optsRemoto.emoteTexto = em && em.hasta > ahora ? em.texto : '';
                    ctx.save();
                    try {
                        Arte.dibujarChispin(ctx, p.x, p.y, optsRemoto, t);
                    } catch { /* ignore */ } finally {
                        ctx.restore();
                    }
                }

                // 8. Jugador local
                if (perfil) {
                    const emYo = emotesActivos.get(perfil.id);
                    const emoteTexto = emYo && emYo.hasta > ahora ? emYo.texto : '';
                    const koSegYo = (yo.flags & 1) && koHastaMs > ahora ? Math.max(1, Math.ceil((koHastaMs - ahora) / 1000)) : 0;
                    ctx.save();
                    try {
                        Arte.dibujarChispin(ctx, yo.x, yo.y, {
                            id: perfil.id,
                            apodo: perfil.apodo,
                            nivel: perfil.nivel,
                            colorIdx: Arte.indiceColor(perfil.equipado.color),
                            sombreroIdx: Arte.indiceDe(Arte.SOMBREROS, perfil.equipado.sombrero),
                            auraIdx: Arte.indiceDe(Arte.AURAS, perfil.equipado.aura),
                            mascotaIdx: Arte.indiceDe(Arte.MASCOTAS, perfil.equipado.mascota),
                            hp: yo.hp,
                            mhp: yo.mhp,
                            flags: yo.flags,
                            esYo: true,
                            estilo: perfil.estilo || '',
                            combo: yo.combo,
                            koSeg: koSegYo,
                            dirX: yo.dirX,
                            dirY: yo.dirY,
                            mov: yo.mov,
                            aliadosCerca: yo.aliadosCerca,
                            emoteTexto,
                        }, t);
                    } catch { /* ignore */ } finally {
                        ctx.restore();
                    }
                }

                // 9. Particulas locales en un solo bloque save/restore y con fricción precalculada
                if (particulas.length > 0) {
                    const fric = Math.pow(0.94, dt * 60);
                    const tieneEstrella = typeof Arte.dibujarEstrella === 'function';
                    ctx.save();
                    try {
                        for (let i = particulas.length - 1; i >= 0; i--) {
                            const pt = particulas[i];
                            const prog = (ahora - pt.ini) / Math.max(1, pt.dur);
                            if (prog >= 1) {
                                particulas[i] = particulas[particulas.length - 1];
                                particulas.pop();
                                continue;
                            }
                            const pClamped = Math.max(0, prog);
                            pt.x += pt.vx * dt;
                            pt.y += pt.vy * dt;
                            pt.vx *= fric;
                            pt.vy *= fric;
                            if (!enVista(pt.x, pt.y, 24)) continue;
                            const rad = Math.max(0.5, pt.r * (1 - pClamped * 0.6));
                            ctx.globalAlpha = 1 - pClamped;
                            ctx.fillStyle = pt.col;
                            if (pt.forma === 'estrella' && tieneEstrella) {
                                Arte.dibujarEstrella(ctx, pt.x, pt.y, 4, rad * 1.65, rad * 0.6, (pt.rot || 0) + pClamped * 2.5);
                                ctx.fill();
                            } else if (pt.forma === 'rombo') {
                                ctx.beginPath();
                                ctx.moveTo(pt.x, pt.y - rad * 1.35);
                                ctx.lineTo(pt.x + rad, pt.y);
                                ctx.lineTo(pt.x, pt.y + rad * 1.35);
                                ctx.lineTo(pt.x - rad, pt.y);
                                ctx.closePath();
                                ctx.fill();
                            } else {
                                ctx.beginPath();
                                Arte.arcSeguro(ctx, pt.x, pt.y, rad);
                                ctx.fill();
                            }
                        }
                    } catch { /* ignore */ } finally {
                        ctx.restore();
                    }
                }

                // 10. Efectos encima (con culling de cámara)
                for (let i = 0; i < efectos.length; i++) {
                    const ef = efectos[i];
                    if (ef.tipo === 't' || ef.tipo === 'tl') continue;
                    if (ef.tipo === 'b' || ef.tipo === 'sal') {
                        if (!lineaEnVista(ef.x1, ef.y1, ef.x2, ef.y2, 24, vMinX, vMaxX, vMinY, vMaxY)) continue;
                    } else {
                        const padEf = ef.tipo === 'jko' ? 200 : Math.max(60, (Number(ef.rc || ef.r) || 80) + 24);
                        if (!enVista(ef.x, ef.y, padEf)) continue;
                    }
                    const prog = Math.max(0, Math.min(1, (ahora - ef.ini) / Math.max(1, Number(ef.dur) || 1)));
                    const alfa = 1 - prog;
                    ctx.save();
                    try {
                        ctx.globalAlpha = alfa;
                        if (ef.tipo === 'b') {
                            const palB = Arte.COLORES[ef.c];
                            const col = (palB && palB.hex) || '#2dd4c5';
                            ctx.lineCap = 'round';
                            // Halo exterior luminoso del rayo chispa
                            ctx.strokeStyle = col;
                            ctx.lineWidth = Math.max(2, 7.5 * alfa + 1.5);
                            ctx.beginPath();
                            ctx.moveTo(ef.x1, ef.y1);
                            ctx.lineTo(ef.x2, ef.y2);
                            ctx.stroke();
                            // Núcleo blanco nítido
                            ctx.strokeStyle = '#ffffff';
                            ctx.lineWidth = Math.max(1, 2.6 * alfa);
                            ctx.beginPath();
                            ctx.moveTo(ef.x1, ef.y1);
                            ctx.lineTo(ef.x2, ef.y2);
                            ctx.stroke();
                            // Destello de impacto en el blanco
                            if (typeof Arte.dibujarEstrella === 'function') {
                                ctx.fillStyle = (palB && palB.brillo) || '#ffffff';
                                Arte.dibujarEstrella(ctx, ef.x2, ef.y2, 4, 8.5 * alfa + 2, 2.8 * alfa + 0.8, prog * 2);
                                ctx.fill();
                            }
                        } else if (ef.tipo === 'n' || ef.tipo === 'jn' || ef.tipo === 'lv') {
                            const rBase = Math.max(10, Number(ef.r) || 80);
                            const rad = ef.tipo === 'lv' ? 24 + prog * 68 : rBase * (0.25 + prog * 0.75);
                            const colPrincipal = ef.tipo === 'n' ? '#2dd4c5' : ef.tipo === 'lv' ? '#fde047' : ef.dorado ? '#fbbf24' : '#fb7185';
                            // Relleno translúcido de onda expansiva
                            ctx.fillStyle = ef.tipo === 'n'
                                ? 'rgba(45, 212, 197, 0.14)'
                                : ef.tipo === 'lv'
                                    ? 'rgba(253, 224, 71, 0.14)'
                                    : ef.dorado ? 'rgba(251, 191, 36, 0.14)' : 'rgba(251, 113, 133, 0.14)';
                            ctx.beginPath();
                            Arte.arcSeguro(ctx, ef.x, ef.y, rad);
                            ctx.fill();

                            ctx.strokeStyle = colPrincipal;
                            ctx.lineWidth = ef.tipo === 'lv' ? 5.2 : 4.2;
                            ctx.beginPath();
                            Arte.arcSeguro(ctx, ef.x, ef.y, rad);
                            ctx.stroke();

                            // Anillo interior brillante
                            ctx.strokeStyle = '#ffffff';
                            ctx.lineWidth = 1.6;
                            ctx.beginPath();
                            Arte.arcSeguro(ctx, ef.x, ef.y, Math.max(4, rad * 0.84));
                            ctx.stroke();

                            if (ef.tipo === 'n' && ef.rc > rBase) {
                                ctx.strokeStyle = '#34d399';
                                ctx.lineWidth = 2.6;
                                ctx.setLineDash(DASH_8_6);
                                ctx.beginPath();
                                Arte.arcSeguro(ctx, ef.x, ef.y, ef.rc * (0.3 + prog * 0.7));
                                ctx.stroke();
                                ctx.setLineDash(DASH_VACIO);
                            }
                            if (ef.tipo === 'lv') {
                                ctx.strokeStyle = '#ff8419';
                                ctx.lineWidth = 2.8;
                                ctx.beginPath();
                                Arte.arcSeguro(ctx, ef.x, ef.y, 12 + prog * 46);
                                ctx.stroke();
                            }
                        } else if (ef.tipo === 'd' || ef.tipo === 'c' || ef.tipo === 'jko' || ef.tipo === 'dz') {
                            const rad = ef.tipo === 'jko'
                                ? 30 + prog * 155
                                : ef.tipo === 'dz'
                                    ? 24 + prog * Math.max(40, Number(ef.r) || 150)
                                    : 12 + prog * 30;
                            ctx.strokeStyle = ef.tipo === 'c'
                                ? '#2dd4c5'
                                : ef.tipo === 'dz'
                                    ? (ef.col || '#fde047')
                                    : ef.dorado ? '#fde047' : '#ff8419';
                            ctx.lineWidth = ef.tipo === 'jko' ? 5.5 : ef.tipo === 'dz' ? 3.8 : 2.6;
                            ctx.beginPath();
                            Arte.arcSeguro(ctx, ef.x, ef.y, rad);
                            ctx.stroke();
                            if (ef.tipo === 'jko') {
                                ctx.strokeStyle = '#ffffff';
                                ctx.lineWidth = 2.4;
                                ctx.beginPath();
                                Arte.arcSeguro(ctx, ef.x, ef.y, 18 + prog * 105);
                                ctx.stroke();
                            }
                            if (ef.tipo === 'c' && ef.propio && (ef.xp || ef.ch)) {
                                const lbl = ef.ch > 0 ? `+${ef.xp} XP · +${ef.ch} ✨` : `+${ef.xp} XP`;
                                dibujarTextoFlotante(lbl, ef.x, ef.y - 10 - prog * 24, '#fef08a');
                            }
                        } else if (ef.tipo === 'mktxt') {
                            const lbl = ef.ch > 0 ? `+${ef.xp} XP · +${ef.ch} ✨` : `+${ef.xp} XP`;
                            dibujarTextoFlotante(lbl, ef.x, ef.y - 14 - prog * 28, '#a7f3d0');
                        } else if (ef.tipo === 'h') {
                            const pop = prog < 0.18 ? 0.8 + (prog / 0.18) * 0.35 : Math.max(1, 1.15 - (prog - 0.18) * 0.25);
                            const ty = ef.y - prog * 30;
                            ctx.translate(ef.x, ty);
                            ctx.scale(pop, pop);
                            if (ef.crit && typeof Arte.dibujarEstrella === 'function') {
                                ctx.fillStyle = 'rgba(255, 132, 25, 0.45)';
                                Arte.dibujarEstrella(ctx, 0, -5, 4, 14, 5, prog);
                                ctx.fill();
                            }
                            dibujarTextoFlotante(
                                ef.crit ? `-${ef.d}!` : `-${ef.d}`,
                                0, 0,
                                ef.crit ? '#fde047' : '#ffffff',
                                ef.crit ? '900 17px system-ui, sans-serif' : '700 13px system-ui, sans-serif'
                            );
                        } else if (ef.tipo === 'hd') {
                            dibujarTextoFlotante(`-${ef.d}`, ef.x, ef.y - prog * 24, '#fb7185', '800 14px system-ui, sans-serif');
                        } else if (ef.tipo === 'hl') {
                            dibujarTextoFlotante(`+${ef.v} ♥`, ef.x, ef.y - prog * 26, '#34d399', '800 14px system-ui, sans-serif');
                        } else if (ef.tipo === 'hlb') {
                            const lbl = ef.ch > 0 ? `¡Curaste! +${ef.xp} XP · +${ef.ch} ✨` : `¡Curaste! +${ef.xp} XP`;
                            dibujarTextoFlotante(lbl, ef.x, ef.y - prog * 26, '#6ee7b7', '800 12.5px system-ui, sans-serif');
                        } else if (ef.tipo === 'esq') {
                            const lbl = ef.ch > 0 ? `¡Esquive! +${ef.xp} XP · +${ef.ch} ✨` : `¡Esquive! +${ef.xp} XP`;
                            dibujarTextoFlotante(lbl, ef.x, ef.y - prog * 28, '#7dd3fc', '900 13.5px system-ui, sans-serif');
                        } else if (ef.tipo === 'sal') {
                            ctx.lineCap = 'round';
                            ctx.strokeStyle = '#2dd4c5';
                            ctx.lineWidth = Math.max(2, 6 * alfa);
                            ctx.beginPath();
                            ctx.moveTo(ef.x1, ef.y1);
                            ctx.lineTo(ef.x2, ef.y2);
                            ctx.stroke();
                            ctx.strokeStyle = '#fef08a';
                            ctx.lineWidth = Math.max(1, 2.2 * alfa);
                            ctx.stroke();
                        } else if (ef.tipo === 'saltxt') {
                            const lbl = ef.ch > 0 ? `¡Buen equipo! +${ef.xp} XP · +${ef.ch} ✨` : `¡Buen equipo! +${ef.xp} XP`;
                            dibujarTextoFlotante(lbl, ef.x, ef.y - prog * 28, '#99f6e4', '900 13px system-ui, sans-serif');
                        } else if (ef.tipo === 'dzcooptxt') {
                            const lbl = ef.ch > 0 ? `¡Destello en equipo! +${ef.xp} XP · +${ef.ch} ✨` : `¡Destello en equipo! +${ef.xp} XP`;
                            dibujarTextoFlotante(lbl, ef.x, ef.y - prog * 26, '#fef08a', '900 12.5px system-ui, sans-serif');
                        } else if (ef.tipo === 'dztxt') {
                            dibujarTextoFlotante(`¡Destello! +${ef.xp} XP · +${ef.ch} ✨`, ef.x, ef.y - 12 - prog * 28, '#fef08a', '900 13px system-ui, sans-serif');
                        } else if (ef.tipo === 'cb') {
                            dibujarTextoFlotante(`¡Combo ×${ef.n}!`, ef.x, ef.y - prog * 30, '#ff9f43', '900 15px system-ui, sans-serif');
                        }
                    } catch { /* ignore */ } finally {
                        ctx.restore();
                    }
                }
            } catch { /* ignore */ } finally {
                ctx.restore();
            }

            // 11. Destello sutil al recibir dano
            if (danoFlashHasta > ahora) {
                const aFlash = Math.min(0.28, ((danoFlashHasta - ahora) / 260) * 0.28);
                ctx.save();
                try {
                    ctx.strokeStyle = `rgba(251, 113, 133, ${aFlash.toFixed(3)})`;
                    ctx.lineWidth = 14;
                    ctx.strokeRect(0, 0, anchoLogico, altoLogico);
                } catch { /* ignore */ } finally {
                    ctx.restore();
                }
            }

            // 12. Flecha de jefe o Destello fuera de pantalla, minimapa y joystick
            if (jefe) {
                ctx.save();
                try {
                    Arte.dibujarIndicadorJefe(ctx, anchoLogico, altoLogico, camara.x, camara.y, jefe.x, jefe.y, jefe.dorado, escalaCamara, hudAbajoPx, t);
                } catch { /* ignore */ } finally {
                    ctx.restore();
                }
            } else if (destello) {
                ctx.save();
                try {
                    Arte.dibujarIndicadorDestello(ctx, anchoLogico, altoLogico, camara.x, camara.y, destello.x, destello.y, destello.color, escalaCamara, hudAbajoPx, t);
                } catch { /* ignore */ } finally {
                    ctx.restore();
                }
            }
            ctx.save();
            try {
                Arte.dibujarMinimapa(ctx, anchoLogico, altoLogico, mapaRadio, yo, remotos, monstruos, jefe, enVivoJuego, hudAbajoPx, t, destello, margenDerMinimapa, lejanos);
            } catch { /* ignore */ } finally {
                ctx.restore();
            }
            if (joy.activo) {
                ctx.save();
                try {
                    Arte.dibujarJoystick(ctx, joy);
                } catch { /* ignore */ } finally {
                    ctx.restore();
                }
            }
        } catch {
            // Nunca dejar caer el bucle de renderizado por un fallo imprevisto.
        } finally {
            if (debeEstarActivo()) {
                animId = requestAnimationFrame(cuadro);
            }
        }
    }

    window.ValleClienteListo = true;

    // Conectar automaticamente al cargar si ya existe cuenta guardada (sin consumir red en pestana oculta)
    if (leerTokenGuardado()) {
        if (document.hidden) {
            reconexionPendiente = true;
        } else {
            conectar(false);
        }
    }
})();
