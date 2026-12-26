// Sintetizador ligero de efectos y musica ambiental suave generada con WebAudio
// (sin archivos externos, silenciables por separado y amigables con moviles/TikTok).
(() => {
    'use strict';

    const CLAVE_SONIDO = 'valle_chispa_sonido';
    const CLAVE_MUSICA = 'valle_chispa_musica';

    let activo = true;
    let musicaActiva = true;
    try {
        activo = localStorage.getItem(CLAVE_SONIDO) !== '0';
        musicaActiva = localStorage.getItem(CLAVE_MUSICA) !== '0';
    } catch {
        activo = true;
        musicaActiva = true;
    }

    let ctx = null;
    const ultimoEfectoMs = new Map();

    // Estado de la musica ambiental procedural (acordes suaves pentatonicos con filtro pasa-bajos)
    let musicaDeseada = false;
    let musicaPausada = false;
    let musicaTimer = null;
    let musicaBus = null;
    let musicaPaso = 0;
    let ambienteJefe = false;
    let ambienteVivo = false;

    // Progresion calida en Do mayor / La menor pentatonica (frecuencias en Hz)
    const ACORDES_CALMA = [
        [261.63, 329.63, 392.00, 493.88], // Cmaj7
        [174.61, 261.63, 329.63, 440.00], // Fmaj7
        [220.00, 261.63, 329.63, 392.00], // Am7
        [196.00, 293.66, 329.63, 392.00], // G6
    ];
    const ACORDES_JEFE = [
        [220.00, 261.63, 329.63, 440.00], // Am
        [174.61, 220.00, 261.63, 349.23], // F
        [196.00, 246.94, 293.66, 392.00], // G
        [164.81, 246.94, 329.63, 392.00], // Em7
    ];
    const CAMPANAS_PENTA = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];

    function asegurarContexto(paraMusica = false, intentarResume = true) {
        if (!paraMusica && !activo) return null;
        if (paraMusica && !musicaActiva) return null;
        if (ctx && ctx.state === 'closed') {
            ctx = null;
            musicaBus = null;
        }
        if (!ctx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return null;
            try {
                ctx = new Ctx();
                if (typeof ctx.addEventListener === 'function') {
                    const inst = ctx;
                    inst.addEventListener('statechange', () => {
                        if (inst !== ctx) return;
                        if (inst.state === 'running') {
                            if (puedeSonarMusica() && !musicaTimer) programarBucleMusica();
                        } else if (inst.state === 'interrupted' || inst.state === 'suspended') {
                            if (musicaTimer) {
                                clearInterval(musicaTimer);
                                musicaTimer = null;
                            }
                        }
                    });
                }
            } catch {
                return null;
            }
        }
        if (intentarResume && ctx.state !== 'running' && typeof ctx.resume === 'function') {
            try {
                const p = ctx.resume();
                if (p && typeof p.catch === 'function') p.catch(() => {});
            } catch {
                // WebView restringido.
            }
        }
        return ctx;
    }

    function puedeSonarMusica() {
        return musicaDeseada && musicaActiva && !musicaPausada && !document.hidden;
    }

    function guardarPreferencia(clave, valor) {
        try {
            localStorage.setItem(clave, valor ? '1' : '0');
        } catch {
            // Sin almacenamiento disponible.
        }
    }

    function desconectarAlTerminar(osc, g) {
        osc.onended = () => {
            osc.onended = null;
            try { osc.disconnect(); } catch { /* ignore */ }
            try { g.disconnect(); } catch { /* ignore */ }
        };
    }

    function reanudarYProgramar(c = null) {
        if (!puedeSonarMusica()) return;
        const ctxUso = c || asegurarContexto(true, false);
        if (!ctxUso) return;
        if (ctxUso.state === 'running') {
            programarBucleMusica();
            return;
        }
        if (ctxUso.state !== 'closed' && typeof ctxUso.resume === 'function') {
            try {
                Promise.resolve(ctxUso.resume())
                    .then(() => {
                        if (ctxUso === ctx && ctxUso.state === 'running') programarBucleMusica();
                    })
                    .catch(() => {});
            } catch {
                // WebView sin promesa en resume().
            }
        }
    }

    function asegurarBusMusica(c) {
        if (musicaBus && musicaBus.ctx === c) return musicaBus;
        try {
            const master = c.createGain();
            master.gain.setValueAtTime(0.0001, c.currentTime);
            let destino = c.destination;
            if (typeof c.createBiquadFilter === 'function') {
                const filtro = c.createBiquadFilter();
                filtro.type = 'lowpass';
                filtro.frequency.setValueAtTime(760, c.currentTime);
                filtro.Q.setValueAtTime(0.6, c.currentTime);
                master.connect(filtro);
                filtro.connect(destino);
                musicaBus = { ctx: c, master, filtro };
            } else {
                master.connect(destino);
                musicaBus = { ctx: c, master, filtro: null };
            }
            return musicaBus;
        } catch {
            return null;
        }
    }

    function tocarAcordeAmbiental() {
        if (!puedeSonarMusica()) return;
        const c = asegurarContexto(true);
        if (!c || c.state !== 'running') return;
        const bus = asegurarBusMusica(c);
        if (!bus) return;

        try {
            const ahora = c.currentTime;
            const lista = ambienteJefe ? ACORDES_JEFE : ACORDES_CALMA;
            const acorde = lista[musicaPaso % lista.length];
            const durAcorde = ambienteJefe ? 3.8 : 4.6;
            const nivelBus = ambienteJefe ? 0.038 : 0.032;

            bus.master.gain.cancelScheduledValues(ahora);
            bus.master.gain.setTargetAtTime(nivelBus, ahora, 0.35);
            if (bus.filtro) {
                bus.filtro.frequency.setTargetAtTime(ambienteVivo ? 920 : 740, ahora, 0.5);
            }

            // Colchon armonico muy suave con ataque lento y caida natural
            for (let i = 0; i < acorde.length; i++) {
                const osc = c.createOscillator();
                const g = c.createGain();
                osc.type = i === 0 ? 'triangle' : 'sine';
                const freq = acorde[i] * (i === 0 ? 0.5 : 1);
                osc.frequency.setValueAtTime(freq, ahora);
                const pico = i === 0 ? 0.34 : 0.22;
                g.gain.setValueAtTime(0.0001, ahora);
                g.gain.linearRampToValueAtTime(pico, ahora + 0.95);
                g.gain.exponentialRampToValueAtTime(0.0001, ahora + durAcorde);
                osc.connect(g);
                g.connect(bus.master);
                desconectarAlTerminar(osc, g);
                osc.start(ahora);
                osc.stop(ahora + durAcorde + 0.08);
            }

            // Destello melodico pentatonico opcional (sensacion de valle tranquilo)
            const nNotas = ambienteVivo ? 2 : 1;
            for (let k = 0; k < nNotas; k++) {
                const tNota = ahora + 1.15 + k * 1.45;
                const nota = CAMPANAS_PENTA[(musicaPaso * 2 + k * 3) % CAMPANAS_PENTA.length];
                const osc = c.createOscillator();
                const g = c.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(nota, tNota);
                g.gain.setValueAtTime(0.0001, tNota);
                g.gain.linearRampToValueAtTime(0.16, tNota + 0.06);
                g.gain.exponentialRampToValueAtTime(0.0001, tNota + 1.35);
                osc.connect(g);
                g.connect(bus.master);
                desconectarAlTerminar(osc, g);
                osc.start(tNota);
                osc.stop(tNota + 1.45);
            }

            musicaPaso++;
        } catch {
            // Ignora errores puntuales de WebAudio en WebViews moviles.
        }
    }

    function programarBucleMusica() {
        if (musicaTimer || !puedeSonarMusica()) return;
        tocarAcordeAmbiental();
        musicaTimer = setInterval(tocarAcordeAmbiental, 4200);
    }

    function silenciarBusSuave() {
        if (musicaTimer) {
            clearInterval(musicaTimer);
            musicaTimer = null;
        }
        if (musicaBus && ctx) {
            try {
                const ahora = ctx.currentTime;
                musicaBus.master.gain.cancelScheduledValues(ahora);
                musicaBus.master.gain.setTargetAtTime(0.0001, ahora, 0.14);
            } catch {
                // Sin contexto activo.
            }
        }
    }

    function suspenderEnFondo() {
        silenciarBusSuave();
        if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
            try {
                const p = ctx.suspend();
                if (p && typeof p.catch === 'function') p.catch(() => {});
            } catch {
                // Ignora WebViews que no soportan suspend().
            }
        }
    }

    function iniciarMusica() {
        musicaDeseada = true;
        musicaPausada = false;
        reanudarYProgramar();
    }

    function detenerMusica() {
        musicaDeseada = false;
        silenciarBusSuave();
    }

    function pausarMusica(pausar) {
        musicaPausada = Boolean(pausar);
        if (musicaPausada) {
            if (document.hidden) suspenderEnFondo();
            else silenciarBusSuave();
        } else {
            reanudarYProgramar();
        }
    }

    function fijarAmbiente(opts = {}) {
        if (opts && typeof opts.enVivo === 'boolean') ambienteVivo = opts.enVivo;
        if (opts && typeof opts.jefe === 'boolean') ambienteJefe = opts.jefe;
    }

    function activarMusica(estado) {
        musicaActiva = Boolean(estado);
        guardarPreferencia(CLAVE_MUSICA, musicaActiva);
        if (musicaActiva) {
            reanudarYProgramar();
        } else {
            silenciarBusSuave();
        }
    }

    function desbloquear() {
        if (!activo && !musicaActiva) return null;
        if (ctx && ctx.state === 'running') {
            if (puedeSonarMusica() && !musicaTimer) {
                programarBucleMusica();
            }
            return ctx;
        }
        const conMusica = puedeSonarMusica();
        const c = asegurarContexto(!activo && musicaActiva, !conMusica);
        if (!c) return null;
        if (conMusica) reanudarYProgramar(c);
        return c;
    }

    function permitido(clave, minimoMs) {
        const ahora = performance.now();
        const prev = ultimoEfectoMs.get(clave) || 0;
        if (ahora - prev < minimoMs) return false;
        ultimoEfectoMs.set(clave, ahora);
        return true;
    }

    function tono(c, tipo, freqIni, freqFin, duracion, ganancia, retraso = 0) {
        try {
            const t0 = c.currentTime + retraso;
            const osc = c.createOscillator();
            const gain = c.createGain();
            osc.type = tipo;
            osc.frequency.setValueAtTime(Math.max(40, freqIni), t0);
            if (freqFin !== freqIni) {
                osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqFin), t0 + duracion);
            }
            gain.gain.setValueAtTime(0.0001, t0);
            gain.gain.linearRampToValueAtTime(ganancia, t0 + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duracion);
            osc.connect(gain);
            gain.connect(c.destination);
            desconectarAlTerminar(osc, gain);
            osc.start(t0);
            osc.stop(t0 + duracion + 0.02);
        } catch {
            // Ignora errores transitorios de WebAudio en navegadores moviles restringidos.
        }
    }

    function tocar(efecto, extra = 0) {
        if (!activo || document.hidden) return;
        const c = asegurarContexto(false);
        if (!c || c.state !== 'running') return;

        switch (efecto) {
            case 'cristal': {
                if (!permitido('cristal', 65)) return;
                const mult = 1 + Math.min(8, Math.max(0, Number(extra) || 0)) * 0.05;
                tono(c, 'triangle', 660 * mult, 1020 * mult, 0.11, 0.055);
                tono(c, 'sine', 990 * mult, 1320 * mult, 0.12, 0.04, 0.045);
                break;
            }
            case 'disparo':
                if (!permitido('disparo', 140)) return;
                tono(c, 'sine', 520, 270, 0.065, 0.028);
                break;
            case 'golpe':
                if (!permitido('golpe', 95)) return;
                tono(c, 'triangle', 230, 130, 0.06, 0.032);
                break;
            case 'muerteMonstruo': {
                if (!permitido('muerteMonstruo', 100)) return;
                const mult = 1 + Math.min(6, Math.max(0, Number(extra) || 0)) * 0.06;
                tono(c, 'triangle', 380 * mult, 680 * mult, 0.11, 0.045);
                break;
            }
            case 'dano':
                if (!permitido('dano', 220)) return;
                tono(c, 'sawtooth', 165, 85, 0.13, 0.055);
                break;
            case 'curar':
                if (!permitido('curar', 180)) return;
                tono(c, 'sine', 523, 659, 0.12, 0.045, 0);
                tono(c, 'sine', 784, 1046, 0.14, 0.04, 0.07);
                break;
            case 'impulso':
                tono(c, 'triangle', 260, 680, 0.16, 0.068);
                break;
            case 'esquive':
                if (!permitido('esquive', 180)) return;
                tono(c, 'triangle', 587, 1046, 0.13, 0.06, 0);
                tono(c, 'sine', 880, 1318, 0.14, 0.048, 0.055);
                break;
            case 'saludo':
                if (!permitido('saludo', 220)) return;
                tono(c, 'sine', 659, 880, 0.12, 0.052, 0);
                tono(c, 'triangle', 988, 1318, 0.16, 0.048, 0.08);
                break;
            case 'nova':
                tono(c, 'sine', 220, 540, 0.24, 0.075);
                tono(c, 'triangle', 440, 880, 0.22, 0.048, 0.04);
                break;
            case 'avisoJefe':
                if (!permitido('avisoJefe', 550)) return;
                tono(c, 'triangle', 220, 180, 0.15, 0.045, 0);
                tono(c, 'triangle', 250, 200, 0.15, 0.04, 0.14);
                break;
            case 'mision':
                tono(c, 'triangle', 587, 587, 0.1, 0.06, 0);
                tono(c, 'triangle', 784, 784, 0.12, 0.065, 0.08);
                tono(c, 'sine', 1175, 1175, 0.22, 0.065, 0.17);
                break;
            case 'nivel':
                if (!permitido('nivel', 450)) return;
                tono(c, 'triangle', 523, 523, 0.11, 0.068, 0);
                tono(c, 'triangle', 659, 659, 0.11, 0.068, 0.085);
                tono(c, 'triangle', 784, 784, 0.13, 0.072, 0.17);
                tono(c, 'triangle', 1046, 1046, 0.28, 0.08, 0.26);
                tono(c, 'sine', 1318, 1318, 0.3, 0.05, 0.32);
                break;
            case 'jefe':
                tono(c, 'sawtooth', 140, 110, 0.28, 0.058, 0);
                tono(c, 'sawtooth', 165, 125, 0.36, 0.058, 0.22);
                break;
            case 'jefeVencido':
                tono(c, 'triangle', 440, 440, 0.14, 0.07, 0);
                tono(c, 'triangle', 554, 554, 0.14, 0.07, 0.1);
                tono(c, 'triangle', 659, 659, 0.18, 0.08, 0.2);
                tono(c, 'triangle', 880, 880, 0.34, 0.08, 0.32);
                break;
            case 'emote':
                tono(c, 'sine', 580, 790, 0.09, 0.045);
                break;
            case 'compra':
                tono(c, 'triangle', 740, 1110, 0.12, 0.055);
                break;
            case 'destello':
                if (!permitido('destello', 800)) return;
                tono(c, 'sine', 659, 659, 0.11, 0.05, 0);
                tono(c, 'triangle', 880, 880, 0.12, 0.055, 0.08);
                tono(c, 'sine', 1318, 1318, 0.22, 0.055, 0.16);
                break;
            case 'ko':
                if (!permitido('ko', 400)) return;
                tono(c, 'triangle', 240, 115, 0.24, 0.06, 0);
                tono(c, 'sine', 160, 82, 0.26, 0.045, 0.12);
                break;
            default:
                break;
        }
    }

    function activar(estado) {
        activo = Boolean(estado);
        guardarPreferencia(CLAVE_SONIDO, activo);
        if (activo) asegurarContexto(false);
    }

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                suspenderEnFondo();
            } else {
                reanudarYProgramar();
            }
        });
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('pagehide', suspenderEnFondo);
        window.addEventListener('pageshow', () => {
            if (!document.hidden) reanudarYProgramar();
        });
    }

    window.ValleAudio = {
        activar,
        estaActivo: () => activo,
        activarMusica,
        estaMusicaActiva: () => musicaActiva,
        iniciarMusica,
        detenerMusica,
        pausarMusica,
        fijarAmbiente,
        desbloquear,
        tocar,
    };
})();
