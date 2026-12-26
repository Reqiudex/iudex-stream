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

    // Elementos de interfaz
    const elOnline = document.getElementById('juegoOnline');
    const elBonoVivo = document.getElementById('juegoBonoVivo');
    const elEventoChip = document.getElementById('juegoEventoChip');
    const elAvisoConexion = document.getElementById('juegoAvisoConexion');
    const elAvisoTitulo = document.getElementById('juegoAvisoTitulo');
    const elAvisoDetalle = document.getElementById('juegoAvisoDetalle');
    const btnReintentar = document.getElementById('btnJuegoReintentar');

    const elHud = document.getElementById('juegoHud');
    const elNivel = document.getElementById('hudNivel');
    const elVidaBarra = document.getElementById('hudVidaBarra');
    const elVidaTexto = document.getElementById('hudVidaTexto');
    const elXpBarra = document.getElementById('hudXpBarra');
    const elXpTexto = document.getElementById('hudXpTexto');
    const elChispas = document.getElementById('hudChispas');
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

    const previewEntrada = document.getElementById('previewEntrada');
    const previewAspecto = document.getElementById('previewAspecto');

    // Estado de red y del mundo
    let ws = null;
    let conectado = false;
    let autenticado = false;
    let esperaReconexionMs = 1500;
    let timerReconexion = null;
    let timerCelebracion = null;
    let modoEntradaPendiente = null; // { tipo: 'hola'|'recuperar', ... }

    let catalogo = null;
    let perfil = null;
    let rankings = null;
    let enVivoJuego = document.body.dataset.enVivo === '1';
    let mapaRadio = 1150;
    let catAspectoActual = 'color';
    let modoRankingActual = 'semanal';
    let ultimoCodigoMostrado = '';
    let ultimoAvisoTexto = '';
    let ultimoAvisoMs = 0;

    const yo = {
        x: 0,
        y: 0,
        tx: 0,
        ty: 0,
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
    const remotos = new Map(); // id -> { x, y, tx, ty, hp, mhp, flags, visto }
    const monstruos = new Map(); // id -> { tipo, x, y, tx, ty, hp, mhp, flags, visto }
    const cristales = new Map(); // id -> { tipo, x, y }
    const proyectiles = new Map(); // id -> { x, y, tx, ty, dorado, visto }
    const emotesActivos = new Map(); // pid -> { texto, hasta }
    const efectos = []; // rayos, ondas, numeros de dano, telegrafos
    const particulas = []; // chispas y confeti locales (acotadas a 90)
    let jefe = null;
    let jefeAnteriorActivo = false;
    let danoFlashHasta = 0;
    let zonaAnteriorIdx = -1;

    // Controles (teclado + joystick tactil)
    const teclas = new Set();
    const joy = { activo: false, pointerId: null, origenX: 0, origenY: 0, puntaX: 0, puntaY: 0, radio: 52, dx: 0, dy: 0 };
    let ultimoEnvioInMs = 0;
    let ultDx = 0;
    let ultDy = 0;

    // Bucle y tamano
    let enPantalla = true;
    let animId = 0;
    let ultimoFrameMs = 0;
    let anchoLogico = 900;
    let altoLogico = 500;
    let dprActual = 1;
    let hudAbajoPx = 68;
    let emotesMapa = new Map();

    // Dibujo inicial de la criatura de entrada
    Arte.dibujarPreviewChispin(previewEntrada, { color: 'turquesa', sombrero: 'chullo', aura: 'brisa', mascota: 'estrella' }, 0);

    // Desbloqueo temprano de WebAudio en navegadores moviles (iOS / TikTok)
    window.addEventListener('touchstart', () => AudioFx.desbloquear(), { passive: true, once: true });

    function leerTokenGuardado() {
        try {
            return localStorage.getItem(CLAVE_TOKEN) || '';
        } catch {
            return '';
        }
    }

    function guardarToken(token) {
        try {
            localStorage.setItem(CLAVE_TOKEN, token);
        } catch {
            // Sin almacenamiento.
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

    function limpiarEstadoMundo() {
        yo.listo = false;
        yo.combo = 0;
        yo.flags = 0;
        yo.aliadosCerca = 0;
        yo.zonaIdx = 0;
        zonaAnteriorIdx = -1;
        remotos.clear();
        monstruos.clear();
        cristales.clear();
        proyectiles.clear();
        metas.clear();
        emotesActivos.clear();
        efectos.length = 0;
        particulas.length = 0;
        jefe = null;
        jefeAnteriorActivo = false;
        danoFlashHasta = 0;
        ultDx = 0;
        ultDy = 0;
        teclas.clear();
        joy.activo = false;
        joy.pointerId = null;
        joy.dx = 0;
        joy.dy = 0;
    }

    function mostrarAvisoFlotante(texto) {
        if (!elAvisos || !texto) return;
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
        const quitar = () => {
            if (item.parentNode) item.remove();
        };
        item.addEventListener('animationend', quitar, { once: true });
        setTimeout(quitar, 2750);
    }

    function mostrarCelebracion(titulo, sub) {
        if (!elCelebracion) return;
        if (elCelebracionTitulo) elCelebracionTitulo.textContent = textoSeguro(titulo, 64);
        if (elCelebracionSub) elCelebracionSub.textContent = textoSeguro(sub, 96);
        elCelebracion.hidden = false;
        if (timerCelebracion) clearTimeout(timerCelebracion);
        timerCelebracion = setTimeout(() => {
            timerCelebracion = null;
            if (elCelebracion) elCelebracion.hidden = true;
        }, 2300);
    }

    function mostrarEstadoConexion(visible, titulo, detalle) {
        if (!elAvisoConexion) return;
        elAvisoConexion.hidden = !visible;
        if (titulo && elAvisoTitulo) elAvisoTitulo.textContent = titulo;
        if (detalle && elAvisoDetalle) elAvisoDetalle.textContent = detalle;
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

    if (btnMusica) {
        btnMusica.addEventListener('click', () => {
            const nuevo = !AudioFx.estaMusicaActiva();
            AudioFx.activarMusica(nuevo);
            actualizarBotonMusica();
            if (autenticado) {
                mostrarAvisoFlotante(nuevo ? 'Música ambiental activada' : 'Música ambiental silenciada');
            }
        });
    }

    function medirHudAbajo() {
        if (!elHud || elHud.hidden) {
            hudAbajoPx = 46;
        } else {
            hudAbajoPx = Math.max(42, Math.round(elHud.offsetTop + elHud.offsetHeight + 4));
        }
        escenario.style.setProperty('--hud-abajo', `${hudAbajoPx}px`);
    }

    // --- Pantalla completa (con respaldo CSS para navegador interno de TikTok / iOS) ---
    let expandido = false;
    function fijarPantallaCompleta(estado) {
        expandido = Boolean(estado);
        escenario.classList.toggle('pantalla-completa', expandido);
        document.documentElement.classList.toggle('juego-expandido', expandido);
        document.body.classList.toggle('juego-expandido', expandido);
        if (btnPantalla) btnPantalla.setAttribute('aria-pressed', String(expandido));
        if (btnSalirFs) btnSalirFs.hidden = !expandido;
        if (expandido && escenario.requestFullscreen) {
            escenario.requestFullscreen().catch(() => {});
        } else if (!expandido && document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
        }
        if (expandido && autenticado && !document.hidden) {
            enviar({ t: 'pausa', v: false });
            AudioFx.pausarMusica(false);
            iniciarBucle();
        }
        setTimeout(() => {
            ajustarTamanoCanvas();
            medirHudAbajo();
        }, 60);
    }

    if (btnPantalla) btnPantalla.addEventListener('click', () => fijarPantallaCompleta(!expandido));
    if (btnSalirFs) btnSalirFs.addEventListener('click', () => fijarPantallaCompleta(false));
    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement && expandido) {
            expandido = false;
            escenario.classList.remove('pantalla-completa');
            document.documentElement.classList.remove('juego-expandido');
            document.body.classList.remove('juego-expandido');
            if (btnPantalla) btnPantalla.setAttribute('aria-pressed', 'false');
            if (btnSalirFs) btnSalirFs.hidden = true;
            setTimeout(() => {
                ajustarTamanoCanvas();
                medirHudAbajo();
            }, 60);
        }
    });

    // --- Tutorial de 10 segundos ---
    function abrirTutorial() {
        if (elTutorial) elTutorial.hidden = false;
    }

    function cerrarTutorial() {
        if (elTutorial) elTutorial.hidden = true;
        try {
            localStorage.setItem(CLAVE_TUTORIAL, '1');
        } catch {
            // Sin almacenamiento.
        }
    }

    if (btnAbrirTutorial) btnAbrirTutorial.addEventListener('click', abrirTutorial);
    if (btnCerrarTutorial) btnCerrarTutorial.addEventListener('click', cerrarTutorial);

    // --- Conexion WebSocket y reconexion automatica ---
    function urlWs() {
        const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${proto}//${location.host}/ws`;
    }

    function enviar(obj) {
        if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(obj));
            return true;
        }
        return false;
    }

    function programarReconexion() {
        if (timerReconexion) return;
        const espera = esperaReconexionMs;
        esperaReconexionMs = Math.min(15000, Math.round(esperaReconexionMs * 1.6));
        timerReconexion = setTimeout(() => {
            timerReconexion = null;
            conectar();
        }, espera);
    }

    function conectar() {
        if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
            return;
        }
        if (timerReconexion) {
            clearTimeout(timerReconexion);
            timerReconexion = null;
        }

        try {
            ws = new WebSocket(urlWs());
        } catch {
            mostrarEstadoConexion(true, 'Servidor del juego no disponible', 'El resto de la web funciona con normalidad. Puedes reintentar en unos segundos.');
            programarReconexion();
            return;
        }

        ws.addEventListener('open', () => {
            conectado = true;
            esperaReconexionMs = 1500;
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

        ws.addEventListener('message', (ev) => {
            let msg;
            try {
                msg = JSON.parse(ev.data);
            } catch {
                return;
            }
            manejarMensajeServidor(msg);
        });

        ws.addEventListener('close', (ev) => {
            conectado = false;
            autenticado = false;
            ws = null;
            detenerBucle();
            AudioFx.detenerMusica();
            limpiarEstadoMundo();
            if (elOnline) elOnline.textContent = '—';
            if (ev.code === 4000) {
                mostrarEstadoConexion(
                    true,
                    'Cuenta abierta en otra pestaña',
                    'Para evitar conflictos se pausó esta pestaña. Toca «Reintentar» si quieres jugar aquí.'
                );
                return;
            }
            if (ev.code === 4002) {
                mostrarEstadoConexion(
                    true,
                    'Pausado por inactividad',
                    'Tu progreso quedó guardado. Toca «Reintentar» cuando quieras volver a Valle Chispa.'
                );
                return;
            }
            if (ev.code === 4001 && !modoEntradaPendiente && !leerTokenGuardado()) {
                return;
            }
            if (leerTokenGuardado() || modoEntradaPendiente) {
                mostrarEstadoConexion(
                    true,
                    'Sin conexión con Valle Chispa',
                    'Reintentando automáticamente… La página principal, el horario y los enlaces siguen funcionando.'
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

        ws.addEventListener('error', () => {
            // El evento close maneja la reconexion y el aviso.
        });
    }

    if (btnReintentar) {
        btnReintentar.addEventListener('click', () => {
            esperaReconexionMs = 1500;
            mostrarEstadoConexion(true, 'Conectando con Valle Chispa…', 'Estableciendo conexión con la arena.');
            conectar();
        });
    }

    // --- Particulas locales ligeras ---
    function emitirParticulas(x, y, cantidad, colores, velMin = 45, velMax = 140, dur = 520) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const ahora = performance.now();
        for (let i = 0; i < cantidad; i++) {
            if (particulas.length >= 90) particulas.shift();
            const ang = Math.random() * Math.PI * 2;
            const vel = velMin + Math.random() * (velMax - velMin);
            particulas.push({
                x,
                y,
                vx: Math.cos(ang) * vel,
                vy: Math.sin(ang) * vel,
                r: 2 + Math.random() * 3,
                col: colores[i % colores.length],
                ini: ahora,
                dur: dur * (0.7 + Math.random() * 0.5),
            });
        }
    }

    function actualizarEventoSemanal() {
        const evSem = (perfil && perfil.eventoSemanal) || (catalogo && catalogo.eventoSemanal) || null;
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
                caja.replaceChildren(
                    nodo('strong', '', `Evento semanal: ${evSem.nombre}`),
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
                if (msg.codigoRecuperacion) {
                    ultimoCodigoMostrado = msg.codigoRecuperacion;
                    mostrarCodigoRecuperacion(msg.codigoRecuperacion);
                    mostrarAvisoFlotante('Cuenta lista. Guarda tu código en Cuenta.');
                }
                if (msg.avisoRacha) {
                    mostrarAvisoFlotante(msg.avisoRacha);
                }

                construirEmotes();
                if (elEntrada) elEntrada.hidden = true;
                if (elHud) elHud.hidden = false;
                if (elObjetivoCaja) elObjetivoCaja.hidden = false;
                if (elEmotesCaja) elEmotesCaja.hidden = false;
                if (elHabilidades) elHabilidades.hidden = false;
                if (elTeclasAyuda) elTeclasAyuda.hidden = false;
                if (errorEntrada) errorEntrada.hidden = true;

                actualizarEventoSemanal();
                actualizarHudPerfil();
                actualizarObjetivoEnPantalla();
                pintarPaneles();
                ajustarTamanoCanvas();
                medirHudAbajo();

                AudioFx.fijarAmbiente({ enVivo: enVivoJuego, jefe: false });
                AudioFx.iniciarMusica();

                try {
                    if (localStorage.getItem(CLAVE_TUTORIAL) !== '1') {
                        abrirTutorial();
                    }
                } catch {
                    // Sin almacenamiento.
                }

                if (!enPantalla && !expandido) {
                    enviar({ t: 'pausa', v: true });
                    AudioFx.pausarMusica(true);
                } else {
                    iniciarBucle();
                }
                break;
            }
            case 'w': {
                procesarInstantanea(msg);
                break;
            }
            case 'perfil': {
                const nivelAntes = perfil ? perfil.nivel : 1;
                perfil = msg.perfil;
                if (perfil.nivel > nivelAntes) {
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
                pintarRanking();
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
        if (elBonoVivo) elBonoVivo.hidden = !enVivoJuego;
        if (elOnline) elOnline.textContent = String(msg.on || 1);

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
            const [x, y, hp, mhp, cd1, cd2, flags, combo = 0, aliadosCerca = 0, zonaIdx = 0] = msg.me;
            if (!yo.listo || Math.hypot(x - yo.x, y - yo.y) > 280) {
                yo.x = x;
                yo.y = y;
                camara.x = x;
                camara.y = y;
                yo.listo = true;
            }
            yo.tx = x;
            yo.ty = y;
            yo.hp = hp;
            yo.mhp = mhp;
            yo.cd1 = cd1;
            yo.cd2 = cd2;
            yo.flags = flags;
            yo.combo = combo || 0;
            yo.aliadosCerca = aliadosCerca || 0;
            yo.zonaIdx = zonaIdx || 0;
        }

        // Otros jugadores cercanos
        const vistosP = new Set();
        if (Array.isArray(msg.ps)) {
            for (const p of msg.ps) {
                const [id, x, y, hp, mhp, flags] = p;
                vistosP.add(id);
                let ent = remotos.get(id);
                if (!ent || Math.hypot(x - ent.x, y - ent.y) > 280) {
                    ent = { x, y, tx: x, ty: y, hp, mhp, flags, visto: ahora };
                    remotos.set(id, ent);
                } else {
                    ent.tx = x;
                    ent.ty = y;
                    ent.hp = hp;
                    ent.mhp = mhp;
                    ent.flags = flags;
                    ent.visto = ahora;
                }
            }
        }
        for (const id of remotos.keys()) {
            if (!vistosP.has(id)) remotos.delete(id);
        }
        if (metas.size > 200) {
            for (const id of metas.keys()) {
                if (!remotos.has(id)) metas.delete(id);
            }
        }

        // Monstruos cercanos
        const vistosM = new Set();
        if (Array.isArray(msg.ms)) {
            for (const m of msg.ms) {
                const [id, tipo, x, y, hp, mhp, flags = 0] = m;
                vistosM.add(id);
                let ent = monstruos.get(id);
                if (!ent) {
                    ent = { tipo, x, y, tx: x, ty: y, hp, mhp, flags, visto: ahora };
                    monstruos.set(id, ent);
                } else {
                    ent.tipo = tipo;
                    ent.tx = x;
                    ent.ty = y;
                    ent.hp = hp;
                    ent.mhp = mhp;
                    ent.flags = flags;
                    ent.visto = ahora;
                }
            }
        }
        for (const id of monstruos.keys()) {
            if (!vistosM.has(id)) monstruos.delete(id);
        }

        // Cristales
        cristales.clear();
        if (Array.isArray(msg.cs)) {
            for (const c of msg.cs) {
                cristales.set(c[0], { tipo: c[1], x: c[2], y: c[3] });
            }
        }

        // Proyectiles enemigos
        const vistosPr = new Set();
        if (Array.isArray(msg.prs)) {
            for (const p of msg.prs) {
                const [id, x, y, dorado] = p;
                vistosPr.add(id);
                let ent = proyectiles.get(id);
                if (!ent) {
                    ent = { x, y, tx: x, ty: y, dorado: dorado === 1, visto: ahora };
                    proyectiles.set(id, ent);
                } else {
                    ent.tx = x;
                    ent.ty = y;
                    ent.visto = ahora;
                }
            }
        }
        for (const id of proyectiles.keys()) {
            if (!vistosPr.has(id)) proyectiles.delete(id);
        }

        // Jefe gigante
        const jefeAntes = Boolean(jefe);
        if (Array.isArray(msg.j)) {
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
                AudioFx.tocar('jefe');
            }
        } else {
            jefe = null;
            jefeAnteriorActivo = false;
        }

        AudioFx.fijarAmbiente({ enVivo: enVivoJuego, jefe: Boolean(jefe) });

        if (Array.isArray(msg.me)) {
            actualizarHudDinamico(msg.bi || 0);
        }
        if (jefeAntes !== Boolean(jefe)) {
            actualizarObjetivoEnPantalla();
            medirHudAbajo();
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
        if (efectos.length > 100) efectos.shift();
        const esPropio = Boolean(perfil && ev.pid === perfil.id);

        switch (ev.tipo) {
            case 'b':
                efectos.push({ tipo: 'b', x1: ev.x, y1: ev.y, x2: ev.tx, y2: ev.ty, c: ev.c, ini: ahora, dur: 170 });
                if (esPropio) AudioFx.tocar('disparo');
                break;
            case 'h':
                efectos.push({ tipo: 'h', x: ev.x, y: ev.y, d: ev.d, crit: ev.crit, ini: ahora, dur: 680 });
                emitirParticulas(ev.x, ev.y + 8, ev.crit ? 6 : 3, ev.crit ? ['#fde047', '#ff8419'] : ['#ffffff', '#cbd5e1'], 35, 95, 320);
                if (esPropio) AudioFx.tocar('golpe');
                break;
            case 'hd':
                efectos.push({ tipo: 'hd', x: ev.x, y: ev.y, d: ev.d, ini: ahora, dur: 650 });
                if (esPropio) {
                    danoFlashHasta = ahora + 260;
                    AudioFx.tocar('dano');
                }
                break;
            case 'hl':
                efectos.push({ tipo: 'hl', x: ev.x, y: ev.y, v: ev.v, ini: ahora, dur: 720 });
                if (esPropio) AudioFx.tocar('curar');
                break;
            case 'mk': {
                const pal = ev.tm === 4 ? ['#fde047', '#67e8f9', '#ffffff'] : ['#fb7185', '#a78bfa', '#fde047'];
                emitirParticulas(ev.x, ev.y, ev.tm === 4 ? 18 : 10, pal, 50, 145, 480);
                if (esPropio) AudioFx.tocar('muerteMonstruo', yo.combo);
                break;
            }
            case 'cb':
                if (esPropio) {
                    efectos.push({ tipo: 'cb', x: ev.x, y: ev.y, n: ev.n, ini: ahora, dur: 820 });
                }
                break;
            case 'n':
                efectos.push({ tipo: 'n', x: ev.x, y: ev.y, r: Math.max(10, Number(ev.r) || 195), ini: ahora, dur: 440 });
                emitirParticulas(ev.x, ev.y, 12, ['#2dd4c5', '#99f6e4', '#38bdf8'], 70, 170, 440);
                if (esPropio) AudioFx.tocar('nova');
                break;
            case 'd':
                efectos.push({ tipo: 'd', x: ev.x, y: ev.y, ini: ahora, dur: 320 });
                emitirParticulas(ev.x, ev.y, 7, ['#ff8419', '#fde047'], 40, 110, 320);
                if (esPropio) AudioFx.tocar('impulso');
                break;
            case 'c':
                efectos.push({ tipo: 'c', x: ev.x, y: ev.y, xp: ev.xp, ch: ev.ch, propio: esPropio, ini: ahora, dur: 560 });
                emitirParticulas(ev.x, ev.y, 6, ['#2dd4c5', '#fde047', '#ffffff'], 35, 95, 360);
                if (esPropio) AudioFx.tocar('cristal', yo.combo);
                break;
            case 't':
                efectos.push({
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
                efectos.push({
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
                efectos.push({ tipo: 'jn', x: ev.x, y: ev.y, r: Math.max(12, Number(ev.r) || 120), dorado: ev.dorado, ini: ahora, dur: 460 });
                emitirParticulas(ev.x, ev.y, 12, ev.dorado ? ['#fde047', '#f59e0b'] : ['#fb7185', '#f97316'], 70, 175, 450);
                break;
            case 'jko':
                efectos.push({ tipo: 'jko', x: ev.x, y: ev.y, dorado: ev.dorado, ini: ahora, dur: 920 });
                emitirParticulas(ev.x, ev.y, 28, ['#fde047', '#2dd4c5', '#ff8419', '#ffffff'], 80, 220, 760);
                AudioFx.tocar('jefeVencido');
                break;
            case 'lv':
                efectos.push({ tipo: 'lv', x: ev.x, y: ev.y, ini: ahora, dur: 820 });
                emitirParticulas(ev.x, ev.y, 22, ['#fde047', '#ff8419', '#2dd4c5', '#a78bfa'], 70, 185, 720);
                if (esPropio) {
                    AudioFx.tocar('nivel');
                    const lvNum = ev.lv || (perfil ? perfil.nivel : '');
                    const sub = lvNum === 5
                        ? `+${ev.bono || 25} ✨ · ¡Elige tu estilo en Mejoras!`
                        : `+${ev.bono || 17} ✨ · Vida restaurada`;
                    mostrarCelebracion(`¡NIVEL ${lvNum}!`, sub);
                }
                break;
            case 'ms':
                emitirParticulas(ev.x, ev.y, 14, ['#34d399', '#fde047', '#ffffff'], 55, 140, 560);
                if (esPropio) AudioFx.tocar('mision');
                break;
            case 'cf':
                emitirParticulas(ev.x, ev.y, 24, ['#fde047', '#ff8419', '#34d399', '#ffffff'], 70, 190, 750);
                if (esPropio) {
                    AudioFx.tocar('jefeVencido');
                    mostrarCelebracion('¡COFRE DIARIO!', '+60 ✨ y +120 XP');
                }
                break;
            case 'e': {
                const texto = emotesMapa.get(ev.id);
                if (texto) {
                    emotesActivos.set(ev.pid, { texto, hasta: ahora + 3000 });
                    AudioFx.tocar('emote');
                }
                break;
            }
            default:
                break;
        }
    }

    // --- HUD y objetivo compacto en pantalla ---
    function actualizarHudPerfil() {
        if (!perfil) return;
        if (elNivel) elNivel.textContent = `Nv. ${perfil.nivel}`;
        if (elChispas) elChispas.textContent = perfil.chispas.toLocaleString('es-BO');
        const xpPct = Math.max(0, Math.min(100, (perfil.xp / Math.max(1, perfil.xpSiguiente)) * 100));
        if (elXpBarra) elXpBarra.style.width = `${xpPct.toFixed(1)}%`;
        if (elXpTexto) elXpTexto.textContent = `${perfil.xp}/${perfil.xpSiguiente} XP`;
        Arte.dibujarPreviewChispin(previewAspecto, perfil.equipado, performance.now() / 1000);
    }

    function actualizarObjetivoEnPantalla() {
        if (!elObjetivoTexto || !perfil) return;
        elObjetivoTexto.classList.remove('es-jefe', 'es-completo', 'ocultar-movil-jefe');

        if (jefe) {
            elObjetivoTexto.classList.add('es-jefe', 'ocultar-movil-jefe');
            elObjetivoTexto.textContent = jefe.dorado
                ? 'Vence al Coloso Dorado en equipo'
                : 'Derrota al Coloso Umbral en equipo';
            return;
        }

        if (catalogo && perfil.nivel >= (catalogo.nivelEstilo || 5) && !perfil.estilo) {
            elObjetivoTexto.textContent = '¡Elige tu estilo Nv. 5 en Mejoras!';
            return;
        }

        const pendientes = (perfil.misiones || []).filter((m) => !m.completada);
        if (pendientes.length > 0) {
            const m = pendientes[0];
            elObjetivoTexto.textContent = `${m.titulo} ${m.actual}/${m.meta} · +${m.chispas}✨`;
        } else {
            elObjetivoTexto.classList.add('es-completo');
            elObjetivoTexto.textContent = '¡Misiones de hoy listas!';
        }
    }

    function actualizarHudDinamico(bossEnSeg) {
        const hpPct = Math.max(0, Math.min(100, (yo.hp / Math.max(1, yo.mhp)) * 100));
        if (elVidaBarra) elVidaBarra.style.width = `${hpPct.toFixed(1)}%`;
        if (elVidaTexto) elVidaTexto.textContent = (yo.flags & 1) ? 'Reapareciendo…' : `${yo.hp}/${yo.mhp}`;

        if (elZonaChip && catalogo && Array.isArray(catalogo.zonas)) {
            const z = catalogo.zonas[yo.zonaIdx] || catalogo.zonas[0];
            if (z) {
                elZonaChip.hidden = false;
                if (yo.zonaIdx !== zonaAnteriorIdx) {
                    const huboCambio = zonaAnteriorIdx >= 0;
                    zonaAnteriorIdx = yo.zonaIdx;
                    elZonaChip.textContent = textoSeguro(z.nombre, 24);
                    elZonaChip.style.borderColor = colorCssSeguro(z.color, '#2dd4c5');
                    if (huboCambio) {
                        mostrarAvisoFlotante(`${z.nombre}: ${z.efecto}`);
                    }
                }
            }
        }

        if (elEquipoChip) {
            const bono = catalogo && Array.isArray(catalogo.bonoEquipo)
                ? catalogo.bonoEquipo[Math.min(3, yo.aliadosCerca)]
                : null;
            const activoEq = yo.aliadosCerca > 0 && bono && bono.etiqueta;
            elEquipoChip.hidden = !activoEq;
            if (activoEq) elEquipoChip.textContent = bono.etiqueta;
        }

        if (elCombo) {
            const mostrarCombo = yo.combo >= 2;
            elCombo.hidden = !mostrarCombo;
            if (mostrarCombo) elCombo.textContent = `×${yo.combo}`;
        }

        if (elCdImpulso && btnHabImpulso) {
            const enCd = yo.cd1 > 0;
            elCdImpulso.hidden = !enCd;
            btnHabImpulso.classList.toggle('en-recarga', enCd);
            if (enCd) elCdImpulso.textContent = `${(yo.cd1 / 10).toFixed(1)}`;
        }
        if (elCdNova && btnHabNova) {
            const enCd = yo.cd2 > 0;
            elCdNova.hidden = !enCd;
            btnHabNova.classList.toggle('en-recarga', enCd);
            if (enCd) elCdNova.textContent = `${(yo.cd2 / 10).toFixed(1)}`;
        }

        if (jefe) {
            if (elJefeEspera) elJefeEspera.hidden = true;
            if (elJefeBarraCaja) {
                elJefeBarraCaja.hidden = false;
                elJefeBarraCaja.classList.toggle('es-dorado', jefe.dorado);
                elJefeBarraCaja.classList.toggle('en-furia', Boolean(jefe.flags & 2));
            }
            if (elJefeNombre) {
                const furia = (jefe.flags & 2) ? ' · FURIA' : '';
                elJefeNombre.textContent = `${jefe.dorado ? 'Coloso Dorado' : 'Coloso Umbral'}${furia}`;
            }
            if (elJefeBarra) {
                const pct = Math.max(0, Math.min(100, (jefe.hp / Math.max(1, jefe.mhp)) * 100));
                elJefeBarra.style.width = `${pct.toFixed(1)}%`;
            }
            if (elJefeHp) {
                elJefeHp.textContent = `${jefe.hp}/${jefe.mhp}`;
            }
        } else {
            if (elJefeBarraCaja) elJefeBarraCaja.hidden = true;
            if (elJefeEspera) {
                elJefeEspera.hidden = false;
                elJefeEspera.classList.toggle('pronto', bossEnSeg > 0 && bossEnSeg <= 10);
            }
            if (elJefeReloj) {
                const m = Math.floor(bossEnSeg / 60);
                const s = bossEnSeg % 60;
                elJefeReloj.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
            }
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
                elEmotesBandeja.hidden = true;
                if (btnEmotesAbrir) btnEmotesAbrir.setAttribute('aria-expanded', 'false');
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
    if (formEntrar) {
        formEntrar.addEventListener('submit', (e) => {
            e.preventDefault();
            AudioFx.desbloquear();
            if (errorEntrada) errorEntrada.hidden = true;
            const apodo = (inputApodoIni ? inputApodoIni.value : '').trim();
            modoEntradaPendiente = { t: 'hola', apodo };
            if (conectado) {
                enviar(modoEntradaPendiente);
            } else {
                mostrarEstadoConexion(true, 'Conectando con Valle Chispa…', 'Entrando a la arena.');
                conectar();
            }
        });
    }

    if (formRecupIni) {
        formRecupIni.addEventListener('submit', (e) => {
            e.preventDefault();
            AudioFx.desbloquear();
            if (errorEntrada) errorEntrada.hidden = true;
            const codigo = (inputCodigoIni ? inputCodigoIni.value : '').trim();
            if (!codigo) return;
            modoEntradaPendiente = { t: 'recuperar', codigo };
            if (conectado) {
                enviar(modoEntradaPendiente);
            } else {
                mostrarEstadoConexion(true, 'Conectando con Valle Chispa…', 'Recuperando tu progreso.');
                conectar();
            }
        });
    }

    // --- Panel inferior de progreso (pestanas) ---
    const tabs = [...document.querySelectorAll('.juego-tab')];
    tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            const objetivo = tab.dataset.tab;
            tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
            document.querySelectorAll('.juego-tab-cuerpo').forEach((panel) => {
                panel.hidden = panel.id !== `tab-${objetivo}`;
            });
            if (objetivo === 'ranking' && autenticado) {
                enviar({ t: 'ranking' });
            }
            if (objetivo === 'aspectos' && perfil) {
                Arte.dibujarPreviewChispin(previewAspecto, perfil.equipado, performance.now() / 1000);
            }
        });
    });

    document.querySelectorAll('#aspectosSubtabs .subtab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            catAspectoActual = btn.dataset.cat || 'color';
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

    if (btnCopiarCodigo) {
        btnCopiarCodigo.addEventListener('click', async () => {
            if (!ultimoCodigoMostrado) return;
            try {
                await navigator.clipboard.writeText(ultimoCodigoMostrado);
                mostrarAvisoFlotante('Código copiado.');
            } catch {
                mostrarAvisoFlotante('Selecciona y copia el código manualmente.');
            }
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

    function pintarPaneles() {
        pintarEstiloJuego();
        pintarMejoras();
        pintarAspectos();
        pintarMisiones();
        pintarLogros();
        pintarRanking();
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

        const rejilla = nodo('div', 'estilo-rejilla');
        for (const est of catalogo.estilos) {
            const esActivo = estiloActual === est.id;
            const btn = nodo('button', `estilo-card${esActivo ? ' activo' : ''}`);
            btn.type = 'button';
            btn.disabled = !desbloqueado || (!esActivo && Boolean(estiloActual) && perfil.chispas < costoCambio);

            const top = nodo('div', 'estilo-card-top');
            top.append(
                nodo('strong', '', est.nombre),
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

    function pintarMejoras() {
        const cont = document.getElementById('listaMejoras');
        if (!cont || !catalogo || !perfil) return;
        cont.replaceChildren(...catalogo.mejoras.map((m) => {
            const nv = perfil.mejoras[m.id] || 0;
            const alMax = nv >= m.maxNivel;
            const costo = alMax ? 0 : m.costos[nv];

            const card = nodo('div', 'mejora-card');
            const info = nodo('div', 'mejora-info');
            info.append(
                nodo('strong', '', `${m.nombre} (Nv. ${nv}/${m.maxNivel})`),
                nodo('small', '', m.desc)
            );
            const pips = nodo('div', 'mejora-pips');
            for (let i = 0; i < m.maxNivel; i++) {
                pips.append(nodo('span', i < nv ? 'mejora-pip lleno' : 'mejora-pip'));
            }
            info.append(pips);

            const btn = nodo('button', alMax ? 'btn btn-secundario btn-compacto' : 'btn btn-primario btn-compacto', alMax ? 'Máximo' : `${costo} chispas`);
            btn.type = 'button';
            btn.disabled = alMax || perfil.chispas < costo;
            btn.addEventListener('click', () => {
                AudioFx.tocar('compra');
                enviar({ t: 'mejora', id: m.id });
            });

            card.append(info, btn);
            return card;
        }));
    }

    function pintarAspectos() {
        const cont = document.getElementById('listaAspectos');
        if (!cont || !catalogo || !perfil) return;
        const lista = catalogo.aspectos[catAspectoActual] || [];
        const desb = perfil.desbloqueados[catAspectoActual] || [];
        const eq = perfil.equipado[catAspectoActual];

        cont.replaceChildren(...lista.map((a) => {
            const yaTiene = desb.includes(a.id);
            const puesto = eq === a.id;
            const esDirecto = a.req.tipo === 'directo' || a.req.tipo === 'directo_jefe';

            let estado = 'Desbloqueado';
            if (puesto) estado = 'Equipado';
            else if (!yaTiene) {
                if (a.req.tipo === 'chispas') estado = `${a.req.valor} chispas`;
                else if (a.req.tipo === 'nivel') estado = `Nivel ${a.req.valor}`;
                else if (a.req.tipo === 'racha') estado = `Racha ${a.req.valor} días`;
                else if (esDirecto) estado = 'Solo en directo';
            }

            const btn = nodo('button', `aspecto-card${puesto ? ' equipado' : ''}${esDirecto ? ' directo-exclusivo' : ''}`);
            btn.type = 'button';
            const top = nodo('div', 'aspecto-top');
            if (a.hex) {
                const muestra = nodo('span', 'muestra-color');
                muestra.style.background = colorCssSeguro(a.hex);
                top.append(muestra);
            }
            top.append(nodo('strong', '', a.nombre));
            btn.append(top);
            if (a.efectoTexto) {
                btn.append(nodo('span', 'aspecto-efecto', a.efectoTexto));
            }
            btn.append(nodo('span', 'aspecto-estado', estado));
            btn.addEventListener('click', () => {
                AudioFx.tocar('compra');
                enviar({ t: 'aspecto', cat: catAspectoActual, id: a.id });
            });
            return btn;
        }));
        Arte.dibujarPreviewChispin(previewAspecto, perfil.equipado, performance.now() / 1000);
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
        if (res) {
            res.replaceChildren(
                nodo('strong', '', `Racha actual: ${rachaActual} día${rachaActual === 1 ? '' : 's'} (mejor: ${perfil.racha.mejor})`),
                nodo('span', '', sig ? `Mañana (00:00 BO): ${sig.etiqueta}` : 'Misiones cambian a las 00:00 BO')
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

                const celda = nodo('div', clase);
                celda.append(
                    nodo('strong', '', r.dia === diaTope ? `Día ${r.dia} ✓` : `Día ${r.dia}`),
                    nodo('span', '', r.etiqueta)
                );
                return celda;
            }));
        }

        if (cofreEl && perfil.cofreDiario) {
            const c = perfil.cofreDiario;
            cofreEl.className = `cofre-diario-caja${c.reclamado ? ' abierto' : ''}`;
            cofreEl.replaceChildren(
                nodo('strong', '', c.reclamado ? 'Cofre Diario abierto hoy' : `Cofre Diario (${c.completadas}/${c.total} misiones)`),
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
    }

    function pintarLogros() {
        const cont = document.getElementById('listaLogros');
        if (!cont || !catalogo || !perfil) return;
        cont.replaceChildren(...catalogo.logros.map((l) => {
            const tiene = perfil.logros.includes(l.id);
            const card = nodo('div', `logro-card${tiene ? ' lista' : ''}`);
            const fila = nodo('div', 'mision-fila');
            fila.append(
                nodo('strong', '', l.titulo),
                nodo('span', '', tiene ? 'Desbloqueado' : `+${l.chispas} chispas`)
            );
            card.append(fila, nodo('small', '', l.desc));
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
            nota.textContent = miPos ? `${prefijo} · Tu puesto actual: #${miPos}` : `${prefijo} · Recoge cristales o vence monstruos para entrar.`;
        }

        if (!filas || !filas.length) {
            lista.replaceChildren(nodo('li', 'vacio-juego', 'Todavía no hay puntajes registrados en este periodo.'));
            return;
        }

        lista.replaceChildren(...filas.map((f) => {
            const esYo = perfil && f.id === perfil.id;
            const li = nodo('li', `ranking-juego-item${esYo ? ' es-yo' : ''}`);
            const muestra = nodo('span', 'muestra-color');
            const col = Arte.COLORES[Arte.indiceColor(f.color)];
            muestra.style.background = colorCssSeguro(col ? col.hex : '#2dd4c5');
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
        AudioFx.desbloquear();
        if (elEmotesBandeja && !elEmotesBandeja.hidden) {
            elEmotesBandeja.hidden = true;
            if (btnEmotesAbrir) btnEmotesAbrir.setAttribute('aria-expanded', 'false');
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

    canvas.addEventListener('pointermove', (ev) => {
        if (!joy.activo || ev.pointerId !== joy.pointerId) return;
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
    });

    function soltarJoystick(ev) {
        if (!joy.activo || (ev && ev.pointerId !== joy.pointerId)) return;
        joy.activo = false;
        joy.pointerId = null;
        joy.dx = 0;
        joy.dy = 0;
        enviarEntradaSiCambio(true);
    }

    canvas.addEventListener('pointerup', soltarJoystick);
    canvas.addEventListener('pointercancel', soltarJoystick);

    if (btnHabImpulso) {
        btnHabImpulso.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            AudioFx.desbloquear();
            if (autenticado) enviar({ t: 'hab', id: 'impulso' });
        });
    }

    if (btnHabNova) {
        btnHabNova.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            AudioFx.desbloquear();
            if (autenticado) enviar({ t: 'hab', id: 'nova' });
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && expandido) {
            fijarPantallaCompleta(false);
            return;
        }
        if (!autenticado) return;
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;

        const k = e.key.toLowerCase();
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
            const nuevo = !AudioFx.estaMusicaActiva();
            AudioFx.activarMusica(nuevo);
            actualizarBotonMusica();
            mostrarAvisoFlotante(nuevo ? 'Música ambiental activada' : 'Música ambiental silenciada');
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
        const cambio = Math.abs(dx - ultDx) > 0.06 || Math.abs(dy - ultDy) > 0.06;
        if (!forzar && !cambio && ahora - ultimoEnvioInMs < 110) return;
        if (!forzar && dx === 0 && dy === 0 && ultDx === 0 && ultDy === 0) return;
        ultimoEnvioInMs = ahora;
        ultDx = dx;
        ultDy = dy;
        enviar({ t: 'in', dx: Number(dx.toFixed(2)), dy: Number(dy.toFixed(2)) });
    }

    // --- Tamano responsivo con DPR acotado para Android economico y rotacion / TikTok WebView ---
    function ajustarTamanoCanvas() {
        const rect = escenario.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10) return;
        dprActual = Math.min(window.devicePixelRatio || 1, 1.75);
        anchoLogico = Math.round(rect.width);
        altoLogico = Math.round(rect.height);
        canvas.width = Math.round(anchoLogico * dprActual);
        canvas.height = Math.round(altoLogico * dprActual);
        ctx.setTransform(dprActual, 0, 0, dprActual, 0, 0);
        medirHudAbajo();
    }

    ajustarTamanoCanvas();
    window.addEventListener('resize', ajustarTamanoCanvas);
    window.addEventListener('orientationchange', () => setTimeout(ajustarTamanoCanvas, 120));
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', ajustarTamanoCanvas);
    }
    if ('ResizeObserver' in window) {
        const ro = new ResizeObserver(ajustarTamanoCanvas);
        ro.observe(escenario);
    }

    // Pausar automaticamente al ocultar pestana o salir de vista
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            teclas.clear();
            soltarJoystick(null);
            if (autenticado) enviar({ t: 'pausa', v: true });
            AudioFx.pausarMusica(true);
            detenerBucle();
        } else {
            if (autenticado) {
                enviar({ t: 'pausa', v: false });
                AudioFx.pausarMusica(false);
                ajustarTamanoCanvas();
                iniciarBucle();
            }
        }
    });

    if ('IntersectionObserver' in window) {
        const obs = new IntersectionObserver(
            (entradas) => {
                enPantalla = Boolean(entradas[0] && entradas[0].isIntersecting);
                if (!enPantalla && !expandido) {
                    teclas.clear();
                    soltarJoystick(null);
                    if (autenticado) enviar({ t: 'pausa', v: true });
                    AudioFx.pausarMusica(true);
                    detenerBucle();
                } else if (autenticado && !document.hidden) {
                    enviar({ t: 'pausa', v: false });
                    AudioFx.pausarMusica(false);
                    ajustarTamanoCanvas();
                    iniciarBucle();
                }
            },
            { threshold: 0.05 }
        );
        obs.observe(escenario);
    }

    function iniciarBucle() {
        if (animId || document.hidden) return;
        ultimoFrameMs = performance.now();
        animId = requestAnimationFrame(cuadro);
    }

    function detenerBucle() {
        if (animId) {
            cancelAnimationFrame(animId);
            animId = 0;
        }
    }

    function dibujarSeguro(fn) {
        ctx.save();
        try {
            fn();
        } catch {
            // Entidad omitida en este cuadro sin detener el bucle ni corromper la pila del contexto.
        } finally {
            ctx.restore();
        }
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

        ctx.fillStyle = ef.dorado ? 'rgba(253, 224, 71, 0.34)' : 'rgba(251, 113, 133, 0.32)';
        ctx.fillRect(0, -w / 2, largo * prog, w);

        ctx.strokeStyle = ef.dorado ? '#fbbf24' : '#fb7185';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(0, -w / 2, largo, w);
    }

    // --- Bucle de renderizado 60fps con interpolacion suave y escala responsiva ---
    function cuadro() {
        animId = 0;
        if (document.hidden || (!enPantalla && !expandido)) return;

        const ahora = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (ahora - ultimoFrameMs) / 1000));
        ultimoFrameMs = ahora;
        const t = ahora / 1000;

        try {
            ctx.setTransform(dprActual, 0, 0, dprActual, 0, 0);
            enviarEntradaSiCambio(false);

            const factorLerp = 1 - Math.exp(-13 * dt);
            const escalaCamara = Math.max(0.76, Math.min(1.0, Math.min(anchoLogico, altoLogico) / 425));

            yo.x += (yo.tx - yo.x) * factorLerp;
            yo.y += (yo.ty - yo.y) * factorLerp;
            camara.x += (yo.x - camara.x) * (1 - Math.exp(-11 * dt));
            camara.y += (yo.y - camara.y) * (1 - Math.exp(-11 * dt));

            for (const p of remotos.values()) {
                p.x += (p.tx - p.x) * factorLerp;
                p.y += (p.ty - p.y) * factorLerp;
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

            // 1. Fondo del mundo (con las 5 zonas distintas)
            dibujarSeguro(() => {
                Arte.dibujarFondoMundo(ctx, camara.x, camara.y, anchoLogico, altoLogico, mapaRadio, t, enVivoJuego, escalaCamara);
            });

            // Capa del mundo con camara centrada
            dibujarSeguro(() => {
                ctx.translate(anchoLogico / 2, altoLogico / 2);
                ctx.scale(escalaCamara, escalaCamara);
                ctx.translate(-camara.x, -camara.y);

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
                        dibujarSeguro(() => {
                            const rBase = Math.max(1, Number(ef.r) || 1);
                            const rProg = Math.max(0.5, rBase * prog);
                            ctx.beginPath();
                            Arte.arcSeguro(ctx, ef.x, ef.y, rBase);
                            ctx.fillStyle = ef.dorado ? 'rgba(251, 191, 36, 0.15)' : 'rgba(239, 68, 68, 0.15)';
                            ctx.fill();
                            ctx.strokeStyle = ef.dorado ? '#fbbf24' : '#fb7185';
                            ctx.lineWidth = 2.5;
                            ctx.stroke();

                            ctx.beginPath();
                            Arte.arcSeguro(ctx, ef.x, ef.y, rProg);
                            ctx.fillStyle = ef.dorado ? 'rgba(253, 224, 71, 0.2)' : 'rgba(251, 113, 133, 0.2)';
                            ctx.fill();
                            ctx.strokeStyle = ef.dorado ? 'rgba(253, 224, 71, 0.85)' : 'rgba(251, 113, 133, 0.85)';
                            ctx.lineWidth = 2;
                            ctx.stroke();
                        });
                    } else if (ef.tipo === 'tl') {
                        dibujarSeguro(() => dibujarTelegrafoLinea(ef, prog));
                    }
                }

                // 3. Cristales
                for (const c of cristales.values()) {
                    dibujarSeguro(() => Arte.dibujarCristal(ctx, c.x, c.y, c.tipo, t));
                }

                // 4. Monstruos
                for (const m of monstruos.values()) {
                    dibujarSeguro(() => Arte.dibujarMonstruo(ctx, m.x, m.y, m.tipo, m.hp, m.mhp, m.flags, t));
                }

                // 5. Jefe Gigante
                if (jefe) {
                    dibujarSeguro(() => Arte.dibujarJefe(ctx, jefe.x, jefe.y, jefe.dorado, jefe.hp, jefe.mhp, jefe.flags, t));
                }

                // 6. Proyectiles enemigos
                for (const pr of proyectiles.values()) {
                    dibujarSeguro(() => {
                        ctx.beginPath();
                        Arte.arcSeguro(ctx, pr.x, pr.y, 7.5);
                        ctx.fillStyle = pr.dorado ? '#fde047' : '#fb7185';
                        ctx.fill();
                        ctx.strokeStyle = '#ffffff';
                        ctx.lineWidth = 1.6;
                        ctx.stroke();
                    });
                }

                // 7. Otros jugadores
                for (const [id, p] of remotos.entries()) {
                    const meta = metas.get(id) || { apodo: 'Chispa', nivel: 1, colorIdx: 0, sombreroIdx: 0, auraIdx: 0, mascotaIdx: 0 };
                    const em = emotesActivos.get(id);
                    const emoteTexto = em && em.hasta > ahora ? em.texto : '';
                    dibujarSeguro(() => Arte.dibujarChispin(ctx, p.x, p.y, {
                        id,
                        apodo: meta.apodo,
                        nivel: meta.nivel,
                        colorIdx: meta.colorIdx,
                        sombreroIdx: meta.sombreroIdx,
                        auraIdx: meta.auraIdx,
                        mascotaIdx: meta.mascotaIdx,
                        hp: p.hp,
                        mhp: p.mhp,
                        flags: p.flags,
                        emoteTexto,
                    }, t));
                }

                // 8. Jugador local
                if (perfil) {
                    const emYo = emotesActivos.get(perfil.id);
                    const emoteTexto = emYo && emYo.hasta > ahora ? emYo.texto : '';
                    dibujarSeguro(() => Arte.dibujarChispin(ctx, yo.x, yo.y, {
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
                        aliadosCerca: yo.aliadosCerca,
                        emoteTexto,
                    }, t));
                }

                // 9. Particulas locales
                for (let i = particulas.length - 1; i >= 0; i--) {
                    const pt = particulas[i];
                    const prog = (ahora - pt.ini) / Math.max(1, pt.dur);
                    if (prog >= 1) {
                        particulas.splice(i, 1);
                        continue;
                    }
                    const pClamped = Math.max(0, prog);
                    pt.x += pt.vx * dt;
                    pt.y += pt.vy * dt;
                    pt.vx *= 0.94;
                    pt.vy *= 0.94;
                    const rad = Math.max(0.4, pt.r * (1 - pClamped * 0.65));
                    dibujarSeguro(() => {
                        ctx.globalAlpha = 1 - pClamped;
                        ctx.fillStyle = pt.col;
                        ctx.beginPath();
                        Arte.arcSeguro(ctx, pt.x, pt.y, rad);
                        ctx.fill();
                    });
                }

                // 10. Efectos encima
                for (const ef of efectos) {
                    if (ef.tipo === 't' || ef.tipo === 'tl') continue;
                    const prog = Math.max(0, Math.min(1, (ahora - ef.ini) / Math.max(1, Number(ef.dur) || 1)));
                    const alfa = 1 - prog;
                    dibujarSeguro(() => {
                        ctx.globalAlpha = alfa;
                        if (ef.tipo === 'b') {
                            const col = (Arte.COLORES[ef.c] && Arte.COLORES[ef.c].hex) || '#2dd4c5';
                            ctx.strokeStyle = col;
                            ctx.lineWidth = Math.max(1, 4 * alfa + 1);
                            ctx.beginPath();
                            ctx.moveTo(ef.x1, ef.y1);
                            ctx.lineTo(ef.x2, ef.y2);
                            ctx.stroke();
                        } else if (ef.tipo === 'n' || ef.tipo === 'jn' || ef.tipo === 'lv') {
                            const rBase = Math.max(10, Number(ef.r) || 80);
                            const rad = ef.tipo === 'lv' ? 24 + prog * 62 : rBase * (0.25 + prog * 0.75);
                            ctx.strokeStyle = ef.tipo === 'n' ? '#2dd4c5' : ef.tipo === 'lv' ? '#fde047' : ef.dorado ? '#fbbf24' : '#fb7185';
                            ctx.lineWidth = ef.tipo === 'lv' ? 5 : 4;
                            ctx.beginPath();
                            Arte.arcSeguro(ctx, ef.x, ef.y, rad);
                            ctx.stroke();
                            if (ef.tipo === 'lv') {
                                ctx.strokeStyle = '#ff8419';
                                ctx.lineWidth = 2.5;
                                ctx.beginPath();
                                Arte.arcSeguro(ctx, ef.x, ef.y, 12 + prog * 40);
                                ctx.stroke();
                            }
                        } else if (ef.tipo === 'd' || ef.tipo === 'c' || ef.tipo === 'jko') {
                            const rad = ef.tipo === 'jko' ? 30 + prog * 150 : 12 + prog * 28;
                            ctx.strokeStyle = ef.tipo === 'c' ? '#2dd4c5' : ef.dorado ? '#fde047' : '#ff8419';
                            ctx.lineWidth = ef.tipo === 'jko' ? 5 : 2.5;
                            ctx.beginPath();
                            Arte.arcSeguro(ctx, ef.x, ef.y, rad);
                            ctx.stroke();
                            if (ef.tipo === 'c' && ef.propio && ef.xp) {
                                ctx.font = '800 12px system-ui, sans-serif';
                                ctx.textAlign = 'center';
                                ctx.fillStyle = '#fef08a';
                                ctx.fillText(`+${ef.xp} XP`, ef.x, ef.y - 10 - prog * 24);
                            }
                        } else if (ef.tipo === 'h') {
                            ctx.font = ef.crit ? '900 17px system-ui, sans-serif' : '700 13px system-ui, sans-serif';
                            ctx.textAlign = 'center';
                            ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
                            ctx.lineWidth = 3;
                            const txt = ef.crit ? `-${ef.d}!` : `-${ef.d}`;
                            ctx.strokeText(txt, ef.x, ef.y - prog * 30);
                            ctx.fillStyle = ef.crit ? '#fde047' : '#ffffff';
                            ctx.fillText(txt, ef.x, ef.y - prog * 30);
                        } else if (ef.tipo === 'hd') {
                            ctx.font = '800 14px system-ui, sans-serif';
                            ctx.textAlign = 'center';
                            ctx.fillStyle = '#fb7185';
                            ctx.fillText(`-${ef.d}`, ef.x, ef.y - prog * 24);
                        } else if (ef.tipo === 'hl') {
                            ctx.font = '800 14px system-ui, sans-serif';
                            ctx.textAlign = 'center';
                            ctx.fillStyle = '#34d399';
                            ctx.fillText(`+${ef.v} ♥`, ef.x, ef.y - prog * 26);
                        } else if (ef.tipo === 'cb') {
                            ctx.font = '900 15px system-ui, sans-serif';
                            ctx.textAlign = 'center';
                            ctx.fillStyle = '#ff9f43';
                            ctx.fillText(`¡Combo ×${ef.n}!`, ef.x, ef.y - prog * 30);
                        }
                    });
                }
            });

            // 11. Destello sutil al recibir dano
            if (danoFlashHasta > ahora) {
                const aFlash = Math.min(0.28, ((danoFlashHasta - ahora) / 260) * 0.28);
                dibujarSeguro(() => {
                    ctx.strokeStyle = `rgba(251, 113, 133, ${aFlash.toFixed(3)})`;
                    ctx.lineWidth = 14;
                    ctx.strokeRect(0, 0, anchoLogico, altoLogico);
                });
            }

            // 12. Flecha de jefe fuera de pantalla, minimapa y joystick
            if (jefe) {
                dibujarSeguro(() => Arte.dibujarIndicadorJefe(ctx, anchoLogico, altoLogico, camara.x, camara.y, jefe.x, jefe.y, jefe.dorado, escalaCamara, hudAbajoPx, t));
            }
            dibujarSeguro(() => Arte.dibujarMinimapa(ctx, anchoLogico, altoLogico, mapaRadio, yo, remotos, monstruos, jefe, enVivoJuego, hudAbajoPx, t));
            dibujarSeguro(() => Arte.dibujarJoystick(ctx, joy));
        } catch {
            // Nunca dejar caer el bucle de renderizado por un fallo imprevisto.
        } finally {
            if (!document.hidden && (enPantalla || expandido)) {
                animId = requestAnimationFrame(cuadro);
            }
        }
    }

    // Conectar automaticamente al cargar si ya existe cuenta guardada
    if (leerTokenGuardado()) {
        conectar();
    }
})();
