'use strict';

// Pruebas de las reglas de Valle Chispa (sin red): `node --test pruebas/juego.test.js`

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const {
    MAPA_RADIO,
    AOI_RADIO,
    JUGADOR_RADIO,
    HP_BASE,
    VELOCIDAD_BASE,
    ATAQUE_DANIO_BASE,
    ATAQUE_RANGO,
    COMBO_VENTANA_MS,
    AFK_INACTIVO_MS,
    AFK_DESCONEXION_MS,
    PAUSA_DESCONEXION_MS,
    COOLDOWN_SEMBRADO_MS,
    MAX_CRISTALES_MUNDO,
    COSTO_CAMBIO_ESTILO,
    CURACION_ALIADO_XP,
    CURACION_ALIADO_CHISPAS,
    RESCATE_XP,
    RESCATE_CHISPAS,
    RESCATE_HP_FRAC,
    COOLDOWN_RESCATE_MS,
    COOLDOWN_RESCATADO_MS,
    ESQUIVE_XP,
    ESQUIVE_CHISPAS,
    ESQUIVE_REDUCCION_CD_MS,
    COOLDOWN_SALUDO_EQUIPO_MS,
    SALUDO_EQUIPO_XP,
    SALUDO_EQUIPO_CHISPAS,
    SALUDO_EQUIPO_CURA,
    CRISTAL_VITAL_CURA,
    CRISTAL_VITAL_CURA_ALIADO,
    DESTELLO_COOP_XP,
    DESTELLO_COOP_CHISPAS,
    META_EQUIPO_COOLDOWN_PREMIO_MS,
    META_EQUIPO_XP,
    META_EQUIPO_CHISPAS,
    META_EQUIPO_CURA,
    METAS_EQUIPO,
    MEJORAS,
    ASPECTOS,
    RACHA_RECOMPENSAS,
    COFRE_DIARIO,
    JEFE_CONFIG,
    DESTELLO_DURACION_MS,
    DESTELLO_PULSO_MS,
    DESTELLO_LLEGADA_XP,
    DESTELLO_LLEGADA_CHISPAS,
    xpParaSiguienteNivel,
    siguienteRachaCuenta,
    formatearAvisoRacha,
    catalogoPublico,
    zonaEnPosicion,
    eventoSemanalParaSemana,
} = require('../servidor-juego/constantes');
const { validarApodo, sanearApodoAlmacenado, apodoAleatorio } = require('../servidor-juego/filtro');
const {
    claveDiaBolivia,
    diaAnterior,
    claveSemanaBolivia,
    leerEstadoStudio,
    VIGENCIA_STUDIO_S,
} = require('../servidor-juego/bolivia');
const {
    extraerIpCliente,
    validarOrigen,
    generarCodigoRecuperacion,
    normalizarCodigoRecuperacion,
    parsearJsonSeguro,
    LimitadorCubeta,
    ControladorIp,
} = require('../servidor-juego/seguridad');
const { AlmacenJuego, misionesDelDia } = require('../servidor-juego/almacen');
const { MundoJuego } = require('../servidor-juego/mundo');
const { crearServidorJuego } = require('../servidor-juego/index');

function carpetaTemporal() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iudex-juego-test-'));
}

function leerArchivo(...partes) {
    return fs.readFileSync(path.join(__dirname, '..', ...partes), 'utf8');
}

function leerCss(nombre) {
    return leerArchivo('css', nombre);
}

function extraerBloque(css, selector) {
    const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = css.match(new RegExp(`(?:^|\\n)${esc}\\s*\\{([^}]*)\\}`));
    assert.ok(m, `debe existir el bloque CSS ${selector}`);
    return m[1];
}

function extraerBloqueMedia(css, encabezadoRegex) {
    const m = encabezadoRegex.exec(css);
    assert.ok(m, `debe existir el bloque ${encabezadoRegex}`);
    let i = m.index + m[0].length;
    let profundidad = 1;
    while (i < css.length && profundidad > 0) {
        if (css[i] === '{') profundidad++;
        else if (css[i] === '}') profundidad--;
        i++;
    }
    assert.equal(profundidad, 0, `bloque ${encabezadoRegex} debe cerrar sus llaves`);
    return css.slice(m.index + m[0].length, i - 1);
}

function parseHex(hex) {
    const h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function luminancia(rgb) {
    const lin = rgb.map((c) => {
        const v = c / 255;
        return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrasteRgb(a, b) {
    const la = luminancia(a);
    const lb = luminancia(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function contrasteHex(fgHex, bgHex) {
    return contrasteRgb(parseHex(fgHex), parseHex(bgHex));
}

function mezclar(fg, peso, bg) {
    return fg.map((c, i) => c * peso + bg[i] * (1 - peso));
}

function mkClassList() {
    const set = new Set();
    return {
        add: (...c) => c.forEach((x) => set.add(x)),
        remove: (...c) => c.forEach((x) => set.delete(x)),
        toggle: (c, f) => {
            const on = f === undefined ? !set.has(c) : Boolean(f);
            if (on) set.add(c); else set.delete(c);
            return on;
        },
        contains: (c) => set.has(c),
    };
}

function mkEl(tagOExtra = 'div', extra = {}) {
    const tag = typeof tagOExtra === 'string' ? tagOExtra : 'div';
    const opts = typeof tagOExtra === 'string' ? extra : (tagOExtra || {});
    const listeners = {};
    const attrs = {};
    const props = {};
    const el = {
        tag,
        hidden: false,
        textContent: '',
        value: '',
        className: '',
        disabled: false,
        isConnected: true,
        offsetWidth: 40,
        replaceCount: 0,
        focusCount: 0,
        lastFocusOpts: null,
        children: [],
        parentNode: null,
        get firstElementChild() { return this.children[0] || null; },
        dataset: {},
        attrs,
        listeners,
        classList: mkClassList(),
        style: {
            props,
            setProperty(k, v) { props[k] = v; },
            removeProperty(k) { delete props[k]; },
        },
        setAttribute(k, v) { attrs[k] = String(v); },
        getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
        removeAttribute(k) { delete attrs[k]; },
        addEventListener(t, fn) { (listeners[t] ||= []).push(fn); },
        emit(t, ev = {}) { for (const fn of listeners[t] || []) fn(ev); },
        click(ev) { this.emit('click', ev || { detail: 1, preventDefault() {} }); },
        append(...nodos) {
            for (const n of nodos) {
                if (n && typeof n === 'object') n.parentNode = el;
                this.children.push(n);
            }
        },
        replaceChildren(...nodos) {
            this.replaceCount++;
            this.children = [];
            this.append(...nodos);
        },
        querySelector(sel) {
            if (typeof sel === 'string' && sel.startsWith('.')) {
                const cls = sel.slice(1);
                return this.children.find((c) => c && typeof c.className === 'string' && c.className.split(/\s+/).includes(cls)) || null;
            }
            return null;
        },
        querySelectorAll() { return []; },
        focus(fOpts) { this.focusCount++; this.lastFocusOpts = fOpts || null; },
        blur() {},
        remove() {
            if (this.parentNode && Array.isArray(this.parentNode.children)) {
                const idx = this.parentNode.children.indexOf(this);
                if (idx >= 0) this.parentNode.children.splice(idx, 1);
            }
            this.parentNode = null;
        },
        scrollIntoView() {},
        ...opts,
    };
    return el;
}

function textoArbol(n) {
    if (!n) return '';
    return [n.textContent || '', ...(n.children || []).map(textoArbol)].join(' ').trim();
}

function crearFakeWsClass(registro, estadoInicial = 1) {
    class FakeWs {
        constructor(url) {
            this.url = url;
            this.readyState = estadoInicial;
            this.sent = [];
            this.listeners = {};
            this.closed = false;
            this.closeCode = null;
            registro.push(this);
        }
        addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
        send(s) { this.sent.push(JSON.parse(s)); }
        close(code) { this.closed = true; this.closeCode = code; this.readyState = FakeWs.CLOSED; }
        emit(t, ev = {}) { for (const fn of this.listeners[t] || []) fn(ev); }
    }
    FakeWs.CONNECTING = 0;
    FakeWs.OPEN = 1;
    FakeWs.CLOSING = 2;
    FakeWs.CLOSED = 3;
    return FakeWs;
}

describe('Filtro de apodos seguro para menores', () => {
    it('acepta apodos amigables en espanol y no bloquea falsos positivos', () => {
        const validos = [
            'Chispa12', 'Ñandú Andino', 'Computadora', 'Iudex_Fan', 'Sol-Bolivia',
            'Alex', 'Max99', 'Pixel_Pro', 'Fenix_BO', 'Ximena',
            'Walter', 'Watafak', 'Shadow_BO',
            'Esperanza', 'Emperador', 'SuperAmigo', 'Computo', 'Penélope',
            'Maricarmen', 'Pijama', 'Deportiva', 'Astrólogo', 'Escogido',
            'Recogido', 'Instante', 'Numero1', 'Feliz Año', 'Rojo_Tornado',
            'Por_Nada', 'HD_Pro', 'VR_Gamer', 'Zora', 'Pepito', 'Sexto',
            'Cumpleaños', 'Verano',
        ];
        for (const valido of validos) {
            const r = validarApodo(valido);
            assert.equal(r.ok, true, `deberia aceptar ${valido}: ${r.error || ''}`);
        }
        const gen = apodoAleatorio(() => 0.25);
        assert.equal(validarApodo(gen).ok, true);
    });

    it('bloquea groserias, variantes con numeros/simbolos, enlaces y telefonos', () => {
        const prohibidos = [
            'ab', // muy corto
            '123456', // sin letras
            'p_u_t_0',
            'p.u.t.0',
            'm13rd4',
            'puuutaaa',
            'v3rg4_xd',
            'cu1o',
            'cu1o99',
            'c_u_l_o',
            'soy c_u_l_o',
            'h_d_p',
            'hdp123',
            'v_r_g',
            'p_o_r_n',
            'xxx',
            'x_x_x',
            'www',
            'w_w_w',
            'p3rr4',
            'peeerrraaa',
            'z0rr4',
            'coño',
            'c0ñ0',
            'el ano',
            'mi insta',
            'insta_nico',
            'PenelopePuta',
            'computaputo',
            'wh4ts4pp',
            'visita.com',
            '@reqiudex',
            '78194737',
            'hola 781-9473',
            'n_u_d_e_s',
            'f_u_c_k',
        ];
        for (const malo of prohibidos) {
            const r = validarApodo(malo);
            assert.equal(r.ok, false, `deberia rechazar "${malo}"`);
        }
    });
});

describe('Hora de Bolivia y vigencia de Studio', () => {
    it('calcula dia y semana segun UTC-4 (America/La_Paz)', () => {
        // 2026-12-28T02:00:00Z es domingo 27 de diciembre 22:00 en Bolivia
        const domingoNocheBo = Date.parse('2026-12-28T02:00:00Z');
        const lunesMadrugadaBo = Date.parse('2026-12-28T04:05:00Z');
        assert.equal(claveDiaBolivia(domingoNocheBo), '2026-12-27');
        assert.equal(claveDiaBolivia(lunesMadrugadaBo), '2026-12-28');
        assert.notEqual(claveSemanaBolivia(domingoNocheBo), claveSemanaBolivia(lunesMadrugadaBo));
    });

    it('respeta la vigencia de 180s de studio.json igual que api/comun.php', () => {
        const dir = carpetaTemporal();
        try {
            const archivo = path.join(dir, 'studio.json');
            fs.writeFileSync(archivo, JSON.stringify({ recibido: 1000, en_vivo: true }));

            const vigente = leerEstadoStudio(archivo, (1000 + VIGENCIA_STUDIO_S - 1) * 1000);
            assert.deepEqual(vigente, { conectado: true, enVivo: true });

            const vencido = leerEstadoStudio(archivo, (1000 + VIGENCIA_STUDIO_S) * 1000);
            assert.deepEqual(vencido, { conectado: false, enVivo: false });

            fs.writeFileSync(archivo, JSON.stringify({ recibido: 1000, en_vivo: false }));
            const apagado = leerEstadoStudio(archivo, 1010 * 1000);
            assert.deepEqual(apagado, { conectado: true, enVivo: false });

            assert.deepEqual(leerEstadoStudio(path.join(dir, 'no-existe.json')), { conectado: false, enVivo: false });
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('Seguridad de red, proxy, Origin y limitadores', () => {
    it('no se fia de X-Forwarded-For falsificado por el cliente', () => {
        const directa = extraerIpCliente({
            socket: { remoteAddress: '198.51.100.7' },
            headers: { 'x-forwarded-for': '1.1.1.1', 'x-iudex-peer': '2.2.2.2' },
        });
        assert.equal(directa, '198.51.100.7');

        const conApachePeer = extraerIpCliente({
            socket: { remoteAddress: '::ffff:127.0.0.1' },
            headers: { 'x-forwarded-for': '9.9.9.9, 203.0.113.5', 'x-iudex-peer': '203.0.113.5' },
        }, { proxiesConfiables: 1 });
        assert.equal(conApachePeer, '203.0.113.5');

        const soloXff = extraerIpCliente({
            socket: { remoteAddress: '127.0.0.1' },
            headers: { 'x-forwarded-for': '9.9.9.9, 203.0.113.9' },
        }, { proxiesConfiables: 1 });
        assert.equal(soloXff, '203.0.113.9');

        const dosProxies = extraerIpCliente({
            socket: { remoteAddress: '127.0.0.1' },
            headers: { 'x-forwarded-for': '9.9.9.9, 203.0.113.42, 172.18.0.1' },
        }, { proxiesConfiables: 2 });
        assert.equal(dosProxies, '203.0.113.42');
    });

    it('valida el Origin del WebSocket incluyendo puertos por defecto', () => {
        assert.equal(validarOrigen({ headers: { origin: 'https://iudexweb.cerice360.com', host: 'iudexweb.cerice360.com' } }), true);
        assert.equal(validarOrigen({ headers: { origin: 'https://iudexweb.cerice360.com', host: 'iudexweb.cerice360.com:443' } }), true);
        assert.equal(validarOrigen({ headers: { origin: 'http://localhost:8080', host: 'localhost:8080' } }), true);
        assert.equal(validarOrigen({ headers: { origin: 'https://otro.sitio', host: 'iudexweb.cerice360.com' } }), false);
        assert.equal(validarOrigen({ headers: { host: 'iudexweb.cerice360.com' } }), false);
        assert.equal(validarOrigen({ headers: { origin: 'javascript:alert(1)', host: 'iudexweb.cerice360.com' } }), false);
        assert.equal(
            validarOrigen({ headers: { origin: 'https://iudexweb.cerice360.com', host: 'interno' } }, ['https://iudexweb.cerice360.com']),
            true
        );
    });

    it('normaliza codigos de recuperacion, limita creaciones y limpia memoria', () => {
        const codigo = generarCodigoRecuperacion();
        assert.match(codigo, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
        assert.equal(normalizarCodigoRecuperacion(codigo.toLowerCase().replace(/-/g, ' ')), codigo);
        assert.equal(normalizarCodigoRecuperacion('corto'), null);

        const cubeta = new LimitadorCubeta(2, 1);
        assert.equal(cubeta.consumir(1, 1000), true);
        assert.equal(cubeta.consumir(1, 1000), true);
        assert.equal(cubeta.consumir(1, 1000), false);
        assert.equal(cubeta.consumir(1, 2100), true);

        const ctrl = new ControladorIp(2, 2, 60000, 2, 60000);
        assert.equal(ctrl.intentarConectar('1.2.3.4'), true);
        assert.equal(ctrl.intentarConectar('1.2.3.4'), true);
        assert.equal(ctrl.intentarConectar('1.2.3.4'), false);
        ctrl.desconectar('1.2.3.4');
        assert.equal(ctrl.intentarConectar('1.2.3.4'), true);

        assert.equal(ctrl.permitirRecuperacion('1.2.3.4', 1000), true);
        assert.equal(ctrl.permitirRecuperacion('1.2.3.4', 2000), true);
        assert.equal(ctrl.permitirRecuperacion('1.2.3.4', 3000), false);

        assert.equal(ctrl.permitirCreacionCuenta('1.2.3.4', 1000), true);
        assert.equal(ctrl.permitirCreacionCuenta('1.2.3.4', 2000), true);
        assert.equal(ctrl.permitirCreacionCuenta('1.2.3.4', 3000), false);

        // Limpieza de entradas caducadas evita fugas de memoria
        ctrl.limpiar(70000);
        assert.equal(ctrl.recuperaciones.size, 0);
        assert.equal(ctrl.creaciones.size, 0);
    });
});

describe('Persistencia atomica, recuperacion, racha de 7 dias y rankings', () => {
    it('guarda solo hashes (nunca secretos en claro) y permite recuperar en otro equipo', () => {
        const dir = carpetaTemporal();
        try {
            const dia1 = Date.parse('2026-12-20T15:00:00Z'); // 11:00 Bolivia
            const dia2 = Date.parse('2026-12-21T15:00:00Z'); // dia siguiente Bolivia
            const dia4 = Date.parse('2026-12-23T15:00:00Z'); // salto un dia

            const a1 = new AlmacenJuego({ carpeta: dir });
            a1.cargar();
            const { cuenta, token, codigoRecuperacion } = a1.crearCuenta('ChispaBO', dia1);
            cuenta.chispas = 150;
            cuenta.xpTotal = 500;
            cuenta.semanal.xp = 300;
            a1.guardarAhora(dia1);

            const crudo = fs.readFileSync(path.join(dir, 'juego.json'), 'utf8');
            assert.equal(crudo.includes(token), false, 'el token en claro no debe guardarse');
            assert.equal(crudo.includes(codigoRecuperacion), false, 'el codigo en claro no debe guardarse');

            const a2 = new AlmacenJuego({ carpeta: dir });
            a2.cargar();
            const ses = a2.autenticarToken(token, dia2);
            assert.ok(ses);
            assert.equal(ses.cuenta.apodo, 'ChispaBO');
            assert.equal(ses.cuenta.racha.actual, 2, 'racha sube en dias consecutivos de Bolivia');
            assert.ok(ses.bonoRacha > 0);

            const rec = a2.recuperarPorCodigo(codigoRecuperacion, dia4);
            assert.ok(rec);
            assert.notEqual(rec.token, token);
            assert.equal(a2.autenticarToken(token, dia4), null, 'token antiguo queda invalidado');
            assert.ok(a2.autenticarToken(rec.token, dia4), 'nuevo token funciona');
            assert.equal(rec.cuenta.racha.actual, 1, 'racha se reinicia si falta un dia');
            assert.equal(rec.cuenta.racha.mejor, 2, 'mejor racha se conserva');

            const rank = a2.obtenerRankings(dia1, cuenta.id);
            assert.equal(rank.historico[0].apodo, 'ChispaBO');
            assert.equal(rank.miPosHistorica, 1);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('otorga aspectos exclusivos al alcanzar 3 y 7 dias de racha', () => {
        const dir = carpetaTemporal();
        try {
            const base = Date.parse('2026-12-10T16:00:00Z');
            const diaMs = 86400 * 1000;
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta, token } = almacen.crearCuenta('Constante', base);

            let res3 = null;
            let res7 = null;
            for (let d = 1; d <= 6; d++) {
                const r = almacen.autenticarToken(token, base + d * diaMs);
                if (d === 2) res3 = r;
                if (d === 6) res7 = r;
            }
            assert.equal(cuenta.racha.actual, 7);
            assert.equal(res3.aspectoRacha, 'Pañuelo Chispa');
            assert.equal(cuenta.desbloqueados.sombrero.includes('bandana'), true);
            assert.equal(res7.aspectoRacha, 'Aura Solar');
            assert.equal(cuenta.desbloqueados.aura.includes('solar'), true);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('Reglas autoritativas del mundo multijugador', () => {
    it('limita velocidad y bordes del mapa ante entradas manipuladas', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Veloz', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            const j = mundo.unirJugador(cuenta, ahora);
            j.x = 0;
            j.y = 0;

            mundo.establecerEntrada(cuenta.id, 99999, 0);
            mundo.tick(50, ahora + 50);
            const esperado = VELOCIDAD_BASE * 0.05;
            assert.ok(Math.abs(j.x - esperado) < 0.01, `esperaba ~${esperado}, obtuvo ${j.x}`);

            j.x = MAPA_RADIO - JUGADOR_RADIO;
            j.y = 0;
            mundo.establecerEntrada(cuenta.id, 1, 0);
            mundo.tick(100, ahora + 150);
            assert.ok(Math.hypot(j.x, j.y) <= MAPA_RADIO - JUGADOR_RADIO + 0.01);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('es cooperativo (no hay dano entre jugadores) y Onda Chispa cura aliados', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const c1 = almacen.crearCuenta('Uno', ahora).cuenta;
            const c2 = almacen.crearCuenta('Dos', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            const j1 = mundo.unirJugador(c1, ahora);
            const j2 = mundo.unirJugador(c2, ahora);
            j1.x = 0; j1.y = 0;
            j2.x = 50; j2.y = 0;
            j2.hp = 50;

            const res = mundo.usarHabilidad(c1.id, 'nova', ahora + 100);
            assert.equal(res.ok, true);
            assert.ok(j2.hp > 50, 'el aliado debe curarse');
            assert.equal(c1.stats.curaciones, 1);

            const repetida = mundo.usarHabilidad(c1.id, 'nova', ahora + 500);
            assert.equal(repetida.ok, false);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('aplica tope de mejoras y bloquea aspectos exclusivos fuera del directo', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Builder', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            mundo.unirJugador(cuenta, ahora);

            cuenta.chispas = 10000;
            for (let i = 0; i < MEJORAS.fuerza.maxNivel; i++) {
                assert.equal(mundo.comprarMejora(cuenta.id, 'fuerza', ahora).ok, true);
            }
            assert.equal(mundo.comprarMejora(cuenta.id, 'fuerza', ahora).ok, false, 'respeta el tope de mejora');

            assert.equal(mundo.seleccionarAspecto(cuenta.id, 'color', 'oro_vivo').ok, false);
            assert.equal(mundo.seleccionarAspecto(cuenta.id, 'sombrero', 'corona_directo').ok, false);
            assert.equal(mundo.seleccionarAspecto(cuenta.id, 'aura', 'solar').ok, false);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('en directo da XP doble, Jefe Dorado y desbloquea los aspectos de directo', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T22:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const cNormal = almacen.crearCuenta('FueraVivo', ahora).cuenta;
            const cVivo = almacen.crearCuenta('EnVivo', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            mundo.establecerEnVivo(false);
            const jN = mundo.unirJugador(cNormal, ahora);
            mundo.cristales.clear();
            mundo.monstruos.clear();
            jN.x = 0; jN.y = 0;
            mundo.cristales.set(998, { id: 998, tipo: 0, x: 2, y: 0, xp: 10, chispas: 2, expiraMs: ahora + 90000 });
            mundo.tick(50, ahora + 50);
            assert.equal(cNormal.logros.includes('primer_cristal'), true);
            const xpAntesNormal = cNormal.xpTotal;
            mundo.cristales.set(999, { id: 999, tipo: 0, x: 5, y: 0, xp: 10, chispas: 2, expiraMs: ahora + 90000 });
            mundo.tick(50, ahora + 100);
            assert.equal(cNormal.xpTotal - xpAntesNormal, 10);
            assert.equal(cNormal.desbloqueados.color.includes('oro_vivo'), false);

            mundo.establecerEnVivo(true);
            const jV = mundo.unirJugador(cVivo, ahora + 100);
            jV.x = 200; jV.y = 0;
            mundo.cristales.clear();
            mundo.cristales.set(1000, { id: 1000, tipo: 0, x: 202, y: 0, xp: 10, chispas: 2, expiraMs: ahora + 90000 });
            mundo.tick(50, ahora + 150);
            assert.equal(cVivo.logros.includes('primer_cristal'), true);
            const xpAntesVivo = cVivo.xpTotal;
            mundo.cristales.set(1001, { id: 1001, tipo: 0, x: 205, y: 0, xp: 10, chispas: 2, expiraMs: ahora + 90000 });
            mundo.tick(50, ahora + 200);
            assert.equal(cVivo.xpTotal - xpAntesVivo, 20, 'XP doble en directo');
            assert.equal(cVivo.desbloqueados.color.includes('oro_vivo'), true, 'desbloquea color de directo');

            const jefe = mundo.generarJefe(ahora + 250);
            assert.equal(jefe.dorado, true, 'en directo aparece el Coloso Dorado');

            jV.x = 40; jV.y = 0;
            jefe.hp = 10;
            mundo.usarHabilidad(cVivo.id, 'nova', ahora + 300);
            assert.equal(mundo.jefe, null, 'jefe derrotado');
            assert.equal(cVivo.stats.jefesDorados, 1);
            assert.equal(cVivo.desbloqueados.sombrero.includes('corona_directo'), true);
            assert.equal(cVivo.desbloqueados.aura.includes('halo_dorado'), true);
            assert.equal(cVivo.logros.includes('heroe_directo'), true);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('garantiza accion inmediata al entrar y comportamientos distintos de monstruos', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Explorador', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.4 });
            const j = mundo.unirJugador(cuenta, ahora);

            // Al entrar hay cristales y monstruos cercanos listos para los primeros 30 segundos
            const cristCerca = [...mundo.cristales.values()].filter((c) => Math.hypot(c.x - j.x, c.y - j.y) <= 240);
            const monsCerca = [...mundo.monstruos.values()].filter((m) => Math.hypot(m.x - j.x, m.y - j.y) <= 350);
            assert.ok(cristCerca.length >= 4, 'debe haber cristales cercanos al entrar');
            assert.ok(monsCerca.length >= 2, 'debe haber monstruos cercanos al entrar');

            // Comportamientos especificos: Prisma huye, Espino telegrafia embestida, Centinela telegrafia golpe en area
            mundo.monstruos.clear();
            mundo.limpiarEventos();
            j.x = 0; j.y = 0;
            j.inmuneHasta = 0;

            const prisma = mundo._crearMonstruo('prisma', 100, 0, ahora);
            mundo.tick(50, ahora + 50);
            assert.ok(prisma.x > 100, 'el Prisma Travieso debe huir del jugador');

            mundo.monstruos.clear();
            mundo.limpiarEventos();
            const espino = mundo._crearMonstruo('espino', 150, 0, ahora);
            espino.cdEspecialHasta = 0;
            mundo.tick(50, ahora + 100);
            assert.ok(espino.cargandoHasta > ahora + 100, 'Espino debe cargar embestida');
            assert.equal(mundo.eventos.some((e) => e.tipo === 'tl'), true, 'Espino emite telegrafo de linea');

            mundo.monstruos.clear();
            mundo.limpiarEventos();
            const centinela = mundo._crearMonstruo('centinela', 100, 0, ahora);
            centinela.cdEspecialHasta = 0;
            mundo.tick(50, ahora + 150);
            assert.ok(centinela.cargandoHasta > ahora + 150, 'Centinela debe cargar golpe en area');
            assert.equal(mundo.eventos.some((e) => e.tipo === 't'), true, 'Centinela emite telegrafo circular');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('el jefe alterna 3 ataques avisados, entra en fase 2 y la pausa no evita dano instantaneo', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Esquiva', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            const j = mundo.unirJugador(cuenta, ahora);
            mundo.monstruos.clear();
            j.x = 120; j.y = 0;
            j.inmuneHasta = 0;

            // Pausa recien activada no protege al instante (evita trampa de esquive por pausa)
            mundo.establecerPausa(cuenta.id, true, ahora + 100);
            mundo._danarJugador(j, 15, ahora + 200);
            assert.equal(j.hp, 85, 'no debe ser inmune antes de 1500ms de pausa');
            mundo._danarJugador(j, 15, ahora + 1800);
            assert.equal(j.hp, 85, 'si debe protegerse tras estar pausado > 1500ms');
            mundo.establecerPausa(cuenta.id, false, ahora + 1900);

            const jefe = mundo.generarJefe(ahora + 2000);
            // Ataque 1: onda radial
            jefe.sigOndaMs = ahora + 2000;
            mundo.limpiarEventos();
            mundo.tick(50, ahora + 2050);
            assert.equal(jefe.ataqueActual, 'onda');
            assert.equal(mundo.eventos.some((e) => e.tipo === 't'), true);

            // Detonar onda y preparar ataque 2: meteoros
            mundo.tick(50, ahora + 2050 + JEFE_CONFIG.avisoOndaMs + 10);
            jefe.sigOndaMs = ahora + 4000;
            mundo.limpiarEventos();
            mundo.tick(50, ahora + 4050);
            assert.equal(jefe.ataqueActual, 'meteoros');
            assert.equal(mundo.eventos.filter((e) => e.tipo === 't').length, 3);

            // Detonar meteoros y preparar ataque 3: embestida + Fase 2
            mundo.tick(50, ahora + 4050 + JEFE_CONFIG.avisoMeteoroMs + 10);
            jefe.hp = Math.floor(jefe.maxHp * 0.4);
            jefe.sigOndaMs = ahora + 6000;
            mundo.limpiarEventos();
            mundo.tick(50, ahora + 6050);
            assert.equal(jefe.fase, 2, 'el jefe entra en fase 2 al bajar del 50% de vida');
            assert.equal(jefe.ataqueActual, 'embestida');
            assert.equal(mundo.eventos.some((e) => e.tipo === 'tl'), true);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('abre el Cofre Diario automaticamente al completar las 3 misiones del dia', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Diario', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            const j = mundo.unirJugador(cuenta, ahora);
            const chispasIni = cuenta.chispas;
            const misiones = misionesDelDia(claveDiaBolivia(ahora));

            for (const m of misiones) {
                mundo._progresoDiario(cuenta, j, m.campo, m.meta, ahora, true);
            }
            assert.equal(cuenta.diario.cofreReclamado, true);
            const sumaMisiones = misiones.reduce((acc, m) => acc + m.chispas, 0);
            assert.ok(cuenta.chispas >= chispasIni + sumaMisiones + COFRE_DIARIO.chispas);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('soporta 0 jugadores (limpia jefe abandonado) y 50+ jugadores con AOI y topes de paquete', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            // Caso 0 jugadores: no falla y despawnea un jefe abandonado tras 60s
            const cSolo = almacen.crearCuenta('Solo', ahora).cuenta;
            mundo.unirJugador(cSolo, ahora);
            mundo.generarJefe(ahora + 100);
            mundo.quitarJugador(cSolo.id, ahora + 200);
            mundo.tick(50, ahora + 61000);
            assert.equal(mundo.jefe, null, 'jefe sin jugadores se retira para no bloquear al siguiente');

            // Caso 50 jugadores juntos + 1 lejano (AOI y limite de jugadores por paquete)
            const cuentas = [];
            for (let i = 0; i < 50; i++) {
                const c = almacen.crearCuenta(`Jug${i}`, ahora + 62000).cuenta;
                const j = mundo.unirJugador(c, ahora + 62000);
                j.x = (i % 10) * 15;
                j.y = Math.floor(i / 10) * 15;
                cuentas.push(c);
            }
            const cLejos = almacen.crearCuenta('Lejos', ahora + 62000).cuenta;
            const jLejos = mundo.unirJugador(cLejos, ahora + 62000);
            jLejos.x = AOI_RADIO + 250;
            jLejos.y = 0;

            mundo.tick(50, ahora + 62050);
            const paq = mundo.generarPaquetePara(cuentas[0].id, ahora + 62050).paquete;
            assert.equal(paq.on, 51);
            assert.ok(paq.ps.length <= 36, `paquete debe acotar jugadores visibles (obtuvo ${paq.ps.length})`);
            assert.equal(paq.ps.some((p) => p[0] === cLejos.id), false, 'no incluye jugadores fuera del AOI');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('Arte Canvas 2D: proteccion contra radios negativos/NaN y sincronia de catalogo', () => {
    it('nunca llama ctx.arc ni ctx.ellipse con radio negativo o NaN y coincide con ASPECTOS', () => {
        const codigo = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'arte.js'), 'utf8');
        const sandbox = { window: {}, Math, Number };
        vm.runInNewContext(codigo, sandbox);
        const Arte = sandbox.window.ValleArte;
        assert.ok(Arte);

        // Catalogo de aspectos sincronizado entre servidor y cliente
        assert.deepEqual(Array.from(Arte.COLORES, (c) => c.id), ASPECTOS.color.map((c) => c.id));
        assert.deepEqual(Array.from(Arte.SOMBREROS), ASPECTOS.sombrero.map((s) => s.id));
        assert.deepEqual(Array.from(Arte.AURAS), ASPECTOS.aura.map((a) => a.id));
        assert.deepEqual(Array.from(Arte.MASCOTAS), ASPECTOS.mascota.map((m) => m.id));

        // Contexto estricto igual que Chromium (lanza si r < 0 o NaN)
        const noop = () => {};
        const ctx = {
            save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
            beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
            quadraticCurveTo: noop, fill: noop, stroke: noop, clip: noop,
            fillRect: noop, strokeRect: noop, setLineDash: noop, clearRect: noop,
            fillText: noop,
            measureText: (s) => ({ width: String(s).length * 7 }),
            arc(x, y, r) {
                if (!Number.isFinite(r) || r < 0) {
                    throw new RangeError(`Failed to execute 'arc': radius (${r}) is negative or invalid`);
                }
            },
            ellipse(x, y, rx, ry) {
                if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx < 0 || ry < 0) {
                    throw new RangeError(`Failed to execute 'ellipse': invalid radius (${rx}, ${ry})`);
                }
            },
        };

        // arcSeguro / ellipseSeguro / rectRedondeado absorben valores negativos o NaN sin lanzar
        assert.equal(Arte.arcSeguro(ctx, 0, 0, -1.44958), false);
        assert.equal(Arte.arcSeguro(ctx, 0, 0, NaN), false);
        assert.equal(Arte.arcSeguro(ctx, 0, 0, 0), false);
        assert.equal(Arte.arcSeguro(ctx, 0, 0, 12), true);
        assert.equal(Arte.ellipseSeguro(ctx, 0, 0, -5, 10), false);
        assert.doesNotThrow(() => Arte.rectRedondeado(ctx, 0, 0, -10, -5, -4));

        // Render completo de todas las entidades en pantalla movil de 330x460
        assert.doesNotThrow(() => {
            Arte.dibujarFondoMundo(ctx, 0, 0, 330, 460, 1150, 1.5, true, 0.78);
            Arte.dibujarCristal(ctx, 50, 50, 2, 1.5);
            for (let i = 0; i < Arte.SOMBREROS.length; i++) {
                Arte.dibujarChispin(ctx, 0, 0, {
                    id: i, apodo: 'Iudex_Fan', nivel: 5,
                    colorIdx: i % Arte.COLORES.length,
                    sombreroIdx: i,
                    auraIdx: i % Arte.AURAS.length,
                    mascotaIdx: i % Arte.MASCOTAS.length,
                    hp: 70, mhp: 100, flags: 2, esYo: true, emoteTexto: '¡Hola!',
                }, 2.0);
            }
            for (let m = 0; m <= 4; m++) {
                Arte.dibujarMonstruo(ctx, m * 30, 20, m, 30, 60, 3, 2.0);
            }
            Arte.dibujarJefe(ctx, 500, -400, true, 400, 1000, 7, 2.0);
            Arte.dibujarDestelloZona(ctx, -500, -470, '#2dd4c5', 14, 2.0);
            Arte.dibujarIndicadorJefe(ctx, 330, 460, 0, 0, 500, -400, true, 0.78, 100, 2.0);
            Arte.dibujarIndicadorDestello(ctx, 330, 460, 0, 0, -500, -470, '#2dd4c5', 0.78, 100, 2.0);
            Arte.dibujarMinimapa(ctx, 330, 460, 1150, { x: 0, y: 0 }, new Map(), new Map(), { x: 500, y: -400, dorado: true }, true, 100, 2.0, { x: -500, y: -470 });
            Arte.dibujarJoystick(ctx, { activo: true, origenX: 80, origenY: 320, puntaX: 110, puntaY: 310, radio: 52 });
        });
    });
});

describe('Auditoria adversarial: suplantacion, XSS, JSON malicioso, fuerza bruta y guardado', () => {
    it('bloquea suplantacion de Iudex y moderadores, e inyeccion HTML en apodos', () => {
        const suplantadores = [
            'Iudex',
            'Reqiudex',
            'Iudex_BO',
            'SoyIudex',
            'IudexReal',
            'IudexTV',
            'IudexLive',
            'ludex',
            '1ud3x',
            'Iudex_Fan_Real',
            'ModCarlos',
            'Mod_Juan',
            'mod123',
            'm_o_d',
            'Staff_BO',
            'Owner',
            'Oficial',
            'Verificado',
            'Dev_Pro',
            'Dueño',
            '<script>x</script>',
            '<b>Chispa</b>',
        ];
        for (const malo of suplantadores) {
            assert.equal(validarApodo(malo).ok, false, `deberia rechazar "${malo}"`);
        }

        // Fans legitimos y palabras normales en espanol siguen permitidos
        for (const ok of ['Iudex_Fan', 'TeamIudex', 'Modelo', 'Moderno']) {
            assert.equal(validarApodo(ok).ok, true, `deberia aceptar "${ok}"`);
        }

        const saneado = sanearApodoAlmacenado('<img src=x onerror=alert(1)>');
        assert.equal(/[<>"'=]/.test(saneado), false);
        assert.ok(saneado.length <= 16);
        assert.equal(sanearApodoAlmacenado('<<<>>>'), 'Chispa');
    });

    it('rechaza JSON malicioso (contaminacion de prototipo, profundidad excesiva y tipos invalidos)', () => {
        assert.equal(parsearJsonSeguro('{"__proto__":{"polluted":true}}').ok, false);
        assert.equal(parsearJsonSeguro('{"constructor":{"prototype":{"a":1}}}').ok, false);
        assert.equal(parsearJsonSeguro('{"a":{"prototype":1}}').ok, false);
        assert.equal(parsearJsonSeguro('{"a":'.repeat(10) + '1' + '}'.repeat(10), { maxProfundidad: 4 }).ok, false);
        assert.equal(parsearJsonSeguro('[1,2,3]').ok, false);
        assert.equal(parsearJsonSeguro('{"t":"in","dx":0.5,"dy":-0.5}').ok, true);

        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Seguro', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            mundo.unirJugador(cuenta, ahora);

            assert.equal(mundo.comprarMejora(cuenta.id, 'toString', ahora).ok, false);
            assert.equal(mundo.comprarMejora(cuenta.id, '__proto__', ahora).ok, false);
            assert.equal(mundo.seleccionarAspecto(cuenta.id, 'toString', 'x', ahora).ok, false);
            assert.equal(mundo.elegirEstilo(cuenta.id, 'constructor', ahora).ok, false);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('frena avalancha de handshakes y aplica retroceso exponencial contra fuerza bruta', () => {
        const ctrl = new ControladorIp(4, 5, 60000, 4, 60000, { maxHandshakesPorIp: 2, ventanaHandshakeMs: 10000 });
        assert.equal(ctrl.permitirHandshake('5.5.5.5', 1000), true);
        assert.equal(ctrl.permitirHandshake('5.5.5.5', 1100), true);
        assert.equal(ctrl.permitirHandshake('5.5.5.5', 1200), false);

        ctrl.registrarFalloRecuperacion('6.6.6.6', 1000);
        const espera = ctrl.registrarFalloRecuperacion('6.6.6.6', 1500);
        assert.ok(espera >= 2000, 'debe imponer bloqueo progresivo tras fallos consecutivos');
        assert.equal(ctrl.permitirRecuperacion('6.6.6.6', 2000), false);

        ctrl.registrarExitoRecuperacion('6.6.6.6');
        assert.equal(ctrl.permitirRecuperacion('6.6.6.6', 2100), true);
    });

    it('recupera respaldo ante guardado corrupto, evita carreras con lockfile y poda exceso de cuentas', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const a1 = new AlmacenJuego({ carpeta: dir });
            a1.cargar();
            const { cuenta } = a1.crearCuenta('Resiliente', ahora);
            cuenta.chispas = 120;
            assert.equal(a1.guardarAhora(ahora), true);

            // Segundo guardado rota el primer archivo valido hacia juego.json.bak
            cuenta.chispas = 250;
            assert.equal(a1.guardarAhora(ahora + 1000), true);

            // Corromper juego.json (checksum invalido) -> debe restaurar automaticamente desde .bak
            fs.writeFileSync(a1.archivo, JSON.stringify({ version: 1, checksum: 'invalido', siguienteId: 2, cuentas: {} }));
            const a2 = new AlmacenJuego({ carpeta: dir });
            a2.cargar();
            const rec = a2.obtenerPorId(cuenta.id);
            assert.ok(rec, 'debe recuperar la cuenta desde juego.json.bak');
            assert.equal(rec.chispas, 120);

            // Lock activo de un proceso vivo impide escritura concurrente sin corromper
            fs.writeFileSync(a2.archivoLock, `${process.pid}:${Date.now()}\n`);
            assert.equal(a2.guardarAhora(ahora + 2000), false);

            // Lock obsoleto (PID inexistente) se limpia automaticamente
            fs.writeFileSync(a2.archivoLock, '99999999:1000\n');
            assert.equal(a2.guardarAhora(ahora + 3000), true);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }

        // Tope duro de cuentas en memoria/disco
        const dirCap = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const aCap = new AlmacenJuego({ carpeta: dirCap, maxCuentas: 12 });
            for (let i = 0; i < 20; i++) {
                aCap.crearCuenta(`Bot${i}`, ahora + i * 1000);
            }
            assert.ok(aCap.cuentas.size <= 12, `debe podar exceso de cuentas (obtuvo ${aCap.cuentas.size})`);
        } finally {
            fs.rmSync(dirCap, { recursive: true, force: true });
        }
    });

    it('bloquea trampas de reconexion, farmeo AFK, leeching de jefe y limites de entidades', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const c = almacen.crearCuenta('Tramposo', ahora).cuenta;
            const cHero = almacen.crearCuenta('Heroe', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            const j = mundo.unirJugador(c, ahora);
            assert.equal(mundo.usarHabilidad(c.id, 'nova', ahora + 100).ok, true);
            j.hp = 35;
            mundo.quitarJugador(c.id, ahora + 200);

            // Reconexion inmediata conserva HP y recarga (no regala vida ni resetea cooldown)
            const jRe = mundo.unirJugador(c, ahora + 500);
            assert.equal(jRe.hp, 35);
            assert.equal(mundo.usarHabilidad(c.id, 'nova', ahora + 600).ok, false);

            // AFK: tras AFK_INACTIVO_MS sin actividad real no recoge cristales ni auto-ataca
            const tAfk = ahora + AFK_INACTIVO_MS + 2000;
            mundo.monstruos.clear();
            mundo.cristales.clear();
            mundo.cristales.set(7777, { id: 7777, tipo: 0, x: jRe.x, y: jRe.y, xp: 10, chispas: 2, expiraMs: tAfk + 90000 });
            mundo.tick(50, tAfk);
            assert.equal(jRe.inactivo, true);
            assert.equal(mundo.cristales.has(7777), true, 'un jugador AFK no debe farmear cristales');
            assert.equal(mundo.estaAfkDesconectable(c.id, ahora + AFK_DESCONEXION_MS + 2000), true);

            // Anti-leeching del jefe: 1 toque debil no basta para llevarse recompensa
            const jHero = mundo.unirJugador(cHero, tAfk + 100);
            const jefe = mundo.generarJefe(tAfk + 200);
            mundo._danarJefe(18, c, jRe, tAfk + 250, false);
            jefe.hp = 40;
            mundo._danarJefe(60, cHero, jHero, tAfk + 300, true);
            assert.equal(mundo.jefe, null);
            assert.equal(c.stats.jefes, 0, 'un solo golpe debil no debe cobrar recompensa del jefe');
            assert.equal(cHero.stats.jefes, 1, 'quien contribuye de verdad si cobra recompensa');

            // Tope duro global de cristales en el mundo
            for (let i = 0; i < MAX_CRISTALES_MUNDO + 30; i++) {
                mundo._crearCristal(i, 0, 0, tAfk + 400);
            }
            assert.ok(mundo.cristales.size <= MAX_CRISTALES_MUNDO);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('Profundidad jugable: zonas, estilo Nv.5, mascotas, bono equipo, eventos y musica', () => {
    it('aplica 5 zonas distintas, estilo de juego al nivel 5 y efectos de mascotas', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Aventurero', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            const j = mundo.unirJugador(cuenta, ahora);

            assert.equal(zonaEnPosicion(0, 0).id, 'plaza');
            assert.equal(zonaEnPosicion(-500, -500).id, 'bosque');
            assert.equal(zonaEnPosicion(500, -500).id, 'forja');
            assert.equal(zonaEnPosicion(-500, 500).id, 'cima');
            assert.equal(zonaEnPosicion(500, 500).id, 'lago');

            j.x = 0; j.y = 0;
            const velPlaza = mundo.velocidadJugador(cuenta, j);
            const danioPlaza = mundo.danioJugador(cuenta, j);
            const imanPlaza = mundo.radioImanJugador(cuenta, j);
            const cdPlaza = mundo.enfriamientoHabilidadMs(cuenta, 'nova', j, ahora);

            j.x = -500; j.y = -500;
            assert.ok(mundo.velocidadJugador(cuenta, j) > velPlaza, 'Bosque Brisa acelera movimiento');
            j.x = 500; j.y = -500;
            assert.ok(mundo.danioJugador(cuenta, j) > danioPlaza, 'Forja Chispa aumenta dano');
            j.x = -500; j.y = 500;
            assert.ok(mundo.enfriamientoHabilidadMs(cuenta, 'nova', j, ahora) < cdPlaza, 'Cima Estelar reduce recarga');
            j.x = 500; j.y = 500;
            assert.ok(mundo.radioImanJugador(cuenta, j) > imanPlaza, 'Lago Cuarzo amplia iman');

            // Estilo de juego al nivel 5
            j.x = 0; j.y = 0;
            assert.equal(mundo.elegirEstilo(cuenta.id, 'cazador', ahora).ok, false, 'bloqueado antes del nivel 5');
            cuenta.nivel = 5;
            cuenta.chispas = 500;
            assert.equal(mundo.elegirEstilo(cuenta.id, 'cazador', ahora).ok, true);
            assert.equal(cuenta.logros.includes('estilo_propio'), true);
            // Primera eleccion es gratis (0 costo) y el logro estilo_propio suma +45 chispas
            assert.equal(cuenta.chispas, 545, 'primera eleccion es gratis y otorga el logro');
            assert.ok(mundo.danioJugador(cuenta, j) > ATAQUE_DANIO_BASE);
            assert.ok(mundo.rangoAtaqueJugador(cuenta) > ATAQUE_RANGO);

            // Cambiar de estilo cuesta chispas y respeta enfriamiento
            assert.equal(mundo.elegirEstilo(cuenta.id, 'guardian', ahora + 1000).ok, false);
            const antesCambio = cuenta.chispas;
            assert.equal(mundo.elegirEstilo(cuenta.id, 'guardian', ahora + 20000).ok, true);
            assert.equal(cuenta.chispas, antesCambio - COSTO_CAMBIO_ESTILO);
            assert.equal(mundo.maxHpJugador(cuenta), HP_BASE + 35);

            // Efecto pasivo de mascotas
            const imanSinMasc = mundo.radioImanJugador(cuenta, j);
            assert.equal(mundo.seleccionarAspecto(cuenta.id, 'mascota', 'polilla', ahora + 21000).ok, true);
            assert.equal(mundo.radioImanJugador(cuenta, j), imanSinMasc + 16);

            const maxHpAntes = mundo.maxHpJugador(cuenta);
            cuenta.nivel = 12;
            assert.equal(mundo.seleccionarAspecto(cuenta.id, 'mascota', 'fenix', ahora + 22000).ok, true);
            assert.equal(mundo.maxHpJugador(cuenta), maxHpAntes + 15);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('otorga bono por jugar cerca de otros (bloqueando multibox de misma IP) y rota eventos semanales', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const c1 = almacen.crearCuenta('Aliado1', ahora).cuenta;
            const c2 = almacen.crearCuenta('Aliado2', ahora).cuenta;
            const cBot = almacen.crearCuenta('ClonBot', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            const j1 = mundo.unirJugador(c1, ahora, { ipClave: 'ip-a' });
            const j2 = mundo.unirJugador(c2, ahora, { ipClave: 'ip-b' });
            const jBot = mundo.unirJugador(cBot, ahora, { ipClave: 'ip-a' });
            j1.x = 0; j1.y = 0;
            j2.x = 80; j2.y = 0;
            jBot.x = 40; jBot.y = 0;

            mundo.tick(50, ahora + 50);
            assert.equal(j1.aliadosCerca, 1, 'solo cuenta al aliado de IP distinta, no al clon de misma IP');
            assert.equal(j2.aliadosCerca, 1, 'un maximo de 1 aliado por IP distinta (ip-a solo cuenta una vez)');
            assert.ok(mundo.danioJugador(c1, j1) > ATAQUE_DANIO_BASE);

            // Eventos semanales rotan entre 4 eventos distintos sin repetir semanas seguidas
            const semanas = ['2026-W01', '2026-W02', '2026-W03', '2026-W04'].map((s) => eventoSemanalParaSemana(s).id);
            assert.equal(new Set(semanas).size, 4);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('musica ambiental generada se activa y apaga de forma independiente sin requerir AudioContext', () => {
        const codigo = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'audio.js'), 'utf8');
        const mem = new Map();
        const sandbox = {
            window: {},
            document: { hidden: false },
            localStorage: {
                getItem: (k) => (mem.has(k) ? mem.get(k) : null),
                setItem: (k, v) => mem.set(k, String(v)),
            },
            performance: { now: () => 1000 },
            setInterval,
            clearInterval,
            Math,
            Number,
            Map,
        };
        vm.runInNewContext(codigo, sandbox);
        const AudioFx = sandbox.window.ValleAudio;
        assert.ok(AudioFx);
        assert.equal(AudioFx.estaActivo(), true);
        assert.equal(AudioFx.estaMusicaActiva(), true);

        AudioFx.activarMusica(false);
        assert.equal(AudioFx.estaMusicaActiva(), false);
        assert.equal(AudioFx.estaActivo(), true, 'apagar musica no silencia efectos');

        AudioFx.activarMusica(true);
        assert.doesNotThrow(() => {
            AudioFx.fijarAmbiente({ enVivo: true, jefe: true });
            AudioFx.iniciarMusica();
            AudioFx.pausarMusica(true);
            AudioFx.detenerMusica();
        });
    });
});

describe("dirección del visitante detrás de Cloudflare", () => {
    const { extraerIpCliente } = require("../servidor-juego/seguridad.js");
    const pedido = (remota, cabeceras) => ({ socket: { remoteAddress: remota }, headers: cabeceras });

    it("usa la de cada visitante y no la del proxy", () => {
        const comun = { "x-iudex-peer": "10.0.1.1", "x-forwarded-for": "10.0.1.1" };
        assert.equal(extraerIpCliente(pedido("127.0.0.1", { ...comun, "cf-connecting-ip": "190.1.2.3" })), "190.1.2.3");
        assert.equal(extraerIpCliente(pedido("127.0.0.1", { ...comun, "cf-connecting-ip": "basura" })), "10.0.1.1");
        assert.equal(extraerIpCliente(pedido("8.8.8.8", { "cf-connecting-ip": "190.1.2.3" })), "8.8.8.8");
    });
});

describe('Primeros 10 minutos y días 2-7: equilibrio, Destello de Zona y progresión', () => {
    it('acumula bonos fraccionarios en cristales (Bosque Brisa, Explorador, Estrellita y Fénix)', () => {
        const dir = carpetaTemporal();
        try {
            // 2026-12-26 pertenece a W52 (evento energia_total, sin bono extra de cristales)
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Fraccion', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            const j = mundo.unirJugador(cuenta, ahora);

            // En Bosque Brisa (+20% chispas), 5 cristales chicos (1 chispa c/u) deben rendir 6 chispas
            mundo.monstruos.clear();
            mundo.cristales.clear();
            j.x = -500;
            j.y = -470;
            j.inmuneHasta = 0;

            // Primer cristal dispara el logro primer_cristal; medimos los 5 siguientes
            mundo.cristales.set(5000, { id: 5000, tipo: 0, x: -500, y: -470, xp: 6, chispas: 1, expiraMs: ahora + 90000 });
            mundo.tick(50, ahora + 50);
            j.fracChispas = 0;
            const chAntes = cuenta.chispas;
            for (let i = 1; i <= 5; i++) {
                mundo.cristales.set(5000 + i, { id: 5000 + i, tipo: 0, x: -500, y: -470, xp: 6, chispas: 1, expiraMs: ahora + 90000 });
                mundo.tick(50, ahora + 50 + i * 50);
            }
            assert.equal(cuenta.chispas - chAntes, 6, '5 cristales de 1 chispa con +20% deben entregar 6 chispas exactas');

            // Estrellita (+6% XP) sobre 10 cristales chicos (6 XP c/u = 60 base -> +3 XP extra, sin disparar misión diaria)
            cuenta.desbloqueados.mascota.push('estrella');
            cuenta.equipado.mascota = 'estrella';
            j.x = 0;
            j.y = 0;
            j.fracXp = 0;
            const xpAntes = cuenta.xpTotal;
            for (let i = 1; i <= 10; i++) {
                mundo.cristales.set(6000 + i, { id: 6000 + i, tipo: 0, x: 0, y: 0, xp: 6, chispas: 1, expiraMs: ahora + 90000 });
                mundo.tick(50, ahora + 400 + i * 50);
            }
            assert.equal(cuenta.xpTotal - xpAntes, 63, 'Estrellita (+6% XP) debe reflejarse en cristales chicos');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('desbloquea automáticamente aspectos por nivel (incluyendo ambos del nivel 4) y expone atributos base', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Progresa', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            const j = mundo.unirJugador(cuenta, ahora);

            // Subir a nivel 4 de golpe (85 + 155 + 240 = 480 XP)
            mundo.limpiarEventos();
            mundo._otorgarRecompensa(cuenta, j, 490, 0, ahora + 50, { esJuego: false });
            assert.equal(cuenta.nivel, 4);
            assert.equal(cuenta.desbloqueados.sombrero.includes('antena'), true, 'Nv. 2 desbloquea Antena Estelar');
            assert.equal(cuenta.desbloqueados.color.includes('menta'), true, 'Nv. 3 desbloquea Menta Andina');
            assert.equal(cuenta.desbloqueados.aura.includes('chispas'), true, 'Nv. 4 desbloquea Chispas Naranja');
            assert.equal(cuenta.desbloqueados.mascota.includes('cubo'), true, 'Nv. 4 desbloquea Cubo Píxel');

            const evLv4 = mundo.eventos.find((e) => e.tipo === 'lv' && e.lv === 4);
            assert.ok(evLv4 && Array.isArray(evLv4.nuevos) && evLv4.nuevos.length === 2, 'evento de nivel 4 lista ambos desbloqueos');

            const vista = almacen.vistaPublicaPerfil(cuenta, ahora + 50);
            assert.ok(vista.atributos && vista.atributos.danio === ATAQUE_DANIO_BASE && vista.atributos.maxHp === HP_BASE);
            assert.equal(catalogoPublico().logros.every((l) => typeof l.campo === 'string' && l.campo.length > 0), true);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('ejecuta Destello de Zona entre jefes (gemas, Prisma, curación, paquete dz, logro y pausa ante jefe)', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('CazaDestello', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.25 });
            const j = mundo.unirJugador(cuenta, ahora);
            mundo.monstruos.clear();
            mundo.cristales.clear();

            const d1 = mundo.generarDestello(ahora + 100, 'bosque');
            assert.equal(d1.zona.id, 'bosque');
            assert.ok(mundo.cristales.size >= 3, 'suelta cristales especiales al aparecer');
            assert.equal([...mundo.monstruos.values()].some((m) => m.tipo === 'prisma'), true, 'genera un Prisma Travieso');

            // El jugador entra a la zona del Destello herido -> registra participacion y recibe curacion en pulso
            j.x = d1.x;
            j.y = d1.y;
            j.hp = 60;
            j.inmuneHasta = 0;
            mundo.tick(50, ahora + 200);
            assert.equal(cuenta.stats.destellos, 1);

            const paq = mundo.generarPaquetePara(cuenta.id, ahora + 200).paquete;
            assert.ok(Array.isArray(paq.dz) && paq.dz[0] === d1.zona.idx, 'paquete incluye coordenadas del Destello');

            const cristAntesPulso = mundo.cristales.size;
            mundo.tick(50, ahora + 100 + DESTELLO_PULSO_MS + 50);
            assert.ok(j.hp > 60, 'el pulso del Destello cura suavemente a quienes están dentro');
            assert.ok(mundo.cristales.size >= cristAntesPulso, 'el pulso suelta nuevas gemas');

            // Al terminar duracion, se apaga y el siguiente no repite la misma zona
            mundo.tick(50, ahora + 100 + DESTELLO_DURACION_MS + 50);
            assert.equal(mundo.destello, null);
            const d2 = mundo.generarDestello(ahora + 30000);
            assert.notEqual(d2.zona.id, 'bosque', 'no repite la misma zona seguida');

            // Si aparece un jefe, el Destello cede el protagonismo
            mundo.generarJefe(ahora + 31000);
            assert.equal(mundo.destello, null, 'al aparecer el Jefe se limpia el Destello activo');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('equilibra la vida del jefe (solo vs grupo), avisa 10s antes y premia logros de días 2-7', () => {
        const dir = carpetaTemporal();
        try {
            const base = Date.parse('2026-12-10T16:00:00Z');
            const diaMs = 86400 * 1000;
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta, token } = almacen.crearCuenta('Fiel', base);

            // Al volver el dia 3, el logro racha_3 se desbloquea de inmediato al entrar al mundo
            almacen.autenticarToken(token, base + diaMs);
            almacen.autenticarToken(token, base + 2 * diaMs);
            const mundo = new MundoJuego(almacen, { ahoraMs: base + 2 * diaMs, rng: () => 0.5 });
            const j = mundo.unirJugador(cuenta, base + 2 * diaMs);
            assert.equal(cuenta.logros.includes('racha_3'), true, 'desbloquea logro Constante al entrar en día 3');

            // Aviso previo 10s antes del jefe (una sola vez)
            const tJefe = base + 2 * diaMs + 50000;
            mundo.proximoJefeMs = tJefe;
            j.avisos.length = 0;
            mundo.tick(50, tJefe - 9000);
            mundo.tick(50, tJefe - 8000);
            const avisos10s = j.avisos.filter((a) => a.includes('10s'));
            assert.equal(avisos10s.length, 1, 'envía exactamente un aviso 10s antes del jefe');

            // Vida del jefe equilibrada: mas accesible en solitario, escala mejor en grupo
            const jefeSolo = mundo.generarJefe(tJefe);
            assert.equal(jefeSolo.maxHp, JEFE_CONFIG.hpBase + JEFE_CONFIG.hpPorJugador);
            assert.ok(jefeSolo.maxHp <= 1000, 'jefe en solitario no es una esponja lenta');

            // Explorar las 5 zonas desbloquea Viajero del Valle
            const coordsZonas = [[-500, -470], [500, -470], [-500, 470], [500, 470]];
            let tMov = tJefe + 100;
            for (const [zx, zy] of coordsZonas) {
                j.x = zx;
                j.y = zy;
                tMov += 50;
                mundo.tick(50, tMov);
            }
            assert.equal(cuenta.stats.zonasVistas.length, 5);
            assert.equal(cuenta.logros.includes('viajero_valle'), true, 'explorar las 5 zonas desbloquea Viajero del Valle');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('Diversión, cooperativo y días 2-7: mejoras de equilibrio y feedback', () => {
    it('comparte crédito cooperativo en monstruos y Prismas y suma combos ×3/×6 sin reiniciar racha', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const cA = almacen.crearCuenta('AliadoA', ahora).cuenta;
            const cB = almacen.crearCuenta('AliadoB', ahora).cuenta;
            const cLejos = almacen.crearCuenta('RoceDebil', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            const jA = mundo.unirJugador(cA, ahora);
            const jB = mundo.unirJugador(cB, ahora);
            const jLejos = mundo.unirJugador(cLejos, ahora);
            jA.x = 0; jA.y = 0;
            jB.x = 40; jB.y = 0;
            jLejos.x = 80; jLejos.y = 0;
            mundo.monstruos.clear();
            mundo.cristales.clear();

            // Un Prisma compartido acredita a quienes aportan >=20% de daño, sin premiar roces mínimos
            const prisma = mundo._crearMonstruo('prisma', 60, 0, ahora);
            mundo._danarMonstruo(prisma, 5, cLejos, jLejos, ahora + 50, false);
            mundo._danarMonstruo(prisma, 30, cA, jA, ahora + 100, false);
            mundo._danarMonstruo(prisma, 40, cB, jB, ahora + 150, false);

            assert.equal(cB.stats.prismas, 1, 'quien remata al Prisma cobra crédito');
            assert.equal(cA.stats.prismas, 1, 'quien colabora con daño suficiente también cobra el Prisma');
            assert.equal(cA.stats.monstruos, 1);
            assert.ok(cA.xpTotal > 0 && cA.chispas > 20);
            assert.equal(cLejos.stats.prismas, 0, 'un golpe mínimo no cobra asistencia');

            // Ventana de combo de 7.5s y misión de combos ×3 cuenta en ×3 y ×6 sin obligar a romper combo
            jB.combo = 0;
            jB.ultimoKillMs = 0;
            cB.diario.progreso.combo3 = 0;
            const pasoMs = COMBO_VENTANA_MS - 500;
            for (let i = 0; i < 6; i++) {
                const tKill = ahora + 1000 + i * pasoMs;
                const m = mundo._crearMonstruo('brumita', 50, 0, tKill);
                mundo._danarMonstruo(m, 50, cB, jB, tKill, true);
            }
            assert.equal(jB.combo, 6, 'el combo se mantiene dentro de la ventana de 7.5s');
            assert.equal(cB.diario.progreso.combo3, 2, 'encadenar hasta ×6 suma 2 avances de combo ×3');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('recompensa la llegada al Destello de Zona una sola vez por jugador con evento privado dzin', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const c1 = almacen.crearCuenta('Primero', ahora).cuenta;
            const c2 = almacen.crearCuenta('Segundo', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            const j1 = mundo.unirJugador(c1, ahora);
            const j2 = mundo.unirJugador(c2, ahora);
            const d = mundo.generarDestello(ahora + 100, 'forja');
            mundo.cristales.clear();
            mundo.monstruos.clear();

            j1.x = d.x; j1.y = d.y;
            j2.x = 0; j2.y = 0;
            const xpAntes = c1.xpTotal;
            const chAntes = c1.chispas;

            mundo.limpiarEventos();
            mundo.tick(50, ahora + 200);
            assert.equal(c1.stats.destellos, 1);
            assert.equal(c1.xpTotal - xpAntes, DESTELLO_LLEGADA_XP);
            assert.equal(c1.chispas - chAntes, DESTELLO_LLEGADA_CHISPAS);

            const paq1 = mundo.generarPaquetePara(c1.id, ahora + 200).paquete;
            const paq2 = mundo.generarPaquetePara(c2.id, ahora + 200).paquete;
            assert.equal(
                (paq1.ev || []).some((e) => e.tipo === 'dzin' && e.xp === DESTELLO_LLEGADA_XP && e.ch === DESTELLO_LLEGADA_CHISPAS),
                true,
                'el jugador que llega recibe su evento dzin'
            );
            assert.equal((paq2.ev || []).some((e) => e.tipo === 'dzin'), false, 'dzin no se difunde a otros jugadores');

            // Permanecer en el Destello no duplica el bono de llegada
            mundo.tick(50, ahora + 300);
            assert.equal(c1.stats.destellos, 1);
            assert.equal(c1.chispas - chAntes, DESTELLO_LLEGADA_CHISPAS);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('escala el jefe solo con activos, pausa su reloj en tutorial, reaparece lejos del jefe y emite jwin', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const cAct = almacen.crearCuenta('Activo', ahora).cuenta;
            const cPau = almacen.crearCuenta('Pausado', ahora).cuenta;
            const cAfk = almacen.crearCuenta('Inactivo', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            const jAct = mundo.unirJugador(cAct, ahora);
            mundo.unirJugador(cPau, ahora);
            mundo.unirJugador(cAfk, ahora);
            mundo.establecerPausa(cPau.id, true, ahora);
            mundo.monstruos.clear();
            mundo.cristales.clear();

            const t = ahora + AFK_INACTIVO_MS + 2000;
            mundo.proximoJefeMs = t + 60000;
            jAct.ultimaActividadMs = t;
            mundo.tick(50, t);

            // Solo 1 jugador activo (los otros 2 están pausado/AFK): vida del jefe no se infla
            const jefe = mundo.generarJefe(t + 50);
            assert.equal(jefe.maxHp, JEFE_CONFIG.hpBase + JEFE_CONFIG.hpPorJugador);

            // Al reaparecer con jefe vivo, aparece lejos del jefe
            jefe.x = 160;
            jefe.y = 0;
            jAct.hp = 0;
            jAct.muertoHasta = t + 100;
            mundo.tick(50, t + 150);
            assert.equal(jAct.muertoHasta, 0);
            assert.ok(Math.hypot(jAct.x - jefe.x, jAct.y - jefe.y) >= 220, 'reaparece fuera del cuerpo del jefe');

            // Al derrotar el jefe, el participante recibe evento privado jwin
            mundo.limpiarEventos();
            jefe.hp = 40;
            mundo._danarJefe(60, cAct, jAct, t + 200, true);
            const paqAct = mundo.generarPaquetePara(cAct.id, t + 200).paquete;
            const paqPau = mundo.generarPaquetePara(cPau.id, t + 200).paquete;
            assert.equal((paqAct.ev || []).some((e) => e.tipo === 'jwin' && e.xp > 0 && e.ch > 0), true);
            assert.equal((paqPau.ev || []).some((e) => e.tipo === 'jwin'), false);

            // Con todos pausados (ej. leyendo el tutorial en solitario), el reloj del jefe no avanza
            const mundoSolo = new MundoJuego(almacen, { ahoraMs: t, rng: () => 0.5 });
            mundoSolo.unirJugador(cPau, t);
            mundoSolo.establecerPausa(cPau.id, true, t);
            const jefeAntes = mundoSolo.proximoJefeMs;
            mundoSolo.tick(50, t + 50);
            assert.equal(mundoSolo.proximoJefeMs, jefeAntes + 50);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('notifica racha al cruzar 00:00 BO conectado, mantiene XP creciente, ajusta día 7+ y encadena logros', () => {
        const dir = carpetaTemporal();
        try {
            // Curva de XP de racha siempre creciente de día 1 a día 7
            for (let i = 1; i < RACHA_RECOMPENSAS.length; i++) {
                assert.ok(
                    RACHA_RECOMPENSAS[i].xp >= RACHA_RECOMPENSAS[i - 1].xp,
                    `XP del día ${i + 1} no debe bajar respecto al día ${i}`
                );
            }

            const antesMedianoche = Date.parse('2026-12-21T03:55:00Z'); // 23:55 BO del 2026-12-20
            const despuesMedianoche = Date.parse('2026-12-21T04:05:00Z'); // 00:05 BO del 2026-12-21
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Nocturno', antesMedianoche);
            const mundo = new MundoJuego(almacen, { ahoraMs: antesMedianoche, rng: () => 0.5 });
            const j = mundo.unirJugador(cuenta, antesMedianoche);

            // Al cruzar medianoche BO jugando, sube racha y emite evento de celebración rc
            mundo.limpiarEventos();
            mundo._otorgarRecompensa(cuenta, j, 10, 2, despuesMedianoche, { esJuego: false });
            assert.equal(cuenta.racha.actual, 2);
            assert.equal(mundo.eventos.some((e) => e.tipo === 'rc' && e.pid === cuenta.id && e.d === 2), true);

            // En día 7 con Aura Solar ya desbloqueada, siguienteRachaCuenta no vuelve a prometer el cosmético
            cuenta.racha.actual = 7;
            cuenta.desbloqueados.aura.push('solar');
            const sig = siguienteRachaCuenta(cuenta);
            assert.equal(sig.etiqueta.includes('Aura Solar'), false);
            assert.equal(sig.etiqueta.includes('+100 ✨'), true);

            // Subir a nivel 10 al completar una misión diaria desbloquea inmediatamente el logro nivel_10
            cuenta.nivel = 9;
            cuenta.xp = xpParaSiguienteNivel(9) - 5;
            cuenta.logros = cuenta.logros.filter((id) => id !== 'nivel_10');
            const m0 = misionesDelDia(claveDiaBolivia(despuesMedianoche))[0];
            mundo._progresoDiario(cuenta, j, m0.campo, m0.meta, despuesMedianoche, true);
            assert.ok(cuenta.nivel >= 10);
            assert.equal(cuenta.logros.includes('nivel_10'), true, 'nivel_10 debe desbloquearse al subir desde misión');

            // Onda Chispa de Guardián emite radio de curación ampliado (rc > 220)
            cuenta.estilo = null;
            assert.equal(mundo.elegirEstilo(cuenta.id, 'guardian', despuesMedianoche + 100).ok, true);
            mundo.limpiarEventos();
            assert.equal(mundo.usarHabilidad(cuenta.id, 'nova', despuesMedianoche + 200).ok, true);
            assert.equal(mundo.eventos.some((e) => e.tipo === 'n' && e.rc > 220), true);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('Diseño responsivo a 390 px, avisos sin recortes y español cuidado', () => {
    it('mantiene las etiquetas de indicadores de jefe y Destello dentro de un canvas móvil (324 px)', () => {
        const codigo = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'arte.js'), 'utf8');
        const sandbox = { window: {}, Math, Number };
        vm.runInNewContext(codigo, sandbox);
        const Arte = sandbox.window.ValleArte;

        const ancho = 324;
        const alto = 400;
        const pila = [];
        let tx = 0;
        let ty = 0;
        const etiquetas = [];
        const noop = () => {};
        const ctx = {
            save() { pila.push([tx, ty]); },
            restore() { const p = pila.pop() || [0, 0]; tx = p[0]; ty = p[1]; },
            translate(dx, dy) { tx += dx; ty += dy; },
            rotate: noop,
            scale: noop,
            beginPath: noop,
            closePath: noop,
            moveTo: noop,
            lineTo: noop,
            quadraticCurveTo: noop,
            fill: noop,
            stroke: noop,
            measureText: (s) => ({ width: String(s).length * 6.5 }),
            fillText(texto, x) {
                const w = this.measureText(texto).width + 10;
                etiquetas.push({ texto, izq: tx + x - w / 2, der: tx + x + w / 2 });
            },
        };

        Arte.dibujarIndicadorDestello(ctx, ancho, alto, 0, 0, -1000, 0, '#2dd4c5', 0.78, 72, 1.0);
        Arte.dibujarIndicadorDestello(ctx, ancho, alto, 0, 0, 1000, 0, '#2dd4c5', 0.78, 72, 1.0);
        Arte.dibujarIndicadorJefe(ctx, ancho, alto, 0, 0, -1000, 0, true, 0.78, 72, 1.0);
        Arte.dibujarIndicadorJefe(ctx, ancho, alto, 0, 0, 1000, 0, true, 0.78, 72, 1.0);

        assert.equal(etiquetas.length, 4);
        for (const etq of etiquetas) {
            assert.ok(etq.izq >= 0, `etiqueta "${etq.texto}" recortada a la izquierda (${etq.izq})`);
            assert.ok(etq.der <= ancho, `etiqueta "${etq.texto}" recortada a la derecha (${etq.der} > ${ancho})`);
        }
    });

    it('evita recortes y solapes en avisos, HUD, pista inicial y modales del juego a 390 px', () => {
        const cssJuego = fs.readFileSync(path.join(__dirname, '..', 'css', 'juego.css'), 'utf8');
        const jsCliente = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'cliente.js'), 'utf8');

        const bloque = (css, selector) => {
            const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const m = css.match(new RegExp(`(?:^|\\n)${esc}\\s*\\{([^}]*)\\}`));
            assert.ok(m, `debe existir el bloque CSS ${selector}`);
            return m[1];
        };

        const hudObjFila = bloque(cssJuego, '.hud-objetivo-fila');
        assert.match(hudObjFila, /flex-wrap:\s*wrap\b/, 'la fila de objetivo debe envolver en celular');

        const celebracion = bloque(cssJuego, '.juego-celebracion');
        assert.match(celebracion, /max-width:\s*calc\(100%\s*-\s*24px\)/, 'la celebración debe acotar su ancho');

        const avisoItem = bloque(cssJuego, '.juego-aviso-item');
        assert.match(avisoItem, /overflow-wrap:\s*break-word\b/);
        assert.doesNotMatch(avisoItem, /border-radius:\s*var\(--radio-pill\)/, 'avisos multilínea no deben usar radio píldora que recorta bordes');

        const pistaInicio = bloque(cssJuego, '.hud-pista-inicio');
        assert.match(pistaInicio, /white-space:\s*normal\b/, 'la pista inicial debe envolver en 390 px');
        assert.doesNotMatch(pistaInicio, /white-space:\s*nowrap\b/);

        const capaModal = bloque(cssJuego, '.juego-capa');
        assert.match(capaModal, /align-items:\s*flex-start\b/, 'las capas del juego no deben recortar la parte superior al desplazarse');
        assert.match(bloque(cssJuego, '.juego-modal-card'), /margin:\s*auto\b/);

        assert.match(bloque(cssJuego, '.codigo-caja'), /flex-wrap:\s*wrap\b/, 'el código de recuperación no debe desbordar en 390 px');
        assert.match(jsCliente, /oculto-por-aviso/, 'cliente.js evita que avisos flotantes y pista inicial se solapen');
    });

    it('formatea la fecha de Bolivia con mayúscula española correcta y mantiene diseño móvil limpio', () => {
        const jsSitio = fs.readFileSync(path.join(__dirname, '..', 'js', 'sitio.js'), 'utf8');
        const cssBase = fs.readFileSync(path.join(__dirname, '..', 'css', 'base.css'), 'utf8');
        const cssLayout = fs.readFileSync(path.join(__dirname, '..', 'css', 'layout.css'), 'utf8');
        const jsComunidad = fs.readFileSync(path.join(__dirname, '..', 'js', 'comunidad.js'), 'utf8');

        const fechaFijaMs = Date.parse('2026-12-26T03:54:13Z'); // Viernes 25 de diciembre, 23:54:13 BO
        class FechaFija extends Date {
            constructor(...args) {
                if (args.length === 0) super(fechaFijaMs);
                else super(...args);
            }
            static now() { return fechaFijaMs; }
        }

        const nodos = {
            fechaBolivia: { textContent: '' },
            currentTime: { textContent: '' },
            countdown: { textContent: '' },
            progresoAgenda: { style: {} },
        };
        const noop = () => {};
        const doc = {
            body: { dataset: { enVivo: '0' } },
            documentElement: { getAttribute: () => 'dark', setAttribute: noop, scrollHeight: 1200 },
            getElementById: (id) => nodos[id] || null,
            querySelector: () => null,
            querySelectorAll: () => [],
            addEventListener: noop,
        };
        const win = {
            matchMedia: () => ({ matches: false }),
            addEventListener: noop,
            scrollY: 0,
            pageYOffset: 0,
            innerHeight: 844,
        };
        vm.runInNewContext(jsSitio, {
            window: win,
            document: doc,
            localStorage: { setItem: noop, getItem: () => null },
            Date: FechaFija,
            setInterval: () => 1,
            setTimeout: () => 1,
            clearTimeout: noop,
            requestAnimationFrame: () => 1,
        });

        assert.equal(nodos.currentTime.textContent, '23:54:13');
        assert.equal(nodos.fechaBolivia.textContent, 'Viernes, 25 de diciembre');
        assert.equal(nodos.countdown.textContent, '21:05:47');

        const mFecha = cssLayout.match(/(?:^|\n)\.reloj-fecha\s*\{([^}]*)\}/);
        assert.ok(mFecha);
        assert.doesNotMatch(mFecha[1], /text-transform:\s*capitalize\b/, 'no debe capitalizar «De» ni los meses en español');

        const mPeriodos = cssLayout.match(/(?:^|\n)\.periodos\s*\{([^}]*)\}/);
        assert.ok(mPeriodos);
        assert.match(mPeriodos[1], /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/, 'los 4 periodos caben en una sola fila en móvil');

        assert.match(cssLayout, /@media\s*\(max-width:\s*899px\)\s*\{\s*\.btn-volver-arriba\s*\{\s*display:\s*none/s, 'el botón volver arriba no tapa contenido en móvil');
        assert.match(jsComunidad, /puesto-medalla/, 'el podio distingue puestos 1, 2 y 3 con medallas numeradas');
        assert.doesNotMatch(cssBase + cssLayout, /https?:\/\/(fonts\.googleapis|cdn\.|unpkg\.|cdnjs\.)/i, 'sin dependencias CSS externas');
    });
});

describe('Tema oscuro, tableta, escritorio y móvil apaisado', () => {
    it('mantiene CSS balanceado, tokens elevados en tema oscuro y contraste AA en ambos temas', () => {
        const cssBase = leerCss('base.css');
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        for (const [nombre, contenido] of [['base.css', cssBase], ['layout.css', cssLayout], ['juego.css', cssJuego]]) {
            const abiertas = (contenido.match(/\{/g) || []).length;
            const cerradas = (contenido.match(/\}/g) || []).length;
            assert.equal(abiertas, cerradas, `${nombre} debe tener llaves balanceadas (${abiertas} vs ${cerradas})`);
        }

        // Superficie terciaria para controles dentro de paneles --superficie-2 en oscuro y claro
        assert.match(cssBase, /:root\s*\{[^}]*--superficie-3:/s, 'tema oscuro define --superficie-3');
        assert.match(cssBase, /html\[data-theme="light"\]\s*\{[^}]*--superficie-3:/s, 'tema claro define --superficie-3');
        assert.match(cssBase, /env\(safe-area-inset-left\)/, '.marco respeta safe-area izquierdo');
        assert.match(cssBase, /env\(safe-area-inset-right\)/, '.marco respeta safe-area derecho');

        assert.match(cssLayout, /\.cabina-tarjeta\s+\.btn-secundario[\s\S]*?background:\s*var\(--superficie-3\)/, 'botones secundarios en cabina se distinguen del fondo');
        assert.match(cssLayout, /\.cerice-link\s*\{[^}]*background:\s*#ffffff/s, 'CERICE 360 mantiene su fondo blanco en ambos temas');
        assert.match(cssLayout, /\.red-x\s+\.red-icono-caja/, 'Twitter/X tiene estilo propio en oscuro y claro');
        assert.match(cssLayout, /\.puesto-vacio-icono:has\(\.ic-diamante-acento\)/, 'estado vacío de regalos combina con el icono diamante');

        assert.match(cssJuego, /\.tab-badge\s*\{[^}]*color:\s*var\(--acento-tinta\)/s, 'badge de pestaña usa tinta contrastada en ambos temas');
        assert.match(cssJuego, /html\[data-theme="light"\]\s+\.tab-badge\.es-turquesa,\s*html\[data-theme="light"\]\s+\.tab-badge\.es-ok\s*\{[^}]*color:\s*#ffffff/s, 'badges turquesa y ok mantienen contraste en tema claro');
        assert.match(cssJuego, /\.juego-panel-progreso\s+\.btn-secundario\s*\{[^}]*background:\s*var\(--superficie-3\)/s);
        assert.doesNotMatch(cssBase + cssLayout + cssJuego, /https?:\/\/(fonts\.googleapis|cdn\.|unpkg\.|cdnjs\.)/i, 'sin dependencias externas en CSS');
    });

    it('ofrece composiciones dedicadas en tableta (640-899 px) y escritorio (>= 900 px) sin solapes', () => {
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        const bloqueTableta = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*640px\)\s*and\s*\(max-width:\s*899px\)\s*\{/);
        assert.match(bloqueTableta, /\.barra-inferior\s*\{[^}]*width:\s*min\(560px/s, 'tableta usa dock flotante centrado');
        assert.match(bloqueTableta, /\.hero-cabina\s*\{[^}]*grid-template-columns:/s, 'tableta coloca cabina y CERICE en paralelo');
        assert.match(bloqueTableta, /\.reloj-panel\s*\{[^}]*display:\s*grid/s, 'tableta convierte el panel de reloj en barra horizontal');
        assert.match(bloqueTableta, /\.galeria-tarjeta:last-child\s+\.galeria-enlace\s*\{[^}]*flex-direction:\s*row/s, 'tableta convierte la 5.ª tarjeta de galería en banner horizontal');
        assert.match(bloqueTableta, /\.pie-superior\s*\{[^}]*display:\s*grid/s, 'tableta equilibra el pie de página');

        // Escritorio: navegación sin quiebres de línea y contacto sin columnas estrechas a 900 px
        assert.match(cssLayout, /\.nav-escritorio\s+a\s*\{[^}]*white-space:\s*nowrap/s, 'enlaces de navegación de escritorio no se parten en dos líneas');
        const bloqueEscritorio900 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*900px\)\s*\{/);
        assert.match(bloqueEscritorio900, /\.horario-rejilla\s*\{[^}]*align-items:\s*stretch/s, 'escritorio iguala la altura de reloj y tabla semanal');
        assert.doesNotMatch(bloqueEscritorio900, /\.fila-cierre\s+\.contacto-botones/, 'botones de contacto no se aprietan en 2 columnas desde 900 px');
        const bloqueEscritorio1100 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*1100px\)\s*\{/);
        assert.match(bloqueEscritorio1100, /\.fila-cierre\s+\.contacto-botones\s*\{[^}]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s, 'botones de contacto pasan a 2 columnas cuando hay ancho suficiente');
        assert.match(cssLayout, /\.apoyar-qr-panel\s*\{[^}]*flex-wrap:\s*wrap/s, 'panel QR envuelve sin desbordar en anchos intermedios');

        // Juego en tableta y escritorio: pestañas distribuidas, misiones en 3 col y ranking en 2 col
        const juego640 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*640px\)\s*\{/);
        assert.match(juego640, /\.mejora-card:last-child:nth-child\(odd\)/, 'evita hueco huérfano en la 5.ª mejora');
        const juego900 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*900px\)\s*\{/);
        assert.match(juego900, /\.misiones-lista\s*\{[^}]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s, 'las 3 misiones diarias se muestran en una fila en escritorio');
        assert.match(juego900, /\.ranking-juego-lista\s*\{[^}]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s, 'el ranking del juego aprovecha 2 columnas en escritorio');
        const juego1080 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*1080px\)\s*\{/);
        assert.match(juego1080, /\.logros-rejilla\s*\{[^}]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s, 'muro de logros en 3 columnas en escritorio ancho');
    });

    it('adapta móvil apaisado sin pisarse en cascada, con modal QR horizontal y minimapa compacto', () => {
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        // En juego.css la regla apaisada debe ir al final para no ser sobreescrita por min-width 580/640/900
        const idxApaisadoJuego = cssJuego.indexOf('@media (max-height: 500px) and (orientation: landscape)');
        const idx580 = cssJuego.indexOf('@media (min-width: 580px)');
        const idx640 = cssJuego.indexOf('@media (min-width: 640px)');
        const idx900 = cssJuego.indexOf('@media (min-width: 900px)');
        assert.ok(idxApaisadoJuego > idx580 && idxApaisadoJuego > idx640 && idxApaisadoJuego > idx900,
            'la media query de móvil apaisado en juego.css debe prevalecer sobre tableta y escritorio');

        const bloqueApaisadoJuego = extraerBloqueMedia(cssJuego, /@media\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(bloqueApaisadoJuego, /\.emotes-bandeja\s*\{[^}]*repeat\(4,\s*minmax\(0,\s*auto\)\)/s, 'bandeja de emotes en 4 columnas para no chocar con el HUD');
        assert.match(bloqueApaisadoJuego, /\.tutorial-pasos\s*\{[^}]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s, 'tutorial en 3 columnas horizontales sin recorte en apaisado');
        assert.match(bloqueApaisadoJuego, /\.hud-teclas-ayuda\s*\{[^}]*display:\s*none/s, 'oculta tira de teclado en pantallas apaisadas bajas');

        // En layout.css el modal QR tiene scroll seguro y diseño horizontal 2 columnas en apaisado
        assert.match(cssLayout, /\.modal-donacion\s*\{[^}]*overflow-y:\s*auto/s);
        const bloqueApaisadoLayout = extraerBloqueMedia(cssLayout, /@media\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(bloqueApaisadoLayout, /--barra-altura:\s*48px/, 'cabecera compacta en móvil apaisado');
        assert.match(bloqueApaisadoLayout, /\.modal-donacion-caja\s*\{[^}]*display:\s*grid/s, 'modal QR pasa a 2 columnas en apaisado para no recortar el código ni el botón cerrar');
        const bloqueApaisadoAncho = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*600px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(bloqueApaisadoAncho, /\.hero-rejilla\s*\{[^}]*grid-template-columns:/s, 'hero en 2 columnas en teléfono apaisado');
        assert.match(bloqueApaisadoAncho, /\.horario-rejilla\s*\{[^}]*grid-template-columns:/s, 'horario en 2 columnas en teléfono apaisado');

        // Minimapa en Canvas 2D: usa radio compacto (25 px) en apaisado bajo (780x295) y amplio (39 px) en escritorio
        const codigoArte = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'arte.js'), 'utf8');
        const sandbox = { window: {}, Math, Number };
        vm.runInNewContext(codigoArte, sandbox);
        const Arte = sandbox.window.ValleArte;

        const medirRadioMinimapa = (ancho, alto, hudAbajo) => {
            const radios = [];
            const noop = () => {};
            const ctx = {
                save: noop, restore: noop, beginPath: noop, fill: noop, stroke: noop,
                clip: noop, fillRect: noop,
                arc(x, y, r) { radios.push({ x, y, r }); },
            };
            Arte.dibujarMinimapa(ctx, ancho, alto, 1150, { x: 0, y: 0 }, new Map(), new Map(), null, false, hudAbajo, 1.0, null);
            return radios[0] || null;
        };

        const miniApaisado = medirRadioMinimapa(780, 295, 50);
        const miniTableta = medirRadioMinimapa(590, 480, 58);
        const miniEscritorio = medirRadioMinimapa(1060, 560, 58);

        assert.ok(miniApaisado && miniApaisado.r === 25, `minimapa apaisado debe ser compacto (r=25), obtuvo ${miniApaisado && miniApaisado.r}`);
        assert.ok(miniApaisado.y + miniApaisado.r <= 295 - 76, 'minimapa apaisado no invade los botones inferiores');
        assert.ok(miniTableta && miniTableta.r === 32, `minimapa tableta debe usar r=32, obtuvo ${miniTableta && miniTableta.r}`);
        assert.ok(miniEscritorio && miniEscritorio.r === 39, `minimapa escritorio debe usar r=39, obtuvo ${miniEscritorio && miniEscritorio.r}`);
    });
});

describe('Resiliencia del cliente: móvil, rotación, pantalla completa, segundo plano, reconexión, TikTok y memoria', () => {
    it('recupera WebAudio tras estado interrupted (iOS/TikTok), suspende en segundo plano y desconecta nodos', async () => {
        const codigo = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'audio.js'), 'utf8');
        let ctxInst = null;
        let nextIntId = 1;
        const intervalos = new Map();
        const docListeners = {};

        class FakeAudioContext {
            constructor() {
                this.state = 'interrupted';
                this.currentTime = 1;
                this.destination = {};
                this.resumes = 0;
                this.suspends = 0;
                this.oscs = [];
                this.gains = [];
                ctxInst = this;
            }
            resume() {
                this.resumes++;
                return Promise.resolve().then(() => {
                    this.state = 'running';
                });
            }
            suspend() {
                this.suspends++;
                this.state = 'suspended';
                return Promise.resolve();
            }
            createGain() {
                const g = {
                    disconnected: false,
                    gain: {
                        setValueAtTime() {},
                        linearRampToValueAtTime() {},
                        exponentialRampToValueAtTime() {},
                        cancelScheduledValues() {},
                        setTargetAtTime() {},
                    },
                    connect() {},
                    disconnect() { g.disconnected = true; },
                };
                this.gains.push(g);
                return g;
            }
            createBiquadFilter() {
                return {
                    type: '',
                    frequency: { setValueAtTime() {}, setTargetAtTime() {} },
                    Q: { setValueAtTime() {} },
                    connect() {},
                };
            }
            createOscillator() {
                const o = {
                    type: '',
                    disconnected: false,
                    onended: null,
                    frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
                    connect() {},
                    disconnect() { o.disconnected = true; },
                    start() {},
                    stop() {},
                };
                this.oscs.push(o);
                return o;
            }
        }

        const mem = new Map();
        const doc = {
            hidden: false,
            addEventListener(tipo, fn) {
                (docListeners[tipo] ||= []).push(fn);
            },
        };
        const sandbox = {
            window: { AudioContext: FakeAudioContext },
            document: doc,
            localStorage: {
                getItem: (k) => (mem.has(k) ? mem.get(k) : null),
                setItem: (k, v) => mem.set(k, String(v)),
            },
            performance: { now: () => 1000 },
            setInterval: (fn, ms) => {
                const id = nextIntId++;
                intervalos.set(id, { fn, ms });
                return id;
            },
            clearInterval: (id) => { intervalos.delete(id); },
            Promise,
            Math,
            Number,
            Map,
        };
        vm.runInNewContext(codigo, sandbox);
        const AudioFx = sandbox.window.ValleAudio;

        // Reanuda música de forma asíncrona desde estado 'interrupted' (iOS/TikTok WKWebView)
        AudioFx.iniciarMusica();
        for (let i = 0; i < 4; i++) await Promise.resolve();
        assert.ok(ctxInst);
        assert.equal(ctxInst.state, 'running');
        assert.equal(intervalos.size, 1, 'programa el bucle ambiental al resolverse resume()');
        assert.ok(ctxInst.oscs.length >= 5);
        assert.equal(typeof ctxInst.oscs[0].onended, 'function');
        ctxInst.oscs[0].onended();
        assert.equal(ctxInst.oscs[0].disconnected, true, 'desconecta osciladores al terminar para evitar fugas');

        // Al ocultar pestaña: detiene bucle y suspende AudioContext para liberar audio del celular
        doc.hidden = true;
        for (const fn of docListeners.visibilitychange || []) fn();
        assert.equal(intervalos.size, 0, 'detiene el temporizador de música en segundo plano');
        assert.ok(ctxInst.suspends >= 1, 'suspende AudioContext al ocultarse la pestaña');

        // Al volver tras interrupción de iOS: reanuda automáticamente el bucle ambiental
        ctxInst.state = 'interrupted';
        doc.hidden = false;
        for (const fn of docListeners.visibilitychange || []) fn();
        for (let i = 0; i < 4; i++) await Promise.resolve();
        assert.equal(ctxInst.state, 'running');
        assert.equal(intervalos.size, 1, 'reanuda música tras volver de segundo plano');

        // Evita duplicar fanfarria de subida de nivel si llega junto a evento lv y perfil
        const oscsAntes = ctxInst.oscs.length;
        AudioFx.tocar('nivel');
        const trasPrimero = ctxInst.oscs.length;
        AudioFx.tocar('nivel');
        assert.ok(trasPrimero > oscsAntes);
        assert.equal(ctxInst.oscs.length, trasPrimero, 'no duplica fanfarria de nivel en el mismo instante');

        AudioFx.detenerMusica();
        assert.equal(intervalos.size, 0);
    });

    it('en sitio.js pausa reloj en segundo plano, cachea día BO, bloquea scroll del modal QR y copia en WebView', async () => {
        const jsSitio = fs.readFileSync(path.join(__dirname, '..', 'js', 'sitio.js'), 'utf8');
        let nowMs = Date.parse('2026-12-26T03:59:58Z'); // Viernes 25 dic 23:59:58 BO
        class FechaCtrl extends Date {
            constructor(...args) {
                if (args.length === 0) super(nowMs);
                else super(...args);
            }
            static now() { return nowMs; }
        }

        const bodyCl = mkClassList();
        const raizCl = mkClassList();
        const docListeners = {};
        const winListeners = {};
        let intervalFn = null;
        let scheduleQueries = 0;
        let clickAbrir = null;
        let clickCerrar = null;
        let ultimoTextarea = null;
        let rangoSeleccion = null;
        let execCopyCalls = 0;

        const modal = { hidden: true, addEventListener() {}, querySelectorAll: () => [] };
        const btnCerrar = { focus() {}, addEventListener(t, fn) { if (t === 'click') clickCerrar = fn; } };
        const btnAbrir = { focus() {}, addEventListener(t, fn) { if (t === 'click') clickAbrir = fn; } };
        const nodos = {
            fechaBolivia: { textContent: '' },
            currentTime: { textContent: '' },
            countdown: { textContent: '' },
            progresoAgenda: { style: {} },
            donationModal: modal,
            btnCerrarDonacion: btnCerrar,
        };

        const doc = {
            hidden: false,
            body: { dataset: { enVivo: '0' }, classList: bodyCl, append() {} },
            documentElement: {
                classList: raizCl,
                getAttribute: () => 'dark',
                setAttribute() {},
                scrollHeight: 1200,
            },
            getElementById: (id) => nodos[id] || null,
            querySelector: () => null,
            querySelectorAll(sel) {
                if (sel === '#scheduleBody tr') {
                    scheduleQueries++;
                    return [];
                }
                if (sel === '[data-abrir-donacion]') return [btnAbrir];
                return [];
            },
            createElement(tag) {
                const el = {
                    tag,
                    value: '',
                    style: {},
                    removed: false,
                    setAttribute() {},
                    focus() {},
                    select() {},
                    setSelectionRange(a, b) { rangoSeleccion = [a, b]; },
                    remove() { el.removed = true; },
                };
                if (tag === 'textarea') ultimoTextarea = el;
                return el;
            },
            execCommand(cmd) {
                if (cmd === 'copy') {
                    execCopyCalls++;
                    return true;
                }
                return false;
            },
            addEventListener(t, fn) { (docListeners[t] ||= []).push(fn); },
        };
        const win = {
            matchMedia: () => ({ matches: false }),
            addEventListener(t, fn) { (winListeners[t] ||= []).push(fn); },
            scrollY: 0,
            pageYOffset: 0,
            innerHeight: 844,
        };

        vm.runInNewContext(jsSitio, {
            window: win,
            document: doc,
            localStorage: { setItem() {}, getItem: () => null },
            Date: FechaCtrl,
            setInterval: (fn) => { intervalFn = fn; return 1; },
            setTimeout: () => 1,
            clearTimeout() {},
            requestAnimationFrame: () => 1,
        });

        assert.equal(nodos.currentTime.textContent, '23:59:58');
        assert.equal(scheduleQueries, 1);

        // Mismo día BO: no vuelve a consultar el DOM de la tabla cada segundo
        nowMs += 1000;
        intervalFn();
        assert.equal(nodos.currentTime.textContent, '23:59:59');
        assert.equal(scheduleQueries, 1, 'cachea el día de Bolivia para evitar querySelectorAll cada segundo');

        // En segundo plano no trabaja el reloj; al volver actualiza de inmediato incluso cruzando medianoche BO
        doc.hidden = true;
        nowMs += 1000; // Sábado 26 dic 00:00:00 BO
        intervalFn();
        assert.equal(nodos.currentTime.textContent, '23:59:59');

        doc.hidden = false;
        for (const fn of docListeners.visibilitychange || []) fn();
        assert.equal(nodos.currentTime.textContent, '00:00:00');
        assert.equal(nodos.fechaBolivia.textContent, 'Sábado, 26 de diciembre');
        assert.equal(scheduleQueries, 2, 'recalcula la fila activa al cambiar el día en Bolivia');

        // Modal QR bloquea y restaura scroll de fondo
        clickAbrir();
        assert.equal(modal.hidden, false);
        assert.equal(bodyCl.contains('modal-abierto'), true);
        clickCerrar();
        assert.equal(modal.hidden, true);
        assert.equal(bodyCl.contains('modal-abierto'), false);

        // Copia segura sin navigator.clipboard (WebView TikTok / iOS): usa 16px y setSelectionRange
        const okCopia = await win.iudexCopiarTexto('ABCD-1234-EFGH');
        assert.equal(okCopia, true);
        assert.equal(execCopyCalls, 1);
        assert.equal(ultimoTextarea.style.fontSize, '16px', 'evita auto-zoom en iOS WKWebView al copiar');
        assert.deepEqual(rangoSeleccion, [0, 14]);
        assert.equal(ultimoTextarea.removed, true);
    });

    it('en comunidad.js evita peticiones solapadas, respeta segundo plano/offline y refresca en online y pageshow', async () => {
        const jsComunidad = fs.readFileSync(path.join(__dirname, '..', 'js', 'comunidad.js'), 'utf8');
        const pendientes = [];
        const eventosStudio = [];
        const docListeners = {};
        const winListeners = {};
        let intervalFn = null;

        const doc = {
            hidden: false,
            getElementById: (id) => (id === 'comunidad' ? {} : null),
            addEventListener(t, fn) { (docListeners[t] ||= []).push(fn); },
        };
        const nav = { onLine: true };
        const win = {
            addEventListener(t, fn) { (winListeners[t] ||= []).push(fn); },
            dispatchEvent(ev) { eventosStudio.push(ev.detail); },
        };
        class FakeCustomEvent {
            constructor(type, init) {
                this.type = type;
                this.detail = init && init.detail;
            }
        }
        const fetchMock = (url, opts) => new Promise((resolve) => {
            pendientes.push({ url, opts, resolve });
        });

        vm.runInNewContext(jsComunidad, {
            window: win,
            document: doc,
            navigator: nav,
            fetch: fetchMock,
            CustomEvent: FakeCustomEvent,
            AbortController,
            setInterval: (fn) => { intervalFn = fn; return 1; },
            setTimeout: () => 1,
            clearTimeout() {},
            JSON,
            Promise,
        });

        assert.equal(pendientes.length, 1);
        // Mientras la primera petición sigue pendiente (3G lento), el intervalo no apila otra
        intervalFn();
        assert.equal(pendientes.length, 1, 'no dispara peticiones solapadas mientras hay una en curso');

        pendientes[0].resolve({
            ok: true,
            json: async () => ({ conectado: true, en_vivo: true, ranking: null, regalos: [] }),
        });
        for (let i = 0; i < 6; i++) await Promise.resolve();
        assert.equal(eventosStudio.length, 1);
        assert.equal(eventosStudio[0].enVivo, true);

        // Oculto o sin red: no consulta en vano
        doc.hidden = true;
        intervalFn();
        assert.equal(pendientes.length, 1);

        doc.hidden = false;
        nav.onLine = false;
        intervalFn();
        assert.equal(pendientes.length, 1);

        // Al recuperar red o volver desde bfcache: consulta al instante
        nav.onLine = true;
        for (const fn of winListeners.online || []) fn();
        assert.equal(pendientes.length, 2, 'refresca Studio al volver la conexión');
        pendientes[1].resolve({ ok: true, json: async () => ({ conectado: true, en_vivo: false, ranking: null, regalos: [] }) });
        for (let i = 0; i < 6; i++) await Promise.resolve();

        for (const fn of winListeners.pageshow || []) fn({ persisted: true });
        assert.equal(pendientes.length, 3, 'refresca Studio al restaurar desde bfcache');
    });

    it('en cliente.js protege pantalla completa, segundo plano, joystick táctil, rotación, reconexión y memoria', () => {
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');

        let nowMs = 1000;
        let widthWrites = 0;
        let canvasW = 900;
        let canvasH = 560;
        const rectEscenario = { width: 390, height: 420, top: 40, bottom: 460, left: 0, right: 390 };
        const canvasListeners = {};
        const canvas = {
            get width() { return canvasW; },
            set width(v) { widthWrites++; canvasW = v; },
            get height() { return canvasH; },
            set height(v) { canvasH = v; },
            getContext: () => ({
                setTransform() {}, save() {}, restore() {}, clearRect() {},
                translate() {}, scale() {}, rotate() {}, beginPath() {}, fill() {}, stroke() {},
            }),
            getBoundingClientRect: () => ({ ...rectEscenario }),
            setPointerCapture() {},
            releasePointerCapture() {},
            addEventListener(t, fn) { (canvasListeners[t] ||= []).push(fn); },
            emit(t, ev = {}) { for (const fn of canvasListeners[t] || []) fn(ev); },
        };

        const escenario = mkEl({ getBoundingClientRect: () => ({ ...rectEscenario }) });
        const elHud = mkEl({ hidden: true, offsetTop: 6, offsetHeight: 56, offsetLeft: 6, offsetWidth: 378 });
        const btnPantalla = mkEl();
        const btnSalirFs = mkEl({ hidden: true });
        const btnSalirFsCapa = mkEl({ hidden: true });
        const elEntrada = mkEl({ hidden: false });
        const elTutorial = mkEl({ hidden: true });
        const elAvisoConexion = mkEl({ hidden: true });
        const elAvisoTitulo = mkEl();
        const elAvisoDetalle = mkEl();
        const elAvisoFs = mkEl({ hidden: true });
        const elAvisoFsTexto = mkEl();
        const btnReintentar = mkEl();
        const btnReintentarFs = mkEl();
        const formEntrar = mkEl();
        const inputApodoIni = mkEl({ value: 'ChispaBO' });
        const listaMejoras = mkEl();
        const listaAspectos = mkEl();
        const listaLogros = mkEl();
        const elEmotesBandeja = mkEl({ hidden: true });

        const mapaDom = {
            juegoCanvas: canvas,
            escenarioJuego: escenario,
            juegoHud: elHud,
            btnJuegoPantalla: btnPantalla,
            btnSalirFs,
            btnSalirFsCapa,
            juegoEntrada: elEntrada,
            juegoTutorial: elTutorial,
            juegoAvisoConexion: elAvisoConexion,
            juegoAvisoTitulo: elAvisoTitulo,
            juegoAvisoDetalle: elAvisoDetalle,
            juegoAvisoFs: elAvisoFs,
            juegoAvisoFsTexto: elAvisoFsTexto,
            btnJuegoReintentar: btnReintentar,
            btnJuegoReintentarFs: btnReintentarFs,
            formEntrarJuego: formEntrar,
            inputApodoInicial: inputApodoIni,
            listaMejoras,
            listaAspectos,
            listaLogros,
            emotesBandeja: elEmotesBandeja,
            cajaEstiloJuego: mkEl({ hidden: true }),
            listaMisiones: mkEl(),
            listaRankingJuego: mkEl(),
            juegoAvisos: mkEl(),
            hudPistaInicio: mkEl({ hidden: true }),
            juegoCelebracion: mkEl({ hidden: true }),
            hudObjetivoCaja: mkEl({ hidden: true }),
            hudObjetivoTexto: mkEl(),
            hudEmotesCaja: mkEl({ hidden: true }),
            btnEmotesAbrir: mkEl(),
            hudHabilidades: mkEl({ hidden: true }),
            btnHabImpulso: mkEl(),
            btnHabNova: mkEl(),
            hudTeclas: mkEl({ hidden: true }),
            errorEntrada: mkEl({ hidden: true }),
            juegoOnline: mkEl(),
        };

        const docListeners = {};
        const winListeners = {};
        const rafCola = [];
        const timeouts = new Map();
        let nextTimerId = 1;
        let blurCalls = 0;
        let ioCb = null;

        const sockets = [];
        const FakeWebSocket = crearFakeWsClass(sockets, 0);

        class FakeIntersectionObserver {
            constructor(cb) { ioCb = cb; }
            observe() {}
        }

        const doc = {
            hidden: false,
            fullscreenElement: null,
            activeElement: { blur() { blurCalls++; } },
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll: () => [],
            createElement: () => mkEl(),
            createTextNode: (t) => ({ textContent: t }),
            addEventListener(t, fn) { (docListeners[t] ||= []).push(fn); },
        };

        const sandbox = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1.5,
            innerHeight: 844,
            visualViewport: { width: 390, height: 520, offsetTop: 0, offsetLeft: 0, addEventListener() {} },
            localStorage: {
                getItem() { throw new Error('Almacenamiento bloqueado'); },
                setItem() { throw new Error('Almacenamiento bloqueado'); },
            },
            performance: { now: () => nowMs },
            WebSocket: FakeWebSocket,
            IntersectionObserver: FakeIntersectionObserver,
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }],
                SOMBREROS: ['ninguno'],
                AURAS: ['ninguna'],
                MASCOTAS: ['ninguna'],
                indiceColor: () => 0,
                indiceDe: () => 0,
                dibujarPreviewChispin() {},
                dibujarFondoMundo() {},
                dibujarMinimapa() {},
                dibujarJoystick() {},
                dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener(t, fn) { (winListeners[t] ||= []).push(fn); },
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {},
            setTimeout: (fn, ms) => { const id = nextTimerId++; timeouts.set(id, { fn, ms }); return id; },
            clearTimeout: (id) => { timeouts.delete(id); },
            setInterval: () => nextTimerId++,
            clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sandbox.window = sandbox;

        vm.runInNewContext(jsCliente, sandbox);

        // 1) Pantalla completa ANTES de iniciar sesión muestra botón de salida y sincroniza visualViewport
        btnPantalla.emit('click');
        assert.equal(escenario.classList.contains('pantalla-completa'), true);
        assert.equal(btnSalirFsCapa.hidden, false, 'permite salir de pantalla completa antes de entrar al juego');
        assert.equal(escenario.style.props['--vv-alto'], '520px', 'ajusta altura al visualViewport en TikTok/iOS');
        btnSalirFsCapa.emit('click');
        assert.equal(escenario.classList.contains('pantalla-completa'), false);
        assert.equal(btnSalirFsCapa.hidden, true);
        assert.equal(escenario.style.props['--vv-alto'], undefined);

        // 2) No reasigna el respaldo del canvas (GPU) si el tamaño no cambió
        const writesIniciales = widthWrites;
        for (const fn of winListeners.resize || []) fn();
        while (rafCola.length) rafCola.shift()();
        assert.equal(widthWrites, writesIniciales, 'no limpia ni realoja el canvas cuando las dimensiones no cambian');

        rectEscenario.width = 780;
        rectEscenario.height = 295;
        for (const fn of winListeners.orientationchange || []) fn();
        while (rafCola.length) rafCola.shift()();
        assert.equal(widthWrites, writesIniciales + 1, 'redimensiona el canvas tras rotar pantalla');

        // 3) Token en memoria (localStorage bloqueado) + bienvenida en segundo plano pausa + volver fuera de vista no despausa
        formEntrar.emit('submit', { preventDefault() {} });
        assert.equal(sockets.length, 1);
        const ws1 = sockets[0];
        ws1.readyState = FakeWebSocket.OPEN;
        ws1.emit('open');

        const catalogoMin = {
            mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40,
            mejoras: [{ id: 'fuerza', nombre: 'Fuerza', desc: '+6%', maxNivel: 5, costos: [25, 55, 110, 195, 315], porNivel: 0.06 }],
            estilos: [{ id: 'cazador', nombre: 'Cazador', rol: 'Ofensivo', desc: '+18%' }],
            zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
            bonoEquipo: [{ aliados: 0, etiqueta: '' }],
            aspectos: { color: [{ id: 'turquesa', nombre: 'Turquesa', hex: '#2dd4c5', req: { tipo: 'gratis' } }], sombrero: [], aura: [], mascota: [] },
            emotes: [{ id: 'hola', texto: '¡Hola!' }],
            logros: [{ id: 'primer_cristal', titulo: 'Primer Destello', desc: 'Recoge 1', campo: 'cristales', meta: 1, chispas: 15 }],
            rachaRecompensas: [{ dia: 1, chispas: 15, xp: 0, etiqueta: '+15 ✨' }],
        };
        const perfilMin = {
            id: 1, apodo: 'ChispaBO', nivel: 1, xp: 10, xpSiguiente: 85, chispas: 30, estilo: null,
            mejoras: { fuerza: 0 },
            desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
            equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
            racha: { actual: 1, mejor: 1 },
            cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
            misiones: [{ id: 'cristales', titulo: 'Recoge cristales', actual: 1, meta: 20, chispas: 35, completada: false }],
            logros: [], stats: { cristales: 1, monstruos: 0 },
            atributos: { danio: 18, maxHp: 100, velocidad: 185, iman: 46, recargaPct: 0 },
        };
        const rankingsMin = { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null };

        doc.hidden = true;
        ws1.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida',
                enVivo: false,
                token: 'tok-en-memoria-123456789012345678901234567890',
                catalogo: catalogoMin,
                perfil: perfilMin,
                rankings: rankingsMin,
            }),
        });
        assert.equal(blurCalls, 1, 'oculta el teclado móvil al entrar en la arena');
        assert.equal(ws1.sent.some((m) => m.t === 'pausa' && m.v === true), true, 'pausa en servidor si bienvenida llega en segundo plano');

        // Al volver de otra app estando fuera de pantalla, NO despausa al jugador
        rectEscenario.top = -600;
        rectEscenario.bottom = -180;
        ioCb([{ isIntersecting: false }]);
        doc.hidden = false;
        for (const fn of docListeners.visibilitychange || []) fn();
        assert.equal(ws1.sent.some((m) => m.t === 'pausa' && m.v === false), false, 'no despausa si el juego está fuera de vista');

        // Al volver a la vista del juego sí despausa
        rectEscenario.top = 40;
        rectEscenario.bottom = 460;
        ioCb([{ isIntersecting: true }]);
        assert.equal(ws1.sent.some((m) => m.t === 'pausa' && m.v === false), true);

        // 4) Render perezoso de pestañas: múltiples paquetes de perfil no reconstruyen pestañas ocultas
        const mejorasAntes = listaMejoras.replaceCount;
        for (let i = 0; i < 3; i++) {
            ws1.emit('message', { data: JSON.stringify({ t: 'perfil', perfil: perfilMin }) });
        }
        assert.equal(listaMejoras.replaceCount, mejorasAntes + 3);
        assert.equal(listaAspectos.replaceCount, 0, 'no reconstruye DOM de Aspectos mientras está oculto');
        assert.equal(listaLogros.replaceCount, 0, 'no reconstruye DOM de Logros mientras está oculto');

        // 5) Joystick táctil no queda pegado ante lostpointercapture ni rotación
        canvas.emit('pointerdown', { pointerId: 7, pointerType: 'touch', clientX: 100, clientY: 200, preventDefault() {} });
        canvas.emit('pointermove', { pointerId: 7, clientX: 152, clientY: 200 });
        nowMs += 200;
        ws1.sent.length = 0;
        canvas.emit('lostpointercapture', { pointerId: 7 });
        assert.deepEqual(ws1.sent[0], { t: 'in', dx: 0, dy: 0 }, 'suelta joystick al perder captura táctil');

        canvas.emit('pointerdown', { pointerId: 8, pointerType: 'touch', clientX: 100, clientY: 200, preventDefault() {} });
        canvas.emit('pointermove', { pointerId: 8, clientX: 152, clientY: 200 });
        ws1.sent.length = 0;
        for (const fn of winListeners.orientationchange || []) fn();
        assert.deepEqual(ws1.sent[0], { t: 'in', dx: 0, dy: 0 }, 'suelta joystick al rotar el teléfono');

        // 6) Pantalla completa muestra aviso de desconexión, conserva token en memoria y resiste cierre tardío del socket viejo
        btnPantalla.emit('click');
        assert.equal(btnSalirFs.hidden, false);
        assert.equal(btnSalirFsCapa.hidden, true);
        ws1.readyState = FakeWebSocket.CLOSED;
        ws1.emit('close', { code: 1006 });
        assert.equal(elAvisoFs.hidden, false, 'muestra aviso de desconexión dentro de pantalla completa');

        btnReintentarFs.emit('click');
        assert.equal(sockets.length, 2);
        const ws2 = sockets[1];
        ws2.readyState = FakeWebSocket.OPEN;
        ws2.emit('open');
        assert.equal(elAvisoFs.hidden, true);
        assert.deepEqual(ws2.sent[0], { t: 'hola', token: 'tok-en-memoria-123456789012345678901234567890' }, 'reconecta usando token en memoria si localStorage falla');

        // Un cierre tardío de ws1 no debe tumbar la conexión activa ws2
        ws1.emit('close', { code: 1006 });
        assert.equal(elAvisoFs.hidden, true, 'ignora eventos close de sockets reemplazados');

        // Sin internet espera; al volver online reconecta de inmediato
        sandbox.navigator.onLine = false;
        for (const fn of winListeners.offline || []) fn();
        ws2.readyState = FakeWebSocket.CLOSED;
        ws2.emit('close', { code: 1006 });
        assert.equal(sockets.length, 2);
        sandbox.navigator.onLine = true;
        for (const fn of winListeners.online || []) fn();
        assert.equal(sockets.length, 3, 'reconecta automáticamente al volver la señal móvil');
    });

    it('evita auto-zoom en inputs iOS/TikTok, evita 100vh en pantalla completa y desplaza minimapa por safe-area', () => {
        const cssJuego = fs.readFileSync(path.join(__dirname, '..', 'css', 'juego.css'), 'utf8');
        const vistaJuego = fs.readFileSync(path.join(__dirname, '..', 'vistas', 'secciones', 'juego.php'), 'utf8');
        const codigoArte = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'arte.js'), 'utf8');

        assert.match(cssJuego, /\.juego-form input,\s*\.cuenta-form input\s*\{[^}]*font-size:\s*16px/s, 'inputs con 16px evitan auto-zoom en iOS/TikTok');
        const mFs = cssJuego.match(/\.escenario-juego\.pantalla-completa\s*\{([^}]*)\}/);
        assert.ok(mFs);
        assert.doesNotMatch(mFs[1], /100vh/, 'pantalla completa no usa 100vh que desborda en WebView de TikTok');
        assert.match(mFs[1], /--vv-alto/, 'pantalla completa usa altura visualViewport cuando está disponible');

        assert.match(vistaJuego, /id="btnSalirFsCapa"/);
        assert.match(vistaJuego, /id="juegoAvisoFs"/);
        assert.equal(vistaJuego.includes('<td'), false, 'juego.php no agrega ninguna celda <td>');

        const sandbox = { window: {}, Math, Number };
        vm.runInNewContext(codigoArte, sandbox);
        const Arte = sandbox.window.ValleArte;
        const centros = [];
        const noop = () => {};
        const ctx = {
            save: noop, restore: noop, beginPath: noop, fill: noop, stroke: noop,
            clip: noop, fillRect: noop,
            arc(x, y, r) { centros.push({ x, y, r }); },
        };
        Arte.dibujarMinimapa(ctx, 780, 295, 1150, { x: 0, y: 0 }, new Map(), new Map(), null, false, 50, 1.0, null, 0);
        const xSinMargen = centros[0].x;
        centros.length = 0;
        Arte.dibujarMinimapa(ctx, 780, 295, 1150, { x: 0, y: 0 }, new Map(), new Map(), null, false, 50, 1.0, null, 36);
        assert.equal(centros[0].x, xSinMargen - 36, 'margenDer desplaza el minimapa fuera del recorte safe-area');
    });
});

describe('Arte enriquecido de Valle Chispa: personajes, monstruos, zonas, efectos y menús', () => {
    function crearCtxCompleto() {
        const noop = () => {};
        let gradRadialCalls = 0;
        let gradLinealCalls = 0;
        let arcCalls = 0;
        const mkGrad = () => ({ addColorStop: noop });
        const ctx = {
            save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
            beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
            quadraticCurveTo: noop, fill: noop, stroke: noop, clip: noop,
            fillRect: noop, strokeRect: noop, setLineDash: noop, clearRect: noop,
            fillText: noop, strokeText: noop,
            measureText: (s) => ({ width: String(s).length * 7 }),
            createRadialGradient(x0, y0, r0, x1, y1, r1) {
                if (!Number.isFinite(r0) || !Number.isFinite(r1) || r0 < 0 || r1 <= 0) {
                    throw new RangeError('gradiente radial inválido');
                }
                gradRadialCalls++;
                return mkGrad();
            },
            createLinearGradient(x0, y0, x1, y1) {
                if (!Number.isFinite(x0) || !Number.isFinite(x1)) {
                    throw new RangeError('gradiente lineal inválido');
                }
                gradLinealCalls++;
                return mkGrad();
            },
            arc(x, y, r) {
                if (!Number.isFinite(r) || r < 0) throw new RangeError(`radio inválido en arc: ${r}`);
                arcCalls++;
            },
            ellipse(x, y, rx, ry) {
                if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx < 0 || ry < 0) {
                    throw new RangeError(`radio inválido en ellipse: ${rx}, ${ry}`);
                }
            },
            conteo() {
                return { gradRadialCalls, gradLinealCalls, arcCalls };
            },
        };
        return ctx;
    }

    it('renderiza todas las expresiones, sombreros, auras, mascotas, monstruos, jefes, proyectiles y miniaturas sin shadowBlur', () => {
        const codigoArte = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'arte.js'), 'utf8');
        const codigoCliente = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'cliente.js'), 'utf8');

        assert.equal(/shadowBlur\s*=/.test(codigoArte), false, 'arte.js no usa shadowBlur costoso en móvil');
        assert.equal(/shadowBlur\s*=/.test(codigoCliente), false, 'cliente.js no usa shadowBlur costoso en móvil');

        const sandbox = { window: {}, Math, Number };
        vm.runInNewContext(codigoArte, sandbox);
        const Arte = sandbox.window.ValleArte;
        const ctx = crearCtxCompleto();

        // dibujarEstrella valida radios positivos y dibuja estrellas válidas
        assert.equal(Arte.dibujarEstrella(ctx, 0, 0, 4, -5, 2), false);
        assert.equal(Arte.dibujarEstrella(ctx, 0, 0, 4, NaN, 2), false);
        assert.equal(Arte.dibujarEstrella(ctx, 10, 10, 5, 12, 5, 0.3), true);

        // Las 5 zonas (Plaza, Bosque, Forja, Cima y Lago) con cámara enfocada en cada una
        const camaras = [[0, 0], [-500, -470], [500, -470], [-500, 470], [500, 470]];
        for (const [cx, cy] of camaras) {
            assert.doesNotThrow(() => {
                Arte.dibujarFondoMundo(ctx, cx, cy, 390, 460, 1150, 2.4, cx === 0, 0.85);
            });
        }

        // Expresiones del Chispín: caminando, impulso, parpadeo, poca vida, combo, AFK y KO
        const estadosChispin = [
            { flags: 0, mov: 0.9, dirX: 1, dirY: 0, hp: 100, mhp: 100, combo: 0, estilo: 'cazador' },
            { flags: 2, mov: 1, dirX: 0.7, dirY: -0.7, hp: 90, mhp: 100, combo: 4, estilo: 'explorador' },
            { flags: 0, mov: 0, dirX: 0, dirY: 0, hp: 20, mhp: 100, combo: 0, estilo: 'guardian' },
            { flags: 16, mov: 0, dirX: 0, dirY: 0, hp: 100, mhp: 100, combo: 0 },
            { flags: 1, mov: 0, dirX: 0, dirY: 0, hp: 0, mhp: 100, combo: 0 },
        ];
        for (const [idx, est] of estadosChispin.entries()) {
            assert.doesNotThrow(() => {
                Arte.dibujarChispin(ctx, 0, 0, {
                    id: idx + 1,
                    apodo: 'ChispaAndina',
                    nivel: 7,
                    colorIdx: idx % Arte.COLORES.length,
                    sombreroIdx: idx % Arte.SOMBREROS.length,
                    auraIdx: idx % Arte.AURAS.length,
                    mascotaIdx: idx % Arte.MASCOTAS.length,
                    esYo: true,
                    aliadosCerca: 2,
                    emoteTexto: '¡Buen equipo!',
                    ...est,
                }, idx === 0 ? 4.0 : 2.5);
            });
        }

        // Los 5 monstruos en normal, cargando y activo + Coloso Umbral y Dorado en todas las banderas
        for (let tipo = 0; tipo <= 4; tipo++) {
            for (const fl of [0, 1, 2]) {
                assert.doesNotThrow(() => Arte.dibujarMonstruo(ctx, 20, -10, tipo, 30, 80, fl, 3.1));
            }
        }
        for (const dorado of [false, true]) {
            for (const fl of [0, 1, 2, 4, 7]) {
                assert.doesNotThrow(() => Arte.dibujarJefe(ctx, 0, 0, dorado, 300, 1000, fl, 3.1));
            }
        }

        // Proyectiles con y sin estela direccional + cristales de los 3 tipos
        assert.doesNotThrow(() => {
            Arte.dibujarProyectil(ctx, 10, 20, 8, -4, false, 1.2);
            Arte.dibujarProyectil(ctx, 10, 20, 0, 0, true, 1.2);
            for (const tipo of [0, 1, 2]) Arte.dibujarCristal(ctx, tipo * 30, 0, tipo, 1.8);
        });

        // Miniaturas de Aspectos para cada sombrero, aura y mascota (y tolerancia sin getContext)
        const fakeCanvas = { width: 44, height: 44, getContext: () => ctx };
        for (const id of Arte.SOMBREROS) assert.doesNotThrow(() => Arte.dibujarMiniAspecto(fakeCanvas, 'sombrero', id, 0.8));
        for (const id of Arte.AURAS) assert.doesNotThrow(() => Arte.dibujarMiniAspecto(fakeCanvas, 'aura', id, 0.8));
        for (const id of Arte.MASCOTAS) assert.doesNotThrow(() => Arte.dibujarMiniAspecto(fakeCanvas, 'mascota', id, 0.8));
        assert.doesNotThrow(() => Arte.dibujarMiniAspecto({ width: 44, height: 44 }, 'mascota', 'buhito', 0.8));

        const stats = ctx.conteo();
        assert.ok(stats.gradRadialCalls > 0 && stats.gradLinealCalls > 0, 'aprovecha gradientes Canvas 2D cuando el contexto los soporta');
    });

    it('pinta miniaturas de aspectos, iconos de mejoras, estilos con color y podio de ranking en cliente.js', () => {
        const jsArte = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'arte.js'), 'utf8');
        const jsCliente = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'cliente.js'), 'utf8');
        const cssJuego = fs.readFileSync(path.join(__dirname, '..', 'css', 'juego.css'), 'utf8');

        const arteSandbox = { window: {}, Math, Number };
        vm.runInNewContext(jsArte, arteSandbox);
        const ArteReal = arteSandbox.window.ValleArte;

        const miniCalls = [];
        let proyectilCalls = 0;
        const ArteSpy = {
            ...ArteReal,
            dibujarMiniAspecto(c, cat, id, t) {
                miniCalls.push({ cat, id });
                return ArteReal.dibujarMiniAspecto(c, cat, id, t);
            },
            dibujarProyectil(ctx, x, y, vx, vy, dorado, t) {
                proyectilCalls++;
                return ArteReal.dibujarProyectil(ctx, x, y, vx, vy, dorado, t);
            },
        };

        const ctxJuego = crearCtxCompleto();
        ctxJuego.setTransform = () => {};
        const canvas = {
            width: 900,
            height: 560,
            getContext: () => ctxJuego,
            getBoundingClientRect: () => ({ width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 }),
            setPointerCapture() {},
            releasePointerCapture() {},
            addEventListener() {},
        };

        const listaMejoras = mkEl('div');
        const cajaEstilo = mkEl('div', { hidden: true });
        const listaAspectos = mkEl('div');
        const listaRanking = mkEl('ol');
        const tabMejoras = mkEl('button', { dataset: { tab: 'mejoras' } });
        const tabAspectos = mkEl('button', { dataset: { tab: 'aspectos' } });
        const tabRanking = mkEl('button', { dataset: { tab: 'ranking' } });
        const subColor = mkEl('button', { dataset: { cat: 'color' } });
        const subSombrero = mkEl('button', { dataset: { cat: 'sombrero' } });

        const mapaDom = {
            juegoCanvas: canvas,
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 }) }),
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoEntrada: mkEl('div', { hidden: false }),
            juegoTutorial: mkEl('div', { hidden: true }),
            formEntrarJuego: mkEl('form'),
            inputApodoInicial: mkEl('input', { value: 'Andino' }),
            listaMejoras,
            cajaEstiloJuego: cajaEstilo,
            listaAspectos,
            listaRankingJuego: listaRanking,
            listaMisiones: mkEl('div'),
            listaLogros: mkEl('div'),
            juegoAvisos: mkEl('div'),
            hudPistaInicio: mkEl('div', { hidden: true }),
            juegoCelebracion: mkEl('div', { hidden: true }),
            hudObjetivoCaja: mkEl('div', { hidden: true }),
            hudObjetivoTexto: mkEl('button'),
            hudEmotesCaja: mkEl('div', { hidden: true }),
            btnEmotesAbrir: mkEl('button'),
            emotesBandeja: mkEl('div', { hidden: true }),
            hudHabilidades: mkEl('div', { hidden: true }),
            btnHabImpulso: mkEl('button'),
            btnHabNova: mkEl('button'),
            hudTeclas: mkEl('div', { hidden: true }),
            errorEntrada: mkEl('p', { hidden: true }),
            juegoOnline: mkEl('strong'),
            previewEntrada: { width: 96, height: 96, getContext: () => ctxJuego },
            previewAspecto: { width: 112, height: 112, getContext: () => ctxJuego },
        };

        const sockets = [];
        const FakeWebSocket = crearFakeWsClass(sockets, 1);

        const rafCola = [];
        let ioCb = null;
        const doc = {
            hidden: false,
            fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll(sel) {
                if (sel === '.juego-tab') return [tabMejoras, tabAspectos, tabRanking];
                if (sel === '#aspectosSubtabs .subtab-btn') return [subColor, subSombrero];
                return [];
            },
            createElement(tag) {
                const el = mkEl(tag);
                if (tag === 'canvas') {
                    el.width = 44;
                    el.height = 44;
                    el.getContext = () => crearCtxCompleto();
                }
                return el;
            },
            createElementNS(_ns, tag) { return mkEl(tag); },
            createTextNode: (t) => ({ textContent: t }),
            addEventListener() {},
        };

        const sandbox = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => 2000 },
            WebSocket: FakeWebSocket,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: ArteSpy,
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            matchMedia: () => ({ matches: false }),
            addEventListener() {},
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {},
            setTimeout: () => 1,
            clearTimeout() {},
            setInterval: () => 1,
            clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sandbox.window = sandbox;

        vm.runInNewContext(jsCliente, sandbox);

        mapaDom.formEntrarJuego.emit('submit', { preventDefault() {} });
        const ws = sockets[0];
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida',
                enVivo: false,
                token: 'tok-arte-123456789012345678901234567890',
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40,
                    mejoras: [{ id: 'fuerza', nombre: 'Fuerza', desc: '+6%', maxNivel: 5, costos: [25, 55, 110, 195, 315], porNivel: 0.06 }],
                    estilos: [{ id: 'cazador', nombre: 'Cazador Chispa', rol: 'Ofensivo', desc: '+18%', color: '#ff8419' }],
                    zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                    aspectos: {
                        color: [{ id: 'turquesa', nombre: 'Turquesa', hex: '#2dd4c5', hex2: '#0f766e', req: { tipo: 'gratis' } }],
                        sombrero: [
                            { id: 'ninguno', nombre: 'Sin sombrero', req: { tipo: 'gratis' } },
                            { id: 'chullo', nombre: 'Gorro Andino', req: { tipo: 'chispas', valor: 110 } },
                        ],
                        aura: [],
                        mascota: [],
                    },
                    emotes: [{ id: 'hola', texto: '¡Hola!' }],
                    logros: [],
                    rachaRecompensas: [{ dia: 1, chispas: 15, xp: 0, etiqueta: '+15 ✨' }],
                },
                perfil: {
                    id: 1, apodo: 'Andino', nivel: 5, xp: 10, xpSiguiente: 335, chispas: 200, estilo: null,
                    mejoras: { fuerza: 1 },
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 5, monstruos: 2 },
                    atributos: { danio: 19, maxHp: 100, velocidad: 185, iman: 46, recargaPct: 0 },
                },
                rankings: {
                    semana: '2026-W52',
                    semanal: [
                        { id: 1, puesto: 1, apodo: 'Andino', nivel: 5, xp: 900, color: 'turquesa' },
                        { id: 2, puesto: 2, apodo: 'Sol', nivel: 4, xp: 700, color: 'naranja' },
                        { id: 3, puesto: 3, apodo: 'Luna', nivel: 3, xp: 500, color: 'amatista' },
                    ],
                    historico: [], miPosSemanal: 1, miPosHistorica: 1,
                },
            }),
        });

        // Mejoras y Estilos con identidad propia
        assert.equal(listaMejoras.children[0].attrs['data-mejora'], 'fuerza');
        const estiloBtn = cajaEstilo.children[1].children[0];
        assert.equal(estiloBtn.style.props['--estilo-col'], '#ff8419');

        // Aspectos: al cambiar a Sombreros pinta miniaturas Canvas reales
        tabAspectos.click();
        subSombrero.click();
        assert.deepEqual(miniCalls, [{ cat: 'sombrero', id: 'ninguno' }, { cat: 'sombrero', id: 'chullo' }]);

        // Ranking: asigna clases de podio a puestos 1, 2 y 3
        tabRanking.click();
        assert.match(listaRanking.children[0].className, /\bpuesto-1\b/);
        assert.match(listaRanking.children[1].className, /\bpuesto-2\b/);
        assert.match(listaRanking.children[2].className, /\bpuesto-3\b/);

        // Instantánea con eventos variados + ejecución de un cuadro completo de renderizado
        ioCb([{ isIntersecting: true }]);
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', lv: 1, on: 4, bi: 0,
                me: [10, 20, 80, 100, 0, 0, 2, 4, 1, 1],
                ps: [[2, 60, 40, 100, 100, 0]],
                ms: [[10, 4, 90, 30, 40, 64, 1]],
                cs: [[1, 2, 40, 15]],
                prs: [[7, 70, 20, 1]],
                j: [99, 1, 0, 0, 450, 1000, 3],
                ev: [
                    { tipo: 'b', x: 10, y: 20, tx: 90, ty: 30, c: 0, pid: 1 },
                    { tipo: 'h', x: 90, y: 30, d: 35, crit: 1, pid: 1 },
                    { tipo: 'n', x: 10, y: 20, r: 195, rc: 260, pid: 1 },
                    { tipo: 't', x: 0, y: 0, r: 120, ms: 900, dorado: 1 },
                    { tipo: 'tl', x: 0, y: 0, tx: 160, ty: 20, w: 60, ms: 900, dorado: 1 },
                    { tipo: 'jko', x: 0, y: 0, dorado: 1 },
                ],
            }),
        });
        const arcsAntes = ctxJuego.conteo().arcCalls;
        assert.doesNotThrow(() => {
            const pendientes = rafCola.splice(0, rafCola.length);
            for (const fn of pendientes) fn();
        });
        assert.ok(ctxJuego.conteo().arcCalls > arcsAntes, 'el bucle cuadro() dibuja la escena completa sin abortar');
        assert.ok(proyectilCalls >= 1, 'los proyectiles enemigos usan Arte.dibujarProyectil');

        // CSS de menús y HUD enriquecidos
        assert.match(cssJuego, /\.aspecto-mini\s*\{/);
        assert.match(cssJuego, /\.mejora-icono-fuerza\s*\{/);
        assert.match(cssJuego, /\.ranking-juego-item\.puesto-1\s*\{/);
        assert.match(cssJuego, /\.barra-vida\.critica\s+\.barra-relleno\s*\{/);
        assert.match(cssJuego, /html\[data-theme="light"\]\s+\.estilo-icono-caja,\s*html\[data-theme="light"\]\s+\.estilo-rol\s*\{/);
    });
});

describe('Cacería de servidor y guardado: concurrencia, corrupción, trampas, fugas y reinicios', () => {
    it('leerEstadoStudio lee fotos reales completas de Studio (>64 claves y >64 KiB) y rechaza recibido inválido', () => {
        const dir = carpetaTemporal();
        try {
            const archivo = path.join(dir, 'studio.json');
            const entradas = Array.from({ length: 10 }, (_, i) => ({
                puesto: i + 1,
                nombre: `Jugador_${i + 1}`,
                plataforma: 'tiktok',
                avatar: `https://img.ejemplo/avatar-${i + 1}-${'a'.repeat(400)}.png`,
                valor: 1000 - i * 10,
            }));
            const fotoCompleta = {
                recibido: 2000,
                en_vivo: true,
                ranking: {
                    likes: { hoy: entradas, semana: entradas, mes: entradas, total: entradas },
                    diamantes: { hoy: entradas, semana: entradas, mes: entradas, total: entradas },
                },
                regalos: Array.from({ length: 60 }, (_, i) => ({
                    regalo: `Regalo ${i + 1}`,
                    diamantes: i + 1,
                    imagen: `https://img.ejemplo/regalo-${i + 1}-${'b'.repeat(400)}.png`,
                    cantidad: 1,
                    que: `Efecto divertido número ${i + 1} en directo`,
                })),
            };
            const jsonCompleto = JSON.stringify(fotoCompleta);
            assert.ok(Buffer.byteLength(jsonCompleto, 'utf8') > 65536, 'la foto real supera 64 KiB');
            fs.writeFileSync(archivo, jsonCompleto);

            const leido = leerEstadoStudio(archivo, (2000 + 30) * 1000);
            assert.deepEqual(leido, { conectado: true, enVivo: true }, 'debe activar enVivo con rankings y regalos reales');

            fs.writeFileSync(archivo, JSON.stringify({ recibido: 0, en_vivo: true }));
            assert.deepEqual(leerEstadoStudio(archivo, 100 * 1000), { conectado: false, enVivo: false });
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('ControladorIp impide que una IP abusiva agote la cuota global del resto y limpia listas globales', () => {
        const ctrl = new ControladorIp(4, 2, 60000, 2, 60000, {
            maxHandshakesPorIp: 2,
            ventanaHandshakeMs: 10000,
            maxHandshakesGlobales: 5,
            ventanaHandshakeGlobalMs: 10000,
            maxCreacionesGlobales: 5,
            maxRecupGlobales: 5,
            ventanaRecupGlobalMs: 60000,
        });

        for (let i = 0; i < 15; i++) {
            ctrl.permitirHandshake('10.0.0.1', 1000 + i);
            ctrl.permitirCreacionCuenta('10.0.0.1', 1000 + i);
            ctrl.permitirRecuperacion('10.0.0.1', 1000 + i);
        }

        // Otra IP legítima sigue pudiendo entrar, crear cuenta y recuperar su progreso
        assert.equal(ctrl.permitirHandshake('10.0.0.2', 2000), true);
        assert.equal(ctrl.permitirCreacionCuenta('10.0.0.2', 2000), true);
        assert.equal(ctrl.permitirRecuperacion('10.0.0.2', 2000), true);

        // Limpieza poda también los arreglos globales sin fugas
        ctrl.limpiar(80000);
        assert.equal(ctrl.handshakesGlobales.length, 0);
        assert.equal(ctrl.creacionesGlobales.length, 0);
        assert.equal(ctrl.recupGlobales.length, 0);

        // validarOrigen tolera barra final en JUEGO_ORIGENES
        assert.equal(
            validarOrigen({ headers: { origin: 'https://iudexweb.cerice360.com', host: 'interno' } }, ['https://iudexweb.cerice360.com/']),
            true
        );
    });

    it('AlmacenJuego bloquea evasión de checksum, cuarentena corrupción total, sanea valores extremos y protege locks', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const a1 = new AlmacenJuego({ carpeta: dir });
            a1.cargar();
            const { cuenta, codigoRecuperacion } = a1.crearCuenta('Guerrero', ahora);
            cuenta.chispas = 90;
            assert.equal(a1.guardarAhora(ahora), true);
            cuenta.chispas = 180;
            assert.equal(a1.guardarAhora(ahora + 1000), true);

            // Evasión con checksum vacío "" o null debe rechazarse y restaurar desde .bak marcando auto-reparación
            fs.writeFileSync(a1.archivo, JSON.stringify({ version: 1, checksum: '', siguienteId: 2, cuentas: {} }));
            const a2 = new AlmacenJuego({ carpeta: dir });
            assert.equal(a2.cargar(), true);
            assert.equal(a2.obtenerPorId(cuenta.id).chispas, 90);
            assert.equal(a2.sucio, true, 'marca sucio para reparar juego.json automáticamente');
            assert.equal(a2.urgenteGuardar, true);
            assert.ok(a2.recuperarPorCodigo(codigoRecuperacion, ahora + 2000), 'recuperación sigue intacta tras restaurar .bak');

            // Lock vacío recién creado (< 2s) no se rompe prematuramente, y _liberarLock no borra lock ajeno
            fs.writeFileSync(a2.archivoLock, '');
            assert.equal(a2.guardarAhora(ahora + 3000), false, 'no rompe un lock vacío recién abierto por otro proceso');
            // Backoff de guardarSiSucio evita martillar el disco cada 50ms cuando hay contención
            assert.equal(a2.guardarSiSucio(ahora + 4500), false);
            fs.unlinkSync(a2.archivoLock);
            assert.equal(a2.guardarSiSucio(ahora + 4600), false, 'respeta ventana de reintento tras bloqueo');
            assert.equal(a2.guardarSiSucio(ahora + 5600), true, 'reintenta y repara juego.json al cumplirse la ventana');

            // _liberarLock nunca elimina un lock que pertenece a otro proceso/token
            a2._lockTokenActual = 'mi-token-propio';
            fs.writeFileSync(a2.archivoLock, 'otro-token-activo\n');
            a2._liberarLock();
            assert.equal(fs.existsSync(a2.archivoLock), true, '_liberarLock no borra un lock ajeno');
            fs.unlinkSync(a2.archivoLock);

            // Temporales huérfanos de PID inexistente se limpian, pero uno de PID vivo reciente se conserva
            const pidVivo = process.ppid > 0 && process.ppid !== process.pid ? process.ppid : 1;
            const tmpMuerto = path.join(dir, 'juego.json.99999999.aabbccddeeff.tmp');
            const tmpVivo = path.join(dir, `juego.json.${pidVivo}.aabbccddeeff.tmp`);
            fs.writeFileSync(tmpMuerto, '{}');
            fs.writeFileSync(tmpVivo, '{}');
            a2._limpiarTemporalesHuerfanos();
            assert.equal(fs.existsSync(tmpMuerto), false, 'limpia temporal huérfano de proceso muerto');
            assert.equal(fs.existsSync(tmpVivo), true, 'no borra temporal activo de otro proceso vivo');
            fs.unlinkSync(tmpVivo);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }

        // Cuarentena cuando tanto juego.json como .bak están corruptos/ausentes (no destruye evidencia)
        const dirCorr = carpetaTemporal();
        try {
            const aCorr = new AlmacenJuego({ carpeta: dirCorr });
            fs.writeFileSync(aCorr.archivo, '{json truncado por apagón');
            assert.equal(aCorr.cargar(), false);
            assert.equal(fs.existsSync(aCorr.archivo), false);
            const cuarentenas = fs.readdirSync(dirCorr).filter((n) => n.startsWith('juego.json.corrupto.'));
            assert.equal(cuarentenas.length, 1, 'aparta el archivo corrupto en cuarentena antes de arrancar limpio');

            // Archivo legado sin checksum pero con números extremos, logros falsos y duplicados no cuelga el servidor
            const hash1 = 'a'.repeat(64);
            const hashRec = 'b'.repeat(64);
            fs.writeFileSync(aCorr.archivo, JSON.stringify({
                version: 1,
                siguienteId: 1e30,
                cuentas: {
                    '1': {
                        id: 1,
                        apodo: 'Extremo',
                        tokenHash: hash1,
                        recupHash: hashRec,
                        nivel: 1e20,
                        xp: 1e300,
                        xpTotal: 1e300,
                        chispas: -50,
                        logros: ['primer_cristal', 'logro_inventado_basura'],
                        racha: { actual: 5, mejor: 1, ultimoDia: 'no-es-fecha' },
                        diario: { dia: 'basura', progreso: { cristales: 1e300 }, reclamadas: ['cristales', 'falsa'] },
                        semanal: { semana: 'invalida', xp: 1e300 },
                    },
                    'dup': {
                        id: 1,
                        apodo: 'Duplicado',
                        tokenHash: 'c'.repeat(64),
                        recupHash: hashRec,
                    },
                },
            }));
            assert.equal(aCorr.cargar(), true);
            assert.equal(aCorr.cuentas.size, 1, 'ignora cuentas con ID duplicado');
            const c = aCorr.obtenerPorId(1);
            assert.ok(c.nivel <= 9999 && Number.isFinite(c.xp) && c.xp <= 1e12);
            assert.equal(c.chispas, 0);
            assert.deepEqual(c.logros, ['primer_cristal']);
            assert.equal(c.racha.mejor, 5, 'mejor racha nunca queda por debajo de actual');
            assert.equal(c.racha.ultimoDia, '');
            assert.ok(Number.isSafeInteger(aCorr.siguienteId) && aCorr.siguienteId >= 2);
            assert.doesNotThrow(() => aCorr.actualizarDiaYSemana(c, Date.parse('2026-12-26T18:00:00Z')));
        } finally {
            fs.rmSync(dirCorr, { recursive: true, force: true });
        }
    });

    it('MundoJuego cierra curación gratis con mascotas/estilos, bypass AFK por pausa, fantasmas pausados y reconexión', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Auditoria', ahora);
            cuenta.nivel = 12;
            cuenta.chispas = 500;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            const j = mundo.unirJugador(cuenta, ahora);

            // 1) Intercambiar mascota Chispa Fénix herido NO regala curación
            assert.equal(mundo.seleccionarAspecto(cuenta.id, 'mascota', 'fenix', ahora + 100).ok, true);
            j.hp = 30;
            assert.equal(mundo.seleccionarAspecto(cuenta.id, 'mascota', 'ninguna', ahora + 200).ok, true);
            assert.equal(j.hp, 30);
            assert.equal(mundo.seleccionarAspecto(cuenta.id, 'mascota', 'fenix', ahora + 300).ok, true);
            assert.equal(j.hp, 30, 'equipar Chispa Fénix no debe curar vida gratis');

            // Cambiar de estilo ya elegido (cazador -> guardian) tampoco cura vida gratis
            assert.equal(mundo.elegirEstilo(cuenta.id, 'cazador', ahora + 400).ok, true);
            j.hp = 30;
            assert.equal(mundo.elegirEstilo(cuenta.id, 'guardian', ahora + 20000).ok, true);
            assert.equal(j.hp, 30, 'cambiar de estilo a Guardián no debe regalar vida');

            // 2) Alternar pausa no reinicia AFK y pausar durante 10+ min libera la plaza
            mundo.monstruos.clear();
            j.ultimaActividadMs = ahora + 20000;
            mundo.establecerPausa(cuenta.id, true, ahora + 20000 + AFK_INACTIVO_MS - 1000);
            mundo.establecerEntrada(cuenta.id, 1, 0, ahora + 20000 + AFK_INACTIVO_MS - 500);
            assert.equal(j.inputX, 0, 'ignora movimiento mientras el jugador está pausado');
            mundo.establecerPausa(cuenta.id, false, ahora + 20000 + AFK_INACTIVO_MS - 900);
            mundo.tick(50, ahora + 20000 + AFK_INACTIVO_MS + 500);
            assert.equal(j.inactivo, true, 'alternar pausa rápido no reinicia el contador AFK');

            mundo.establecerPausa(cuenta.id, true, ahora + 90000);
            assert.equal(mundo.estaAfkDesconectable(cuenta.id, ahora + 90000 + PAUSA_DESCONEXION_MS - 1000), false);
            assert.equal(mundo.estaAfkDesconectable(cuenta.id, ahora + 90000 + PAUSA_DESCONEXION_MS), true, 'desconecta pausados tras 10 min para liberar plazas');
            mundo.establecerPausa(cuenta.id, false, ahora + 91000);

            // 3) Re-unir una cuenta ya activa (doble pestaña) y reconectar preservan HP, cooldowns y topes por minuto
            assert.equal(mundo.usarHabilidad(cuenta.id, 'nova', ahora + 92000).ok, true);
            j.hp = 42;
            j.ventanaMinutoMs = ahora + 92000;
            j.xpMinuto = 450;
            j.cristalesMinuto = 30;
            j.killsMinuto = 20;
            const jDup = mundo.unirJugador(cuenta, ahora + 92500);
            assert.equal(jDup.hp, 42, 're-unir cuenta activa no regenera vida al máximo');
            assert.equal(jDup.inmuneHasta, 0, 're-unir cuenta activa no regala inmunidad de reaparición');
            assert.equal(mundo.usarHabilidad(cuenta.id, 'nova', ahora + 92600).ok, false, 'conserva enfriamiento de Onda');
            assert.equal(jDup.xpMinuto, 450, 'conserva tope anti-bot de XP por minuto');
            assert.equal(jDup.cristalesMinuto, 30, 'conserva tope de cristales por minuto');
            assert.equal(jDup.killsMinuto, 20, 'conserva tope de bajas por minuto');

            // 4) Limpieza de ultCuracionA al salir otro jugador y sin doble muerte de monstruo
            const cAliado = almacen.crearCuenta('Aliado', ahora + 93000).cuenta;
            mundo.unirJugador(cAliado, ahora + 93000);
            jDup.ultCuracionA.set(cAliado.id, ahora + 93000);
            mundo.quitarJugador(cAliado.id, ahora + 93500);
            assert.equal(jDup.ultCuracionA.has(cAliado.id), false, 'limpia referencias de curación al desconectarse un jugador');

            mundo.monstruos.clear();
            const m = mundo._crearMonstruo('brumita', 10, 10, ahora + 94000);
            const killsAntes = cuenta.stats.monstruos;
            mundo._danarMonstruo(m, 999, cuenta, jDup, ahora + 94050, false);
            mundo._danarMonstruo(m, 999, cuenta, jDup, ahora + 94060, false);
            assert.equal(cuenta.stats.monstruos, killsAntes + 1, 'no acredita doble muerte sobre el mismo monstruo');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('Servidor WebSocket evita fuga de conexiones en upgrades inválidos, cierra doble pestaña y persiste recuperación al instante', () => {
        const dir = carpetaTemporal();
        class FakeWs extends EventEmitter {
            constructor(diferirClose = false) {
                super();
                this.diferirClose = diferirClose;
                this.readyState = 1;
                this.bufferedAmount = 0;
                this.enviados = [];
                this.cerradoCon = null;
            }
            send(txt) { this.enviados.push(JSON.parse(txt)); }
            close(code, reason) {
                if (this.readyState === 3) return;
                this.cerradoCon = { code, reason };
                if (this.diferirClose) {
                    this.readyState = 2;
                } else {
                    this.readyState = 3;
                    this.emit('close', code, reason);
                }
            }
            terminarCierreDiferido() {
                if (this.readyState === 3) return;
                this.readyState = 3;
                this.emit('close', this.cerradoCon ? this.cerradoCon.code : 1000);
            }
            terminate() { this.close(1006, 'terminated'); }
            ping() {}
        }
        class FakeWss extends EventEmitter {
            handleUpgrade(req, socket, _head, cb) {
                if (!req.headers || !req.headers['sec-websocket-key']) {
                    socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
                    socket.destroy();
                    return;
                }
                cb(new FakeWs(false));
            }
            close(cb) { if (typeof cb === 'function') cb(); }
        }
        const srv = crearServidorJuego({
            carpeta: dir,
            maxConexionesIp: 4,
            salirProceso: false,
            ws: { WebSocketServer: FakeWss, WebSocket: { OPEN: 1, CLOSED: 3 } },
            mundoOpciones: { rng: () => 0.5 },
        });
        try {
            class FakeSocket extends EventEmitter {
                constructor() {
                    super();
                    this.escrito = '';
                    this.destruido = false;
                    this.writable = true;
                }
                write(datos) { this.escrito += String(datos); return true; }
                end(datos) { if (datos) this.write(datos); this.destroy(); }
                destroy() {
                    if (this.destruido) return;
                    this.destruido = true;
                    this.emit('close');
                }
                setTimeout() {}
                setNoDelay() {}
                pause() {}
                resume() {}
            }

            // 1) Upgrades WebSocket malformados (sin Sec-WebSocket-Key) NO fugan slots en controlIp.conexiones
            for (let i = 0; i < 6; i++) {
                const sock = new FakeSocket();
                srv.manejarUpgrade({
                    url: '/ws',
                    method: 'GET',
                    headers: {
                        host: 'iudexweb.cerice360.com',
                        origin: 'https://iudexweb.cerice360.com',
                        upgrade: 'websocket',
                    },
                    socket: { remoteAddress: '203.0.113.77' },
                }, sock, Buffer.alloc(0));
                assert.equal(sock.destruido, true);
            }
            assert.equal(srv.controlIp.conexiones.get('203.0.113.77'), undefined, 'upgrades fallidos no fugan el contador de conexiones por IP');

            // 2) Apodo inválido no quema la cuota de creación de cuentas
            const ws1 = new FakeWs(true);
            assert.equal(srv.controlIp.intentarConectar('198.51.100.10'), true);
            const ses1 = srv.conectarSocket(ws1, '198.51.100.10');
            srv.manejarMensaje(ws1, ses1, { t: 'hola', apodo: 'ab' });
            assert.equal(ws1.enviados[0].codigo, 'apodo');
            assert.equal(srv.controlIp.creaciones.size, 0, 'un apodo rechazado no consume cuota de creación');

            // 3) Crear cuenta, usar Nova y abrir segunda pestaña: preserva HP y cooldown, y bloquea mensajes zombis de ws1
            srv.manejarMensaje(ws1, ses1, { t: 'hola', apodo: 'Valiente' });
            const bienv1 = ws1.enviados.find((m) => m.t === 'bienvenida');
            assert.ok(bienv1 && bienv1.token && bienv1.codigoRecuperacion);
            const cuentaId = bienv1.perfil.id;
            const ent1 = srv.mundo.jugadores.get(cuentaId);
            srv.manejarMensaje(ws1, ses1, { t: 'hab', id: 'nova' });
            ent1.hp = 37;
            assert.ok(ent1.cdNovaHasta > Date.now());

            const ws2 = new FakeWs(false);
            assert.equal(srv.controlIp.intentarConectar('198.51.100.11'), true);
            const ses2 = srv.conectarSocket(ws2, '198.51.100.11');
            srv.manejarMensaje(ws2, ses2, { t: 'hola', token: bienv1.token });
            assert.equal(ws1.cerradoCon && ws1.cerradoCon.code, 4000);
            assert.equal(ses1.cerrado, true);

            const ent2 = srv.mundo.jugadores.get(cuentaId);
            assert.equal(ent2.hp, 37, 'abrir otra pestaña conserva HP real');
            assert.ok(ent2.cdNovaHasta > Date.now(), 'abrir otra pestaña conserva enfriamiento de Nova');

            // Mensaje zombi de ws1 antes de su evento close es ignorado
            ws1.emit('message', Buffer.from(JSON.stringify({ t: 'hab', id: 'impulso' })), false);
            assert.equal(ent2.cdImpulsoHasta, 0, 'ws1 reemplazada no puede accionar habilidades sobre ws2');
            ws1.terminarCierreDiferido();
            assert.equal(srv.socketPorCuenta.get(cuentaId), ws2, 'el close tardío de ws1 no desconecta a ws2');

            // 4) Persistencia inmediata en rotación de código y recuperación (sobrevive a reinicio brusco sin llamar apagar)
            srv.manejarMensaje(ws2, ses2, { t: 'rotar_codigo' });
            const msgCod = ws2.enviados.find((m) => m.t === 'codigo');
            assert.ok(msgCod && msgCod.codigoRecuperacion);
            const trasReinicio1 = new AlmacenJuego({ carpeta: dir });
            assert.equal(trasReinicio1.cargar(), true);
            assert.ok(trasReinicio1.recuperarPorCodigo(msgCod.codigoRecuperacion), 'el nuevo código ya está guardado en disco');

            // Fallo de disco al rotar código revierte al código anterior para no dejar al jugador sin acceso
            ses2.ultimoCodigoMs = 0;
            const guardarOriginal = srv.almacen.guardarAhora.bind(srv.almacen);
            srv.almacen.guardarAhora = () => { throw new Error('ENOSPC'); };
            const lenAntes = ws2.enviados.length;
            srv.manejarMensaje(ws2, ses2, { t: 'rotar_codigo' });
            srv.almacen.guardarAhora = guardarOriginal;
            assert.equal(ws2.enviados.slice(lenAntes).some((m) => m.t === 'codigo'), false, 'no muestra código si falló el guardado');
            assert.ok(srv.almacen.recuperarPorCodigo(msgCod.codigoRecuperacion), 'revierte al código anterior tras fallo de disco');

            // Recuperación en un 3.er socket persiste el nuevo token al instante antes de responder
            const ws3 = new FakeWs(false);
            assert.equal(srv.controlIp.intentarConectar('198.51.100.12'), true);
            const ses3 = srv.conectarSocket(ws3, '198.51.100.12');
            srv.manejarMensaje(ws3, ses3, { t: 'recuperar', codigo: msgCod.codigoRecuperacion });
            const bienv3 = ws3.enviados.find((m) => m.t === 'bienvenida');
            assert.ok(bienv3 && bienv3.token);
            const trasReinicio2 = new AlmacenJuego({ carpeta: dir });
            assert.equal(trasReinicio2.cargar(), true);
            assert.ok(trasReinicio2.autenticarToken(bienv3.token), 'el token rotado por recuperación sobrevive a reinicio inmediato');

            // 5) Al apagar, se bloquean nuevos upgrades (503) y mutaciones
            srv.apagar(0);
            const sockPost = new FakeSocket();
            srv.manejarUpgrade({
                url: '/ws',
                method: 'GET',
                headers: { host: 'iudexweb.cerice360.com', origin: 'https://iudexweb.cerice360.com' },
                socket: { remoteAddress: '198.51.100.13' },
            }, sockPost, Buffer.alloc(0));
            assert.match(sockPost.escrito, /503 Service Unavailable/);
        } finally {
            srv.apagar(0);
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('Rendimiento en Android barato y datos móviles: peso, JS, Canvas 2D y mensajes', () => {
    it('en comunidad.js envía If-None-Match con ETag y evita parsear JSON ante 304 Not Modified', async () => {
        const jsComunidad = fs.readFileSync(path.join(__dirname, '..', 'js', 'comunidad.js'), 'utf8');
        const llamadas = [];
        let jsonCalls = 0;
        let intervalFn = null;

        const respuestas = [
            {
                status: 200,
                ok: true,
                headers: { get: (k) => (String(k).toLowerCase() === 'etag' ? '"abc1234567890def"' : null) },
                json: async () => {
                    jsonCalls++;
                    return { conectado: true, en_vivo: false, ranking: null, regalos: [] };
                },
            },
            {
                status: 304,
                ok: false,
                headers: { get: () => '"abc1234567890def"' },
                json: async () => {
                    jsonCalls++;
                    throw new Error('no debe parsear JSON en 304');
                },
            },
            {
                status: 200,
                ok: true,
                headers: { get: (k) => (String(k).toLowerCase() === 'etag' ? '"fff0001112223334"' : null) },
                json: async () => {
                    jsonCalls++;
                    return { conectado: true, en_vivo: true, ranking: null, regalos: [] };
                },
            },
        ];

        const win = { addEventListener() {}, dispatchEvent() {} };
        const doc = {
            hidden: false,
            getElementById: (id) => (id === 'comunidad' ? {} : null),
            addEventListener() {},
        };
        class FakeCustomEvent {
            constructor(type, init) {
                this.type = type;
                this.detail = init && init.detail;
            }
        }

        vm.runInNewContext(jsComunidad, {
            window: win,
            document: doc,
            navigator: { onLine: true },
            fetch: (url, opts) => {
                llamadas.push({ url, opts });
                return Promise.resolve(respuestas.shift());
            },
            CustomEvent: FakeCustomEvent,
            AbortController,
            setInterval: (fn) => { intervalFn = fn; return 1; },
            setTimeout: () => 1,
            clearTimeout() {},
            JSON,
            Promise,
        });

        for (let i = 0; i < 6; i++) await Promise.resolve();
        assert.equal(llamadas.length, 1);
        assert.equal(jsonCalls, 1);

        // Segunda consulta manda If-None-Match y no parsea cuerpo cuando responde 304
        intervalFn();
        for (let i = 0; i < 6; i++) await Promise.resolve();
        assert.equal(llamadas.length, 2);
        assert.equal(llamadas[1].opts.headers['If-None-Match'], '"abc1234567890def"');
        assert.equal(jsonCalls, 1, 'ante 304 no invoca r.json() ni reconstruye el DOM');

        // Tercera consulta confirma que enCurso se liberó y actualiza el nuevo ETag
        intervalFn();
        for (let i = 0; i < 6; i++) await Promise.resolve();
        assert.equal(llamadas.length, 3);
        assert.equal(jsonCalls, 2);
        assert.equal(win.iudexEnVivo, true);
    });

    it('en index.php carga Valle Chispa con defer en orden y en sitio.js evita escrituras repetidas de reloj', () => {
        const jsSitio = fs.readFileSync(path.join(__dirname, '..', 'js', 'sitio.js'), 'utf8');
        const indexPhp = fs.readFileSync(path.join(__dirname, '..', 'index.php'), 'utf8');
        const juegoPhp = fs.readFileSync(path.join(__dirname, '..', 'vistas', 'secciones', 'juego.php'), 'utf8');

        const posAudio = indexPhp.indexOf("version_recurso('js/juego/audio.js')");
        const posArte = indexPhp.indexOf("version_recurso('js/juego/arte.js')");
        const posCliente = indexPhp.indexOf("version_recurso('js/juego/cliente.js')");
        assert.ok(posAudio > 0 && posArte > posAudio && posCliente > posArte, 'index.php incluye audio, arte y cliente en orden');
        assert.match(indexPhp, /version_recurso\('js\/juego\/cliente\.js'\)\) \?>" defer>/, 'index.php usa defer para no bloquear el primer pintado');
        assert.equal(juegoPhp.includes('data-juego-scripts='), false, 'juego.php no depende de carga dinámica que pierda clics o recargas');
        assert.equal(juegoPhp.includes('<td'), false, 'juego.php mantiene 0 celdas <td>');

        let nowMs = Date.parse('2026-12-26T18:00:00Z');
        class FechaCtrl extends Date {
            constructor(...args) {
                if (args.length === 0) super(nowMs);
                else super(...args);
            }
            static now() { return nowMs; }
        }

        let escriturasEstadoReloj = 0;
        let valorEstadoReloj = '';
        const textoEstadoReloj = {
            get textContent() { return valorEstadoReloj; },
            set textContent(v) { escriturasEstadoReloj++; valorEstadoReloj = v; },
        };
        const currentTime = { textContent: '' };
        const countdown = { textContent: '' };
        const progresoAgenda = { style: {} };
        const juegoListeners = {};
        const seccionJuego = {
            addEventListener(t, fn) { (juegoListeners[t] ||= []).push(fn); },
        };

        let intervalFn = null;
        const nodos = { textoEstadoReloj, currentTime, countdown, progresoAgenda, juego: seccionJuego };
        const doc = {
            hidden: false,
            body: { dataset: { enVivo: '0' } },
            documentElement: { getAttribute: () => 'dark', setAttribute() {}, scrollHeight: 2400 },
            getElementById: (id) => nodos[id] || null,
            querySelector: () => null,
            querySelectorAll: () => [],
            addEventListener() {},
        };

        const sandbox = {
            document: doc,
            localStorage: { setItem() {}, getItem: () => null },
            Date: FechaCtrl,
            IntersectionObserver: class { observe() {} disconnect() {} },
            matchMedia: () => ({ matches: false }),
            location: { hash: '', protocol: 'https:', href: 'https://iudexweb.cerice360.com/' },
            addEventListener() {},
            scrollY: 0,
            pageYOffset: 0,
            innerHeight: 800,
            setInterval: (fn) => { intervalFn = fn; return 1; },
            setTimeout: () => 1,
            clearTimeout() {},
            requestAnimationFrame: () => 1,
        };
        sandbox.window = sandbox;

        vm.runInNewContext(jsSitio, sandbox);

        // El reloj no reescribe nodos estáticos cada segundo y sitio.js no intercepta el formulario del juego
        nowMs += 1000;
        intervalFn();
        nowMs += 1000;
        intervalFn();
        assert.equal(escriturasEstadoReloj, 1, 'evita escrituras DOM redundantes en textos que no cambian');
        assert.equal(juegoListeners.submit, undefined, 'sitio.js no intercepta ni retrasa el formulario de Valle Chispa');
    });

    it('en arte.js cachea terreno estático, minimapa, gradientes y texto sin clip() por cuadro', () => {
        const codigoArte = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'arte.js'), 'utf8');
        let offscreenCreations = 0;
        let offscreenRenders = 0;

        const crearCtxEspia = (esOffscreen = false) => {
            const noop = () => {};
            const st = { clipCalls: 0, drawImageCalls: 0, gradRadialCalls: 0, gradLinealCalls: 0, measureTextCalls: 0 };
            return {
                st,
                save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
                setTransform: noop, beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
                quadraticCurveTo: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop,
                setLineDash: noop, fillText: noop, arc: noop, ellipse: noop,
                clearRect() { if (esOffscreen) offscreenRenders++; },
                clip() { st.clipCalls++; },
                drawImage() { st.drawImageCalls++; },
                createRadialGradient() { st.gradRadialCalls++; return { addColorStop: noop }; },
                createLinearGradient() { st.gradLinealCalls++; return { addColorStop: noop }; },
                measureText(s) { st.measureTextCalls++; return { width: String(s).length * 7 }; },
            };
        };

        const sandbox = {
            window: {},
            document: {
                createElement(tag) {
                    if (tag !== 'canvas') return null;
                    offscreenCreations++;
                    const g = crearCtxEspia(true);
                    return { width: 0, height: 0, getContext: () => g };
                },
            },
            Math,
            Number,
            Map,
            WeakMap,
        };
        vm.runInNewContext(codigoArte, sandbox);
        const Arte = sandbox.window.ValleArte;
        const ctxMain = crearCtxEspia(false);

        for (let f = 0; f < 15; f++) {
            const t = f * 0.1;
            Arte.dibujarFondoMundo(ctxMain, 0, 0, 390, 420, 1150, t, false, 0.9);
            Arte.dibujarChispin(ctxMain, 0, 0, {
                id: 1, apodo: 'Andino', nivel: 4, colorIdx: 0, sombreroIdx: 6, auraIdx: 1, mascotaIdx: 1,
                hp: 80, mhp: 100, flags: 0, esYo: true, emoteTexto: '¡Hola!',
            }, t);
            for (let m = 0; m <= 4; m++) Arte.dibujarMonstruo(ctxMain, m * 25, 10, m, 30, 60, 0, t);
            Arte.dibujarJefe(ctxMain, 40, -30, true, 400, 1000, 2, t);
            Arte.dibujarMinimapa(ctxMain, 390, 420, 1150, { x: 0, y: 0 }, new Map(), new Map(), null, false, 72, t);
            Arte.dibujarJoystick(ctxMain, { activo: true, origenX: 80, origenY: 300, puntaX: 110, puntaY: 290, radio: 52 });
        }

        assert.equal(ctxMain.st.clipCalls, 0, 'el lienzo principal a 60 FPS no ejecuta ctx.clip() cada cuadro');
        assert.equal(ctxMain.st.drawImageCalls, 30, 'reutiliza texturas cacheadas de terreno y minimapa en los 15 cuadros');
        assert.equal(offscreenCreations, 2, 'crea una sola textura offscreen para terreno y una para minimapa');
        assert.ok(ctxMain.st.gradRadialCalls <= 8, `gradientes radiales cacheados por contexto (obtuvo ${ctxMain.st.gradRadialCalls})`);
        assert.ok(ctxMain.st.gradLinealCalls <= 5, `gradientes lineales cacheados por contexto (obtuvo ${ctxMain.st.gradLinealCalls})`);
        assert.ok(ctxMain.st.measureTextCalls <= 6, `anchos de texto cacheados en lugar de medirse 15×/cuadro (obtuvo ${ctxMain.st.measureTextCalls})`);

        // Al cambiar enVivo a true, regenera la textura en el mismo canvas sin fugar memoria
        const rendersAntes = offscreenRenders;
        Arte.dibujarFondoMundo(ctxMain, 0, 0, 390, 420, 1150, 2.0, true, 0.9);
        assert.equal(offscreenCreations, 2);
        assert.equal(offscreenRenders, rendersAntes + 1, 'invalida y redibuja el terreno en caché al activarse EN VIVO');
    });

    it('en mundo.js compacta instantáneas, usa delta de cristales (ca/cr), latido en pausa y coalescing de perfil', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const c1 = almacen.crearCuenta('Uno', ahora).cuenta;
            const c2 = almacen.crearCuenta('Dos', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            const j1 = mundo.unirJugador(c1, ahora);
            const j2 = mundo.unirJugador(c2, ahora);
            j1.x = 0; j1.y = 0;
            j2.x = 60; j2.y = 0;
            mundo.cristales.clear();
            mundo.monstruos.clear();
            for (let i = 0; i < 12; i++) {
                mundo._crearCristal(80 + i * 20, 40, i % 3, ahora);
            }
            mundo._crearMonstruo('brumita', 120, -40, ahora);
            mundo._crearMonstruo('espino', -120, 40, ahora);

            const r1 = mundo.generarPaquetePara(c1.id, ahora, { respetarPausa: true, coalescerPerfil: true });
            const p1 = r1.paquete;
            assert.equal(p1.ts, undefined, 'omite ts no utilizado por el cliente');
            assert.equal(p1.j, undefined, 'omite j cuando no hay jefe');
            assert.equal(p1.prs, undefined, 'omite prs cuando no hay proyectiles');
            assert.equal(p1.lv, undefined, 'omite lv cuando no está en vivo');
            assert.equal(p1.ps[0].length, 3, 'jugador remoto sano usa tupla compacta [id, x, y]');
            assert.equal(p1.ms[0].length, 4, 'monstruo sano usa tupla compacta [id, tipo, x, y]');
            assert.equal(p1.ca.length, 12, 'envía todos los cristales visibles en el primer delta ca');
            assert.equal(p1.cr, undefined);

            // Segundo paquete sin cambios en cristales ahorra >45% de bytes al no reenviar cristales estáticos
            const r2 = mundo.generarPaquetePara(c1.id, ahora + 100, { respetarPausa: true, coalescerPerfil: true });
            const p2 = r2.paquete;
            assert.equal(p2.ca, undefined);
            assert.equal(p2.cr, undefined);
            const bytes1 = Buffer.byteLength(JSON.stringify(p1), 'utf8');
            const bytes2 = Buffer.byteLength(JSON.stringify(p2), 'utf8');
            assert.ok(bytes2 < bytes1 * 0.55, `delta sin cristales debe ser mucho menor (${bytes2}B vs ${bytes1}B)`);

            // Quitar 1 cristal y crear 1 nuevo envía exactamente el delta (cr y ca)
            const idQuitado = p1.ca[0][0];
            mundo.cristales.delete(idQuitado);
            const cNuevo = mundo._crearCristal(-90, -90, 2, ahora + 200);
            const r3 = mundo.generarPaquetePara(c1.id, ahora + 200, { respetarPausa: true, coalescerPerfil: true });
            assert.deepEqual(r3.paquete.cr, [idQuitado]);
            assert.equal(r3.paquete.ca.length, 1);
            assert.equal(r3.paquete.ca[0][0], cNuevo.id);

            // En pausa: envía latido mínimo (<64 bytes), omite ticks intermedios y vuelve a enviar cada 2.5s
            mundo.establecerPausa(c1.id, true, ahora + 300);
            const rp1 = mundo.generarPaquetePara(c1.id, ahora + 300, { respetarPausa: true, coalescerPerfil: true });
            assert.equal(rp1.paquete.p, 1);
            assert.equal(rp1.paquete.ms, undefined);
            assert.ok(Buffer.byteLength(JSON.stringify(rp1.paquete), 'utf8') < 64);
            assert.equal(mundo.generarPaquetePara(c1.id, ahora + 500, { respetarPausa: true, coalescerPerfil: true }), null);
            const rp2 = mundo.generarPaquetePara(c1.id, ahora + 2900, { respetarPausa: true, coalescerPerfil: true });
            assert.ok(rp2 && rp2.paquete.p === 1);

            // Cambio en conectados o EN VIVO mientras está pausado se notifica al instante sin esperar 2.5s
            const c3 = almacen.crearCuenta('Tres', ahora + 2950).cuenta;
            mundo.unirJugador(c3, ahora + 2950);
            const rp3 = mundo.generarPaquetePara(c1.id, ahora + 2950, { respetarPausa: true, coalescerPerfil: true });
            assert.ok(rp3 && rp3.paquete.p === 1 && rp3.paquete.on === 3, 'notifica enseguida cambios de conectados en pausa');
            mundo.establecerEnVivo(true);
            const rp4 = mundo.generarPaquetePara(c1.id, ahora + 2980, { respetarPausa: true, coalescerPerfil: true });
            assert.ok(rp4 && rp4.paquete.p === 1 && rp4.paquete.lv === 1, 'notifica enseguida cambio de EN VIVO en pausa');
            mundo.establecerEnVivo(false);
            mundo.quitarJugador(c3.id, ahora + 2990);

            // Al salir de pausa vuelve de inmediato a instantánea completa
            mundo.establecerPausa(c1.id, false, ahora + 3000);
            const rActivo = mundo.generarPaquetePara(c1.id, ahora + 3000, { respetarPausa: true, coalescerPerfil: true });
            assert.equal(rActivo.paquete.p, undefined);
            assert.ok(Array.isArray(rActivo.paquete.me));

            // Coalescing de perfil: ganancias pequeñas seguidas (<350ms) se agrupan, pero subir de nivel sale al instante
            j1.perfilSucio = true;
            j1.perfilUrgente = false;
            assert.equal(mundo.generarPaquetePara(c1.id, ahora + 3100, { coalescerPerfil: true }).perfilSucio, true);
            j1.perfilSucio = true;
            j1.perfilUrgente = false;
            assert.equal(mundo.generarPaquetePara(c1.id, ahora + 3200, { coalescerPerfil: true }).perfilSucio, false, 'agrupa perfiles frecuentes');
            assert.equal(mundo.generarPaquetePara(c1.id, ahora + 3500, { coalescerPerfil: true }).perfilSucio, true, 'libera tras 350ms');
            j1.perfilSucio = true;
            j1.perfilUrgente = true;
            assert.equal(mundo.generarPaquetePara(c1.id, ahora + 3550, { coalescerPerfil: true }).perfilSucio, true, 'cambios urgentes no esperan');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('en cliente.js y CSS aplica culling fuera de vista, deltas ca/cr, DPR modesto, límite de in y sin backdrop-filter sobre canvas', () => {
        const jsCliente = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'cliente.js'), 'utf8');
        const cssBase = fs.readFileSync(path.join(__dirname, '..', 'css', 'base.css'), 'utf8');
        const cssLayout = fs.readFileSync(path.join(__dirname, '..', 'css', 'layout.css'), 'utf8');
        const cssJuego = fs.readFileSync(path.join(__dirname, '..', 'css', 'juego.css'), 'utf8');

        // Verificaciones CSS de rendimiento GPU/layout en Android barato
        assert.match(extraerBloque(cssJuego, '.escenario-juego'), /contain:\s*layout style paint/);
        for (const sel of ['.hud-perfil', '.hud-jefe-vivo', '.hud-objetivo', '.btn-emote-toggle', '.emotes-bandeja']) {
            assert.doesNotMatch(extraerBloque(cssJuego, sel), /backdrop-filter/, `${sel} no usa backdrop-filter sobre el canvas a 60 FPS`);
        }
        assert.doesNotMatch(extraerBloque(cssLayout, '.avatar-halo'), /filter:\s*blur/, '.avatar-halo evita filter:blur usando gradiente radial suave');
        assert.doesNotMatch(extraerBloque(cssLayout, '.barra-superior'), /backdrop-filter/, 'cabecera móvil evita backdrop-filter al desplazarse');
        assert.match(cssBase, /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/);

        let nowMs = 1000;
        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const canvasListeners = {};
        const canvas = {
            width: 900,
            height: 560,
            getContext: () => ({
                setTransform() {}, save() {}, restore() {}, clearRect() {},
                translate() {}, scale() {}, rotate() {}, beginPath() {}, fill() {}, stroke() {},
            }),
            getBoundingClientRect: () => ({ ...rectEsc }),
            setPointerCapture() {},
            releasePointerCapture() {},
            addEventListener(t, fn) { (canvasListeners[t] ||= []).push(fn); },
            emit(t, ev = {}) { for (const fn of canvasListeners[t] || []) fn(ev); },
        };

        const mapaDom = {
            juegoCanvas: canvas,
            escenarioJuego: mkEl({ getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoHud: mkEl({ hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoEntrada: mkEl({ hidden: false }),
            juegoTutorial: mkEl({ hidden: true }),
            formEntrarJuego: mkEl(),
            inputApodoInicial: mkEl({ value: 'ChispaBO' }),
            juegoOnline: mkEl(),
            hudJefeReloj: mkEl(),
            listaMejoras: mkEl(),
            listaAspectos: mkEl(),
            listaMisiones: mkEl(),
            listaLogros: mkEl(),
            listaRankingJuego: mkEl(),
            juegoAvisos: mkEl(),
            hudPistaInicio: mkEl({ hidden: true }),
            juegoCelebracion: mkEl({ hidden: true }),
            hudObjetivoCaja: mkEl({ hidden: true }),
            hudObjetivoTexto: mkEl(),
            hudEmotesCaja: mkEl({ hidden: true }),
            btnEmotesAbrir: mkEl(),
            emotesBandeja: mkEl({ hidden: true }),
            hudHabilidades: mkEl({ hidden: true }),
            btnHabImpulso: mkEl(),
            btnHabNova: mkEl(),
            hudTeclas: mkEl({ hidden: true }),
            errorEntrada: mkEl({ hidden: true }),
        };

        const cristalesDibujados = [];
        const monstruosDibujados = [];
        const jugadoresDibujados = [];
        const sockets = [];
        const rafCola = [];
        let ioCb = null;
        const FakeWebSocket = crearFakeWsClass(sockets, 1);

        const doc = {
            hidden: false,
            fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll: () => [],
            createElement: () => mkEl(),
            createTextNode: (t) => ({ textContent: t }),
            addEventListener() {},
        };

        const sandbox = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true, deviceMemory: 2, hardwareConcurrency: 4 },
            devicePixelRatio: 3,
            innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => nowMs },
            WebSocket: FakeWebSocket,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }],
                SOMBREROS: ['ninguno'],
                AURAS: ['ninguna'],
                MASCOTAS: ['ninguna'],
                indiceColor: () => 0,
                indiceDe: () => 0,
                dibujarPreviewChispin() {},
                dibujarFondoMundo() {},
                dibujarMinimapa() {},
                dibujarJoystick() {},
                dibujarCristal(_ctx, x, y) { cristalesDibujados.push([Math.round(x), Math.round(y)]); },
                dibujarMonstruo(_ctx, x, y) { monstruosDibujados.push([Math.round(x), Math.round(y)]); },
                dibujarChispin(_ctx, _x, _y, opts) { jugadoresDibujados.push(opts.id); },
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {},
            setTimeout: () => 1,
            clearTimeout() {},
            setInterval: () => 1,
            clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sandbox.window = sandbox;

        vm.runInNewContext(jsCliente, sandbox);

        // 1) Android modesto (2 GB RAM, DPR 3) limita canvas a 1.25× para evitar sobrecarga de GPU
        assert.equal(sandbox.window.ValleClienteListo, true);
        assert.equal(canvas.width, Math.round(390 * 1.25), 'limita DPR a 1.25 en Android modesto');

        // 2) Entrar, recibir tuplas compactas + delta ca y comprobar culling de entidades fuera de cámara
        mapaDom.formEntrarJuego.emit('submit', { preventDefault() {} });
        const ws = sockets[0];
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida',
                enVivo: false,
                token: 'tok-perf-123456789012345678901234567890',
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40,
                    mejoras: [], estilos: [],
                    zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                    aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                    emotes: [], logros: [], rachaRecompensas: [],
                },
                perfil: {
                    id: 1, apodo: 'ChispaBO', nivel: 1, xp: 0, xpSiguiente: 85, chispas: 20, estilo: null,
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 1, monstruos: 1 },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        ioCb([{ isIntersecting: true }]);

        ws.emit('message', {
            data: JSON.stringify({
                t: 'w',
                on: 3,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0],
                ps: [[2, 40, 20], [3, 680, 680]],
                ms: [[10, 0, 50, -20], [11, 1, -680, -680]],
                ca: [[101, 0, 30, 30], [102, 2, 690, 690]],
            }),
        });

        const lote1 = rafCola.splice(0, rafCola.length);
        for (const fn of lote1) fn();
        assert.deepEqual(cristalesDibujados, [[30, 30]], 'solo dibuja el cristal visible y recorta el de (690, 690)');
        assert.deepEqual(monstruosDibujados, [[50, -20]], 'solo dibuja el monstruo visible y recorta el lejano');
        assert.deepEqual(jugadoresDibujados, [2, 1], 'solo dibuja al aliado cercano (2) y al jugador local (1), omitiendo al lejano (3)');

        // 3) Delta cr elimina el cristal 101 sin necesidad de reenviar toda la lista
        cristalesDibujados.length = 0;
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w',
                on: 3,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0],
                cr: [101],
            }),
        });
        const paso2 = rafCola.shift();
        paso2();
        assert.deepEqual(cristalesDibujados, [], 'delta cr retira el cristal recogido');

        // 4) Latido ligero en pausa actualiza contadores sin fallar
        ws.emit('message', { data: JSON.stringify({ t: 'w', on: 9, p: 1, bi: 75 }) });
        assert.equal(mapaDom.juegoOnline.textContent, '9');
        assert.equal(mapaDom.hudJefeReloj.textContent, '01:15');

        // 5) Girar el joystick en 10 cuadros seguidos (60Hz) acota el ritmo de paquetes `in` para no saturar red ni cuota
        ws.sent.length = 0;
        canvas.emit('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 200, preventDefault() {} });
        for (let i = 0; i < 10; i++) {
            const ang = i * 0.6;
            canvas.emit('pointermove', { pointerId: 1, clientX: 100 + Math.cos(ang) * 50, clientY: 200 + Math.sin(ang) * 50 });
            nowMs += 16;
            const fn = rafCola.shift();
            if (fn) fn();
        }
        const enviosIn = ws.sent.filter((m) => m.t === 'in');
        assert.ok(enviosIn.length >= 1 && enviosIn.length <= 4, `acota el envío de 'in' al girar joystick (envió ${enviosIn.length} en 160ms)`);

        // Soltar el joystick siempre envía parada inmediata { dx: 0, dy: 0 }
        ws.sent.length = 0;
        canvas.emit('pointerup', { pointerId: 1 });
        assert.deepEqual(ws.sent[0], { t: 'in', dx: 0, dy: 0 });
    });

    it('en servidor-juego y cliente.js cierra upgrades rechazados con end(), reconecta con token al recargar y limpia barra de jefe en pausa', () => {
        const dir = carpetaTemporal();
        const srv = crearServidorJuego({
            carpeta: dir,
            maxConexionesIp: 2,
            salirProceso: false,
            ws: {
                WebSocketServer: class extends EventEmitter {
                    handleUpgrade() {}
                    close(cb) { if (cb) cb(); }
                },
                WebSocket: { OPEN: 1, CLOSED: 3 },
            },
        });
        try {
            class SpySocket extends EventEmitter {
                constructor() {
                    super();
                    this.escrito = '';
                    this.finLlamado = false;
                    this.destroyAntesDeEnd = false;
                }
                write(datos) { this.escrito += String(datos); return true; }
                end(datos) {
                    if (datos) this.escrito += String(datos);
                    this.finLlamado = true;
                }
                destroy() {
                    if (!this.finLlamado) this.destroyAntesDeEnd = true;
                    this.emit('close');
                }
            }

            const s404 = new SpySocket();
            srv.manejarUpgrade({
                url: '/otra',
                headers: { host: '127.0.0.1:8399', origin: 'http://127.0.0.1:8399' },
                socket: { remoteAddress: '127.0.0.1' },
            }, s404, Buffer.alloc(0));
            assert.equal(s404.finLlamado, true, '404 cierra con socket.end() para vaciar la respuesta HTTP');
            assert.equal(s404.destroyAntesDeEnd, false);
            assert.match(s404.escrito, /404 Not Found/);

            const s403 = new SpySocket();
            srv.manejarUpgrade({
                url: '/ws',
                headers: { host: '127.0.0.1:8399', origin: 'http://otro.ejemplo' },
                socket: { remoteAddress: '127.0.0.1' },
            }, s403, Buffer.alloc(0));
            assert.equal(s403.finLlamado, true, '403 cierra con socket.end() sin cortar abruptamente');
            assert.equal(s403.destroyAntesDeEnd, false);
            assert.match(s403.escrito, /403 Forbidden/);
            assert.equal(srv.controlIp.conexiones.size, 0, 'rechazos tempranos no fugan conexiones');
        } finally {
            srv.apagar(0);
            fs.rmSync(dir, { recursive: true, force: true });
        }

        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');

        const rectFuera = { width: 390, height: 420, top: 1600, bottom: 2020, left: 0, right: 390 };
        const canvas = {
            width: 900,
            height: 560,
            getContext: () => ({
                setTransform() {}, save() {}, restore() {}, clearRect() {},
                translate() {}, scale() {}, rotate() {}, beginPath() {}, fill() {}, stroke() {},
            }),
            getBoundingClientRect: () => ({ ...rectFuera }),
            setPointerCapture() {},
            releasePointerCapture() {},
            addEventListener() {},
        };
        const mapaDom = {
            juegoCanvas: canvas,
            escenarioJuego: mkEl({ getBoundingClientRect: () => ({ ...rectFuera }) }),
            juegoHud: mkEl({ hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            hudNivel: mkEl({ textContent: 'Nv. 1' }),
            juegoEntrada: mkEl({ hidden: false }),
            juegoTutorial: mkEl({ hidden: true }),
            hudJefeEspera: mkEl({ hidden: false }),
            hudJefeReloj: mkEl({ textContent: '--:--' }),
            hudJefeBarraCaja: mkEl({ hidden: true }),
            hudJefeNombre: mkEl(),
            hudJefeBarra: mkEl(),
            hudJefeHp: mkEl(),
            hudObjetivoCaja: mkEl({ hidden: true }),
            hudObjetivoTexto: mkEl(),
            hudEmotesCaja: mkEl({ hidden: true }),
            btnEmotesAbrir: mkEl(),
            emotesBandeja: mkEl({ hidden: true }),
            hudHabilidades: mkEl({ hidden: true }),
            btnHabImpulso: mkEl(),
            btnHabNova: mkEl(),
            hudTeclas: mkEl({ hidden: true }),
            juegoOnline: mkEl(),
            juegoAvisos: mkEl(),
            hudPistaInicio: mkEl({ hidden: true }),
            juegoCelebracion: mkEl({ hidden: true }),
            errorEntrada: mkEl({ hidden: true }),
            listaMejoras: mkEl(),
            listaAspectos: mkEl(),
            listaMisiones: mkEl(),
            listaLogros: mkEl(),
            listaRankingJuego: mkEl(),
        };

        const sockets = [];
        const FakeWebSocket = crearFakeWsClass(sockets, 1);

        const tokenGuardado = 'tok-recarga-123456789012345678901234567890';
        const doc = {
            hidden: false,
            fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll: () => [],
            createElement: () => mkEl(),
            createTextNode: (t) => ({ textContent: t }),
            addEventListener() {},
        };
        const sandbox = {
            document: doc,
            location: { protocol: 'http:', host: '127.0.0.1:8399' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            localStorage: {
                getItem: (k) => (k === 'valle_chispa_token' ? tokenGuardado : k === 'valle_chispa_tutorial' ? '1' : null),
                setItem() {},
            },
            performance: { now: () => 1000 },
            WebSocket: FakeWebSocket,
            IntersectionObserver: class { observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }],
                SOMBREROS: ['ninguno'],
                AURAS: ['ninguna'],
                MASCOTAS: ['ninguna'],
                indiceColor: () => 0,
                indiceDe: () => 0,
                dibujarPreviewChispin() {},
                dibujarFondoMundo() {},
                dibujarMinimapa() {},
                dibujarJoystick() {},
                dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: () => 1,
            cancelAnimationFrame() {},
            setTimeout: () => 1,
            clearTimeout() {},
            setInterval: () => 1,
            clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sandbox.window = sandbox;

        vm.runInNewContext(jsCliente, sandbox);

        // Con token guardado reconecta automáticamente al cargar aunque #juego esté debajo del pliegue
        assert.equal(sockets.length, 1);
        assert.equal(sockets[0].url, 'ws://127.0.0.1:8399/ws');
        sockets[0].emit('open');
        assert.deepEqual(sockets[0].sent[0], { t: 'hola', token: tokenGuardado });

        sockets[0].emit('message', {
            data: JSON.stringify({
                t: 'bienvenida',
                enVivo: false,
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40,
                    mejoras: [], estilos: [],
                    zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                    aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                    emotes: [], logros: [], rachaRecompensas: [],
                },
                perfil: {
                    id: 1, apodo: 'Andino', nivel: 4, xp: 20, xpSiguiente: 335, chispas: 90, estilo: null,
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 5, monstruos: 2 },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        assert.equal(mapaDom.juegoHud.hidden, false);
        assert.equal(mapaDom.hudNivel.textContent, 'Nv. 4');

        // Jefe activo vuelve a modo espera si termina mientras el jugador está pausado (latido p: 1 con bi > 0)
        sockets[0].emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2, me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0], j: [50, 0, 0, 0, 400, 900, 0],
            }),
        });
        assert.equal(mapaDom.hudJefeBarraCaja.hidden, false);
        assert.equal(mapaDom.hudJefeEspera.hidden, true);

        sockets[0].emit('message', { data: JSON.stringify({ t: 'w', on: 2, p: 1, bi: 95 }) });
        assert.equal(mapaDom.hudJefeBarraCaja.hidden, true, 'oculta barra de jefe si el jefe terminó durante la pausa');
        assert.equal(mapaDom.hudJefeEspera.hidden, false, 'vuelve a mostrar la cuenta atrás del próximo jefe');
        assert.equal(mapaDom.hudJefeReloj.textContent, '01:35');
    });
});

describe('Simplificación y limpieza sin pérdidas visuales ni funcionales', () => {
    it('elimina símbolos SVG muertos, clases sin uso y reglas CSS redundantes manteniendo llaves balanceadas', () => {
        const raiz = path.join(__dirname, '..');
        const iconos = fs.readFileSync(path.join(raiz, 'vistas', 'iconos.php'), 'utf8');
        const fuentesUso = [
            path.join(raiz, 'vistas', 'helpers.php'),
            path.join(raiz, 'vistas', 'secciones', 'cabecera.php'),
            path.join(raiz, 'vistas', 'secciones', 'horario.php'),
            path.join(raiz, 'vistas', 'secciones', 'juego.php'),
            path.join(raiz, 'vistas', 'secciones', 'comunidad.php'),
            path.join(raiz, 'vistas', 'secciones', 'galeria.php'),
            path.join(raiz, 'vistas', 'secciones', 'pie.php'),
            path.join(raiz, 'js', 'comunidad.js'),
            path.join(raiz, 'js', 'juego', 'cliente.js'),
        ].map((p) => fs.readFileSync(p, 'utf8')).join('\n');

        const ids = [...iconos.matchAll(/<symbol\s+id="([^"]+)"/g)].map((m) => m[1]);
        assert.ok(ids.length >= 45);
        for (const id of ids) {
            assert.equal(fuentesUso.includes(id), true, `el símbolo SVG "${id}" debe estar referenciado`);
        }

        const cssBase = fs.readFileSync(path.join(raiz, 'css', 'base.css'), 'utf8');
        const cssLayout = fs.readFileSync(path.join(raiz, 'css', 'layout.css'), 'utf8');
        const cssJuego = fs.readFileSync(path.join(raiz, 'css', 'juego.css'), 'utf8');
        assert.equal(cssBase.includes('.btn-grande'), false, 'no conserva regla muerta .btn-grande');
        assert.equal((cssBase.match(/^html\[data-theme="light"\]\s*\{/gm) || []).length, 1, 'unifica bloque base de tema claro');
        for (const [nombre, contenido] of [['base.css', cssBase], ['layout.css', cssLayout], ['juego.css', cssJuego]]) {
            const abiertas = (contenido.match(/\{/g) || []).length;
            const cerradas = (contenido.match(/\}/g) || []).length;
            assert.equal(abiertas, cerradas, `${nombre} mantiene llaves balanceadas`);
        }
    });

    it('unifica base del minimapa en arte.js y textos flotantes / recargas / copia en cliente.js', async () => {
        const codigoArte = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'arte.js'), 'utf8');
        const arcsConCache = [];
        const arcsSinCache = [];
        const crearCtxMin = (registro) => {
            const noop = () => {};
            return {
                save: noop, restore: noop, beginPath: noop, fill: noop, stroke: noop,
                clip: noop, fillRect: noop, clearRect: noop, moveTo: noop, lineTo: noop,
                arc(_x, _y, r) { registro.push(r); },
            };
        };

        const sbCache = {
            window: {},
            document: {
                createElement: () => ({ width: 0, height: 0, getContext: () => crearCtxMin(arcsConCache) }),
            },
            Math, Number,
        };
        vm.runInNewContext(codigoArte, sbCache);
        const ctxDraw = { ...crearCtxMin([]), drawImage() {} };
        sbCache.window.ValleArte.dibujarMinimapa(ctxDraw, 390, 420, 1150, null, null, null, null, true, 72, 0);

        const sbDirecto = { window: {}, Math, Number };
        vm.runInNewContext(codigoArte, sbDirecto);
        sbDirecto.window.ValleArte.dibujarMinimapa(crearCtxMin(arcsSinCache), 390, 420, 1150, null, null, null, null, true, 72, 0);
        assert.equal(arcsConCache.length, 3);
        assert.deepEqual(arcsConCache, arcsSinCache, 'la base cacheada y el respaldo del minimapa dibujan la misma geometría');

        // En cliente.js: texto flotante tolera contextos sin strokeText, botón de recarga anima al volver a 0 y copia delega en sitio.js
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');
        const textosPintados = [];
        const btnHabImpulso = mkEl();
        const elCdImpulso = mkEl({ hidden: true });
        const btnCopiarCodigo = mkEl();
        const cajaCodigoRecup = mkEl({ hidden: true });
        const textoCodigoRecup = mkEl();
        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const ctxMin = {
            setTransform() {}, save() {}, restore() {}, clearRect() {},
            translate() {}, scale() {}, rotate() {}, beginPath() {}, closePath() {},
            moveTo() {}, lineTo() {}, fill() {}, stroke() {},
            fillText(txt) { textosPintados.push(txt); },
        };
        const mapaDom = {
            juegoCanvas: {
                width: 900, height: 560, getContext: () => ctxMin,
                getBoundingClientRect: () => ({ ...rectEsc }),
                setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {},
            },
            escenarioJuego: mkEl({ getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoHud: mkEl({ hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoEntrada: mkEl({ hidden: false }),
            juegoTutorial: mkEl({ hidden: true }),
            formEntrarJuego: mkEl(),
            inputApodoInicial: mkEl({ value: 'Limpio' }),
            btnHabImpulso,
            cdImpulso: elCdImpulso,
            btnHabNova: mkEl(),
            cdNova: mkEl({ hidden: true }),
            btnCopiarCodigo,
            cajaCodigoRecup,
            textoCodigoRecup,
            juegoAvisos: mkEl(),
            hudPistaInicio: mkEl({ hidden: true }),
            juegoCelebracion: mkEl({ hidden: true }),
            hudObjetivoCaja: mkEl({ hidden: true }),
            hudObjetivoTexto: mkEl(),
            hudEmotesCaja: mkEl({ hidden: true }),
            btnEmotesAbrir: mkEl(),
            emotesBandeja: mkEl({ hidden: true }),
            hudHabilidades: mkEl({ hidden: true }),
            hudTeclas: mkEl({ hidden: true }),
            errorEntrada: mkEl({ hidden: true }),
            juegoOnline: mkEl(),
            listaMejoras: mkEl(),
            listaAspectos: mkEl(),
            listaMisiones: mkEl(),
            listaLogros: mkEl(),
            listaRankingJuego: mkEl(),
        };
        const sockets = [];
        const rafCola = [];
        let ioCb = null;
        let copiadoViaSitio = '';
        const FakeWs = crearFakeWsClass(sockets, 1);
        const doc = {
            hidden: false, fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null, querySelectorAll: () => [],
            createElement: () => mkEl(), createTextNode: (t) => ({ textContent: t }),
            addEventListener() {},
        };
        const sbCli = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => 2000 },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            iudexCopiarTexto: async (txt) => { copiadoViaSitio = txt; return true; },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }], SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0, arcSeguro() {},
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarMinimapa() {}, dibujarJoystick() {}, dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {}, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sbCli.window = sbCli;
        vm.runInNewContext(jsCliente, sbCli);

        mapaDom.formEntrarJuego.emit('submit', { preventDefault() {} });
        const ws = sockets[0];
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false, codigoRecuperacion: 'ABCD-2345-EFGH',
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                    zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                    aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                    emotes: [], logros: [], rachaRecompensas: [],
                },
                perfil: {
                    id: 1, apodo: 'Limpio', nivel: 1, xp: 0, xpSiguiente: 85, chispas: 20, estilo: null,
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 1, monstruos: 1 },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        ioCb([{ isIntersecting: true }]);

        // Recarga: pasa de 15 décimas a 0 y dispara clase recien-lista
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 1, me: [0, 0, 100, 100, 15, 0, 0, 0, 0, 0],
                ev: [
                    { tipo: 'mk', x: 10, y: 10, pid: 1, xp: 16, ch: 3 },
                    { tipo: 'dzin', x: 10, y: 10, pid: 1, xp: 15, ch: 6 },
                    { tipo: 'h', x: 10, y: 10, d: 24, crit: 1, pid: 1 },
                ],
            }),
        });
        assert.equal(elCdImpulso.textContent, '1.5');
        assert.equal(btnHabImpulso.classList.contains('en-recarga'), true);

        const lote = rafCola.splice(0, rafCola.length);
        for (const fn of lote) fn();
        assert.equal(textosPintados.includes('+16 XP · +3 ✨'), true, 'dibuja texto flotante sin requerir strokeText');
        assert.equal(textosPintados.includes('-24!'), true, 'dibuja daño crítico sin requerir strokeText');

        ws.emit('message', { data: JSON.stringify({ t: 'w', on: 1, me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0] }) });
        assert.equal(btnHabImpulso.classList.contains('en-recarga'), false);
        assert.equal(btnHabImpulso.classList.contains('recien-lista'), true);

        btnCopiarCodigo.emit('click');
        for (let i = 0; i < 4; i++) await Promise.resolve();
        assert.equal(copiadoViaSitio, 'ABCD-2345-EFGH', 'copiar código delega en window.iudexCopiarTexto');
    });

    it('unifica formatearAvisoRacha, diaAnterior y manejo de recuperación autenticado/no autenticado en el servidor', () => {
        assert.equal(diaAnterior('2026-01-01'), '2025-12-31');
        assert.equal(diaAnterior('2026-03-01'), '2026-02-28');

        const aviso = formatearAvisoRacha(
            { racha: { actual: 3 }, desbloqueados: { sombrero: ['bandana'], aura: [] } },
            { bonoRacha: 35, bonoRachaXp: 50, aspectoRacha: 'Pañuelo Chispa' }
        );
        assert.match(aviso, /¡Racha 3d! \+35 ✨ · \+50 XP · Pañuelo Chispa · Mañana:/);

        const dir = carpetaTemporal();
        class FakeWs extends EventEmitter {
            constructor() { super(); this.readyState = 1; this.bufferedAmount = 0; this.enviados = []; this.cerradoCon = null; }
            send(s) { this.enviados.push(JSON.parse(s)); }
            close(code, reason) { this.cerradoCon = { code, reason }; this.readyState = 3; this.emit('close'); }
            terminate() { this.close(1006, 'terminated'); }
            ping() {}
        }
        const srv = crearServidorJuego({
            carpeta: dir,
            salirProceso: false,
            ws: {
                WebSocketServer: class extends EventEmitter { handleUpgrade() {} close(cb) { if (cb) cb(); } },
                WebSocket: { OPEN: 1, CLOSED: 3 },
            },
        });
        try {
            // Crear cuenta A y B
            const wsA = new FakeWs();
            const sesA = srv.conectarSocket(wsA, '198.51.100.51');
            srv.manejarMensaje(wsA, sesA, { t: 'hola', apodo: 'CuentaUno' });
            const bienvA = wsA.enviados.find((m) => m.t === 'bienvenida');
            const idA = bienvA.perfil.id;

            // 1) Recuperación no autenticada con código inválido -> envía error y cierra tras 4 fallos
            const wsBad = new FakeWs();
            const sesBad = srv.conectarSocket(wsBad, '198.51.100.52');
            srv.manejarMensaje(wsBad, sesBad, { t: 'recuperar', codigo: 'XXXX-XXXX-XXXX' });
            assert.equal(wsBad.enviados[0].t, 'error');
            assert.equal(wsBad.enviados[0].codigo, 'recuperar');

            // 2) Recuperación autenticada: fallo envía aviso; código válido cambia de cuenta B -> A limpiando B
            const wsB = new FakeWs();
            const sesB = srv.conectarSocket(wsB, '198.51.100.53');
            srv.manejarMensaje(wsB, sesB, { t: 'hola', apodo: 'CuentaDos' });
            const idB = wsB.enviados.find((m) => m.t === 'bienvenida').perfil.id;

            wsB.enviados.length = 0;
            srv.manejarMensaje(wsB, sesB, { t: 'recuperar', codigo: 'ZZZZ-ZZZZ-ZZZZ' });
            assert.equal(wsB.enviados[0].t, 'aviso', 'autenticado recibe aviso ante código inválido');

            wsB.enviados.length = 0;
            srv.manejarMensaje(wsB, sesB, { t: 'recuperar', codigo: bienvA.codigoRecuperacion });
            const bienvRec = wsB.enviados.find((m) => m.t === 'bienvenida');
            assert.ok(bienvRec && bienvRec.perfil.id === idA, 'cambia a la cuenta recuperada');
            assert.equal(srv.mundo.jugadores.has(idB), false, 'retira la cuenta anterior del mundo');
            assert.equal(srv.socketPorCuenta.get(idA), wsB);
        } finally {
            srv.apagar(0);
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('Sinergia cooperativa, esquive perfecto, cristal vital, radar y guía de zonas', () => {
    it('premia el Esquive Perfecto una sola vez por impulso, da impulso de velocidad al combo y prioriza bien el auto-ataque', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('Reflejos', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            const j = mundo.unirJugador(cuenta, ahora);
            mundo.monstruos.clear();
            mundo.cristales.clear();
            j.x = 0; j.y = 0;
            j.inmuneHasta = 0;

            // 1) Esquive Perfecto: al recibir ataque durante inmunidad de Impulso no pierde vida, reduce CD y da XP/chispas
            assert.equal(mundo.usarHabilidad(cuenta.id, 'impulso', ahora + 100).ok, true);
            const cdAntes = j.cdImpulsoHasta;
            const xpAntes = cuenta.xpTotal;
            const chAntes = cuenta.chispas;
            mundo.limpiarEventos();

            mundo._danarJugador(j, 25, ahora + 200);
            assert.equal(j.hp, HP_BASE, 'esquive perfecto absorbe todo el daño');
            assert.equal(j.cdImpulsoHasta, Math.max(ahora + 1000, cdAntes - ESQUIVE_REDUCCION_CD_MS), 'reduce enfriamiento de Impulso');
            assert.equal(cuenta.xpTotal - xpAntes, ESQUIVE_XP);
            assert.equal(cuenta.chispas - chAntes, ESQUIVE_CHISPAS);
            assert.equal(cuenta.stats.esquives, 1);
            assert.equal(cuenta.diario.progreso.esquives, 1);
            const paqEsq = mundo.generarPaquetePara(cuenta.id, ahora + 200).paquete;
            assert.equal((paqEsq.ev || []).some((e) => e.tipo === 'esq' && e.xp === ESQUIVE_XP), true);

            // Un segundo golpe en el mismo Impulso no duplica la recompensa
            mundo._danarJugador(j, 25, ahora + 260);
            assert.equal(cuenta.stats.esquives, 1);

            // 2) Velocidad extra en combo ×3 / ×5 y golpear al jefe refresca el temporizador de combo
            j.combo = 0;
            const vel0 = mundo.velocidadJugador(cuenta, j);
            j.combo = 3;
            const vel3 = mundo.velocidadJugador(cuenta, j);
            j.combo = 5;
            const vel5 = mundo.velocidadJugador(cuenta, j);
            assert.ok(vel3 > vel0 && vel5 > vel3, 'el combo da impulso progresivo de velocidad');

            j.ultimoKillMs = ahora + 1000;
            const jefe = mundo.generarJefe(ahora + 7000);
            mundo._danarJefe(20, cuenta, j, ahora + 7200, false);
            assert.equal(j.ultimoKillMs, ahora + 7200, 'golpear al jefe mantiene vivo el combo activo');

            // 3) Auto-ataque mide distancia al borde real (no pierde al Jefe ante una Brumita detrás) y prioriza Prisma Travieso
            jefe.x = 110; jefe.y = 0; // borde a 110 - 64 = 46 px
            const brum = mundo._crearMonstruo('brumita', -95, 0, ahora + 7300); // borde a 95 - 18 = 77 px (centro más cerca que jefe!)
            const blancoJefe = mundo._enemigoMasCercano(0, 0, ATAQUE_RANGO);
            assert.equal(blancoJefe && blancoJefe.esJefe, true, 'prioriza al Jefe pegado por borde antes que a la Brumita');

            mundo.jefe = null;
            const prisma = mundo._crearMonstruo('prisma', 110, 0, ahora + 7350);
            const blancoPrisma = mundo._enemigoMasCercano(0, 0, ATAQUE_RANGO);
            assert.equal(blancoPrisma && blancoPrisma.entidad.id, prisma.id, 'prioriza al Prisma Travieso frente a la Brumita');
            assert.ok(brum.id !== prisma.id);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('recompensa curar aliados con Onda, mejora recarga de Guardián y activa Saludo en equipo anti-multibox', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const c1 = almacen.crearCuenta('Soporte1', ahora).cuenta;
            const c2 = almacen.crearCuenta('Aliado2', ahora).cuenta;
            const cClon = almacen.crearCuenta('ClonIP', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            const j1 = mundo.unirJugador(c1, ahora, { ipClave: 'ip-1' });
            const j2 = mundo.unirJugador(c2, ahora, { ipClave: 'ip-2' });
            const jClon = mundo.unirJugador(cClon, ahora, { ipClave: 'ip-1' });
            j1.x = 0; j1.y = 0;
            j2.x = 60; j2.y = 0;
            jClon.x = -30; jClon.y = 0;
            mundo.monstruos.clear();
            mundo.cristales.clear();

            // 1) Guardián recarga Onda Chispa 10% más rápido
            const cdSinEstilo = mundo.enfriamientoHabilidadMs(c1, 'nova', j1, ahora);
            c1.nivel = 5;
            assert.equal(mundo.elegirEstilo(c1.id, 'guardian', ahora).ok, true);
            const cdGuardian = mundo.enfriamientoHabilidadMs(c1, 'nova', j1, ahora);
            assert.ok(cdGuardian < cdSinEstilo, 'Guardián reduce la espera de Onda Chispa');

            // 2) Curar aliado de distinta IP premia al sanador con XP, chispas y evento privado hlb
            j2.hp = 50;
            jClon.hp = 50;
            const xpAntesCur = c1.xpTotal;
            const chAntesCur = c1.chispas;
            mundo.limpiarEventos();
            assert.equal(mundo.usarHabilidad(c1.id, 'nova', ahora + 100).ok, true);
            assert.equal(c1.stats.curaciones, 1, 'solo contabiliza al aliado de distinta IP');
            assert.equal(c1.xpTotal - xpAntesCur, CURACION_ALIADO_XP);
            assert.equal(c1.chispas - chAntesCur, CURACION_ALIADO_CHISPAS);
            const paq1 = mundo.generarPaquetePara(c1.id, ahora + 100).paquete;
            const paq2 = mundo.generarPaquetePara(c2.id, ahora + 100).paquete;
            assert.equal((paq1.ev || []).some((e) => e.tipo === 'hlb' && e.xp === CURACION_ALIADO_XP), true);
            assert.equal((paq2.ev || []).some((e) => e.tipo === 'hlb'), false, 'hlb es privado del sanador');

            // 3) Saludo en equipo: responder emote cercano de distinta IP cura, premia, bloquea misma IP y respeta cooldown
            j1.hp = 50;
            j2.hp = 50;
            const xp1Antes = c1.xpTotal;
            const xp2Antes = c2.xpTotal;
            const ch1Antes = c1.chispas;
            mundo.limpiarEventos();

            assert.equal(mundo.enviarEmote(c1.id, 'hola', ahora + 200), true);
            // Misma IP (clon) no activa saludo en equipo
            assert.equal(mundo.enviarEmote(cClon.id, 'hola', ahora + 600), true);
            assert.equal(c1.stats.saludosEquipo, 0, 'misma IP no dispara Saludo en equipo');

            // Aliado de distinta IP responde dentro de la ventana -> ambos cobran
            assert.equal(mundo.enviarEmote(c2.id, 'equipo', ahora + 1000), true);
            assert.equal(c1.stats.saludosEquipo, 1);
            assert.equal(c2.stats.saludosEquipo, 1);
            assert.equal(c1.xpTotal - xp1Antes, SALUDO_EQUIPO_XP);
            assert.equal(c2.xpTotal - xp2Antes, SALUDO_EQUIPO_XP);
            assert.equal(c1.chispas - ch1Antes, SALUDO_EQUIPO_CHISPAS);
            assert.equal(j1.hp, 50 + SALUDO_EQUIPO_CURA);
            assert.equal(j2.hp, 50 + SALUDO_EQUIPO_CURA);
            assert.equal(mundo.eventos.some((e) => e.tipo === 'sal' && e.pid === c2.id && e.pid2 === c1.id), true);

            // Cooldown de saludo sobrevive a desconexión/reconexión rápida y se libera tras 25s
            mundo.quitarJugador(c1.id, ahora + 2000);
            const j1Re = mundo.unirJugador(c1, ahora + 2500, { ipClave: 'ip-1' });
            j1Re.x = 0; j1Re.y = 0;
            assert.equal(mundo.enviarEmote(c1.id, 'gg', ahora + 5000), true);
            assert.equal(mundo.enviarEmote(c2.id, 'gg', ahora + 5400), true);
            assert.equal(c1.stats.saludosEquipo, 1, 'conserva enfriamiento de saludo incluso tras reconectar');

            const tDespuesCd = ahora + 1000 + COOLDOWN_SALUDO_EQUIPO_MS + 1000;
            assert.equal(mundo.enviarEmote(c1.id, 'hola', tDespuesCd), true);
            assert.equal(mundo.enviarEmote(c2.id, 'gracias', tDespuesCd + 500), true);
            assert.equal(c1.stats.saludosEquipo, 2, 'permite nuevo saludo en equipo al pasar el enfriamiento');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('genera Cristales Vitales, otorga bono cooperativo en Jefe y Destello y envía radar mp fuera del AOI', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const c1 = almacen.crearCuenta('Heroe1', ahora).cuenta;
            const c2 = almacen.crearCuenta('Heroe2', ahora).cuenta;
            const cClon = almacen.crearCuenta('Clon2', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            const j1 = mundo.unirJugador(c1, ahora, { ipClave: 'ip-1' });
            const j2 = mundo.unirJugador(c2, ahora, { ipClave: 'ip-2' });
            j1.x = 0; j1.y = 0;
            j2.x = 60; j2.y = 0;
            j1.inmuneHasta = ahora + 10000;
            j2.inmuneHasta = ahora + 10000;
            mundo.monstruos.clear();
            mundo.cristales.clear();

            // 1) Centinela derrotado suelta Cristal Vital (tipo 3) que cura al recolector y a aliados cercanos
            c1.logros.push('primer_cristal', 'vencedor_jefe');
            const cent = mundo._crearMonstruo('centinela', 40, 0, ahora);
            mundo._danarMonstruo(cent, 999, c1, j1, ahora + 50, true);
            const vital = [...mundo.cristales.values()].find((c) => c.tipo === 3);
            assert.ok(vital, 'Centinela derrotado suelta un Cristal Vital');

            mundo.cristales.clear();
            c1.xp = 0;
            vital.x = 0; vital.y = 0;
            mundo.cristales.set(vital.id, vital);
            j1.hp = 50;
            j2.hp = 50;
            mundo.tick(50, ahora + 100);
            assert.equal(j1.hp, 50 + CRISTAL_VITAL_CURA, 'Cristal Vital cura al recolector');
            assert.equal(j2.hp, 50 + CRISTAL_VITAL_CURA_ALIADO, 'Cristal Vital cura en área a aliados cercanos');

            // 2) Fase 2 del Jefe suelta 2 Cristales Vitales y vencerlo en equipo (IPs distintas) da bono + más cristales
            mundo.cristales.clear();
            const jefe = mundo.generarJefe(ahora + 200);
            jefe.hp = Math.floor(jefe.maxHp * 0.45);
            mundo.tick(50, ahora + 250);
            assert.equal([...mundo.cristales.values()].filter((c) => c.tipo === 3).length, 2, 'Fase 2 suelta 2 Cristales Vitales');

            mundo.cristales.clear();
            mundo.limpiarEventos();
            mundo._danarJefe(80, c1, j1, ahora + 300, true);
            jefe.hp = 40;
            mundo._danarJefe(80, c2, j2, ahora + 350, true);
            assert.equal(mundo.jefe, null);
            assert.equal(mundo.cristales.size, JEFE_CONFIG.cristalesDrop + 4, 'el equipo de 2 recibe lluvia ampliada de cristales');
            const paqJ1 = mundo.generarPaquetePara(c1.id, ahora + 350).paquete;
            const evJwinCoop = (paqJ1.ev || []).find((e) => e.tipo === 'jwin');
            assert.ok(evJwinCoop && evJwinCoop.eq === 2, 'jwin indica victoria en equipo ×2');

            // Misma IP (multibox) no infla el bono de equipo del Jefe
            const jClon = mundo.unirJugador(cClon, ahora + 400, { ipClave: 'ip-1' });
            jClon.x = 20; jClon.y = 0;
            mundo.cristales.clear();
            mundo.limpiarEventos();
            const jefe2 = mundo.generarJefe(ahora + 450);
            mundo._danarJefe(80, cClon, jClon, ahora + 500, true);
            jefe2.hp = 40;
            mundo._danarJefe(80, c1, j1, ahora + 550, true);
            const paqJ2 = mundo.generarPaquetePara(c1.id, ahora + 550).paquete;
            const evJwinSolo = (paqJ2.ev || []).find((e) => e.tipo === 'jwin');
            assert.ok(evJwinSolo && evJwinSolo.eq === undefined, 'misma IP no cuenta como equipo');
            assert.ok(evJwinCoop.xp > evJwinSolo.xp && evJwinCoop.ch > evJwinSolo.ch, 'vencer con aliado de otra IP rinde más XP y chispas');
            assert.equal(mundo.cristales.size, JEFE_CONFIG.cristalesDrop);
            mundo.quitarJugador(cClon.id, ahora + 600);

            // 3) Destello en equipo: 2 aliados de distinta IP dentro del círculo disparan pulso extra y bono dzcoop
            const d = mundo.generarDestello(ahora + 700, 'lago');
            mundo.monstruos.clear();
            j1.x = d.x; j1.y = d.y;
            j2.x = d.x + 20; j2.y = d.y;
            mundo.tick(50, ahora + 750);
            assert.equal(c1.diario.progreso.destellos, 1, 'registra progreso diario de Destello al llegar');

            const tPulso = ahora + 700 + DESTELLO_PULSO_MS + 50;
            mundo.cristales.clear();
            mundo.monstruos.clear();
            mundo.limpiarEventos();
            mundo.ultimoSpawnMs = tPulso;
            c1.xp = 0;
            const xpAntesDz = c1.xpTotal;
            const chAntesDz = c1.chispas;
            mundo.tick(50, tPulso);
            assert.equal(mundo.cristales.size, 3, 'pulso cooperativo en Destello suelta 3 gemas en lugar de 2');
            assert.equal(c1.xpTotal - xpAntesDz, DESTELLO_COOP_XP);
            assert.equal(c1.chispas - chAntesDz, DESTELLO_COOP_CHISPAS);
            const paqDz = mundo.generarPaquetePara(c1.id, tPulso).paquete;
            assert.equal((paqDz.ev || []).some((e) => e.tipo === 'dzcoop'), true);

            // 4) Radar ligero mp reporta aliados activos fuera del AOI sin romper el filtro AOI de ps
            j1.x = 0; j1.y = 0;
            j2.x = 900; j2.y = 400;
            const paqRadar = mundo.generarPaquetePara(c1.id, ahora + 8000).paquete;
            assert.equal(paqRadar.ps, undefined, 'ps sigue estrictamente filtrado al AOI');
            assert.deepEqual(paqRadar.mp, [[90, 40]], 'mp reporta la posición cuantizada del aliado lejano para el minimapa');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('dibuja Cristal Vital, efecto de combo, cuenta atrás KO y radar en arte.js, y suena esquive/saludo en audio.js', () => {
        const codigoArte = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'arte.js'), 'utf8');
        const sbArte = { window: {}, Math, Number };
        vm.runInNewContext(codigoArte, sbArte);
        const Arte = sbArte.window.ValleArte;

        const textos = [];
        const arcs = [];
        const noop = () => {};
        const ctx = {
            save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
            beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
            quadraticCurveTo: noop, fill: noop, stroke: noop, clip: noop,
            fillRect: noop, strokeRect: noop, setLineDash: noop, clearRect: noop,
            fillText(txt) { textos.push(String(txt)); },
            measureText: (s) => ({ width: String(s).length * 7 }),
            arc(x, y, r) {
                if (!Number.isFinite(r) || r < 0) throw new RangeError(`arc inválido: ${r}`);
                arcs.push({ x, y, r });
            },
            ellipse(x, y, rx, ry) {
                if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx < 0 || ry < 0) throw new RangeError('ellipse inválida');
            },
        };

        assert.doesNotThrow(() => {
            Arte.dibujarCristal(ctx, 20, 30, 3, 1.4);
            Arte.dibujarChispin(ctx, 0, 0, {
                id: 1, apodo: 'Racha', nivel: 6, colorIdx: 0, sombreroIdx: 1, auraIdx: 1, mascotaIdx: 1,
                hp: 100, mhp: 100, flags: 0, esYo: true, combo: 5,
            }, 1.4);
            Arte.dibujarChispin(ctx, 0, 0, {
                id: 1, apodo: 'Caido', nivel: 6, colorIdx: 0, sombreroIdx: 0, auraIdx: 0, mascotaIdx: 0,
                hp: 0, mhp: 100, flags: 1, esYo: true, koSeg: 2,
            }, 1.4);
        });
        assert.equal(textos.includes('Reaparece en 2s'), true, 'muestra cuenta atrás de reaparición sobre el Chispín');

        arcs.length = 0;
        Arte.dibujarMinimapa(ctx, 390, 420, 1150, { x: 0, y: 0 }, new Map(), new Map(), null, false, 72, 1.0, null, 0, [[-500, -470], [500, 470]]);
        assert.ok(arcs.filter((a) => a.r === 2).length >= 2, 'dibuja los aliados lejanos del radar en el minimapa');

        // Tonos nuevos en audio.js (esquive y saludo)
        const codigoAudio = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'audio.js'), 'utf8');
        let oscCount = 0;
        class FakeCtx {
            constructor() { this.state = 'running'; this.currentTime = 1; this.destination = {}; }
            resume() { return Promise.resolve(); }
            createGain() {
                return {
                    gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
                    connect() {}, disconnect() {},
                };
            }
            createOscillator() {
                oscCount++;
                return {
                    type: '', onended: null,
                    frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
                    connect() {}, disconnect() {}, start() {}, stop() {},
                };
            }
        }
        const sbAudio = {
            window: { AudioContext: FakeCtx },
            document: { hidden: false, addEventListener() {} },
            localStorage: { getItem: () => null, setItem() {} },
            performance: { now: () => 5000 },
            setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Promise,
        };
        vm.runInNewContext(codigoAudio, sbAudio);
        sbAudio.window.ValleAudio.tocar('esquive');
        const trasEsq = oscCount;
        sbAudio.window.ValleAudio.tocar('saludo');
        assert.ok(trasEsq >= 2 && oscCount >= trasEsq + 2, 'reproduce tonos distintos para esquive y saludo');
    });

    it('integra en cliente.js, juego.php y juego.css la guía de zonas, botón de zona, saludo, lazo cooperativo, gap de ranking y reglas fijas', () => {
        const jsCliente = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'cliente.js'), 'utf8');
        const vistaJuego = fs.readFileSync(path.join(__dirname, '..', 'vistas', 'secciones', 'juego.php'), 'utf8');
        const cssJuego = fs.readFileSync(path.join(__dirname, '..', 'css', 'juego.css'), 'utf8');

        // Reglas fijas y salud CSS
        assert.equal(vistaJuego.includes('<td'), false, 'juego.php sigue sin agregar celdas <td>');
        assert.match(vistaJuego, /<button type="button" class="hud-zona" id="hudZonaChip"/);
        assert.match(vistaJuego, /id="guiaZonasJuego"/);
        assert.equal((cssJuego.match(/\{/g) || []).length, (cssJuego.match(/\}/g) || []).length, 'juego.css tiene llaves balanceadas');
        assert.match(cssJuego, /\.hud-combo::after\s*\{/);
        assert.match(cssJuego, /\.btn-emote-toggle\.con-saludo\s*\{/);
        assert.match(cssJuego, /\.zonas-guia-rejilla\s*\{/);

        const textosCanvas = [];
        let enlacesDibujados = 0;
        let lejanosMinimap = null;
        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const ctx = {
            setTransform() {}, save() {}, restore() {}, clearRect() {},
            translate() {}, scale() {}, rotate() {}, beginPath() {}, closePath() {},
            moveTo() {}, lineTo() { enlacesDibujados++; }, fill() {}, stroke() {},
            setLineDash() {}, strokeRect() {},
            fillText(txt) { textosCanvas.push(String(txt)); },
            strokeText() {},
        };

        const hudZonaChip = mkEl('button', { hidden: true });
        const hudCombo = mkEl('span', { hidden: true });
        const hudVidaTexto = mkEl('small');
        const hudHabilidades = mkEl('div', { hidden: true });
        const btnEmotesAbrir = mkEl('button');
        const juegoAvisos = mkEl('div');
        const guiaZonasJuego = mkEl('div', { hidden: true });
        const resumenRacha = mkEl('div');
        const miPuestoNota = mkEl('p');
        const celebracionSub = mkEl('span');
        const tabMejoras = mkEl('button', { dataset: { tab: 'mejoras' } });
        const tabMisiones = mkEl('button', { dataset: { tab: 'misiones' } });
        const tabRanking = mkEl('button', { dataset: { tab: 'ranking' } });

        const mapaDom = {
            juegoCanvas: {
                width: 900, height: 560, getContext: () => ctx,
                getBoundingClientRect: () => ({ ...rectEsc }),
                setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {},
            },
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            hudVidaTexto,
            hudZonaChip,
            hudCombo,
            hudHabilidades,
            btnEmotesAbrir,
            juegoAvisos,
            guiaZonasJuego,
            resumenRacha,
            miPuestoNota,
            celebracionSub,
            celebracionTitulo: mkEl('strong'),
            juegoCelebracion: mkEl('div', { hidden: true }),
            juegoEntrada: mkEl('div', { hidden: false }),
            juegoTutorial: mkEl('div', { hidden: true }),
            formEntrarJuego: mkEl('form'),
            inputApodoInicial: mkEl('input', { value: 'EquipoBO' }),
            hudObjetivoCaja: mkEl('div', { hidden: true }),
            hudObjetivoTexto: mkEl('button'),
            hudEmotesCaja: mkEl('div', { hidden: true }),
            emotesBandeja: mkEl('div', { hidden: true }),
            btnHabImpulso: mkEl('button'),
            btnHabNova: mkEl('button'),
            hudTeclas: mkEl('div', { hidden: true }),
            hudPistaInicio: mkEl('div', { hidden: true }),
            errorEntrada: mkEl('p', { hidden: true }),
            juegoOnline: mkEl('strong'),
            listaMejoras: mkEl('div'),
            listaAspectos: mkEl('div'),
            listaMisiones: mkEl('div'),
            listaLogros: mkEl('div'),
            listaRankingJuego: mkEl('ol'),
            cofreDiarioCaja: mkEl('div'),
            rachaCalendario: mkEl('div'),
        };

        const sockets = [];
        const rafCola = [];
        let ioCb = null;
        const FakeWs = crearFakeWsClass(sockets, 1);

        const doc = {
            hidden: false, fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll: (sel) => (sel === '.juego-tab' ? [tabMejoras, tabMisiones, tabRanking] : []),
            createElement: (tag) => mkEl(tag),
            createElementNS: (_ns, tag) => mkEl(tag),
            createTextNode: (t) => ({ textContent: t }),
            addEventListener() {},
        };
        const sb = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => 5000 },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }], SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0, arcSeguro() {},
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarChispin() {}, dibujarJoystick() {},
                dibujarMinimapa(_c, _w, _h, _r, _yo, _rem, _mon, _j, _lv, _hud, _t, _dz, _m, lej) {
                    lejanosMinimap = Array.isArray(lej) ? Array.from(lej, (p) => (Array.isArray(p) ? Array.from(p) : p)) : lej;
                },
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {}, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        mapaDom.formEntrarJuego.emit('submit', { preventDefault() {} });
        const ws = sockets[0];
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false,
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                    zonas: [
                        { id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60% regeneración', color: '#ff8419' },
                        { id: 'bosque', idx: 1, nombre: 'Bosque Brisa', efecto: '+10% vel', color: '#2dd4c5' },
                        { id: 'forja', idx: 2, nombre: 'Forja Chispa', efecto: '+12% daño', color: '#fb923c' },
                        { id: 'cima', idx: 3, nombre: 'Cima Estelar', efecto: '-15% recarga', color: '#a78bfa' },
                        { id: 'lago', idx: 4, nombre: 'Lago Cuarzo', efecto: '+25% imán', color: '#38bdf8' },
                    ],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }, { aliados: 1, etiqueta: 'Equipo +10% XP' }],
                    aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                    emotes: [{ id: 'hola', texto: '¡Hola!' }],
                    logros: [], rachaRecompensas: [{ dia: 1, chispas: 15, xp: 0, etiqueta: '+15 ✨' }],
                },
                perfil: {
                    id: 1, apodo: 'EquipoBO', nivel: 4, xp: 10, xpSiguiente: 335, xpTotal: 1200, semanalXp: 1200, chispas: 80, estilo: null,
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    siguienteRacha: { dia: 2, chispas: 25, xp: 25, etiqueta: '+25 ✨ · +25 XP' },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 5, monstruos: 2, zonasVistas: ['plaza', 'bosque'] },
                },
                rankings: {
                    semana: '2026-W52',
                    semanal: Array.from({ length: 15 }, (_, i) => ({ id: i + 10, puesto: i + 1, apodo: `Top${i + 1}`, nivel: 6, xp: 2000 - i * 40, color: 'turquesa' })),
                    historico: [], miPosSemanal: 18, miPosHistorica: 18,
                },
            }),
        });
        ioCb([{ isIntersecting: true }]);

        // 1) Guía de 5 zonas + cuenta atrás de reinicio diario BO en pestaña Misiones
        tabMisiones.click();
        assert.equal(guiaZonasJuego.hidden, false);
        assert.equal(guiaZonasJuego.children[1].children.length, 5, 'muestra las 5 zonas en la guía de Misiones');
        assert.match(resumenRacha.children[1].textContent, /Mañana \(en /, 'muestra cuánto falta para 00:00 BO');

        // 2) Gap exacto de XP para entrar al Top 15 en Ranking (último #15 tiene 1440 XP, jugador tiene 1200 -> faltan 241)
        tabRanking.click();
        assert.match(miPuestoNota.textContent, /Te faltan 241 XP para el Top 15/);

        // 3) Tocar el chip de zona muestra el bono actual en aviso flotante
        hudZonaChip.click();
        assert.equal(juegoAvisos.children.some((n) => n.textContent.includes('Plaza Central')), true);

        // 4) Instantánea con aliado cercano, aliado lejano (mp), combo ×3, emote cercano y eventos nuevos
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 3,
                me: [0, 0, 100, 100, 0, 0, 0, 3, 1, 0],
                ps: [[2, 70, 0]],
                mp: [[-50, -47]],
                ev: [
                    { tipo: 'e', x: 70, y: 0, pid: 2, id: 'hola' },
                    { tipo: 'esq', x: 0, y: -20, pid: 1, xp: 8, ch: 2 },
                    { tipo: 'hlb', x: 0, y: -24, pid: 1, n: 1, xp: 8, ch: 2 },
                    { tipo: 'sal', x: 0, y: 0, tx: 70, ty: 0, pid: 1, pid2: 2, xp: 6, ch: 2 },
                    { tipo: 'dzcoop', x: 0, y: -20, pid: 1, xp: 5, ch: 2 },
                    { tipo: 'jwin', x: 0, y: 0, pid: 1, xp: 207, ch: 52, eq: 2 },
                ],
            }),
        });
        assert.equal(btnEmotesAbrir.classList.contains('con-saludo'), true, 'emote cercano ilumina el botón de emotes para responder');
        assert.match(celebracionSub.textContent, /En equipo \(×2\)/, 'celebración del jefe destaca la victoria en equipo');

        const lote = rafCola.splice(0, rafCola.length);
        for (const fn of lote) fn();
        assert.ok(enlacesDibujados >= 1, 'dibuja el lazo cooperativo con aliados cercanos y el arco de saludo');
        assert.deepEqual(lejanosMinimap, [[-500, -470]], 'pasa los aliados lejanos des-cuantizados al minimapa');
        assert.equal(hudCombo.style.props['--combo-pct'], '100%', 'actualiza la barra de duración del combo');
        assert.equal(textosCanvas.some((t) => t.includes('¡Esquive!')), true);
        assert.equal(textosCanvas.some((t) => t.includes('¡Curaste!')), true);
        assert.equal(textosCanvas.some((t) => t.includes('¡Buen equipo!')), true);
        assert.equal(textosCanvas.some((t) => t.includes('¡Destello en equipo!')), true);

        // 5) Estado KO atenúa habilidades y muestra cuenta atrás clara
        ws.emit('message', { data: JSON.stringify({ t: 'w', on: 3, me: [0, 0, 0, 100, 0, 0, 1, 0, 0, 0] }) });
        assert.equal(hudHabilidades.classList.contains('en-ko'), true);
        assert.equal(hudVidaTexto.textContent, 'Reaparece (3s)');

        // 6) Ciclo completo del radar mp: limpia si se omite, filtra entradas inválidas y se conserva en latido de pausa
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.deepEqual(lejanosMinimap, [], 'limpia los aliados lejanos del minimapa cuando la instantánea no trae mp');

        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 3,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0],
                mp: [[-50, -47], null, ['x', 1], [50], [60, 40]],
            }),
        });
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.deepEqual(lejanosMinimap, [[-500, -470], [600, 400]], 'des-cuantiza solo tuplas válidas de mp para el minimapa');

        ws.emit('message', { data: JSON.stringify({ t: 'w', on: 3, p: 1 }) });
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.deepEqual(lejanosMinimap, [[-500, -470], [600, 400]], 'el latido ligero en pausa conserva el radar sin borrarlo');
    });
});

describe('Diseño refinado celular-primero: sin solapes, sin repeticiones y paleta propia', () => {
    it('mantiene cabecera móvil opaca (sin texto fantasma), barra inferior sin colisión, reloj tabular y sombra clara en CERICE', () => {
        const cssBase = leerCss('base.css');
        const cssLayout = leerCss('layout.css');

        // Cabecera opaca en móvil/táctil y translúcida solo con puntero fino + backdrop-filter
        assert.match(extraerBloque(cssBase, ':root'), /--superficie-transl:\s*#[0-9a-f]{6};/i);
        assert.match(extraerBloque(cssBase, 'html[data-theme="light"]'), /--superficie-transl:\s*#[0-9a-f]{6};/i);
        assert.match(cssBase, /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)[\s\S]*--superficie-transl:\s*rgba\(/);
        assert.equal((cssBase.match(/^html\[data-theme="light"\]\s*\{/gm) || []).length, 1);

        // Barra inferior móvil sin colisión entre indicador superior e icono activo
        const navItem = extraerBloque(cssLayout, '.nav-movil-item');
        assert.match(navItem, /padding:\s*7px 2px 4px;/);
        const navIndicador = extraerBloque(cssLayout, '.nav-movil-item.activo::before');
        assert.match(navIndicador, /top:\s*2px;/);
        const navIconoActivo = extraerBloque(cssLayout, '.nav-movil-item.activo .ic');
        assert.doesNotMatch(navIconoActivo, /translateY\(-/);

        // Reloj editorial tabular, acentos por plataforma y sombra limpia de CERICE 360 en tema claro
        assert.match(extraerBloque(cssLayout, '.reloj-hora'), /font-family:\s*var\(--fuente\)/);
        assert.match(extraerBloque(cssLayout, '.reloj-hora'), /font-variant-numeric:\s*tabular-nums/);
        assert.match(extraerBloque(cssLayout, '.directo-contador'), /font-family:\s*var\(--fuente\)/);
        assert.match(extraerBloque(cssLayout, '.directo-contador'), /font-variant-numeric:\s*tabular-nums/);
        assert.match(extraerBloque(cssLayout, 'html[data-theme="light"] .cerice-link'), /box-shadow:/);
        assert.match(cssLayout, /\.red-tiktok\s*\{\s*--red-col:/);
        assert.match(cssLayout, /@keyframes toastEntrar\s*\{/);
    });

    it('evita botones duplicados en directo y muestra estado conciso y honesto en portada', () => {
        const vistaCab = fs.readFileSync(path.join(__dirname, '..', 'vistas', 'secciones', 'cabecera.php'), 'utf8');
        const cssLayout = leerCss('layout.css');
        const jsSitio = fs.readFileSync(path.join(__dirname, '..', 'js', 'sitio.js'), 'utf8');

        const mCabLive = vistaCab.match(/id="cabinaAccionesLive"[^>]*>([\s\S]*?)<\/div>/);
        assert.ok(mCabLive, 'debe existir cabinaAccionesLive');
        assert.equal(mCabLive[1].includes('href="#juego"'), false, 'la cabina en vivo no duplica el CTA de #juego');
        assert.equal(mCabLive[1].includes('href="#comunidad"'), true, 'la cabina en vivo enlaza al podio y regalos');
        assert.match(vistaCab, /class="cta-bono-vivo"/);
        assert.match(cssLayout, /body\[data-en-vivo="1"\]\s+\.cta-bono-vivo\s*\{[^}]*display:\s*inline-flex/s);

        const fechaFijaMs = Date.parse('2026-12-26T03:54:13Z'); // Viernes 25 dic 23:54:13 BO
        class FechaFija extends Date {
            constructor(...args) {
                if (args.length === 0) super(fechaFijaMs);
                else super(...args);
            }
            static now() { return fechaFijaMs; }
        }
        const nodos = {
            textoEstadoHero: { textContent: '' },
            subEstadoHero: { textContent: '' },
            fechaBolivia: { textContent: '' },
            currentTime: { textContent: '' },
            countdown: { textContent: '' },
            progresoAgenda: { style: {} },
        };
        const winListeners = {};
        const doc = {
            hidden: false,
            body: { dataset: { enVivo: '0' } },
            documentElement: { getAttribute: () => 'dark', setAttribute() {}, scrollHeight: 1200 },
            getElementById: (id) => nodos[id] || null,
            querySelector: () => null,
            querySelectorAll: () => [],
            addEventListener() {},
        };
        const win = {
            matchMedia: () => ({ matches: false }),
            addEventListener(t, fn) { (winListeners[t] ||= []).push(fn); },
            scrollY: 0,
            pageYOffset: 0,
            innerHeight: 844,
        };
        vm.runInNewContext(jsSitio, {
            window: win,
            document: doc,
            localStorage: { setItem() {}, getItem: () => null },
            Date: FechaFija,
            setInterval: () => 1,
            setTimeout: () => 1,
            clearTimeout() {},
            requestAnimationFrame: () => 1,
        });

        assert.equal(nodos.textoEstadoHero.textContent, 'Fuera de directo');
        assert.equal(nodos.subEstadoHero.textContent, 'Agenda mañana: faltan 21:05:47');

        for (const fn of winListeners['iudex:studio'] || []) {
            fn({ detail: { enVivo: true, conectado: true } });
        }
        assert.equal(doc.body.dataset.enVivo, '1');
        assert.equal(nodos.textoEstadoHero.textContent, 'En directo ahora en TikTok');
        assert.equal(nodos.subEstadoHero.textContent, 'Confirmado por Studio · XP ×2 activo');
    });

    it('asigna tonos variados y deterministas a avatares iniciales en comunidad.js sin usar innerHTML', async () => {
        const jsComunidad = fs.readFileSync(path.join(__dirname, '..', 'js', 'comunidad.js'), 'utf8');
        const cssLayout = leerCss('layout.css');
        const sinComentarios = (src) => src.replace(
            /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
            (m) => (m.startsWith('/') ? '' : m)
        );
        const codigoComunidad = sinComentarios(jsComunidad);
        assert.equal(codigoComunidad.includes('https://'), true, 'conserva cadenas https:// al quitar comentarios');
        assert.equal(/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(codigoComunidad), false, 'comunidad.js nunca usa innerHTML');

        const nodos = {
            comunidad: mkEl('section'),
            rankings: mkEl('div'),
            comunidadEspera: mkEl('div'),
            'ranking-likes': mkEl('ol'),
            'ranking-diamantes': mkEl('ol'),
            regalos: mkEl('div'),
            regalosLista: mkEl('ul'),
            periodos: mkEl('div'),
        };
        const foto = {
            conectado: true,
            en_vivo: true,
            ranking: {
                likes: {
                    semana: [
                        { puesto: 1, nombre: 'Ana', valor: 900, avatar: null },
                        { puesto: 2, nombre: 'Luchito', valor: 780, avatar: null },
                        { puesto: 3, nombre: 'Camila', valor: 660, avatar: null },
                        { puesto: 4, nombre: 'Mateo', valor: 540, avatar: null },
                        { puesto: 5, nombre: 'Sofi', valor: 420, avatar: null },
                    ],
                    hoy: [], mes: [], total: [],
                },
                diamantes: { hoy: [], semana: [], mes: [], total: [] },
            },
            regalos: [{ regalo: 'Rosa', diamantes: 1, cantidad: 1, que: 'Chispa en pantalla', imagen: null }],
        };

        const doc = {
            hidden: false,
            getElementById: (id) => nodos[id] || null,
            createElement: (tag) => mkEl(tag),
            createElementNS: (_ns, tag) => mkEl(tag),
            createTextNode: (t) => ({ textContent: String(t) }),
            addEventListener() {},
        };
        class FakeCustomEvent {
            constructor(type, init) {
                this.type = type;
                this.detail = init && init.detail;
            }
        }
        vm.runInNewContext(jsComunidad, {
            window: { addEventListener() {}, dispatchEvent() {} },
            document: doc,
            navigator: { onLine: true },
            fetch: () => Promise.resolve({
                status: 200,
                ok: true,
                headers: { get: () => null },
                json: async () => foto,
            }),
            CustomEvent: FakeCustomEvent,
            AbortController,
            setInterval: () => 1,
            setTimeout: () => 1,
            clearTimeout() {},
            JSON,
            Promise,
            Number,
            Array,
            Object,
            String,
            Boolean,
        });
        for (let i = 0; i < 8; i++) await Promise.resolve();

        const filasLikes = nodos['ranking-likes'].children;
        assert.equal(filasLikes.length, 5);
        const tonos = new Set();
        for (const li of filasLikes) {
            const av = li.children[1];
            assert.match(av.className, /\bsin-imagen\b/);
            const mTono = av.className.match(/\bav-tono-([0-4])\b/);
            assert.ok(mTono, `avatar de reserva debe recibir clase av-tono-0..4 (obtuvo "${av.className}")`);
            tonos.add(mTono[1]);
        }
        assert.ok(tonos.size >= 3, `el podio debe variar tonos entre participantes (obtuvo ${tonos.size})`);

        const regaloAv = nodos.regalosLista.children[0].children[0];
        assert.match(regaloAv.className, /\bsin-imagen\b/);
        assert.doesNotMatch(regaloAv.className, /\bav-tono-/, 'regalos con icono de reserva no aplican tonos de avatar');
        assert.match(cssLayout, /\.sin-imagen\.av-tono-1\s*\{/);
        assert.match(cssLayout, /\.sin-imagen\.av-tono-4\s*\{/);
        assert.match(cssLayout, /html\[data-theme="light"\]\s+\.sin-imagen\.av-tono-2\s*\{/);
    });

    it('protege HUD, emotes, avisos y tarjetas de Valle Chispa a 390 px sin roces con el minimapa ni apretones', () => {
        const cssJuego = leerCss('juego.css');

        const hudObj = extraerBloque(cssJuego, '.hud-objetivo-fila');
        assert.match(hudObj, /max-width:\s*calc\(100%\s*-\s*74px\)/, 'deja holgura limpia entre la fila de objetivo y el minimapa a 390 px');
        const hudObjFs = extraerBloque(cssJuego, '.escenario-juego.pantalla-completa .hud-objetivo-fila');
        assert.match(hudObjFs, /env\(safe-area-inset-right\)/);

        const avisos = extraerBloque(cssJuego, '.juego-avisos');
        const emotes = extraerBloque(cssJuego, '.hud-emotes');
        const zAvisos = Number((avisos.match(/z-index:\s*(\d+)/) || [])[1] || 0);
        const zEmotes = Number((emotes.match(/z-index:\s*(\d+)/) || [])[1] || 0);
        assert.ok(zEmotes > zAvisos, 'la bandeja de emotes se apila por encima de los avisos flotantes');

        assert.match(extraerBloque(cssJuego, '.juego-aviso-item'), /word-break:\s*break-word/);
        assert.match(cssJuego, /@keyframes panelSuave\s*\{/);

        const mMovil = cssJuego.match(/@media\s*\(max-width:\s*480px\)\s*\{([\s\S]*?)\n\}/);
        assert.ok(mMovil);
        assert.match(mMovil[1], /\.juego-herramientas\s*\{[^}]*repeat\(4,\s*minmax\(0,\s*1fr\)\)/s);
        assert.match(mMovil[1], /\.mejora-card\s*\{[^}]*padding:\s*10px 11px/s);
        assert.match(mMovil[1], /\.aspecto-card\s*\{[^}]*padding:\s*10px/s);
        assert.match(cssJuego, /@media\s*\(max-width:\s*360px\)\s*\{[\s\S]*\.cuenta-form\s*\{[^}]*flex-wrap:\s*wrap/s);
    });

    it('cierra rápido el servidor WebSocket al apagar (sin colgar keep-alive) y limpia el socket en pagehide', async () => {
        const dir = carpetaTemporal();
        const srv = crearServidorJuego({
            carpeta: dir,
            salirProceso: false,
            ws: {
                WebSocketServer: class extends EventEmitter {
                    handleUpgrade() {}
                    close(cb) { if (cb) cb(); }
                },
                WebSocket: { OPEN: 1, CLOSED: 3 },
            },
        });
        try {
            // 1) /salud y 426 devuelven Connection: close para no retener sockets keep-alive en apagado
            const pedirHttp = (url) => {
                let estado = 0;
                let cabeceras = null;
                let cuerpo = '';
                const res = {
                    writeHead(cod, hdrs) { estado = cod; cabeceras = hdrs; },
                    end(txt = '') { cuerpo += String(txt); },
                };
                srv.servidorHttp.emit('request', { url }, res);
                return { estado, cabeceras, cuerpo };
            };
            const rSalud = pedirHttp('/salud');
            assert.equal(rSalud.estado, 200);
            assert.equal(rSalud.cabeceras.Connection, 'close');
            assert.equal(JSON.parse(rSalud.cuerpo).ok, true);

            const rOtro = pedirHttp('/');
            assert.equal(rOtro.estado, 426);
            assert.equal(rOtro.cabeceras.Connection, 'close');

            // 2) rechazarUpgrade protege el socket frente a errores asíncronos (EPIPE/ECONNRESET)
            const sErr = new EventEmitter();
            sErr.escrito = '';
            sErr.end = (d) => { sErr.escrito += String(d || ''); };
            sErr.destroy = () => {};
            srv.manejarUpgrade({
                url: '/otra',
                headers: { host: '127.0.0.1:8399', origin: 'http://127.0.0.1:8399' },
                socket: { remoteAddress: '127.0.0.1' },
            }, sErr, Buffer.alloc(0));
            assert.match(sErr.escrito, /404 Not Found/);
            assert.doesNotThrow(() => sErr.emit('error', new Error('EPIPE')));

            // 3) apagar() cierra conexiones inactivas al instante y fuerza el cierre de sockets colgados tras 150ms
            let closeHttpLlamado = false;
            let idleCerrados = false;
            let allCerrados = false;
            let closeHttpCb = null;
            Object.defineProperty(srv.servidorHttp, 'listening', { value: true, configurable: true });
            srv.servidorHttp.close = (cb) => { closeHttpLlamado = true; closeHttpCb = cb; };
            srv.servidorHttp.closeIdleConnections = () => { idleCerrados = true; };
            srv.servidorHttp.closeAllConnections = () => { allCerrados = true; if (closeHttpCb) closeHttpCb(); };

            class FakeWsColgado extends EventEmitter {
                constructor() {
                    super();
                    this.readyState = 1;
                    this.bufferedAmount = 0;
                    this.cerradoCon = null;
                    this.terminado = false;
                }
                send() {}
                close(code, reason) { this.cerradoCon = { code, reason }; this.readyState = 2; }
                terminate() { this.terminado = true; this.readyState = 3; this.emit('close'); }
            }
            const wsColgado = new FakeWsColgado();
            srv.conectarSocket(wsColgado, '127.0.0.1');

            srv.apagar(0);
            assert.deepEqual(wsColgado.cerradoCon, { code: 1001, reason: 'Reinicio del servidor' });
            assert.equal(closeHttpLlamado, true);
            assert.equal(idleCerrados, true, 'cierra conexiones keep-alive inactivas al iniciar el apagado');

            await new Promise((r) => setTimeout(r, 220));
            assert.equal(wsColgado.terminado, true, 'termina sockets WebSocket rezagados sin colgar 2s');
            assert.equal(allCerrados, true, 'fuerza el cierre de conexiones restantes para liberar el puerto rápido');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }

        // 4) En cliente.js, pagehide sin bfcache cierra sockets OPEN sin reconectar, no llama close() en CONNECTING y respeta bfcache
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');

        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const mapaDom = {
            juegoCanvas: {
                width: 900, height: 560,
                getContext: () => ({ setTransform() {}, save() {}, restore() {}, clearRect() {} }),
                getBoundingClientRect: () => ({ ...rectEsc }),
                setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {},
            },
            escenarioJuego: mkEl({ getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoHud: mkEl({ hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoEntrada: mkEl({ hidden: false }),
            juegoTutorial: mkEl({ hidden: true }),
            formEntrarJuego: mkEl(),
            inputApodoInicial: mkEl({ value: 'SalidaBO' }),
            juegoOnline: mkEl(),
            juegoAvisos: mkEl(),
            hudPistaInicio: mkEl({ hidden: true }),
            juegoCelebracion: mkEl({ hidden: true }),
            hudObjetivoCaja: mkEl({ hidden: true }),
            hudObjetivoTexto: mkEl(),
            hudEmotesCaja: mkEl({ hidden: true }),
            btnEmotesAbrir: mkEl(),
            emotesBandeja: mkEl({ hidden: true }),
            hudHabilidades: mkEl({ hidden: true }),
            btnHabImpulso: mkEl(),
            btnHabNova: mkEl(),
            hudTeclas: mkEl({ hidden: true }),
            errorEntrada: mkEl({ hidden: true }),
            listaMejoras: mkEl(),
            listaAspectos: mkEl(),
            listaMisiones: mkEl(),
            listaLogros: mkEl(),
            listaRankingJuego: mkEl(),
        };

        const sockets = [];
        const winListeners = {};
        const timeouts = new Map();
        let nextTid = 1;
        let ioCb = null;
        const FakeWs = crearFakeWsClass(sockets, 0);

        const doc = {
            hidden: false, fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null, querySelectorAll: () => [],
            createElement: () => mkEl(), createTextNode: (t) => ({ textContent: t }),
            addEventListener() {},
        };
        const sb = {
            document: doc,
            location: { protocol: 'http:', host: '127.0.0.1:8399' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => 2000 },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }], SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0,
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarMinimapa() {}, dibujarJoystick() {}, dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener(t, fn) { (winListeners[t] ||= []).push(fn); },
            requestAnimationFrame: () => 1, cancelAnimationFrame() {},
            setTimeout: (fn, ms) => { const id = nextTid++; timeouts.set(id, { fn, ms }); return id; },
            clearTimeout: (id) => { timeouts.delete(id); },
            setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        const bienvenidaMin = JSON.stringify({
            t: 'bienvenida', enVivo: false, token: 'tok-pagehide-1234567890123456789012345678',
            catalogo: {
                mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
                bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                emotes: [], logros: [], rachaRecompensas: [],
            },
            perfil: {
                id: 1, apodo: 'SalidaBO', nivel: 1, xp: 0, xpSiguiente: 85, chispas: 20, estilo: null,
                mejoras: {},
                desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                racha: { actual: 1, mejor: 1 },
                cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                misiones: [], logros: [], stats: { cristales: 1, monstruos: 1 },
            },
            rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
        });

        // Caso A: pagehide en bfcache (persisted: true) pausa pero conserva el socket abierto
        mapaDom.formEntrarJuego.emit('submit', { preventDefault() {} });
        const ws1 = sockets[0];
        ws1.readyState = FakeWs.OPEN;
        ws1.emit('open');
        ws1.emit('message', { data: bienvenidaMin });
        ioCb([{ isIntersecting: true }]);

        ws1.sent.length = 0;
        for (const fn of winListeners.pagehide || []) fn({ persisted: true });
        assert.equal(ws1.sent.some((m) => m.t === 'pausa' && m.v === true), true);
        assert.equal(ws1.closeCode, null, 'bfcache no cierra el socket');

        // Caso B: pagehide de descarga real (persisted: false) con socket OPEN cierra limpio con 1000 y no programa reconexión
        timeouts.clear();
        for (const fn of winListeners.pagehide || []) fn({ persisted: false });
        assert.equal(ws1.closeCode, 1000, 'cierra limpiamente el WebSocket abierto al salir o recargar');
        ws1.emit('close', { code: 1000 });
        assert.equal(timeouts.size, 0, 'no programa reconexión tras pagehide');

        // Caso C: pagehide con socket aún en CONNECTING no llama close() para evitar aviso de consola en Chromium
        mapaDom.formEntrarJuego.emit('submit', { preventDefault() {} });
        const ws2 = sockets[1];
        assert.equal(ws2.readyState, FakeWs.CONNECTING);
        timeouts.clear();
        for (const fn of winListeners.pagehide || []) fn({ persisted: false });
        assert.equal(ws2.closeCode, null, 'no cierra manualmente un WebSocket todavía en CONNECTING');
        ws2.emit('close', { code: 1006 });
        assert.equal(timeouts.size, 0, 'ignora close tardío tras abandonar el socket en CONNECTING');
    });
});

describe('Tema oscuro, tableta, escritorio y móvil apaisado (pulido por tamaño)', () => {
    it('eleva superficies en hover del tema oscuro y mantiene contraste AA en distintivos, podio y estilos', () => {
        const cssBase = leerCss('base.css');
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        // Controles y tarjetas sobre --superficie-2 se elevan a --superficie-3 al pasar el puntero en oscuro
        assert.match(extraerBloque(cssBase, '.btn-secundario:hover'), /background:\s*var\(--superficie-3\)/);
        assert.match(extraerBloque(cssBase, '.btn-icono:hover'), /background:\s*var\(--superficie-3\)/);
        assert.match(extraerBloque(cssLayout, '.btn-accion-barra:hover,\n.btn-tema:hover'), /background:\s*var\(--superficie-3\)/);
        assert.match(extraerBloque(cssLayout, '.tarjeta-red:hover'), /background:\s*var\(--superficie-3\)/);
        assert.match(extraerBloque(cssLayout, '.canal-tarjeta:hover'), /background:\s*var\(--superficie-3\)/);
        assert.match(extraerBloque(cssLayout, '.periodos button:hover:not([aria-pressed="true"])'), /background:\s*var\(--superficie-3\)/);
        assert.match(extraerBloque(cssLayout, '.galeria-tarjeta:hover'), /background:\s*var\(--superficie-3\)/);
        assert.match(extraerBloque(cssLayout, '.btn-contacto:hover'), /background:\s*var\(--superficie-3\)/);

        // Contraste nítido en distintivos en vivo y barras de desplazamiento en tema oscuro
        const ctaBono = extraerBloque(cssLayout, '.cta-bono-vivo');
        assert.match(ctaBono, /background:\s*#140a02/);
        assert.match(ctaBono, /color:\s*#ffbe6b/);
        assert.match(extraerBloque(cssLayout, 'html[data-theme="light"] .cta-bono-vivo'), /color:\s*#ffffff/);
        assert.match(extraerBloque(cssLayout, '.chip-sync.es-vivo'), /color:\s*#ff9aa6/);
        assert.match(extraerBloque(cssLayout, '.tabla-envoltorio'), /scrollbar-color:/);
        assert.match(extraerBloque(cssLayout, '.galeria-tira'), /scrollbar-color:/);

        // Estilos, zonas, podio del juego y foco de entradas en tema oscuro
        assert.match(extraerBloque(cssJuego, '.estilo-card.activo'), /color-mix\(in srgb,\s*var\(--estilo-col\)/);
        assert.match(extraerBloque(cssJuego, '.zona-guia-card.actual'), /color-mix\(in srgb,\s*var\(--zona-col\)/);
        assert.match(extraerBloque(cssJuego, '.ranking-juego-item.puesto-2'), /border-color:/);
        assert.match(extraerBloque(cssJuego, '.ranking-juego-item.puesto-3'), /border-color:/);
        assert.match(extraerBloque(cssJuego, '.ranking-juego-item.puesto-3 .ranking-juego-puesto'), /#fed7aa,\s*#ea8c2c/);
        assert.match(extraerBloque(cssJuego, '.ranking-juego-item.puesto-2.es-yo,\n.ranking-juego-item.puesto-3.es-yo'), /border-color:\s*var\(--turquesa\)/);
        assert.match(extraerBloque(cssJuego, '.juego-form input:focus,\n.cuenta-form input:focus'), /box-shadow:\s*0 0 0 3px var\(--turquesa-suave\)/);
    });

    it('compone tableta y escritorio sin huecos huérfanos, sin apretones de barra ni choques en el HUD', () => {
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        // Comunidad: vitrina alineada con tarjetas laterales y estado vacío centrado a altura completa
        assert.match(extraerBloque(cssLayout, '.comunidad-vitrina-texto'), /flex:\s*1;/);
        assert.match(extraerBloque(cssLayout, '.comunidad-vitrina-texto .btn'), /margin-top:\s*auto;/);
        assert.match(extraerBloque(cssLayout, '.ranking-columna'), /flex-direction:\s*column;/);
        assert.match(extraerBloque(cssLayout, '.ranking-columna ol'), /flex:\s*1;/);
        assert.match(extraerBloque(cssLayout, '.puesto-vacio'), /flex:\s*1;/);

        // Cabecera de escritorio: compacta entre 900 y 1059 px para evitar desborde con EN VIVO, amplia desde 1060 px
        const esc900 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*900px\)\s*\{/);
        assert.match(esc900, /\.nav-escritorio\s+a\s*\{[^}]*padding:\s*0 7px/s);
        assert.match(esc900, /\.btn-accion-barra,\s*\.btn-tema\s*\{[^}]*width:\s*40px/s);
        const esc1060 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*1060px\)\s*\{/);
        assert.match(esc1060, /\.btn-accion-barra,\s*\.btn-tema\s*\{[^}]*width:\s*44px/s);

        // Valle Chispa: holgura en pantalla completa con minimapa grande y rejillas de tableta/escritorio sin huecos
        const juego580 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*580px\)\s*\{/);
        assert.match(juego580, /\.escenario-juego\.pantalla-completa\s+\.hud-objetivo-fila\s*\{[^}]*108px - env\(safe-area-inset-left\) - env\(safe-area-inset-right\)/s);

        const juego640 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*640px\)\s*\{/);
        assert.match(juego640, /\.misiones-lista[\s\S]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
        assert.match(juego640, /\.mision-card:last-child:nth-child\(odd\)/);
        assert.match(juego640, /\.zonas-guia-rejilla\s*\{[^}]*repeat\(6,\s*minmax\(0,\s*1fr\)\)/s);

        const juego740 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*740px\)\s*and\s*\(max-width:\s*899px\)\s*\{/);
        assert.match(juego740, /\.ranking-juego-lista\s*\{[^}]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s);

        const juego900 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*900px\)\s*\{/);
        assert.match(juego900, /\.mision-card:last-child:nth-child\(odd\)\s*\{[^}]*grid-column:\s*auto/s);
        assert.match(juego900, /\.zona-guia-card,\s*\.zona-guia-card:nth-child\(n\+4\),\s*\.zona-guia-card:last-child:nth-child\(odd\)\s*\{[^}]*grid-column:\s*auto/s);

        const juego1080 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*1080px\)\s*\{/);
        assert.match(juego1080, /\.mejoras-lista\s*\{[^}]*repeat\(6,\s*minmax\(0,\s*1fr\)\)/s);
        assert.match(juego1080, /\.mejora-card:nth-child\(n\+4\),\s*\.mejora-card:last-child:nth-child\(odd\)\s*\{[^}]*grid-column:\s*span 3/s);
        assert.match(extraerBloque(cssJuego, '.vacio-juego'), /grid-column:\s*1 \/ -1;/);

        const teclas900 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*900px\)\s*and\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)\s*\{/);
        assert.match(teclas900, /\.hud-teclas-ayuda\s*\{[^}]*left:\s*calc\(50% - 36px\)/s);
        const teclas1080 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*1080px\)\s*and\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)\s*\{/);
        assert.match(teclas1080, /\.hud-teclas-ayuda\s*\{[^}]*left:\s*50%/s);
    });

    it('diseña móvil apaisado para pantallas compactas y largas sin huecos, solapes ni scroll innecesario', () => {
        const cssBase = leerCss('base.css');
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        // Móvil apaisado en layout.css: 3x3 sin hueco en redes, banner en fila, barra superior compacta y teléfonos largos (>=900px)
        const apLayout = extraerBloqueMedia(cssLayout, /@media\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(apLayout, /\.tarjeta-red\.red-juego\s*\{[^}]*grid-column:\s*auto/s);
        assert.match(apLayout, /\.banner-vivo\s*\{[^}]*flex-direction:\s*row/s);
        assert.match(apLayout, /\.nav-escritorio\s+a\s*\{[^}]*min-height:\s*36px/s);
        assert.match(apLayout, /\.nav-movil-item\.activo::before\s*\{[^}]*bottom:\s*2px/s);
        assert.match(apLayout, /\.galeria-arte,\s*\.galeria-tarjeta\.galeria-destacada\s+\.galeria-arte\s*\{[^}]*height:\s*92px/s);

        const apTabGal = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*640px\)\s*and\s*\(max-width:\s*899px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(apTabGal, /\.galeria-tarjeta:last-child\s+\.galeria-arte\s*\{[^}]*min-height:\s*108px/s);

        const apLargo = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*900px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(apLargo, /\.pie-sitio\s*\{[^}]*padding-bottom:\s*20px/s);
        assert.match(apLargo, /\.toast-aviso\s*\{[^}]*bottom:\s*16px/s);

        // Móvil apaisado en juego.css: HUD de 1 línea, pestañas compactas y tarjeta de entrada horizontal en 2 columnas
        const apJuego = extraerBloqueMedia(cssJuego, /@media\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(apJuego, /\.hud-objetivo-fila\s*\{[^}]*flex-wrap:\s*nowrap/s);
        assert.match(apJuego, /\.escenario-juego\.pantalla-completa\s+\.hud-objetivo-fila\s*\{[^}]*76px - env\(safe-area-inset-left\) - env\(safe-area-inset-right\)/s);
        assert.match(apJuego, /\.juego-tab\s*\{[^}]*min-height:\s*36px/s);

        const idxApJuego = cssJuego.indexOf('@media (max-height: 500px) and (orientation: landscape)');
        const idxEntradaAp = cssJuego.indexOf('@media (min-width: 560px) and (max-height: 500px) and (orientation: landscape)');
        assert.ok(idxEntradaAp > idxApJuego, 'la entrada apaisada en 2 columnas debe prevalecer sobre los ajustes base de apaisado');
        const apEntrada = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*560px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(apEntrada, /#juegoEntrada\s+\.juego-modal-card\s*\{[^}]*display:\s*grid/s);
        assert.match(apEntrada, /#juegoEntrada\s+#formEntrarJuego\s*\{[^}]*grid-column:\s*2/s);
        assert.match(apEntrada, /#juegoEntrada\s+\.recup-desplegable\s*\{[^}]*grid-column:\s*2/s);

        // Conserva intactas las reglas fijas (sin servicios externos)
        const todoCss = cssBase + cssLayout + cssJuego;
        assert.doesNotMatch(todoCss, /https?:\/\//i, 'el CSS no carga ningún recurso externo');
    });
});

describe('Cacería en el cliente (ronda 2): WebView TikTok, reconexión, segundo plano, pantalla completa y memoria', () => {
    it('aplica tema claro en index.php con localStorage bloqueado y protege CSS táctil, WebView y movimiento reducido', () => {
        const raiz = path.join(__dirname, '..');
        const indexPhp = fs.readFileSync(path.join(raiz, 'index.php'), 'utf8');
        const mScript = indexPhp.match(/<script>([\s\S]*?)<\/script>/);
        assert.ok(mScript, 'index.php debe incluir el script inicial de tema');

        const attrsHtml = {};
        const clasesHtml = new Set();
        const attrsMeta = {};
        const sbInicio = {
            document: {
                documentElement: {
                    setAttribute(k, v) { attrsHtml[k] = String(v); },
                    classList: {
                        add(c) { clasesHtml.add(c); },
                        remove(c) { clasesHtml.delete(c); },
                    },
                },
                getElementById: (id) => (id === 'metaThemeColor'
                    ? { setAttribute(k, v) { attrsMeta[k] = String(v); } }
                    : null),
            },
            localStorage: {
                getItem() { throw new Error('SecurityError'); },
            },
            matchMedia: (q) => ({ matches: String(q).includes('prefers-color-scheme: light') }),
            IntersectionObserver: function FakeIO() {},
            setTimeout: () => 1,
        };
        sbInicio.window = sbInicio;
        vm.runInNewContext(mScript[1], sbInicio);
        assert.equal(attrsHtml['data-theme'], 'light', 'respeta prefers-color-scheme aunque localStorage lance SecurityError');
        assert.equal(attrsMeta.content, '#f6f1e7');
        assert.equal(clasesHtml.has('con-revelado'), true);

        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        // Inputs seleccionables dentro de .escenario-juego (iOS/TikTok WKWebView), scroll contenido y avisos visibles en reduced-motion
        assert.match(cssJuego, /\.juego-form input,\s*\.cuenta-form input\s*\{[^}]*user-select:\s*text[^}]*-webkit-user-select:\s*text[^}]*-webkit-touch-callout:\s*default/s);
        assert.match(cssJuego, /\.juego-capa\s*\{[^}]*touch-action:\s*pan-y[^}]*overscroll-behavior:\s*contain/s);
        assert.match(cssJuego, /\.codigo-caja code\s*\{[^}]*user-select:\s*all/s);
        assert.match(cssJuego, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*\.juego-aviso-item\s*\{\s*animation:\s*none;\s*\}/);
        assert.match(cssLayout, /\.modal-donacion\s*\{[^}]*overscroll-behavior:\s*contain/s);
    });

    it('evita fugas y estados corruptos en sitio.js, comunidad.js, audio.js y arte.js', async () => {
        const raiz = path.join(__dirname, '..');

        // 1) sitio.js: limpieza de textarea ante fallo de copy, Alt+D ignorado en pantalla completa, foco desconectado y obsRevelar seguro
        const jsSitio = leerArchivo('js', 'sitio.js');
        const bodyCl = mkClassList();
        const docL = {};
        let ultimoAux = null;
        let focusAbrir = 0;
        let clickAbrir = null;
        let clickCerrar = null;
        let ioCb = null;
        let ioOpts = null;
        let ioInst = null;
        let ioDisconnected = false;
        const ioUnobserved = [];
        const sec1 = { classList: mkClassList(), getBoundingClientRect: () => ({ top: 1400 }) };
        const sec2 = { classList: mkClassList(), getBoundingClientRect: () => ({ top: 2200 }) };
        const modal = { hidden: true, addEventListener() {}, querySelectorAll: () => [] };
        const btnCerrar = { focus() {}, addEventListener(t, fn) { if (t === 'click') clickCerrar = fn; } };
        const btnAbrir = { isConnected: true, focus() { focusAbrir++; }, addEventListener(t, fn) { if (t === 'click') clickAbrir = fn; } };

        const sbSitio = {
            document: {
                hidden: false,
                fullscreenElement: null,
                body: { dataset: { enVivo: '0' }, classList: bodyCl, append() {} },
                documentElement: { classList: mkClassList(), getAttribute: () => 'dark', setAttribute() {}, scrollHeight: 1600 },
                getElementById: (id) => (id === 'donationModal' ? modal : id === 'btnCerrarDonacion' ? btnCerrar : null),
                querySelector: () => null,
                querySelectorAll(sel) {
                    if (sel === '[data-abrir-donacion]') return [btnAbrir];
                    if (sel === '.revelable') return [sec1, sec2];
                    return [];
                },
                createElement(tag) {
                    const el = { tag, value: '', style: {}, removed: false, setAttribute() {}, focus() {}, select() {}, setSelectionRange() {}, remove() { el.removed = true; } };
                    if (tag === 'textarea') ultimoAux = el;
                    return el;
                },
                execCommand() { throw new Error('Copy bloqueado'); },
                addEventListener(t, fn) { (docL[t] ||= []).push(fn); },
            },
            matchMedia: () => ({ matches: false }),
            IntersectionObserver: class {
                constructor(cb, opts) { ioCb = cb; ioOpts = opts; ioInst = this; }
                observe() {}
                unobserve(el) { ioUnobserved.push(el); }
                disconnect() { ioDisconnected = true; }
            },
            localStorage: { getItem: () => null, setItem() {} },
            addEventListener() {},
            scrollY: 0, pageYOffset: 0, innerHeight: 844,
            setInterval: () => 1, setTimeout: () => 1, clearTimeout() {}, requestAnimationFrame: () => 1,
            Date, Math, Number, Array, Object, String, Boolean,
        };
        sbSitio.window = sbSitio;
        vm.runInNewContext(jsSitio, sbSitio);

        const okCopy = await sbSitio.iudexCopiarTexto('TEST');
        assert.equal(okCopy, false);
        assert.equal(ultimoAux && ultimoAux.removed, true, 'elimina el textarea auxiliar incluso si execCommand lanza');

        bodyCl.add('juego-expandido');
        for (const fn of docL.keydown || []) fn({ altKey: true, key: 'd', preventDefault() {} });
        assert.equal(modal.hidden, true, 'Alt+D no abre el modal QR detrás de pantalla completa');
        bodyCl.remove('juego-expandido');

        clickAbrir();
        btnAbrir.isConnected = false;
        clickCerrar();
        assert.equal(focusAbrir, 0, 'no intenta enfocar un origen desconectado al cerrar el modal');

        assert.equal(ioOpts.threshold, 0.01, 'usa umbral bajo para revelar secciones altas en apaisado');
        ioCb([{ isIntersecting: true, target: sec1 }, { isIntersecting: true, target: sec1 }], ioInst);
        assert.equal(sec1.classList.contains('es-visible'), true);
        assert.equal(ioUnobserved.length, 1, 'solo desobserva una vez cada sección revelada');
        assert.equal(ioDisconnected, false, 'entradas duplicadas de IO no desconectan el observador antes de tiempo');
        ioCb([{ isIntersecting: true, target: sec2 }]);
        assert.equal(sec2.classList.contains('es-visible'), true);
        assert.deepEqual(ioUnobserved, [sec1, sec2], 'usa obsRevelar como respaldo si el callback llega sin segundo argumento');
        assert.equal(ioDisconnected, true);

        // 2) comunidad.js: no envenena ETag si r.json() falla, no consulta en segundo plano al volver online y aborta en oculto/pagehide
        const jsCom = fs.readFileSync(path.join(raiz, 'js', 'comunidad.js'), 'utf8');
        const reqs = [];
        const docComL = {};
        const winComL = {};
        let comInt = null;
        const docCom = {
            hidden: false,
            getElementById: (id) => (id === 'comunidad' ? {} : null),
            addEventListener(t, fn) { (docComL[t] ||= []).push(fn); },
        };
        const fetchCom = (_url, opts) => {
            const idx = reqs.length;
            const reg = { opts, resolve: null };
            reqs.push(reg);
            if (idx === 0) {
                return Promise.resolve({
                    status: 200, ok: true,
                    headers: { get: (k) => (k === 'etag' ? '"v1"' : null) },
                    json: async () => { throw new SyntaxError('Cuerpo truncado'); },
                });
            }
            if (idx === 1) {
                return Promise.resolve({
                    status: 200, ok: true,
                    headers: { get: (k) => (k === 'etag' ? '"v2"' : null) },
                    json: async () => ({ conectado: true, en_vivo: true, ranking: null, regalos: [] }),
                });
            }
            if (idx === 2) {
                return Promise.resolve({ status: 304, ok: false, headers: { get: () => null } });
            }
            return new Promise((resolve) => { reg.resolve = resolve; });
        };
        class FakeCE { constructor(t, init) { this.type = t; this.detail = init && init.detail; } }
        vm.runInNewContext(jsCom, {
            window: { addEventListener(t, fn) { (winComL[t] ||= []).push(fn); }, dispatchEvent() {} },
            document: docCom,
            navigator: { onLine: true },
            fetch: fetchCom,
            CustomEvent: FakeCE,
            AbortController,
            setInterval: (fn) => { comInt = fn; return 1; },
            setTimeout: () => 1, clearTimeout() {},
            JSON, Promise,
        });
        for (let i = 0; i < 8; i++) await Promise.resolve();
        comInt();
        for (let i = 0; i < 8; i++) await Promise.resolve();
        assert.equal(reqs[1].opts.headers, undefined, 'no guarda ETag si r.json() falló por respuesta truncada');
        comInt();
        for (let i = 0; i < 8; i++) await Promise.resolve();
        assert.equal(reqs[2].opts.headers['If-None-Match'], '"v2"', 'sí envía ETag tras parseo JSON exitoso');

        comInt();
        assert.equal(reqs.length, 4);
        assert.equal(reqs[3].opts.signal.aborted, false);
        docCom.hidden = true;
        for (const fn of docComL.visibilitychange || []) fn();
        assert.equal(reqs[3].opts.signal.aborted, true, 'aborta petición colgada al ocultar pestaña');

        for (const fn of winComL.online || []) fn();
        assert.equal(reqs.length, 4, 'no gasta datos al volver online mientras la pestaña sigue oculta');
        docCom.hidden = false;
        for (const fn of docComL.visibilitychange || []) fn();
        assert.equal(reqs.length, 5, 'refresca de inmediato al volver visible tras cambio de red en fondo');
        for (const fn of winComL.pagehide || []) fn();
        assert.equal(reqs[4].opts.signal.aborted, true, 'aborta petición activa en pagehide');

        // 3) audio.js: pagehide suspende incluso con document.hidden=false, statechange recupera tras interrupción iOS y sin doble resume()
        const jsAudio = fs.readFileSync(path.join(raiz, 'js', 'juego', 'audio.js'), 'utf8');
        let ctxA = null;
        const intsA = new Map();
        let nextIntA = 1;
        const winAuL = {};
        class FakeCtxA {
            constructor() {
                this.state = 'interrupted';
                this.currentTime = 1;
                this.destination = {};
                this.resumes = 0;
                this.suspends = 0;
                this.listeners = {};
                ctxA = this;
            }
            addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
            emit(t) { for (const fn of this.listeners[t] || []) fn(); }
            resume() { this.resumes++; return Promise.resolve().then(() => { this.state = 'running'; }); }
            suspend() { this.suspends++; this.state = 'suspended'; return Promise.resolve(); }
            createGain() {
                return {
                    gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} },
                    connect() {}, disconnect() {},
                };
            }
            createBiquadFilter() { return { type: '', frequency: { setValueAtTime() {}, setTargetAtTime() {} }, Q: { setValueAtTime() {} }, connect() {} }; }
            createOscillator() {
                return { type: '', onended: null, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {}, start() {}, stop() {} };
            }
        }
        const sbAu = {
            window: { AudioContext: FakeCtxA, addEventListener(t, fn) { (winAuL[t] ||= []).push(fn); } },
            document: { hidden: false, addEventListener() {} },
            localStorage: { getItem: () => null, setItem() {} },
            performance: { now: () => 1000 },
            setInterval: (fn, ms) => { const id = nextIntA++; intsA.set(id, { fn, ms }); return id; },
            clearInterval: (id) => { intsA.delete(id); },
            Promise, Math, Number, Map,
        };
        vm.runInNewContext(jsAudio, sbAu);
        sbAu.window.ValleAudio.iniciarMusica();
        for (let i = 0; i < 4; i++) await Promise.resolve();
        assert.equal(ctxA.resumes, 1, 'no duplica resume() al iniciar música');
        assert.equal(intsA.size, 1);

        for (const fn of winAuL.pagehide || []) fn();
        assert.equal(ctxA.suspends, 1, 'pagehide suspende AudioContext aunque document.hidden siga en false');
        assert.equal(intsA.size, 0);

        for (const fn of winAuL.pageshow || []) fn();
        for (let i = 0; i < 4; i++) await Promise.resolve();
        assert.equal(intsA.size, 1, 'pageshow reanuda la música al volver');

        ctxA.state = 'interrupted';
        ctxA.emit('statechange');
        assert.equal(intsA.size, 0, 'detiene bucle ambiental durante interrupción de audio en iOS');
        ctxA.state = 'running';
        ctxA.emit('statechange');
        assert.equal(intsA.size, 1, 'reanuda bucle ambiental al terminar interrupción en iOS');

        // 4) arte.js: regenera texturas cacheadas si iOS WKWebView purga su respaldo (width=0)
        const jsArte = fs.readFileSync(path.join(raiz, 'js', 'juego', 'arte.js'), 'utf8');
        const offCanvases = [];
        let clearOffCount = 0;
        const mkCtxArte = () => {
            const noop = () => {};
            return {
                save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
                beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
                quadraticCurveTo: noop, fill: noop, stroke: noop, clip: noop,
                fillRect: noop, strokeRect: noop, setLineDash: noop, setTransform: noop,
                fillText: noop, drawImage: noop, arc: noop, ellipse: noop,
                measureText: () => ({ width: 30 }),
                clearRect() { clearOffCount++; },
            };
        };
        const sbArte = {
            window: {},
            document: {
                createElement() {
                    const c = { width: 0, height: 0, getContext: () => mkCtxArte() };
                    offCanvases.push(c);
                    return c;
                },
            },
            Math, Number, Map, WeakMap,
        };
        vm.runInNewContext(jsArte, sbArte);
        const ctxMain = mkCtxArte();
        sbArte.window.ValleArte.dibujarFondoMundo(ctxMain, 0, 0, 390, 420, 1150, 1, false, 0.9);
        sbArte.window.ValleArte.dibujarMinimapa(ctxMain, 390, 420, 1150, null, null, null, null, false, 72, 1);
        const clearsAntes = clearOffCount;
        sbArte.window.ValleArte.dibujarFondoMundo(ctxMain, 0, 0, 390, 420, 1150, 1.2, false, 0.9);
        sbArte.window.ValleArte.dibujarMinimapa(ctxMain, 390, 420, 1150, null, null, null, null, false, 72, 1.2);
        assert.equal(clearOffCount, clearsAntes, 'reutiliza cachés de terreno y minimapa cuando están intactas');

        for (const c of offCanvases) { c.width = 0; c.height = 0; }
        sbArte.window.ValleArte.dibujarFondoMundo(ctxMain, 0, 0, 390, 420, 1150, 1.4, false, 0.9);
        sbArte.window.ValleArte.dibujarMinimapa(ctxMain, 390, 420, 1150, null, null, null, null, false, 72, 1.4);
        assert.equal(clearOffCount, clearsAntes + 2, 'detecta respaldo purgado (width=0) y regenera ambas texturas');
        assert.equal(offCanvases.every((c) => c.width > 0 && c.height > 0), true);
    });

    it('en sitio.js el observador de revelado ignora entradas no visibles, desconecta si ya están en pantalla y tolera callbacks sin segundo argumento', () => {
        const jsSitio = leerArchivo('js', 'sitio.js');
        const ejecutarSitioConSecciones = (secciones) => {
            let ioCb = null;
            let ioInst = null;
            const observed = [];
            const unobserved = [];
            let disconnects = 0;
            const sb = {
                document: {
                    hidden: false,
                    body: { dataset: { enVivo: '0' }, classList: mkClassList() },
                    documentElement: { classList: mkClassList(), getAttribute: () => 'dark', setAttribute() {}, scrollHeight: 1600 },
                    getElementById: () => null,
                    querySelector: () => null,
                    querySelectorAll: (sel) => (sel === '.revelable' ? secciones : []),
                    addEventListener() {},
                },
                matchMedia: () => ({ matches: false }),
                IntersectionObserver: class {
                    constructor(cb) { ioCb = cb; ioInst = this; }
                    observe(el) { observed.push(el); }
                    unobserve(el) { unobserved.push(el); }
                    disconnect() { disconnects++; }
                },
                localStorage: { getItem: () => null, setItem() {} },
                addEventListener() {},
                scrollY: 0, pageYOffset: 0, innerHeight: 844,
                setInterval: () => 1, setTimeout: () => 1, clearTimeout() {}, requestAnimationFrame: () => 1,
                Date, Math, Number, Array, Object, String, Boolean,
            };
            sb.window = sb;
            vm.runInNewContext(jsSitio, sb);
            return { ioCb, ioInst, observed, unobserved, getDisconnects: () => disconnects };
        };

        // 1) Si todas las secciones ya están en pantalla, se muestran y desconecta de inmediato
        const yaVis = { classList: mkClassList(), getBoundingClientRect: () => ({ top: 120 }) };
        const caso1 = ejecutarSitioConSecciones([yaVis]);
        assert.equal(yaVis.classList.contains('es-visible'), true);
        assert.equal(caso1.observed.length, 0);
        assert.equal(caso1.getDisconnects(), 1, 'desconecta el observador si no quedó ninguna sección pendiente');

        // 2) Entradas no visibles o sin target no alteran contadores, y callback sin 2.º parámetro no lanza
        const sA = { classList: mkClassList(), getBoundingClientRect: () => ({ top: 1400 }) };
        const sB = { classList: mkClassList(), getBoundingClientRect: () => ({ top: 2200 }) };
        const caso2 = ejecutarSitioConSecciones([sA, sB]);
        assert.deepEqual(caso2.observed, [sA, sB]);
        assert.equal(caso2.getDisconnects(), 0);

        assert.doesNotThrow(() => {
            caso2.ioCb([{ isIntersecting: false, target: sA }, { isIntersecting: true, target: null }]);
        });
        assert.equal(sA.classList.contains('es-visible'), false);
        assert.equal(caso2.unobserved.length, 0);
        assert.equal(caso2.getDisconnects(), 0);

        assert.doesNotThrow(() => {
            caso2.ioCb([{ isIntersecting: true, target: sA }]);
        });
        assert.equal(sA.classList.contains('es-visible'), true);
        assert.deepEqual(caso2.unobserved, [sA]);
        assert.equal(caso2.getDisconnects(), 0);

        caso2.ioCb([{ isIntersecting: true, target: sB }], caso2.ioInst);
        assert.equal(sB.classList.contains('es-visible'), true);
        assert.deepEqual(caso2.unobserved, [sA, sB]);
        assert.equal(caso2.getDisconnects(), 1);
    });

    it('en cliente.js resuelve reconexión zombi WiFi/4G, handshake colgado, caché de miniaturas, scroll en pantalla completa, teclado y contextlost', () => {
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');

        let nowMs = 1000;
        let reducedMotion = false;
        let rectReads = 0;
        let miniCanvasesCreados = 0;
        let cristalesPintados = 0;
        const scrollToCalls = [];
        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const canvasL = {};
        const docL = {};
        const winL = {};
        const vvL = {};
        const rafCola = [];
        const timeouts = new Map();
        const intervals = new Map();
        let nextTid = 1;
        let nextInt = 1;
        let ioCb = null;

        const canvas = {
            width: 900, height: 560,
            getContext: () => ({
                setTransform() {}, save() {}, restore() {}, clearRect() {},
                translate() {}, scale() {}, rotate() {}, beginPath() {}, closePath() {},
                moveTo() {}, lineTo() {}, fill() {}, stroke() {}, setLineDash() {}, strokeRect() {},
                fillText() {},
            }),
            getBoundingClientRect: () => ({ ...rectEsc }),
            setPointerCapture() {}, releasePointerCapture() {},
            addEventListener(t, fn) { (canvasL[t] ||= []).push(fn); },
            emit(t, ev = {}) { for (const fn of canvasL[t] || []) fn(ev); },
        };

        const escenario = mkEl('div', { getBoundingClientRect() { rectReads++; return { ...rectEsc }; } });
        const tabMejoras = mkEl('button', { dataset: { tab: 'mejoras' } });
        const tabAspectos = mkEl('button', { dataset: { tab: 'aspectos' } });
        const subSombrero = mkEl('button', { dataset: { cat: 'sombrero' } });
        const elAvisos = mkEl('div');
        const errorEntrada = mkEl('p', { hidden: true });
        const elAvisoConexion = mkEl('div', { hidden: true });
        const formEntrar = mkEl('form');
        const formRecupIni = mkEl('form');
        const inputCodigoIni = mkEl('input', { value: '   ' });
        const btnPantalla = mkEl('button');
        const btnSalirFsCapa = mkEl('button', { hidden: true });

        const mapaDom = {
            juegoCanvas: canvas,
            escenarioJuego: escenario,
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoEntrada: mkEl('div', { hidden: false }),
            juegoTutorial: mkEl('div', { hidden: true }),
            formEntrarJuego: formEntrar,
            inputApodoInicial: mkEl('input', { value: 'AndinoBO' }),
            formRecuperarInicial: formRecupIni,
            inputCodigoInicial: inputCodigoIni,
            errorEntrada,
            juegoAvisoConexion: elAvisoConexion,
            juegoAvisoTitulo: mkEl('strong'),
            juegoAvisoDetalle: mkEl('span'),
            btnJuegoPantalla: btnPantalla,
            btnSalirFs: mkEl('button', { hidden: true }),
            btnSalirFsCapa,
            juegoAvisos: elAvisos,
            hudPistaInicio: mkEl('div', { hidden: true }),
            juegoCelebracion: mkEl('div', { hidden: true }),
            hudObjetivoCaja: mkEl('div', { hidden: true }),
            hudObjetivoTexto: mkEl('button'),
            hudEmotesCaja: mkEl('div', { hidden: true }),
            btnEmotesAbrir: mkEl('button'),
            emotesBandeja: mkEl('div', { hidden: true }),
            hudHabilidades: mkEl('div', { hidden: true }),
            btnHabImpulso: mkEl('button'),
            btnHabNova: mkEl('button'),
            cdImpulso: mkEl('span', { hidden: true }),
            cdNova: mkEl('span', { hidden: true }),
            hudTeclas: mkEl('div', { hidden: true }),
            juegoOnline: mkEl('strong'),
            listaMejoras: mkEl('div'),
            listaAspectos: mkEl('div'),
            listaMisiones: mkEl('div'),
            listaLogros: mkEl('div'),
            listaRankingJuego: mkEl('ol'),
        };

        const sockets = [];
        const FakeWs = crearFakeWsClass(sockets, 0);

        const bodyCl = mkClassList();
        const doc = {
            hidden: false, fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: bodyCl, append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll(sel) {
                if (sel === '.juego-tab') return [tabMejoras, tabAspectos];
                if (sel === '#aspectosSubtabs .subtab-btn') return [subSombrero];
                return [];
            },
            createElement(tag) {
                const el = mkEl(tag);
                if (tag === 'canvas') {
                    miniCanvasesCreados++;
                    el.width = 44; el.height = 44;
                    el.getContext = () => ({});
                }
                return el;
            },
            createTextNode: (t) => ({ textContent: t }),
            addEventListener(t, fn) { (docL[t] ||= []).push(fn); },
        };

        const sb = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            scrollY: 820,
            scrollTo(x, y) { scrollToCalls.push([x, y]); },
            matchMedia: (q) => ({ matches: reducedMotion && String(q).includes('prefers-reduced-motion') }),
            visualViewport: {
                width: 390, height: 600, offsetTop: 0, offsetLeft: 0,
                addEventListener(t, fn) { (vvL[t] ||= []).push(fn); },
            },
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => nowMs },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }], SOMBREROS: ['ninguno', 'chullo'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0, arcSeguro() {},
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarMinimapa() {},
                dibujarJoystick() {}, dibujarChispin() {}, dibujarMiniAspecto() {},
                dibujarCristal() { cristalesPintados++; },
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener(t, fn) { (winL[t] ||= []).push(fn); },
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {},
            setTimeout: (fn, ms) => { const id = nextTid++; timeouts.set(id, { fn, ms }); return id; },
            clearTimeout: (id) => { timeouts.delete(id); },
            setInterval: (fn, ms) => { const id = nextInt++; intervals.set(id, { fn, ms }); return id; },
            clearInterval: (id) => { intervals.delete(id); },
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        // 1) visualViewport fuera de pantalla completa no dispara lecturas de geometría ni realojos
        const readsAntes = rectReads;
        for (const fn of vvL.scroll || []) fn();
        for (const fn of vvL.resize || []) fn();
        while (rafCola.length) rafCola.shift()();
        assert.equal(rectReads, readsAntes, 'visualViewport no recalcula canvas en scroll normal fuera de pantalla completa');

        // 2) Pantalla completa guarda y restaura la posición de scroll al salir
        btnPantalla.emit('click');
        btnSalirFsCapa.emit('click');
        assert.deepEqual(scrollToCalls, [[0, 820]], 'restaura scrollY al salir de pantalla completa');

        // 3) Recuperación vacía informa al usuario en lugar de fallar en silencio
        formRecupIni.emit('submit', { preventDefault() {} });
        assert.equal(errorEntrada.hidden, false);
        assert.match(errorEntrada.textContent, /código de recuperación/i);

        // 4) Entrar, autenticar y validar caché de miniaturas de Aspectos (sin fugas de <canvas>)
        formEntrar.emit('submit', { preventDefault() {} });
        const ws1 = sockets[0];
        ws1.readyState = FakeWs.OPEN;
        ws1.emit('open');
        const perfilBase = {
            id: 1, apodo: 'AndinoBO', nivel: 3, xp: 10, xpSiguiente: 180, chispas: 50, estilo: null,
            mejoras: {},
            desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
            equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
            racha: { actual: 1, mejor: 1 },
            cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
            misiones: [], logros: [], stats: { cristales: 5, monstruos: 2 },
        };
        ws1.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false, token: 'tok-ronda2-123456789012345678901234567890',
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                    zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                    aspectos: {
                        color: [],
                        sombrero: [
                            { id: 'ninguno', nombre: 'Sin sombrero', req: { tipo: 'gratis' } },
                            { id: 'chullo', nombre: 'Gorro Andino', req: { tipo: 'chispas', valor: 110 } },
                        ],
                        aura: [], mascota: [],
                    },
                    emotes: [{ id: 'hola', texto: '¡Hola!' }], logros: [], rachaRecompensas: [],
                },
                perfil: perfilBase,
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        ioCb([{ isIntersecting: true }]);

        tabAspectos.click();
        subSombrero.click();
        assert.equal(miniCanvasesCreados, 2);
        for (let i = 0; i < 4; i++) {
            ws1.emit('message', { data: JSON.stringify({ t: 'perfil', perfil: { ...perfilBase, xp: 20 + i * 5 } }) });
        }
        assert.equal(miniCanvasesCreados, 2, 'reutiliza los <canvas> cacheados en lugar de crear nuevos en cada actualización de perfil');

        // 5) Avisos flotantes con prefers-reduced-motion no usan animationend instantáneo
        reducedMotion = true;
        elAvisos.replaceChildren();
        ws1.emit('message', { data: JSON.stringify({ t: 'aviso', texto: 'Aviso legible con movimiento reducido' }) });
        assert.equal(elAvisos.children.length, 1);
        assert.equal(elAvisos.children[0].listeners.animationend, undefined, 'no elimina el aviso en 0.01ms por animationend con movimiento reducido');
        reducedMotion = false;

        // 6) Atajos del sistema/navegador (Alt+D, Ctrl+F), modal QR abierto y botones con foco no disparan controles del juego
        ws1.sent.length = 0;
        for (const fn of docL.keydown || []) {
            fn({ key: 'd', altKey: true, preventDefault() {} });
            fn({ key: 'f', ctrlKey: true, preventDefault() {} });
        }
        bodyCl.add('modal-abierto');
        for (const fn of docL.keydown || []) fn({ key: 'e', preventDefault() {} });
        bodyCl.remove('modal-abierto');
        let spacePrevented = 0;
        for (const fn of docL.keydown || []) fn({ key: ' ', target: { tagName: 'BUTTON' }, preventDefault() { spacePrevented++; } });
        assert.equal(ws1.sent.some((m) => m.t === 'hab'), false, 'ignora Ctrl+F, modal abierto y Espacio en botones');
        assert.equal(spacePrevented, 0);

        // 7) Joystick rastrea dedo fuera del canvas, suelta ratón si buttons=0 y contextlost/restored protege el bucle
        canvas.emit('pointerdown', { pointerId: 9, pointerType: 'touch', clientX: 100, clientY: 200, preventDefault() {} });
        for (const fn of winL.pointermove || []) fn({ pointerId: 9, target: {}, clientX: 152, clientY: 200 });
        nowMs += 200;
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.deepEqual(ws1.sent.find((m) => m.t === 'in'), { t: 'in', dx: 1, dy: 0 }, 'mantiene el joystick aunque el dedo salga del canvas');

        ws1.sent.length = 0;
        for (const fn of winL.pointermove || []) fn({ pointerId: 9, pointerType: 'mouse', buttons: 0, target: {} });
        assert.deepEqual(ws1.sent[0], { t: 'in', dx: 0, dy: 0 }, 'suelta el joystick de ratón si se liberó fuera de la ventana');

        let ctxLostPrevented = false;
        canvas.emit('contextlost', { preventDefault() { ctxLostPrevented = true; } });
        assert.equal(ctxLostPrevented, true, 'pide restauración del contexto Canvas 2D tras contextlost');
        rafCola.length = 0;
        canvas.emit('contextrestored');
        assert.ok(rafCola.length >= 1, 'reinicia renderizado al restaurarse el contexto');

        // 8) Tope defensivo de cristales en protocolo delta (<= 160)
        const muchosCristales = Array.from({ length: 185 }, (_, i) => [i + 1, 0, (i % 20) * 5, Math.floor(i / 20) * 5]);
        ws1.emit('message', { data: JSON.stringify({ t: 'w', on: 1, me: [50, 50, 100, 100, 0, 0, 0, 0, 0, 0], ca: muchosCristales }) });
        cristalesPintados = 0;
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.equal(cristalesPintados, 160, 'acota el mapa local de cristales para evitar crecimiento ilimitado');
        const cuadroCapturado = rafCola[rafCola.length - 1];

        // 9) Socket zombi en cambio WiFi <-> 4G: offline + online con ws aún OPEN fuerza reconexión inmediata
        for (const fn of winL.offline || []) fn();
        for (const fn of winL.online || []) fn();
        assert.equal(sockets.length, 2, 'reemplaza de inmediato un socket zombi OPEN al recuperar señal');
        assert.equal(ws1.closed, true);

        // 10) Vigilia detecta handshake colgado (OPEN sin bienvenida) y socket atascado en CLOSING
        const ws2 = sockets[1];
        ws2.readyState = FakeWs.OPEN;
        ws2.emit('open');
        nowMs += 15000;
        for (const item of intervals.values()) item.fn();
        assert.equal(ws2.closed, true, 'vigilia corta un socket OPEN que nunca recibió bienvenida');

        for (const item of [...timeouts.values()]) item.fn();
        assert.equal(sockets.length, 3);
        const ws3 = sockets[2];
        ws3.readyState = FakeWs.CLOSING;
        nowMs += 15000;
        for (const item of intervals.values()) item.fn();
        assert.equal(ws3.closed, true, 'vigilia recupera un socket atascado en estado CLOSING');

        // 11) Bucle cuadro() no vuelve a programarse tras desconexión ni tras pagehide
        rafCola.length = 0;
        if (typeof cuadroCapturado === 'function') cuadroCapturado();
        assert.equal(rafCola.length, 0, 'cuadro() no reprograma requestAnimationFrame estando desconectado');
        for (const fn of winL.pagehide || []) fn({ persisted: false });
        assert.equal(rafCola.length, 0);
    });
});

describe('Accesibilidad y textos: contraste AA, teclado, lectores de pantalla y tamaños táctiles', () => {
    it('cumple contraste WCAG AA en tema claro, medallas, HUD y botones, con focos visibles y zonas táctiles de 44 px', () => {
        const cssBase = leerCss('base.css');
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        // Contraste AA del acento en tema claro sobre superficie y superficie-2 con tinte --acento-suave
        const bloqueClaro = extraerBloque(cssBase, 'html[data-theme="light"]');
        const acentoClaro = (bloqueClaro.match(/--acento:\s*(#[0-9a-f]{6})/i) || [])[1];
        const supClaro = (bloqueClaro.match(/--superficie:\s*(#[0-9a-f]{6})/i) || [])[1];
        const sup2Claro = (bloqueClaro.match(/--superficie-2:\s*(#[0-9a-f]{6})/i) || [])[1];
        const mSuave = bloqueClaro.match(/--acento-suave:\s*rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([0-9.]+)\s*\)/);
        assert.ok(acentoClaro && supClaro && sup2Claro && mSuave);

        const rgbAcento = parseHex(acentoClaro);
        assert.ok(contrasteRgb(rgbAcento, parseHex(supClaro)) >= 4.5, 'acento claro sobre superficie cumple AA');
        const fondoTintado = mezclar([Number(mSuave[1]), Number(mSuave[2]), Number(mSuave[3])], Number(mSuave[4]), parseHex(sup2Claro));
        assert.ok(contrasteRgb(rgbAcento, fondoTintado) >= 4.5, 'acento claro sobre chip/pestaña tintada cumple AA');

        // Botón primario claro, medalla 3, botón Impulso, celebración y barras HUD cumplen AA (>= 4.5:1)
        const btnPrimClaro = extraerBloque(cssBase, 'html[data-theme="light"] .btn-primario');
        const paradasPrim = btnPrimClaro.match(/#[0-9a-f]{6}/gi) || [];
        assert.ok(paradasPrim.length >= 2);
        for (const h of paradasPrim) {
            assert.ok(contrasteRgb([255, 255, 255], parseHex(h)) >= 4.5, `texto blanco en .btn-primario claro (${h}) cumple AA`);
        }

        const medalla3 = extraerBloque(cssLayout, '.puesto-3 .puesto-medalla');
        const paradasMed3 = (medalla3.match(/linear-gradient\([^)]+\)/) || [''])[0].match(/#[0-9a-f]{6}/gi) || [];
        assert.ok(paradasMed3.length >= 2);
        for (const h of paradasMed3) {
            assert.ok(contrasteRgb([255, 255, 255], parseHex(h)) >= 4.5, `texto blanco en medalla 3 (${h}) cumple AA`);
        }

        const btnImpulso = extraerBloque(cssJuego, '.btn-hab-impulso');
        const colorImp = (btnImpulso.match(/color:\s*(#[0-9a-f]{6})/i) || [])[1];
        const paradasImp = (btnImpulso.match(/radial-gradient\([^)]+\)/) || [''])[0].match(/#[0-9a-f]{6}/gi) || [];
        assert.ok(colorImp && paradasImp.length >= 2);
        for (const h of paradasImp) {
            assert.ok(contrasteRgb(parseHex(colorImp), parseHex(h)) >= 4.5, `tinta ${colorImp} en .btn-hab-impulso (${h}) cumple AA`);
        }

        for (const selBarra of [
            '.barra-vida .barra-relleno',
            '.barra-vida.critica .barra-relleno',
            '.barra-xp .barra-relleno',
            '.barra-jefe .barra-relleno',
            '.hud-jefe-vivo.es-dorado .barra-jefe .barra-relleno',
        ]) {
            const paradas = (extraerBloque(cssJuego, selBarra).match(/#[0-9a-f]{6}/gi) || []);
            assert.ok(paradas.length >= 2, `${selBarra} tiene gradiente`);
            for (const h of paradas) {
                assert.ok(contrasteRgb([255, 255, 255], parseHex(h)) >= 4.5, `texto blanco en ${selBarra} (${h}) cumple AA`);
            }
        }

        const celeb = extraerBloque(cssJuego, '.juego-celebracion');
        const bgCeleb = (celeb.match(/background:\s*linear-gradient\(([^;]+)\);/) || ['', ''])[1];
        const paradasCeleb = [...bgCeleb.matchAll(/rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*[0-9.]+\s*\)/g)];
        assert.ok(paradasCeleb.length >= 2);
        for (const m of paradasCeleb) {
            const bg = [Number(m[1]), Number(m[2]), Number(m[3])];
            assert.ok(contrasteRgb(parseHex('#fef9c3'), bg) >= 4.5, 'subtítulo de celebración cumple AA');
        }

        // Focos visibles en lienzo oscuro, tarjeta CERICE, tarjetas de galería y salto a <main>
        assert.match(extraerBloque(cssBase, 'main:focus:not(:focus-visible)'), /outline:\s*none/);
        assert.match(extraerBloque(cssLayout, '.cerice-link:focus-visible'), /outline-color:\s*#0b4a22/);
        assert.match(extraerBloque(cssLayout, '.galeria-enlace:focus-visible'), /outline-offset:\s*-3px/);
        assert.match(extraerBloque(cssJuego, '.escenario-juego :focus-visible'), /#fde047/);
        assert.match(extraerBloque(cssJuego, '.escenario-juego .juego-modal-card :focus-visible'), /var\(--acento\)/);

        // Placeholders sin atenuación de contraste y bordes nítidos en campos de texto
        assert.match(extraerBloque(cssJuego, '.juego-form input::placeholder,\n.cuenta-form input::placeholder'), /opacity:\s*1;/);
        assert.match(extraerBloque(cssJuego, 'html[data-theme="light"] .juego-form input,\nhtml[data-theme="light"] .cuenta-form input'), /0\.34/);
        assert.doesNotMatch(extraerBloque(cssJuego, '.aspecto-card.bloqueado'), /opacity:/);

        // Tamaños táctiles mínimos de 44 px en controles interactivos
        for (const [css, sel, prop] of [
            [cssLayout, '.nav-escritorio a', /min-height:\s*44px/],
            [cssLayout, '.pildora-vivo-mini', /min-height:\s*44px/],
            [cssLayout, '.cabina-enlace-agenda', /min-height:\s*44px/],
            [cssLayout, '.periodos button', /min-height:\s*44px/],
            [cssLayout, '.pie-enlaces a', /min-height:\s*44px/],
            [cssJuego, '.hud-btn-salir-fs', /width:\s*44px[\s\S]*height:\s*44px/],
            [cssJuego, '.btn-salir-fs-capa', /width:\s*44px[\s\S]*height:\s*44px/],
            [cssJuego, '.juego-alerta-fs .btn', /min-height:\s*44px/],
            [cssJuego, '.btn-emote-toggle', /width:\s*44px[\s\S]*height:\s*44px/],
            [cssJuego, '.btn-emote-frase', /min-height:\s*44px/],
            [cssJuego, '.recup-desplegable summary', /min-height:\s*44px/],
            [cssJuego, '.juego-tab', /min-height:\s*44px/],
            [cssJuego, '.subtab-btn', /min-height:\s*44px/],
        ]) {
            assert.match(extraerBloque(css, sel), prop, `${sel} cumple tamaño táctil mínimo de 44 px`);
        }
    });

    it('en sitio.js y comunidad.js mantiene tema coherente, trampa de foco segura, aria-current y unidades para lectores de pantalla', async () => {
        const jsSitio = leerArchivo('js', 'sitio.js');
        const jsComunidad = leerArchivo('js', 'comunidad.js');

        let temaActual = 'dark';
        const attrsTema = {};
        let clickTema = null;
        const anunciadorSr = { textContent: '' };
        const toastAviso = { hidden: true, textContent: '' };
        let focoCerrar = 0;
        const btnCerrar = { disabled: false, hidden: false, focus() { focoCerrar++; }, addEventListener() {} };
        const modal = { hidden: false, addEventListener() {}, querySelectorAll: () => [btnCerrar] };
        const filas = Array.from({ length: 7 }, () => ({
            attrs: {},
            classList: mkClassList(),
            setAttribute(k, v) { this.attrs[k] = String(v); },
            removeAttribute(k) { delete this.attrs[k]; },
            querySelector: () => null,
        }));
        const docL = {};
        const winL = {};
        const timers = [];
        const docSitio = {
            hidden: false,
            activeElement: { tagName: 'BODY' },
            body: { dataset: { enVivo: '0' }, classList: mkClassList() },
            documentElement: {
                classList: mkClassList(),
                getAttribute: () => temaActual,
                setAttribute(_k, v) { temaActual = v; },
                scrollHeight: 1200,
            },
            getElementById(id) {
                if (id === 'themeToggle') {
                    return {
                        setAttribute(k, v) { attrsTema[k] = String(v); },
                        addEventListener(t, fn) { if (t === 'click') clickTema = fn; },
                    };
                }
                if (id === 'donationModal') return modal;
                if (id === 'btnCerrarDonacion') return btnCerrar;
                if (id === 'anunciadorSr') return anunciadorSr;
                if (id === 'toastAviso') return toastAviso;
                return null;
            },
            querySelector: () => null,
            querySelectorAll: (sel) => (sel === '#scheduleBody tr' ? filas : []),
            addEventListener(t, fn) { (docL[t] ||= []).push(fn); },
        };
        const sbSitio = {
            document: docSitio,
            localStorage: { getItem: () => null, setItem() {} },
            matchMedia: () => ({ matches: false }),
            addEventListener(t, fn) { (winL[t] ||= []).push(fn); },
            scrollY: 0, pageYOffset: 0, innerHeight: 844,
            setInterval: () => 1,
            setTimeout: (fn) => { timers.push(fn); return timers.length; },
            clearTimeout() {},
            requestAnimationFrame: () => 1,
            Date, Math, Number, Array, Object, String, Boolean,
        };
        sbSitio.window = sbSitio;
        vm.runInNewContext(jsSitio, sbSitio);

        // 1) Botón de tema mantiene aria-label estable junto a aria-pressed y actualiza title
        assert.equal(attrsTema['aria-label'], 'Tema claro');
        assert.equal(attrsTema['aria-pressed'], 'false');
        clickTema();
        assert.equal(attrsTema['aria-label'], 'Tema claro');
        assert.equal(attrsTema['aria-pressed'], 'true');
        assert.match(attrsTema.title, /tema oscuro/i);

        // 2) Exactamente una fila de la agenda recibe aria-current="true"
        assert.equal(filas.filter((f) => f.attrs['aria-current'] === 'true').length, 1);

        // 3) Trampa de foco del modal atrapa Tab incluso si activeElement cayó fuera de los botones del modal
        let tabPrevented = false;
        for (const fn of docL.keydown || []) fn({ key: 'Tab', shiftKey: false, preventDefault() { tabPrevented = true; } });
        assert.equal(tabPrevented, true);
        assert.equal(focoCerrar, 1, 'devuelve el foco al interior del modal si se había escapado');

        // 4) Transición a EN VIVO anuncia en región persistente para lectores de pantalla
        for (const fn of winL['iudex:studio'] || []) fn({ detail: { enVivo: true, conectado: true } });
        while (timers.length) timers.shift()();
        assert.match(anunciadorSr.textContent, /en directo ahora en TikTok/i);

        // 5) comunidad.js incluye unidades sr-only (likes / diamantes) en rankings y regalos
        const nodosCom = {
            comunidad: mkEl('section'),
            rankings: mkEl('div'),
            comunidadEspera: mkEl('div'),
            'ranking-likes': mkEl('ol'),
            'ranking-diamantes': mkEl('ol'),
            regalos: mkEl('div'),
            regalosLista: mkEl('ul'),
            periodos: mkEl('div'),
        };
        class FakeCE { constructor(t, init) { this.type = t; this.detail = init && init.detail; } }
        vm.runInNewContext(jsComunidad, {
            window: { addEventListener() {}, dispatchEvent() {} },
            document: {
                hidden: false,
                getElementById: (id) => nodosCom[id] || null,
                createElement: (tag) => mkEl(tag),
                createElementNS: (_ns, tag) => mkEl(tag),
                createTextNode: (t) => ({ textContent: String(t) }),
                addEventListener() {},
            },
            navigator: { onLine: true },
            fetch: () => Promise.resolve({
                status: 200, ok: true, headers: { get: () => null },
                json: async () => ({
                    conectado: true, en_vivo: true,
                    ranking: {
                        likes: { semana: [{ puesto: 1, nombre: 'Ana', valor: 120, avatar: null }], hoy: [], mes: [], total: [] },
                        diamantes: { semana: [{ puesto: 1, nombre: 'Beto', valor: 50, avatar: null }], hoy: [], mes: [], total: [] },
                    },
                    regalos: [{ regalo: 'Rosa', diamantes: 5, cantidad: 1, que: 'Chispa en pantalla', imagen: null }],
                }),
            }),
            CustomEvent: FakeCE,
            AbortController,
            setInterval: () => 1, setTimeout: () => 1, clearTimeout() {},
            JSON, Promise, Number, Array, Object, String, Boolean,
        });
        for (let i = 0; i < 8; i++) await Promise.resolve();

        const likesVal = nodosCom['ranking-likes'].children[0].children[3];
        const diamVal = nodosCom['ranking-diamantes'].children[0].children[3];
        const regPrecio = nodosCom.regalosLista.children[0].children[2];
        assert.equal(likesVal.children.some((n) => n.className === 'sr-only' && /likes/i.test(n.textContent)), true);
        assert.equal(diamVal.children.some((n) => n.className === 'sr-only' && /diamantes/i.test(n.textContent)), true);
        assert.equal(regPrecio.children.some((n) => n.className === 'sr-only' && /diamantes/i.test(n.textContent)), true);
    });

    it('en cliente.js y vistas ofrece navegación por teclado WAI-ARIA en pestañas, diálogo tutorial con foco y etiquetas claras', () => {
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');
        const vistaCab = leerArchivo('vistas', 'secciones', 'cabecera.php');
        const vistaHor = leerArchivo('vistas', 'secciones', 'horario.php');
        const vistaJuego = leerArchivo('vistas', 'secciones', 'juego.php');

        // Presentación intacta, tabla con exactamente 2 <td> por fila (7×2=14) y sin encabezados saltados en Cuenta
        assert.equal(
            vistaCab.includes('¿Qué tal? Soy Iudex, con i latina, por si no sabían, esta es mi web y mi espacio seguro; aquí pueden ver mis otras redes y cuánto falta para el próximo directo. Mmm, pues, aparte de streamer porque me dio la gana, soy estudiante de ingeniería y hago mis propios programas, por ejemplo esta página hecha con código puro y mi propio servidor web en casa.'),
            true
        );
        assert.equal((vistaHor.match(/<td>/g) || []).length, 2, 'horario.php genera exactamente 2 <td> por cada uno de los 7 días');
        assert.equal(vistaJuego.includes('<td'), false);
        assert.match(vistaJuego, /id="juegoTutorial" role="dialog" aria-modal="true" aria-labelledby="tituloTutorial"/);

        const docL = {};
        const tabMejoras = mkEl('button', { dataset: { tab: 'mejoras' } });
        tabMejoras.setAttribute('role', 'tab');
        const tabAspectos = mkEl('button', { dataset: { tab: 'aspectos' } });
        tabAspectos.setAttribute('role', 'tab');
        const tabCuenta = mkEl('button', { dataset: { tab: 'cuenta' } });
        tabCuenta.setAttribute('role', 'tab');

        const panelMejoras = mkEl('div', { id: 'tab-mejoras', hidden: false });
        const panelAspectos = mkEl('div', { id: 'tab-aspectos', hidden: true });
        const panelCuenta = mkEl('div', { id: 'tab-cuenta', hidden: true });

        const btnAbrirTutorial = mkEl('button');
        const btnCerrarTutorial = mkEl('button');
        const elTutorial = mkEl('div', { hidden: true });
        const btnEmotesAbrir = mkEl('button');
        const emotesBandeja = mkEl('div', { hidden: true });
        const inputApodoIni = mkEl('input', { value: 'TecladoBO' });
        const inputCodigoIni = mkEl('input', { value: '' });
        const formEntrar = mkEl('form');
        const formRecupIni = mkEl('form');
        const errorEntrada = mkEl('p', { hidden: true });
        const btnHudChispas = mkEl('button');
        const barraVidaPadre = mkEl('div');
        const hudVidaBarra = mkEl('span', { parentElement: barraVidaPadre });
        const barraXpPadre = mkEl('div');
        const hudXpBarra = mkEl('span', { parentElement: barraXpPadre });
        const barraJefePadre = mkEl('div');
        const hudJefeBarra = mkEl('span', { parentElement: barraJefePadre });
        const listaMejoras = mkEl('div');
        const cajaEstiloJuego = mkEl('div', { hidden: true });
        const listaAspectos = mkEl('div');

        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const mapaDom = {
            juegoCanvas: {
                width: 900, height: 560,
                getContext: () => ({ setTransform() {}, save() {}, restore() {}, clearRect() {} }),
                getBoundingClientRect: () => ({ ...rectEsc }),
                setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {},
            },
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            hudVidaBarra,
            hudVidaTexto: mkEl('small'),
            hudXpBarra,
            hudXpTexto: mkEl('small'),
            hudJefeBarra,
            hudJefeBarraCaja: mkEl('div', { hidden: true }),
            hudJefeEspera: mkEl('div', { hidden: false }),
            hudJefeNombre: mkEl('div'),
            hudJefeHp: mkEl('small'),
            hudChispas: mkEl('strong'),
            btnHudChispas,
            juegoEntrada: mkEl('div', { hidden: false }),
            juegoTutorial: elTutorial,
            btnJuegoTutorial: btnAbrirTutorial,
            btnCerrarTutorial,
            formEntrarJuego: formEntrar,
            inputApodoInicial: inputApodoIni,
            formRecuperarInicial: formRecupIni,
            inputCodigoInicial: inputCodigoIni,
            errorEntrada,
            hudEmotesCaja: mkEl('div', { hidden: true }),
            btnEmotesAbrir,
            emotesBandeja,
            hudObjetivoCaja: mkEl('div', { hidden: true }),
            hudObjetivoTexto: mkEl('button'),
            hudHabilidades: mkEl('div', { hidden: true }),
            btnHabImpulso: mkEl('button'),
            btnHabNova: mkEl('button'),
            hudTeclas: mkEl('div', { hidden: true }),
            juegoAvisos: mkEl('div'),
            hudPistaInicio: mkEl('div', { hidden: true }),
            juegoCelebracion: mkEl('div', { hidden: true }),
            juegoOnline: mkEl('strong'),
            listaMejoras,
            cajaEstiloJuego,
            listaAspectos,
            listaMisiones: mkEl('div'),
            listaLogros: mkEl('div'),
            listaRankingJuego: mkEl('ol'),
        };

        const sockets = [];
        const FakeWs = crearFakeWsClass(sockets, 1);

        const doc = {
            hidden: false,
            fullscreenElement: null,
            activeElement: btnAbrirTutorial,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll(sel) {
                if (sel === '.juego-tab') return [tabMejoras, tabAspectos, tabCuenta];
                if (sel === '.juego-tab-cuerpo') return [panelMejoras, panelAspectos, panelCuenta];
                return [];
            },
            createElement: (tag) => mkEl(tag),
            createElementNS: (_ns, tag) => mkEl(tag),
            createTextNode: (t) => ({ textContent: String(t) }),
            addEventListener(t, fn) { (docL[t] ||= []).push(fn); },
        };

        const sb = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => 2000 },
            WebSocket: FakeWs,
            IntersectionObserver: class { observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }], SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0,
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarMinimapa() {}, dibujarJoystick() {}, dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: () => 1, cancelAnimationFrame() {},
            setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        // 1) Error de recuperación marca aria-invalid="true" y se limpia al entrar
        formRecupIni.emit('submit', { preventDefault() {} });
        assert.equal(inputCodigoIni.attrs['aria-invalid'], 'true');

        formEntrar.emit('submit', { preventDefault() {} });
        const ws = sockets[0];
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false,
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40,
                    mejoras: [{ id: 'fuerza', nombre: 'Fuerza', desc: '+6% de daño por nivel', maxNivel: 5, costos: [25, 55, 110, 195, 315], porNivel: 0.06 }],
                    estilos: [{ id: 'cazador', nombre: 'Cazador Chispa', rol: 'Ofensivo', desc: '+18%', color: '#ff8419' }],
                    zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                    aspectos: { color: [{ id: 'turquesa', nombre: 'Turquesa', hex: '#2dd4c5', req: { tipo: 'gratis' } }], sombrero: [], aura: [], mascota: [] },
                    emotes: [{ id: 'hola', texto: '¡Hola!' }],
                    logros: [], rachaRecompensas: [],
                },
                perfil: {
                    id: 1, apodo: 'TecladoBO', nivel: 5, xp: 45, xpSiguiente: 437, chispas: 120, estilo: 'cazador',
                    mejoras: { fuerza: 1 },
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 5, monstruos: 2 },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        assert.equal(inputCodigoIni.attrs['aria-invalid'], undefined, 'limpia aria-invalid al autenticarse');

        // 2) Barras de progreso, botón de chispas, mejoras, estilos y aspectos exponen atributos accesibles
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 1,
                me: [0, 0, 72, 100, 0, 0, 0, 0, 0, 0],
                j: [10, 0, 0, 0, 320, 900, 0],
            }),
        });
        assert.equal(barraVidaPadre.attrs['aria-valuenow'], '72');
        assert.equal(barraVidaPadre.attrs['aria-valuemax'], '100');
        assert.equal(barraXpPadre.attrs['aria-valuenow'], '45');
        assert.equal(barraXpPadre.attrs['aria-valuemax'], '437');
        assert.equal(barraJefePadre.attrs['aria-valuenow'], '320');
        assert.equal(barraJefePadre.attrs['aria-valuemax'], '900');
        assert.match(btnHudChispas.attrs['aria-label'], /120/);

        const btnMejoraFuerza = listaMejoras.children[0].children[1];
        assert.match(btnMejoraFuerza.attrs['aria-label'], /Mejorar Fuerza a nivel 2 por 55 chispas/);
        const btnEstiloCazador = cajaEstiloJuego.children[1].children[0];
        assert.equal(btnEstiloCazador.attrs['aria-pressed'], 'true');

        // 3) Pestañas WAI-ARIA: ArrowRight, End y Home cambian de pestaña, mueven foco y actualizan tabindex
        tabMejoras.emit('keydown', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {} });
        assert.equal(tabAspectos.attrs['aria-selected'], 'true');
        assert.equal(tabAspectos.attrs.tabindex, '0');
        assert.equal(tabMejoras.attrs.tabindex, '-1');
        assert.equal(tabAspectos.focusCount, 1);
        assert.equal(listaAspectos.children[0].attrs['aria-pressed'], 'true');

        tabAspectos.emit('keydown', { key: 'End', preventDefault() {}, stopPropagation() {} });
        assert.equal(tabCuenta.attrs['aria-selected'], 'true');
        assert.equal(tabCuenta.focusCount, 1);

        tabCuenta.emit('keydown', { key: 'Home', preventDefault() {}, stopPropagation() {} });
        assert.equal(tabMejoras.attrs['aria-selected'], 'true');

        let flechaTabBloqueada = false;
        for (const fn of docL.keydown || []) {
            fn({ key: 'ArrowRight', target: tabMejoras, preventDefault() { flechaTabBloqueada = true; } });
        }
        assert.equal(flechaTabBloqueada, false, 'el juego no secuestra flechas cuando el foco está en una pestaña');

        // 4) Bandeja de emotes con teclado enfoca el primer emote al abrir y vuelve al botón al pulsar Escape
        btnEmotesAbrir.click({ detail: 0 });
        assert.equal(emotesBandeja.hidden, false);
        assert.equal(emotesBandeja.children[0].focusCount, 1);
        for (const fn of docL.keydown || []) fn({ key: 'Escape', preventDefault() {} });
        assert.equal(emotesBandeja.hidden, true);
        assert.equal(btnEmotesAbrir.focusCount, 1);

        // 5) Diálogo tutorial enfoca el botón cerrar, atrapa Tab y devuelve foco al origen al cerrar
        doc.activeElement = btnAbrirTutorial;
        btnAbrirTutorial.click();
        assert.equal(elTutorial.hidden, false);
        assert.equal(btnCerrarTutorial.focusCount, 1);
        let tabTutPrevented = false;
        for (const fn of docL.keydown || []) fn({ key: 'Tab', preventDefault() { tabTutPrevented = true; } });
        assert.equal(tabTutPrevented, true);
        assert.equal(btnCerrarTutorial.focusCount, 2);
        for (const fn of docL.keydown || []) fn({ key: 'Escape', preventDefault() {} });
        assert.equal(elTutorial.hidden, true);
        assert.equal(btnAbrirTutorial.focusCount, 1);
    });
});

describe('Portada de creador y acabados visuales celular-primero', () => {
    it('integra portada ilustrada en cabecera.php sin colisiones SVG, sin <td> extra y con presentación intacta', () => {
        const vistaCab = leerArchivo('vistas', 'secciones', 'cabecera.php');

        assert.match(vistaCab, /class="hero-portada"\s+aria-hidden="true"/);
        assert.match(vistaCab, /class="hero-portada-svg"/);
        assert.equal(vistaCab.includes('hero-adorno'), false, 'elimina el adorno antiguo reemplazado por la portada');
        assert.equal(vistaCab.includes('<td'), false, 'cabecera.php no agrega celdas <td>');
        assert.equal(/fonts\.googleapis|cdn\.|unpkg\./i.test(vistaCab), false, 'sin servicios externos');

        // IDs de gradientes SVG únicos dentro de cabecera.php
        const idsGrad = [...vistaCab.matchAll(/<linearGradient\s+id="([^"]+)"/g)].map((m) => m[1]);
        assert.equal(new Set(idsGrad).size, idsGrad.length, 'todos los gradientes SVG de cabecera tienen ID único');
        assert.equal(idsGrad.includes('gradPortadaLinea'), true);
        assert.equal(idsGrad.includes('gradPortadaPico'), true);
    });

    it('protege portada en 1 fila de acciones en móvil, redes con acento en reposo, agenda por día y contraste AA en galería', () => {
        const cssBase = leerCss('base.css');
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        // Portada de canal y avatar recortado sin pisar el texto en móvil, tableta, escritorio ni apaisado
        assert.match(extraerBloque(cssLayout, '.hero-portada'), /height:\s*76px;/);
        assert.match(extraerBloque(cssLayout, 'body[data-en-vivo="1"] .hero-portada'), /border-bottom-color:/);
        assert.match(extraerBloque(cssLayout, '.hero-avatar-caja'), /margin-top:\s*-50px;/);
        assert.match(extraerBloque(cssLayout, '.avatar-marco'), /0 0 0 4px var\(--superficie\)/);

        const tab640 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*640px\)\s*\{/);
        assert.match(tab640, /\.hero-portada\s*\{[^}]*height:\s*86px/s);
        assert.match(tab640, /\.hero-texto\s*\{[^}]*padding-top:\s*10px/s);

        const esc900 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*900px\)\s*\{/);
        assert.match(esc900, /\.hero-portada\s*\{[^}]*height:\s*96px/s);
        assert.match(esc900, /\.hero-cabina\s*\{[^}]*padding-top:\s*18px/s);

        const apaisado = extraerBloqueMedia(cssLayout, /@media\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(apaisado, /\.hero-portada\s*\{[^}]*height:\s*32px/s);
        assert.match(apaisado, /\.hero-avatar-caja\s*\{[^}]*margin-top:\s*0/s);

        // CTAs en una sola fila incluso con bono ×2 en móvil (390 px) y apilados solo en pantallas <= 350 px
        assert.match(extraerBloque(cssLayout, '.hero-ctas'), /display:\s*grid;[\s\S]*grid-template-columns:\s*minmax\(0,\s*1\.38fr\)\s*minmax\(0,\s*0\.92fr\)/);
        const estrecho350 = extraerBloqueMedia(cssLayout, /@media\s*\(max-width:\s*350px\)\s*\{/);
        assert.match(estrecho350, /\.hero-ctas\s*\{[^}]*grid-template-columns:\s*1fr/s);

        // Bio enmarcada con contraste alto, consolas con barra superior y redes/canales/contacto con acento en reposo
        assert.match(extraerBloque(cssLayout, '.hero-bio'), /color:\s*var\(--texto\);[\s\S]*border-left:\s*3px solid var\(--turquesa-vivo\)/);
        assert.match(extraerBloque(cssLayout, '.cabina-tarjeta::before'), /height:\s*3px;/);
        assert.match(extraerBloque(cssLayout, '.reloj-panel::before'), /height:\s*3px;/);
        assert.match(extraerBloque(cssLayout, '.tarjeta-red'), /box-shadow:\s*inset 3px 0 0 var\(--red-col/);
        assert.match(extraerBloque(cssLayout, '.canal-tarjeta'), /box-shadow:\s*inset 3px 0 0 var\(--canal-col/);
        assert.match(extraerBloque(cssLayout, '.btn-contacto'), /box-shadow:\s*inset 3px 0 0 var\(--acento\)/);
        assert.match(extraerBloque(cssLayout, '.barra-inferior'), /box-shadow:/);

        // Agenda semanal con color propio para los 7 días (data-dia="0".."6") e insignia enmarcada
        for (let dia = 0; dia < 7; dia++) {
            assert.match(cssLayout, new RegExp(`\\.tabla-agenda tbody tr\\[data-dia="${dia}"\\]\\s*\\{[^}]*--dia-col:`));
        }
        assert.match(extraerBloque(cssLayout, '.ic-tema'), /width:\s*28px;[\s\S]*height:\s*28px;[\s\S]*border-radius:\s*9px;/);

        // Galería con paleta propia por categoría y contraste WCAG AA verificado en oscuro y claro
        for (const tono of ['tono-naranja', 'tono-turquesa', 'tono-amatista', 'tono-coral', 'tono-dorado']) {
            assert.match(extraerBloque(cssLayout, `.${tono}`), /--gal-col:/);
        }
        assert.match(extraerBloque(cssLayout, '.galeria-accion'), /color:\s*var\(--gal-col/);

        const bloqueOsc = extraerBloque(cssBase, ':root');
        const bloqueCla = extraerBloque(cssBase, 'html[data-theme="light"]');
        const sup2Osc = (bloqueOsc.match(/--superficie-2:\s*(#[0-9a-f]{6})/i) || [])[1];
        const sup3Osc = (bloqueOsc.match(/--superficie-3:\s*(#[0-9a-f]{6})/i) || [])[1];
        const sup2Cla = (bloqueCla.match(/--superficie-2:\s*(#[0-9a-f]{6})/i) || [])[1];
        const sup3Cla = (bloqueCla.match(/--superficie-3:\s*(#[0-9a-f]{6})/i) || [])[1];
        assert.ok(sup2Osc && sup3Osc && sup2Cla && sup3Cla);

        for (const sel of ['.tono-amatista', '.tono-coral']) {
            const hexOsc = (extraerBloque(cssLayout, sel).match(/--gal-col:\s*(#[0-9a-f]{6})/i) || [])[1];
            const hexCla = (extraerBloque(cssLayout, `html[data-theme="light"] ${sel}`).match(/--gal-col:\s*(#[0-9a-f]{6})/i) || [])[1];
            assert.ok(hexOsc && hexCla, `${sel} define color hex en oscuro y claro`);
            assert.ok(contrasteHex(hexOsc, sup2Osc) >= 4.5 && contrasteHex(hexOsc, sup3Osc) >= 4.5, `${sel} oscuro cumple AA`);
            assert.ok(contrasteHex(hexCla, sup2Cla) >= 4.5 && contrasteHex(hexCla, sup3Cla) >= 4.5, `${sel} claro cumple AA`);
        }

        // Panel QR compacto en celular (sin hueco vacío) y tarjeta destacada de Valle Chispa
        assert.match(extraerBloque(cssLayout, '.apoyar-qr-panel'), /flex-direction:\s*row;[\s\S]*flex-wrap:\s*wrap;/);
        assert.match(extraerBloque(cssLayout, '.apoyar-qr-miniatura img'), /width:\s*84px;[\s\S]*height:\s*84px;/);
        assert.match(extraerBloque(cssJuego, '.seccion-juego'), /radial-gradient/);
        assert.match(extraerBloque(cssJuego, '.seccion-juego::before'), /height:\s*3px;/);
    });
});

describe('Arte expresivo de Valle Chispa (ronda 2): biomas, expresiones, efectos y menús a 60 FPS', () => {
    it('dibuja biomas con Chakana y braseros, Chispines expresivos, monstruos y Colosos sin perder cachés ni compatibilidad', () => {
        const codigoArte = leerArchivo('js', 'juego', 'arte.js');
        assert.equal(/shadowBlur\s*=/.test(codigoArte), false, 'arte.js no usa shadowBlur');
        assert.equal(/\b(?:bezierCurveTo|arcTo|roundRect)\s*\(/.test(codigoArte), false, 'arte.js solo usa primitivas Canvas 2D universales');

        let offCanvases = 0;
        const crearCtx = () => {
            const noop = () => {};
            const st = { clip: 0, drawImage: 0, gradR: 0, gradL: 0, measure: 0, arcs: 0, lines: 0 };
            return {
                st,
                save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
                setTransform: noop, beginPath: noop, closePath: noop, moveTo: noop,
                quadraticCurveTo: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop,
                setLineDash: noop, clearRect: noop, fillText: noop,
                lineTo() { st.lines++; },
                clip() { st.clip++; },
                drawImage() { st.drawImage++; },
                createRadialGradient() { st.gradR++; return { addColorStop: noop }; },
                createLinearGradient() { st.gradL++; return { addColorStop: noop }; },
                measureText(s) { st.measure++; return { width: String(s).length * 7 }; },
                arc(_x, _y, r) {
                    if (!Number.isFinite(r) || r < 0) throw new RangeError(`arc inválido: ${r}`);
                    st.arcs++;
                },
                ellipse(_x, _y, rx, ry) {
                    if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx < 0 || ry < 0) {
                        throw new RangeError(`ellipse inválida: ${rx}, ${ry}`);
                    }
                },
            };
        };

        const sb = {
            window: {},
            document: {
                createElement(tag) {
                    if (tag !== 'canvas') return null;
                    offCanvases++;
                    const g = crearCtx();
                    return { width: 0, height: 0, getContext: () => g };
                },
            },
            Math, Number, Map, WeakMap,
        };
        vm.runInNewContext(codigoArte, sb);
        const Arte = sb.window.ValleArte;
        const ctxMain = crearCtx();

        // Las 5 zonas, los 3 estilos Nv.5, expresiones de emote/combo/inmune/KO, 5 monstruos y ambos Colosos
        const estilos = ['cazador', 'guardian', 'explorador'];
        const camaras = [[0, 0], [-500, -470], [500, -470], [-500, 470], [500, 470]];
        assert.doesNotThrow(() => {
            for (let f = 0; f < 10; f++) {
                const t = f * 0.15;
                const [cx, cy] = camaras[f % camaras.length];
                Arte.dibujarFondoMundo(ctxMain, cx, cy, 390, 420, 1150, t, f === 9, 0.88);
                Arte.dibujarCristal(ctxMain, 10, 10, f % 4, t);
                Arte.dibujarChispin(ctxMain, 0, 0, {
                    id: 1, apodo: 'Andino', nivel: 6,
                    colorIdx: 0, sombreroIdx: 3, auraIdx: 1, mascotaIdx: 7,
                    hp: f === 4 ? 0 : 80, mhp: 100,
                    flags: f === 4 ? 1 : f === 5 ? 8 : f === 6 ? 2 : 0,
                    esYo: true, estilo: estilos[f % estilos.length],
                    combo: f >= 3 ? 5 : 0, koSeg: f === 4 ? 2 : 0,
                    dirX: 0.8, dirY: -0.3, mov: 0.9,
                    emoteTexto: f === 2 ? '¡Hola!' : '',
                }, t);
                for (let m = 0; m <= 4; m++) Arte.dibujarMonstruo(ctxMain, m * 20, 0, m, 40, 80, f % 2, t);
                Arte.dibujarJefe(ctxMain, 0, 0, f % 2 === 0, 400, 1000, f % 2 === 0 ? 3 : 1, t);
                Arte.dibujarProyectil(ctxMain, 10, 10, 9, -3, f % 2 === 0, t);
                Arte.dibujarDestelloZona(ctxMain, -500, -470, '#2dd4c5', 15, t);
                Arte.dibujarMinimapa(ctxMain, 390, 420, 1150, { x: 0, y: 0 }, new Map(), new Map(), null, false, 72, t);
                Arte.dibujarJoystick(ctxMain, { activo: true, origenX: 80, origenY: 300, puntaX: 112, puntaY: 288, radio: 52 });
            }
            const cPrev = { width: 112, height: 112, getContext: () => crearCtx() };
            Arte.dibujarPreviewChispin(cPrev, { color: 'turquesa', sombrero: 'chullo', aura: 'brisa', mascota: 'buhito' }, 1.2);
            const cMini = { width: 44, height: 44, getContext: () => crearCtx() };
            Arte.dibujarMiniAspecto(cMini, 'sombrero', 'chullo', 0.8);
            Arte.dibujarMiniAspecto(cMini, 'aura', 'solar', 0.8);
            Arte.dibujarMiniAspecto(cMini, 'mascota', 'buhito', 0.8);
        });

        assert.equal(ctxMain.st.clip, 0, 'el lienzo principal mantiene 0 llamadas a clip() por cuadro');
        assert.equal(offCanvases, 2, 'conserva exactamente 2 texturas offscreen (terreno y minimapa)');
        assert.equal(ctxMain.st.drawImage, 20, 'reutiliza las texturas cacheadas en cada cuadro');
        assert.ok(ctxMain.st.lines > 20, 'dibuja geometría enriquecida en personajes, monstruos, baliza y joystick');
    });

    it('en cliente.js dibuja efectos enriquecidos por bioma/combate y anima la vista previa de Aspectos sin fugas', () => {
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');
        assert.equal(/shadowBlur\s*=/.test(jsCliente), false, 'cliente.js no usa shadowBlur');

        let nowMs = 2000;
        let estrellaCalls = 0;
        let arcCalls = 0;
        let previewCalls = 0;
        let nextInt = 0;
        const intervals = new Map();
        const rafCola = [];
        const winL = {};
        let ioCb = null;
        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };

        const ctx = {
            setTransform() {}, save() {}, restore() {}, clearRect() {},
            translate() {}, scale() {}, rotate() {}, beginPath() {}, closePath() {},
            moveTo() {}, lineTo() {}, fill() {}, stroke() {}, setLineDash() {},
            strokeRect() {}, fillText() {}, strokeText() {},
        };

        const tabMejoras = mkEl('button', { dataset: { tab: 'mejoras' } });
        const tabAspectos = mkEl('button', { dataset: { tab: 'aspectos' } });
        const previewAspecto = { width: 112, height: 112, getContext: () => ctx };
        const mapaDom = {
            juegoCanvas: {
                width: 900, height: 560, getContext: () => ctx,
                getBoundingClientRect: () => ({ ...rectEsc }),
                setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {},
            },
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoEntrada: mkEl('div', { hidden: false }),
            juegoTutorial: mkEl('div', { hidden: true }),
            formEntrarJuego: mkEl('form'),
            inputApodoInicial: mkEl('input', { value: 'ChispaArte' }),
            previewAspecto,
            previewAspectoNota: mkEl('small'),
            juegoOnline: mkEl('strong'),
            juegoAvisos: mkEl('div'),
            hudPistaInicio: mkEl('div', { hidden: true }),
            juegoCelebracion: mkEl('div', { hidden: true }),
            hudObjetivoCaja: mkEl('div', { hidden: true }),
            hudObjetivoTexto: mkEl('button'),
            hudEmotesCaja: mkEl('div', { hidden: true }),
            btnEmotesAbrir: mkEl('button'),
            emotesBandeja: mkEl('div', { hidden: true }),
            hudHabilidades: mkEl('div', { hidden: true }),
            btnHabImpulso: mkEl('button'),
            btnHabNova: mkEl('button'),
            hudTeclas: mkEl('div', { hidden: true }),
            errorEntrada: mkEl('p', { hidden: true }),
            listaMejoras: mkEl('div'),
            listaAspectos: mkEl('div'),
            listaMisiones: mkEl('div'),
            listaLogros: mkEl('div'),
            listaRankingJuego: mkEl('ol'),
        };

        const sockets = [];
        const FakeWs = crearFakeWsClass(sockets, 1);

        const doc = {
            hidden: false, fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll: (sel) => (sel === '.juego-tab' ? [tabMejoras, tabAspectos] : []),
            createElement: (tag) => mkEl(tag),
            createElementNS: (_ns, tag) => mkEl(tag),
            createTextNode: (t) => ({ textContent: String(t) }),
            addEventListener() {},
        };
        const sb = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            matchMedia: () => ({ matches: false }),
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => nowMs },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5', brillo: '#99f6e4' }],
                SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0,
                arcSeguro() { arcCalls++; return true; },
                dibujarEstrella() { estrellaCalls++; return true; },
                dibujarPreviewChispin(c) { if (c === previewAspecto) previewCalls++; },
                dibujarFondoMundo() {}, dibujarMinimapa() {}, dibujarJoystick() {}, dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener(t, fn) { (winL[t] ||= []).push(fn); },
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {},
            setTimeout: () => 1, clearTimeout() {},
            setInterval: (fn, ms) => { const id = ++nextInt; intervals.set(id, { fn, ms }); return id; },
            clearInterval: (id) => { intervals.delete(id); },
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        mapaDom.formEntrarJuego.emit('submit', { preventDefault() {} });
        const ws = sockets[0];
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false,
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                    zonas: [
                        { id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' },
                        { id: 'bosque', idx: 1, nombre: 'Bosque Brisa', efecto: '+10%', color: '#2dd4c5' },
                        { id: 'forja', idx: 2, nombre: 'Forja Chispa', efecto: '+12%', color: '#fb923c' },
                        { id: 'cima', idx: 3, nombre: 'Cima Estelar', efecto: '-15%', color: '#a78bfa' },
                        { id: 'lago', idx: 4, nombre: 'Lago Cuarzo', efecto: '+25%', color: '#38bdf8' },
                    ],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }, { aliados: 1, etiqueta: 'Equipo +10% XP' }],
                    aspectos: { color: [{ id: 'turquesa', nombre: 'Turquesa', hex: '#2dd4c5', req: { tipo: 'gratis' } }], sombrero: [], aura: [], mascota: [] },
                    emotes: [{ id: 'hola', texto: '¡Hola!' }], logros: [], rachaRecompensas: [],
                },
                perfil: {
                    id: 1, apodo: 'ChispaArte', nivel: 5, xp: 10, xpSiguiente: 437, chispas: 120, estilo: 'cazador',
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 5, monstruos: 2 },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        ioCb([{ isIntersecting: true }]);

        // 1) Efectos de combate enriquecidos + motas temáticas en Cima (3), Forja (2) y Lago (4)
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 100, 100, 0, 0, 0, 4, 1, 3],
                ps: [[2, 80, 0]],
                ev: [
                    { tipo: 'b', x: 0, y: 0, tx: 60, ty: 20, c: 0, pid: 1 },
                    { tipo: 'n', x: 0, y: 0, r: 195, rc: 240, pid: 1 },
                    { tipo: 'd', x: 0, y: 0, pid: 1 },
                    { tipo: 'c', x: 30, y: 10, xp: 10, ch: 2, pid: 1 },
                    { tipo: 'esq', x: 0, y: -20, pid: 1, xp: 8, ch: 2 },
                    { tipo: 'sal', x: 0, y: 0, tx: 80, ty: 0, pid: 1, pid2: 2, xp: 6, ch: 2 },
                    { tipo: 't', x: 50, y: 0, r: 80, ms: 200, dorado: 0 },
                ],
            }),
        });
        nowMs += 130;
        assert.doesNotThrow(() => {
            for (const fn of rafCola.splice(0, rafCola.length)) fn();
        });
        assert.ok(estrellaCalls >= 8, `dibuja estrellas de impacto, onda, saludo, cristal y alerta (obtuvo ${estrellaCalls})`);
        assert.ok(arcCalls >= 10, `dibuja pulso cooperativo, doble anillo de impulso y anillo de esquive (obtuvo ${arcCalls})`);

        for (const zIdx of [2, 4]) {
            ws.emit('message', { data: JSON.stringify({ t: 'w', on: 2, me: [0, 0, 100, 100, 0, 0, 0, 0, 0, zIdx] }) });
            nowMs += 16;
            assert.doesNotThrow(() => {
                for (const fn of rafCola.splice(0, rafCola.length)) fn();
            });
        }

        // 2) Vista previa animada de Aspectos: solo corre en la pestaña Aspectos y se detiene al cambiar o salir
        const activosPreview = () => [...intervals.values()].filter((x) => x.ms === 90);
        assert.equal(activosPreview().length, 0, 'no anima vista previa de Aspectos en la pestaña Mejoras');

        tabAspectos.click();
        assert.equal(activosPreview().length, 1, 'anima la vista previa de Aspectos al abrir su pestaña');
        const antesPrev = previewCalls;
        activosPreview()[0].fn();
        assert.equal(previewCalls, antesPrev + 1, 'actualiza el lienzo de vista previa en cada pulso');

        tabMejoras.click();
        assert.equal(activosPreview().length, 0, 'detiene el temporizador de vista previa al cambiar de pestaña');

        tabAspectos.click();
        assert.equal(activosPreview().length, 1);
        for (const fn of winL.pagehide || []) fn({ persisted: false });
        assert.equal(activosPreview().length, 0, 'limpia el temporizador de vista previa en pagehide');
    });

    it('en juego.css pule HUD, modales y menús manteniendo contraste AA, equilibrio de llaves y rendimiento GPU', () => {
        const cssBase = leerCss('base.css');
        const cssJuego = leerCss('juego.css');

        // Refinamientos de HUD, botones, modales y menús
        assert.match(extraerBloque(cssJuego, '.btn-habilidad::before'), /pointer-events:\s*none;/);
        assert.match(extraerBloque(cssJuego, '.juego-modal-logo'), /0 0 0 4px/);
        assert.match(extraerBloque(cssJuego, '.juego-tab[aria-selected="true"]'), /box-shadow:\s*inset 0 -2px 0 var\(--acento\);/);
        assert.match(extraerBloque(cssJuego, '.racha-dia.hito'), /border-top:\s*2\.5px solid var\(--dorado\);/);
        assert.match(extraerBloque(cssJuego, '.zona-guia-card'), /background-image:\s*radial-gradient\(/);
        assert.match(extraerBloque(cssJuego, '.aspecto-card.equipado .aspecto-estado'), /color:\s*var\(--turquesa\);/);
        assert.match(extraerBloque(cssJuego, '.aspecto-card.comprable .aspecto-estado'), /color:\s*var\(--acento\);/);

        for (const idMej of ['fuerza', 'vitalidad', 'agilidad', 'iman', 'recarga']) {
            assert.match(cssJuego, new RegExp(`\\.mejora-card\\[data-mejora="${idMej}"\\]\\s*\\{\\s*--mej-col:`));
        }

        // Sin degradar accesibilidad ni rendimiento GPU
        assert.doesNotMatch(extraerBloque(cssJuego, '.aspecto-card.bloqueado'), /opacity:/);
        assert.doesNotMatch(extraerBloque(cssJuego, '.hud-jefe-vivo'), /backdrop-filter/);
        assert.doesNotMatch(extraerBloque(cssJuego, '.emotes-bandeja'), /backdrop-filter/);

        // Contraste AA verificado para el estado turquesa de aspectos equipados en tema claro y oscuro
        for (const [selTema, etiqueta] of [[':root', 'oscuro'], ['html[data-theme="light"]', 'claro']]) {
            const b = extraerBloque(cssBase, selTema);
            const turq = (b.match(/--turquesa:\s*(#[0-9a-f]{6})/i) || [])[1];
            const sup2 = (b.match(/--superficie-2:\s*(#[0-9a-f]{6})/i) || [])[1];
            const mSuave = b.match(/--turquesa-suave:\s*rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([0-9.]+)\s*\)/);
            assert.ok(turq && sup2 && mSuave, `tokens turquesa válidos en tema ${etiqueta}`);
            const fondo = mezclar([Number(mSuave[1]), Number(mSuave[2]), Number(mSuave[3])], Number(mSuave[4]), parseHex(sup2));
            assert.ok(contrasteRgb(parseHex(turq), fondo) >= 4.5, `estado equipado turquesa en tema ${etiqueta} cumple AA`);
        }
    });
});

describe('Jugar con otros: metas en equipo, presencia en vivo, saludo rápido y cooperación sin abusos', () => {
    it('gestiona Metas en Equipo con delta mt, anti-multiboxing, anti-leeching, enfriamiento tras reconexión y logro Fuerza Unida', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            almacen.cargar();
            const c1 = almacen.crearCuenta('Luna', ahora).cuenta;
            const c2 = almacen.crearCuenta('Mateo', ahora).cuenta;
            const cClon = almacen.crearCuenta('ClonIP', ahora).cuenta;
            const cMiron = almacen.crearCuenta('Miron', ahora).cuenta;
            for (const c of [c1, c2, cClon, cMiron]) c.logros.push('primer_cristal');

            const cat = catalogoPublico();
            assert.equal(Array.isArray(cat.metasEquipo) && cat.metasEquipo.length === METAS_EQUIPO.length, true);

            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.2 });
            const j1 = mundo.unirJugador(c1, ahora, { ipClave: 'ip-1' });
            const j2 = mundo.unirJugador(c2, ahora, { ipClave: 'ip-2' });
            const jClon = mundo.unirJugador(cClon, ahora, { ipClave: 'ip-1' });
            const jMiron = mundo.unirJugador(cMiron, ahora, { ipClave: 'ip-3' });
            mundo.monstruos.clear();
            mundo.cristales.clear();

            // Posiciones dentro de Plaza Central pero a >190px entre sí (sin bonos extra de zona ni cercanía)
            j1.x = -120; j1.y = 0; j1.hp = 60; j1.inmuneHasta = ahora + 20000;
            j2.x = 120; j2.y = 0; j2.hp = 60; j2.inmuneHasta = ahora + 20000;
            jClon.x = 0; jClon.y = -210; jClon.inmuneHasta = ahora + 20000;
            jMiron.x = 0; jMiron.y = 210; jMiron.inmuneHasta = ahora + 20000;

            const meta = mundo.generarMetaEquipo(ahora + 100, 'cristales');
            assert.equal(meta.def.id, 'cristales');
            assert.equal(meta.meta, 32, 'escala con 3 IPs activas distintas (14 + 3×6)');

            // Protocolo delta mt: se envía la primera vez y se omite si no hubo cambios
            const pIni = mundo.generarPaquetePara(c1.id, ahora + 100).paquete;
            assert.deepEqual(pIni.mt, [0, 0, 32, 0, 0]);
            const pSinCambio = mundo.generarPaquetePara(c1.id, ahora + 200).paquete;
            assert.equal(pSinCambio.mt, undefined, 'omite mt cuando no cambia para ahorrar datos móviles');

            // Acercar al cierre: j1 (ip-1), jClon (ip-1) y j2 (ip-2) recogen 2 cristales c/u; jMiron no aporta
            meta.actual = meta.meta - 6;
            const xp1Antes = c1.xpTotal;
            const ch1Antes = c1.chispas;
            const xpMironAntes = cMiron.xpTotal;
            const chMironAntes = cMiron.chispas;
            mundo.limpiarEventos();

            mundo.cristales.set(9001, { id: 9001, tipo: 0, x: j1.x, y: j1.y, xp: 6, chispas: 1, expiraMs: ahora + 90000 });
            mundo.cristales.set(9002, { id: 9002, tipo: 0, x: j1.x + 2, y: j1.y, xp: 6, chispas: 1, expiraMs: ahora + 90000 });
            mundo.cristales.set(9003, { id: 9003, tipo: 0, x: jClon.x, y: jClon.y, xp: 6, chispas: 1, expiraMs: ahora + 90000 });
            mundo.cristales.set(9004, { id: 9004, tipo: 0, x: jClon.x + 2, y: jClon.y, xp: 6, chispas: 1, expiraMs: ahora + 90000 });
            mundo.cristales.set(9005, { id: 9005, tipo: 0, x: j2.x, y: j2.y, xp: 6, chispas: 1, expiraMs: ahora + 90000 });
            mundo.cristales.set(9006, { id: 9006, tipo: 0, x: j2.x + 2, y: j2.y, xp: 6, chispas: 1, expiraMs: ahora + 90000 });
            mundo.tick(50, ahora + 250);

            assert.equal(mundo.metaEquipo, null, 'la meta concluye al llegar al objetivo');
            assert.equal(c1.stats.metasEquipo, 1);
            assert.equal(c2.stats.metasEquipo, 1);
            assert.equal(c1.xpTotal - xp1Antes, 12 + Math.round(META_EQUIPO_XP * 1.25), 'aplica bono ×2 (no ×3 porque ClonIP comparte ip-1)');
            assert.equal(c1.chispas - ch1Antes, 2 + Math.round(META_EQUIPO_CHISPAS * 1.25));
            assert.equal(j1.hp, 60 + META_EQUIPO_CURA, 'cumplir la meta cura vida al equipo');
            assert.equal(cMiron.stats.metasEquipo, 0, 'anti-leeching: quien no aporta no cobra la meta');
            assert.equal(cMiron.xpTotal, xpMironAntes);
            assert.equal(cMiron.chispas, chMironAntes);

            const paq1 = mundo.generarPaquetePara(c1.id, ahora + 250).paquete;
            const paqMiron = mundo.generarPaquetePara(cMiron.id, ahora + 250).paquete;
            assert.equal(paq1.mt, 0, 'envía mt: 0 una sola vez al cerrar la meta');
            const evMwin = (paq1.ev || []).find((e) => e.tipo === 'mwin');
            assert.ok(evMwin && evMwin.eq === 2, 'mwin privado refleja exactamente 2 IPs distintas');
            assert.equal((paqMiron.ev || []).some((e) => e.tipo === 'mwin'), false, 'mwin no se difunde a quien no aportó');
            assert.equal(mundo.generarPaquetePara(c1.id, ahora + 300).paquete.mt, undefined, 'omite mt tras limpiarla');

            // Enfriamiento de premio por cuenta sobrevive a desconexión/reconexión; 3 metas desbloquean Fuerza Unida
            mundo.quitarJugador(c1.id, ahora + 400);
            const j1Re = mundo.unirJugador(c1, ahora + 500, { ipClave: 'ip-1' });
            j1Re.x = -120; j1Re.y = 0;
            const mRapida = mundo.generarMetaEquipo(ahora + 600, 'habilidades');
            mRapida.actual = mRapida.meta - 1;
            assert.equal(mundo.usarHabilidad(c1.id, 'impulso', ahora + 700).ok, true);
            assert.equal(c1.stats.metasEquipo, 1, 'reconectar no salta el enfriamiento de premio de meta en equipo');

            for (let k = 1; k <= 2; k++) {
                const tMeta = ahora + 700 + k * (META_EQUIPO_COOLDOWN_PREMIO_MS + 1000);
                const mK = mundo.generarMetaEquipo(tMeta, 'habilidades');
                mK.actual = mK.meta - 1;
                j1Re.ultimaActividadMs = tMeta;
                assert.equal(mundo.usarHabilidad(c1.id, 'impulso', tMeta + 100).ok, true);
            }
            assert.equal(c1.stats.metasEquipo, 3);
            assert.equal(c1.logros.includes('meta_equipo'), true, '3 metas completadas desbloquean el logro Fuerza Unida');

            // Persistencia de stats.metasEquipo en disco
            assert.equal(almacen.guardarAhora(ahora + 60000), true);
            const a2 = new AlmacenJuego({ carpeta: dir });
            assert.equal(a2.cargar(), true);
            assert.equal(a2.obtenerPorId(c1.id).stats.metasEquipo, 3);

            // Meta soloConEquipo ('cooperar') nunca sale en solitario y rota tras 15s si el equipo se queda solo
            const mundoSolo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.99 });
            const jSolo = mundoSolo.unirJugador(c1, ahora, { ipClave: 'ip-1' });
            for (let i = 0; i < 6; i++) {
                const ms = mundoSolo.generarMetaEquipo(ahora + i * 100);
                assert.notEqual(ms.def.id, 'cooperar', 'en solitario nunca asigna meta que exige equipo');
            }
            mundoSolo.generarMetaEquipo(ahora + 1000, 'cooperar');
            jSolo.ultimaActividadMs = ahora + 17000;
            mundoSolo.tick(50, ahora + 1100);
            assert.ok(mundoSolo.metaEquipo, 'espera un margen antes de rotar si queda 1 jugador');
            mundoSolo.tick(50, ahora + 16500);
            assert.equal(mundoSolo.metaEquipo, null, 'rota automáticamente sin bloquearse si el equipo se queda solo');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('atiende { t: "sala" } con límite de ritmo y datos públicos, atribuye curación, activa saludo al agradecer y envía estilo remoto', () => {
        const dir = carpetaTemporal();
        class FakeWs extends EventEmitter {
            constructor() { super(); this.readyState = 1; this.bufferedAmount = 0; this.enviados = []; }
            send(txt) { this.enviados.push(JSON.parse(txt)); }
            close() { this.readyState = 3; this.emit('close'); }
            terminate() { this.close(); }
            ping() {}
        }
        const srv = crearServidorJuego({
            carpeta: dir,
            salirProceso: false,
            ws: {
                WebSocketServer: class extends EventEmitter { handleUpgrade() {} close(cb) { if (cb) cb(); } },
                WebSocket: { OPEN: 1, CLOSED: 3 },
            },
            mundoOpciones: { rng: () => 0.5 },
        });
        try {
            const ws1 = new FakeWs();
            const ws2 = new FakeWs();
            const ses1 = srv.conectarSocket(ws1, '198.51.100.61');
            const ses2 = srv.conectarSocket(ws2, '198.51.100.62');
            srv.manejarMensaje(ws1, ses1, { t: 'hola', apodo: 'Luna' });
            srv.manejarMensaje(ws2, ses2, { t: 'hola', apodo: 'Mateo' });

            const id1 = ws1.enviados.find((m) => m.t === 'bienvenida').perfil.id;
            const id2 = ws2.enviados.find((m) => m.t === 'bienvenida').perfil.id;
            const j1 = srv.mundo.jugadores.get(id1);
            const j2 = srv.mundo.jugadores.get(id2);
            const c1 = srv.almacen.obtenerPorId(id1);
            const c2 = srv.almacen.obtenerPorId(id2);
            j1.x = 0; j1.y = 0;
            j2.x = 60; j2.y = 0;

            // 1) Consulta { t: 'sala' } devuelve lista segura y respeta enfriamiento de 2.5s
            ws1.enviados.length = 0;
            srv.manejarMensaje(ws1, ses1, { t: 'sala' });
            srv.manejarMensaje(ws1, ses1, { t: 'sala' });
            const respSalas = ws1.enviados.filter((m) => m.t === 'sala');
            assert.equal(respSalas.length, 1, 'limita solicitudes repetidas de sala dentro de 2.5s');
            assert.equal(respSalas[0].sala.total, 2);
            assert.equal(respSalas[0].sala.jugadores[0].id, id1, 'coloca al jugador local primero');
            for (const item of respSalas[0].sala.jugadores) {
                assert.equal(item.ip, undefined);
                assert.equal(item.ipClave, undefined);
                assert.equal(item.tokenHash, undefined);
                assert.equal(item.recupHash, undefined);
            }

            // 2) Curar aliado emite de: curador y abre ventana para agradecer con Saludo en equipo
            const t0 = Date.now() + 500;
            j2.hp = 50;
            srv.mundo.limpiarEventos();
            assert.equal(srv.mundo.usarHabilidad(id1, 'nova', t0).ok, true);
            assert.equal(srv.mundo.eventos.some((e) => e.tipo === 'hl' && e.pid === id2 && e.de === id1), true);
            assert.equal(srv.mundo.enviarEmote(id2, 'gracias', t0 + 900), true);
            assert.equal(c1.stats.saludosEquipo, 1, 'agradecer una curación dispara Saludo en equipo');
            assert.equal(c2.stats.saludosEquipo, 1);
            assert.equal(srv.mundo.eventos.some((e) => e.tipo === 'sal'), true);

            // 3) pm conserva 7 elementos sin estilo y añade estiloIdx como 8.º al elegir estilo Nv.5
            const paqSinEst = srv.mundo.generarPaquetePara(id1, t0 + 1000).paquete;
            assert.equal(paqSinEst.pm[0].length, 7);
            c2.nivel = 5;
            assert.equal(srv.mundo.elegirEstilo(id2, 'guardian', t0 + 1100).ok, true);
            const paqConEst = srv.mundo.generarPaquetePara(id1, t0 + 1200).paquete;
            assert.equal(paqConEst.pm[0].length, 8);
            assert.equal(paqConEst.pm[0][7], 2, 'envía estiloIdx=2 para Guardián');

            // 4) Si una Meta en Equipo termina mientras estás pausado, al despausar envía mt: 0 para limpiar el HUD
            srv.mundo.generarMetaEquipo(t0 + 1300, 'cristales');
            assert.ok(Array.isArray(srv.mundo.generarPaquetePara(id1, t0 + 1350).paquete.mt));
            srv.mundo.establecerPausa(id1, true, t0 + 1400);
            srv.mundo.metaEquipo = null;
            srv.mundo.establecerPausa(id1, false, t0 + 1500);
            assert.equal(srv.mundo.generarPaquetePara(id1, t0 + 1550).paquete.mt, 0, 'limpia meta obsoleta al volver de pausa');
        } finally {
            srv.apagar(0);
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('en arte.js dibuja estilo remoto, señal de aliado herido, flecha de aliados dentro de 324 px y pings de emote en minimapa', () => {
        const codigoArte = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'arte.js'), 'utf8');
        assert.equal(/shadowBlur\s*=/.test(codigoArte), false);
        assert.equal(/\b(?:bezierCurveTo|arcTo|roundRect)\s*\(/.test(codigoArte), false);

        const sb = { window: {}, Math, Number, Map, WeakMap };
        vm.runInNewContext(codigoArte, sb);
        const Arte = sb.window.ValleArte;

        const pila = [];
        let tx = 0;
        let ty = 0;
        const etiquetas = [];
        const arcs = [];
        const noop = () => {};
        const ctx = {
            save() { pila.push([tx, ty]); },
            restore() { const p = pila.pop() || [0, 0]; tx = p[0]; ty = p[1]; },
            translate(dx, dy) { tx += dx; ty += dy; },
            rotate: noop, scale: noop, beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
            quadraticCurveTo: noop, fill: noop, stroke: noop, clip: noop, fillRect: noop, strokeRect: noop,
            setLineDash: noop, clearRect: noop,
            measureText: (s) => ({ width: String(s).length * 6.5 }),
            fillText(texto, x) {
                const w = this.measureText(texto).width + 10;
                etiquetas.push({ texto: String(texto), izq: tx + x - w / 2, der: tx + x + w / 2 });
            },
            arc(x, y, r) {
                if (!Number.isFinite(r) || r < 0) throw new RangeError(`arc inválido: ${r}`);
                arcs.push({ x, y, r });
            },
            ellipse(_x, _y, rx, ry) {
                if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx < 0 || ry < 0) throw new RangeError('ellipse inválida');
            },
        };

        assert.doesNotThrow(() => {
            for (const est of ['cazador', 'guardian', 'explorador']) {
                Arte.dibujarChispin(ctx, 0, 0, {
                    id: 2, apodo: 'Aliado', nivel: 6, colorIdx: 1, sombreroIdx: 2, auraIdx: 1, mascotaIdx: 1,
                    hp: 40, mhp: 100, flags: 0, esYo: false, enEquipo: true, estilo: est, necesitaCura: true,
                    emoteTexto: '¡Cuidado!', emoteTono: 'alerta',
                }, 1.5);
            }
        });

        etiquetas.length = 0;
        Arte.dibujarIndicadorAliados(ctx, 324, 400, 0, 0, -900, 0, 'EQUIPO ×2', '#2dd4c5', 0.78, 72, 1.0);
        Arte.dibujarIndicadorAliados(ctx, 324, 400, 0, 0, 900, 0, 'CURAR', '#34d399', 0.78, 72, 1.0);
        assert.equal(etiquetas.length, 2);
        for (const etq of etiquetas) {
            assert.ok(etq.izq >= 0 && etq.der <= 324, `indicador "${etq.texto}" cabe en pantalla móvil de 324 px`);
        }

        arcs.length = 0;
        Arte.dibujarMinimapa(ctx, 390, 420, 1150, { x: 0, y: 0 }, new Map(), new Map(), null, false, 72, 1.0, null, 0, null, [[200, -150, false], [-300, 200, true]]);
        assert.ok(arcs.length >= 6, 'minimapa dibuja los anillos de señal de emotes activos');
    });

    it('en juego.php, juego.css y cliente.js integra sala en vivo, Meta en Equipo, saludo rápido 1-toque, pulso de curación y reglas fijas', () => {
        const vistaJuego = leerArchivo('vistas', 'secciones', 'juego.php');
        const cssBase = leerCss('base.css');
        const cssJuego = leerCss('juego.css');
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');

        // Reglas fijas HTML y salud CSS
        assert.equal(vistaJuego.includes('<td'), false, 'juego.php sigue con 0 celdas <td>');
        assert.equal((vistaJuego.match(/role="progressbar"/g) || []).length, 3, 'mantiene exactamente 3 barras role="progressbar"');
        assert.match(vistaJuego, /id="juegoOnlineChip"/);
        assert.match(vistaJuego, /id="juegoSalaPanel"/);
        assert.match(vistaJuego, /id="hudMetaChip"/);
        assert.match(vistaJuego, /id="btnSaludoRapido"/);
        assert.match(vistaJuego, /id="metaEquipoCaja"/);

        for (const sel of ['.hud-meta', '.btn-saludo-rapido', '.juego-sala-panel']) {
            assert.doesNotMatch(extraerBloque(cssJuego, sel), /backdrop-filter/, `${sel} evita backdrop-filter costoso`);
        }
        assert.match(extraerBloque(cssJuego, '.chip-online-btn'), /min-height:\s*44px/);
        assert.match(extraerBloque(cssJuego, '.btn-saludo-rapido'), /min-height:\s*44px/);
        assert.match(cssJuego, /\.btn-hab-nova\.aliado-herido\s*\{/);

        // Contraste AA verificado en oscuro y claro para controles multijugador
        assert.ok(contrasteHex('#fef08a', '#0b0e17') >= 4.5, 'chip de Meta en Equipo cumple AA');
        assert.ok(contrasteHex('#ccfbf1', '#0b0e17') >= 4.5, 'botón de saludo rápido cumple AA');
        const bClaro = extraerBloque(cssBase, 'html[data-theme="light"]');
        const turqCla = (bClaro.match(/--turquesa:\s*(#[0-9a-f]{6})/i) || [])[1];
        const supCla = (bClaro.match(/--superficie:\s*(#[0-9a-f]{6})/i) || [])[1];
        assert.ok(contrasteHex(turqCla, supCla) >= 4.5, 'insignia de equipo en sala cumple AA en tema claro');

        // Simulación completa de cliente.js
        const textosCanvas = [];
        const guiasAliados = [];
        let pingsMinimapa = null;
        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const ctx = {
            setTransform() {}, save() {}, restore() {}, clearRect() {},
            translate() {}, scale() {}, rotate() {}, beginPath() {}, closePath() {},
            moveTo() {}, lineTo() {}, fill() {}, stroke() {}, setLineDash() {}, strokeRect() {},
            fillText(txt) { textosCanvas.push(String(txt)); },
            strokeText() {},
        };

        const juegoOnlineChip = mkEl('button');
        const juegoSalaPanel = mkEl('div', { hidden: true });
        const listaSalaJuego = mkEl('ul');
        const juegoSalaTitulo = mkEl('strong');
        const hudMetaChip = mkEl('button', { hidden: true });
        const hudEquipoChip = mkEl('button', { hidden: true });
        const btnSaludoRapido = mkEl('button', { hidden: true });
        const btnHabNova = mkEl('button');
        const metaEquipoCaja = mkEl('div', { hidden: true });
        const celebracionTitulo = mkEl('strong');
        const celebracionSub = mkEl('span');
        const juegoAvisos = mkEl('div');
        const tabMejoras = mkEl('button', { dataset: { tab: 'mejoras' } });
        const tabMisiones = mkEl('button', { dataset: { tab: 'misiones' } });

        const mapaDom = {
            juegoCanvas: {
                width: 900, height: 560, getContext: () => ctx,
                getBoundingClientRect: () => ({ ...rectEsc }),
                setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {},
            },
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoOnline: mkEl('strong'),
            juegoOnlineChip,
            juegoSalaPanel,
            juegoSalaTitulo,
            listaSalaJuego,
            btnRefrescarSala: mkEl('button'),
            hudMetaChip,
            hudEquipoChip,
            btnSaludoRapido,
            btnHabNova,
            metaEquipoCaja,
            celebracionTitulo,
            celebracionSub,
            juegoCelebracion: mkEl('div', { hidden: true }),
            juegoAvisos,
            juegoEntrada: mkEl('div', { hidden: false }),
            juegoTutorial: mkEl('div', { hidden: true }),
            formEntrarJuego: mkEl('form'),
            inputApodoInicial: mkEl('input', { value: 'Mateo' }),
            hudObjetivoCaja: mkEl('div', { hidden: true }),
            hudObjetivoTexto: mkEl('button'),
            hudEmotesCaja: mkEl('div', { hidden: true }),
            btnEmotesAbrir: mkEl('button'),
            emotesBandeja: mkEl('div', { hidden: true }),
            hudHabilidades: mkEl('div', { hidden: true }),
            btnHabImpulso: mkEl('button'),
            hudTeclas: mkEl('div', { hidden: true }),
            hudPistaInicio: mkEl('div', { hidden: true }),
            errorEntrada: mkEl('p', { hidden: true }),
            listaMejoras: mkEl('div'),
            listaAspectos: mkEl('div'),
            listaMisiones: mkEl('div'),
            listaLogros: mkEl('div'),
            listaRankingJuego: mkEl('ol'),
            cofreDiarioCaja: mkEl('div'),
            rachaCalendario: mkEl('div'),
            resumenRacha: mkEl('div'),
        };

        const sockets = [];
        const rafCola = [];
        const docL = {};
        let ioCb = null;
        const FakeWs = crearFakeWsClass(sockets, 1);

        const doc = {
            hidden: false, fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll: (sel) => (sel === '.juego-tab' ? [tabMejoras, tabMisiones] : []),
            createElement: (tag) => mkEl(tag),
            createElementNS: (_ns, tag) => mkEl(tag),
            createTextNode: (t) => ({ textContent: String(t) }),
            addEventListener(t, fn) { (docL[t] ||= []).push(fn); },
        };
        const sb = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => 5000 },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5', hex2: '#0f766e' }],
                SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0, arcSeguro() {},
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarChispin() {}, dibujarJoystick() {},
                dibujarIndicadorAliados(_c, _w, _h, _cx, _cy, ax, ay, etq) { guiasAliados.push({ ax, ay, etq }); },
                dibujarMinimapa(_c, _w, _h, _r, _yo, _rem, _mon, _j, _lv, _hud, _t, _dz, _m, _lej, pings) { pingsMinimapa = pings; },
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {}, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        mapaDom.formEntrarJuego.emit('submit', { preventDefault() {} });
        const ws = sockets[0];
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false,
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                    zonas: [
                        { id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' },
                        { id: 'bosque', idx: 1, nombre: 'Bosque Brisa', efecto: '+10%', color: '#2dd4c5' },
                    ],
                    bonoEquipo: [
                        { aliados: 0, xpMult: 1, danioMult: 1, etiqueta: '' },
                        { aliados: 1, xpMult: 1.1, danioMult: 1.05, etiqueta: 'Equipo +10% XP' },
                    ],
                    metasEquipo: [{ id: 'cristales', idx: 0, titulo: 'Cosecha en equipo', desc: 'Recojan cristales entre todos' }],
                    aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                    emotes: [{ id: 'hola', texto: '¡Hola!' }, { id: 'gracias', texto: '¡Gracias!' }],
                    logros: [], rachaRecompensas: [{ dia: 1, chispas: 15, xp: 0, etiqueta: '+15 ✨' }],
                },
                perfil: {
                    id: 1, apodo: 'Mateo', nivel: 5, xp: 20, xpSiguiente: 437, chispas: 80, estilo: null,
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 5, monstruos: 2, zonasVistas: ['plaza'] },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        ioCb([{ isIntersecting: true }]);

        // 1) Panel En la arena ahora pide { t: 'sala' } y renderiza los compañeros
        ws.sent.length = 0;
        juegoOnlineChip.click();
        assert.equal(juegoSalaPanel.hidden, false);
        assert.equal(ws.sent.some((m) => m.t === 'sala'), true);
        ws.emit('message', {
            data: JSON.stringify({
                t: 'sala',
                sala: {
                    total: 2,
                    jugadores: [
                        { id: 1, apodo: 'Mateo', nivel: 5, color: 'turquesa', zonaIdx: 0, estilo: null, cerca: false, pausado: false },
                        { id: 2, apodo: 'Luna', nivel: 6, color: 'turquesa', zonaIdx: 1, estilo: 'guardian', cerca: true, pausado: false },
                    ],
                },
            }),
        });
        assert.equal(juegoSalaTitulo.textContent, '2 jugadores en la arena');
        assert.equal(listaSalaJuego.children.length, 2);

        // 2) Curación con nombre ofrece botón 1-toque «¡Gracias Luna!», y luego un emote cercano ofrece respuesta con R
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 76, 100, 0, 0, 0, 0, 1, 0],
                pm: [[2, 'Luna', 6, 0, 0, 0, 0, 2]],
                ps: [[2, 75, 0, 40, 100, 0]],
                mt: [0, 6, 18, 2, 3],
                ev: [
                    { tipo: 'hl', x: 0, y: -24, v: 24, pid: 1, de: 2 },
                    { tipo: 'mk', x: 50, y: 0, pid: 1, xp: 20, ch: 4, as: 1 },
                ],
            }),
        });
        assert.equal(hudMetaChip.hidden, false);
        assert.equal(hudMetaChip.textContent, 'Meta 6/18 · ×2');
        assert.equal(hudMetaChip.style.props['--meta-pct'], '33%');
        assert.equal(btnSaludoRapido.hidden, false, 'curación ajena ofrece agradecer en 1 toque');
        assert.equal(btnSaludoRapido.textContent, '¡Gracias Luna!');
        ws.sent.length = 0;
        btnSaludoRapido.click();
        assert.equal(ws.sent.some((m) => m.t === 'emote' && m.id === 'gracias'), true);
        assert.equal(btnSaludoRapido.hidden, true);

        // Emote cercano también ofrece respuesta rápida y funciona con la tecla R
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 76, 100, 0, 0, 0, 0, 1, 0],
                ps: [[2, 75, 0, 40, 100, 0]],
                ev: [{ tipo: 'e', x: 75, y: 0, pid: 2, id: 'hola' }],
            }),
        });
        assert.equal(btnSaludoRapido.hidden, false);
        assert.equal(btnSaludoRapido.textContent, '¡Hola Luna!');
        ws.sent.length = 0;
        for (const fn of docL.keydown || []) fn({ key: 'r', preventDefault() {} });
        assert.equal(ws.sent.some((m) => m.t === 'emote' && m.id === 'hola'), true);
        assert.equal(btnSaludoRapido.hidden, true);

        // Clic en chip de equipo y chip de meta muestran detalles claros sin desbordar
        hudEquipoChip.click();
        assert.equal(juegoAvisos.children.some((n) => n.textContent.includes('Luna') && n.textContent.includes('+10% XP')), true);
        hudMetaChip.click();
        assert.equal(juegoAvisos.children.some((n) => n.textContent.includes('Cosecha en equipo')), true);

        // Pestaña Misiones muestra la tarjeta completa de Meta en Equipo con el aporte personal
        tabMisiones.click();
        assert.equal(metaEquipoCaja.hidden, false);
        assert.equal(metaEquipoCaja.children[2].textContent.includes('Tu aporte: 3'), true);

        // Cuadro de renderizado: muestra +24 ♥ (Luna), ¡Asistencia!, pulso .aliado-herido en Onda y ping de emote en minimapa
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.equal(btnHabNova.classList.contains('aliado-herido'), true, 'ilumina Onda cuando un aliado cercano está herido');
        assert.equal(textosCanvas.some((t) => t.includes('+24 ♥ (Luna)')), true);
        assert.equal(textosCanvas.some((t) => t.includes('¡Asistencia!')), true);
        assert.ok(Array.isArray(pingsMinimapa) && pingsMinimapa.length === 1);

        // 3) Si los aliados están fuera de pantalla (mp), dibuja el indicador direccional y apaga el pulso de curación
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 3,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0],
                mp: [[60, -40], [65, -35]],
                mt: 0,
                ev: [{ tipo: 'mwin', x: 0, y: 0, pid: 1, id: 0, xp: 50, ch: 23, eq: 2 }],
            }),
        });
        assert.equal(hudMetaChip.hidden, true, 'mt: 0 oculta el chip de Meta al completarse');
        assert.equal(celebracionTitulo.textContent, '¡META EN EQUIPO!');
        assert.match(celebracionSub.textContent, /En equipo \(×2\)/);
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.equal(btnHabNova.classList.contains('aliado-herido'), false);
        assert.ok(guiasAliados.length >= 1 && guiasAliados[0].etq === 'EQUIPO ×2', 'guía hacia el grupo fuera de pantalla');
    });

    it('en cuadro() de cliente.js completa flecha de aliados, minimapa con pings/lejanos y joystick táctil sin errores de alcance', () => {
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');

        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const ctx = {
            setTransform() {}, save() {}, restore() {}, clearRect() {},
            translate() {}, scale() {}, rotate() {}, beginPath() {}, closePath() {},
            moveTo() {}, lineTo() {}, fill() {}, stroke() {}, setLineDash() {},
            strokeRect() {}, fillText() {}, strokeText() {},
        };

        const canvasEl = mkEl('canvas', {
            width: 900, height: 560, getContext: () => ctx,
            getBoundingClientRect: () => ({ ...rectEsc }),
            setPointerCapture() {}, releasePointerCapture() {},
        });
        const mapaDom = {
            juegoCanvas: canvasEl,
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoEntrada: mkEl('div', { hidden: false }),
            juegoTutorial: mkEl('div', { hidden: true }),
            formEntrarJuego: mkEl('form'),
            inputApodoInicial: mkEl('input', { value: 'Andino' }),
            hudObjetivoCaja: mkEl('div', { hidden: true }),
            hudObjetivoTexto: mkEl('button'),
            hudEmotesCaja: mkEl('div', { hidden: true }),
            btnEmotesAbrir: mkEl('button'),
            emotesBandeja: mkEl('div', { hidden: true }),
            hudHabilidades: mkEl('div', { hidden: true }),
            btnHabImpulso: mkEl('button'),
            btnHabNova: mkEl('button'),
            hudTeclas: mkEl('div', { hidden: true }),
            hudPistaInicio: mkEl('div', { hidden: true }),
            errorEntrada: mkEl('p', { hidden: true }),
            juegoOnline: mkEl('strong'),
            juegoAvisos: mkEl('div'),
            juegoCelebracion: mkEl('div', { hidden: true }),
            listaMejoras: mkEl('div'),
            listaAspectos: mkEl('div'),
            listaMisiones: mkEl('div'),
            listaLogros: mkEl('div'),
            listaRankingJuego: mkEl('ol'),
        };

        const sockets = [];
        const rafCola = [];
        let ioCb = null;
        const FakeWs = crearFakeWsClass(sockets, 1);

        const guias = [];
        let minimapaCalls = 0;
        let ultLejanos = null;
        let ultPings = null;
        let joystickCalls = 0;
        let jefeIndicadorCalls = 0;

        const doc = {
            hidden: false, fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll: () => [],
            createElement: (tag) => mkEl(tag),
            createElementNS: (_ns, tag) => mkEl(tag),
            createTextNode: (t) => ({ textContent: String(t) }),
            addEventListener() {},
        };
        const sb = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => 5000 },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5', hex2: '#0f766e' }],
                SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0, arcSeguro() {},
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarChispin() {},
                dibujarMonstruo() {}, dibujarCristal() {}, dibujarJefe() {},
                dibujarIndicadorJefe() { jefeIndicadorCalls++; },
                dibujarIndicadorAliados(_c, _w, _h, _cx, _cy, ax, ay, etq, col) {
                    guias.push({ ax, ay, etq, col });
                },
                dibujarMinimapa(_c, _w, _h, _r, _yo, _rem, _mon, _j, _lv, _hud, _t, _dz, _m, lej, pings) {
                    minimapaCalls++;
                    ultLejanos = Array.isArray(lej) ? Array.from(lej, (p) => (Array.isArray(p) ? Array.from(p) : p)) : lej;
                    ultPings = Array.isArray(pings) ? Array.from(pings, (p) => (Array.isArray(p) ? Array.from(p) : p)) : pings;
                },
                dibujarJoystick() { joystickCalls++; },
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {}, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        mapaDom.formEntrarJuego.emit('submit', { preventDefault() {} });
        const ws = sockets[0];
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false,
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                    zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                    aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                    emotes: [{ id: 'cuidado', texto: '¡Cuidado!' }],
                    logros: [], rachaRecompensas: [],
                },
                perfil: {
                    id: 1, apodo: 'Andino', nivel: 5, xp: 10, xpSiguiente: 437, chispas: 80, estilo: null,
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 5, monstruos: 2 },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        ioCb([{ isIntersecting: true }]);
        canvasEl.emit('pointerdown', { pointerType: 'touch', pointerId: 1, clientX: 80, clientY: 320, preventDefault() {} });

        // 1) En un mismo cuadro dibuja flecha urgente de CURAR, minimapa (lejanos + ping de alerta) y joystick
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 3,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0],
                ps: [[2, 400, 0, 35, 100, 0]],
                mp: [[-60, 50]],
                ev: [{ tipo: 'e', x: 400, y: 0, pid: 2, id: 'cuidado' }],
            }),
        });
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.equal(guias.length, 1, 'dibuja la flecha hacia el aliado herido fuera de pantalla');
        assert.equal(guias[0].etq, 'CURAR');
        assert.equal(guias[0].col, '#34d399');
        assert.equal(minimapaCalls, 1, 'dibuja el minimapa tras la capa del mundo');
        assert.deepEqual(ultLejanos, [[-600, 500]]);
        assert.deepEqual(ultPings, [[400, 0, true]]);
        assert.equal(joystickCalls, 1, 'llega hasta el dibujo del joystick al final de cuadro()');

        // 2) En KO no marca CURAR como urgente cuando ya hay un aliado visible, pero sigue dibujando minimapa y joystick
        guias.length = 0;
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 3,
                me: [0, 0, 0, 100, 0, 0, 1, 0, 0, 0],
                ps: [[3, 50, 0, 100, 100, 0], [4, 400, 0, 30, 100, 0]],
            }),
        });
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.equal(guias.length, 0, 'en KO no fuerza flecha urgente de CURAR si ya hay aliado visible');
        assert.equal(minimapaCalls, 2);
        assert.deepEqual(ultLejanos, []);
        assert.equal(ultPings, null);
        assert.equal(joystickCalls, 2);

        // 3) Si el jefe está en la misma dirección que el aliado lejano, evita solapar flechas sin interrumpir minimapa ni joystick
        guias.length = 0;
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0],
                mp: [[60, 0]],
                j: [9, 0, 800, 0, 500, 1000, 0],
            }),
        });
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.equal(jefeIndicadorCalls, 1);
        assert.equal(guias.length, 0, 'suprime la flecha de aliado si coincide con la dirección del jefe');
        assert.equal(minimapaCalls, 3);
        assert.deepEqual(ultLejanos, [[600, 0]]);
        assert.equal(joystickCalls, 3);
    });
});

describe('Tema oscuro, tableta, escritorio y móvil apaisado (diseño dedicado por tamaño)', () => {
    it('refuerza profundidad, estados deshabilitados y contraste AA en tema oscuro y claro', () => {
        const cssBase = leerCss('base.css');
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        // Botones deshabilitados diferenciados en oscuro y claro con contraste AA matemático
        const btnDis = extraerBloque(cssBase, '.btn:disabled,\nhtml[data-theme="light"] .btn-primario:disabled');
        assert.match(btnDis, /background:\s*var\(--superficie-2\)/);
        assert.match(btnDis, /color:\s*var\(--texto-suave\)/);
        assert.match(btnDis, /cursor:\s*not-allowed/);

        const bOsc = extraerBloque(cssBase, ':root');
        const bCla = extraerBloque(cssBase, 'html[data-theme="light"]');
        const token = (bloque, nombre) => (bloque.match(new RegExp(`${nombre}:\\s*(#[0-9a-f]{6})`, 'i')) || [])[1];
        const supOsc = token(bOsc, '--superficie');
        const sup2Osc = token(bOsc, '--superficie-2');
        const elevOsc = token(bOsc, '--fondo-elevado');
        const txtSuaveOsc = token(bOsc, '--texto-suave');
        const turqOsc = token(bOsc, '--turquesa');
        const supCla = token(bCla, '--superficie');
        const sup2Cla = token(bCla, '--superficie-2');
        const elevCla = token(bCla, '--fondo-elevado');
        const txtSuaveCla = token(bCla, '--texto-suave');
        const turqCla = token(bCla, '--turquesa');

        assert.ok(contrasteHex(txtSuaveOsc, sup2Osc) >= 4.5, 'botón deshabilitado oscuro cumple AA');
        assert.ok(contrasteHex(txtSuaveCla, sup2Cla) >= 4.5, 'botón deshabilitado claro cumple AA');
        assert.ok(contrasteHex(txtSuaveOsc, elevOsc) >= 4.5, 'aspecto bloqueado oscuro cumple AA');
        assert.ok(contrasteHex(txtSuaveCla, elevCla) >= 4.5, 'aspecto bloqueado claro cumple AA');
        assert.ok(contrasteHex(turqOsc, supOsc) >= 4.5, 'insignia de equipo en sala cumple AA en oscuro');
        assert.ok(contrasteHex(turqCla, supCla) >= 4.5, 'insignia de equipo en sala cumple AA en claro');

        // Separación de capas y elevación en tema oscuro
        assert.match(extraerBloque(cssLayout, '.barra-superior.con-scroll'), /border-bottom-color:/);
        assert.match(extraerBloque(cssLayout, '.hero-portada'), /#0d1832/);
        assert.match(extraerBloque(cssLayout, '.tarjeta-red.red-juego:hover'), /linear-gradient/);
        assert.match(extraerBloque(cssLayout, '.puesto-vacio'), /rgba\(196,\s*214,\s*248,\s*0\.26\)/);

        // Juego: insignia de sala sin doble transparencia, bloqueados hundidos sin opacity y hover limpio
        assert.match(extraerBloque(cssJuego, '.sala-badge-cerca'), /background:\s*var\(--superficie\)/);
        const blqBloq = extraerBloque(cssJuego, '.aspecto-card.bloqueado');
        assert.match(blqBloq, /background:\s*var\(--fondo-elevado\)/);
        assert.match(blqBloq, /border-style:\s*dashed/);
        assert.doesNotMatch(blqBloq, /opacity:/);
        assert.match(extraerBloque(cssJuego, '.aspecto-card.directo-exclusivo.equipado'), /border-color:\s*var\(--turquesa\)/);
        assert.match(extraerBloque(cssJuego, '.estilo-card:hover:not(:disabled):not(.activo)'), /background:\s*var\(--superficie-3\)/);
        assert.match(extraerBloque(cssJuego, '.mejora-card:hover'), /background:\s*var\(--superficie-3\)/);
        assert.match(extraerBloque(cssJuego, '.subtab-btn:hover:not([aria-pressed="true"])'), /background:\s*var\(--superficie-3\)/);
    });

    it('ajusta proporciones y elimina huecos huérfanos en tableta (640-899 px) y escritorio (>= 900 px)', () => {
        const cssLayout = leerArchivo('css', 'layout.css');
        const cssJuego = leerArchivo('css', 'juego.css');

        // Tableta: primera columna de agenda sin recorte en Miércoles + HOY, dock elevado, bio alineada y QR proporcionado
        const media640 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*640px\)\s*\{/);
        assert.match(media640, /\.tabla-agenda\s+th:first-child,\s*\.tabla-agenda\s+td:first-child\s*\{[^}]*width:\s*172px/s);

        const tabLayout = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*640px\)\s*and\s*\(max-width:\s*899px\)\s*\{/);
        assert.match(tabLayout, /\.barra-inferior\s*\{[^}]*background:\s*var\(--superficie\)[^}]*border:\s*1\.5px solid var\(--borde-fuerte\)/s);
        assert.match(tabLayout, /\.hero-bio\s*\{[^}]*max-width:\s*none/s);
        assert.match(tabLayout, /\.apoyar-qr-miniatura\s+img\s*\{[^}]*width:\s*108px/s);

        const tabEstrecha = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*640px\)\s*and\s*\(max-width:\s*759px\)\s*\{/);
        assert.match(tabEstrecha, /\.canal-tarjeta\s*\{[^}]*padding:\s*11px 12px/s);

        const tabJuego = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*640px\)\s*and\s*\(max-width:\s*899px\)\s*\{/);
        assert.match(tabJuego, /\.aspecto-card:last-child:nth-child\(3n \+ 1\)\s*\{[^}]*grid-column:\s*1 \/ -1/s);
        assert.match(extraerBloque(cssJuego, '.sala-jugador-item:has(+ .sala-nota-solitario)'), /grid-column:\s*1 \/ -1/);

        // Escritorio: portada nivelada, horario equilibrado, tarjeta QR vertical en 900-1099 px, pie sin huérfano y sin choques en HUD
        const esc900 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*900px\)\s*\{/);
        assert.match(esc900, /\.hero-rejilla\s*\{[^}]*align-items:\s*stretch/s);
        assert.match(esc900, /\.cabina-tarjeta\s*\{[^}]*flex:\s*1/s);
        assert.match(esc900, /\.horario-rejilla\s*\{[^}]*grid-template-columns:\s*316px/s);
        assert.match(esc900, /\.fila-cierre\s+\.apoyar-qr-panel\s*\{[^}]*flex-direction:\s*column/s);
        assert.match(esc900, /\.pie-superior\s*\{[^}]*display:\s*grid/s);
        assert.match(esc900, /\.pie-enlaces\s*\{[^}]*grid-column:\s*1 \/ -1/s);

        const esc1060 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*1060px\)\s*\{/);
        assert.match(esc1060, /\.horario-rejilla\s*\{[^}]*grid-template-columns:\s*350px/s);

        const esc1100 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*1100px\)\s*\{/);
        assert.match(esc1100, /\.fila-cierre\s+\.apoyar-qr-panel\s*\{[^}]*flex-direction:\s*row/s);

        assert.match(extraerBloque(cssJuego, '.escenario-juego:has(#btnSaludoRapido:not([hidden])) .hud-teclas-ayuda'), /opacity:\s*0/);
        const juego900a1079 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*900px\)\s*and\s*\(max-width:\s*1079px\)\s*\{/);
        assert.match(juego900a1079, /\.cuenta-form\s*\{[^}]*flex-wrap:\s*wrap/s);
        const juego1080 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*1080px\)\s*\{/);
        assert.match(juego1080, /\.logro-card:last-child:nth-child\(3n \+ 1\)\s*\{[^}]*grid-column:\s*1 \/ -1/s);
    });

    it('perfecciona móvil apaisado en toda la página, los paneles del juego y el minimapa a pantalla completa', () => {
        const cssLayout = leerArchivo('css', 'layout.css');
        const cssJuego = leerArchivo('css', 'juego.css');
        const codigoArte = leerArchivo('js', 'juego', 'arte.js');

        // Layout apaisado: barra inferior limpia, chips alineados, secciones compactas, cierre en pareja y teléfonos largos
        const apLayout = extraerBloqueMedia(cssLayout, /@media\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(apLayout, /\.barra-inferior\s*\{[^}]*background:\s*var\(--superficie-transl\)/s);
        assert.match(apLayout, /\.hero-etiquetas\s*\{[^}]*justify-content:\s*flex-start/s);
        assert.match(apLayout, /\.comunidad-vitrina\s*\{[^}]*padding:\s*14px/s);
        assert.match(apLayout, /\.apoyar-qr-miniatura\s+img\s*\{[^}]*width:\s*76px/s);

        const ap600 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*600px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(ap600, /\.tabla-agenda\s+th:first-child,\s*\.tabla-agenda\s+td:first-child\s*\{[^}]*width:\s*124px/s);
        assert.match(ap600, /\.cabina-tarjeta\s*\{[^}]*flex:\s*0 0 auto/s);

        const ap720 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*720px\)\s*and\s*\(max-width:\s*899px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(ap720, /\.fila-cierre\s*\{[^}]*grid-template-columns:/s);

        const ap900 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*900px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(ap900, /\.fila-cierre\s+\.apoyar-qr-panel\s*\{[^}]*flex-direction:\s*row/s);
        assert.match(ap900, /\.fila-cierre\s+\.apoyar-qr-miniatura\s+img\s*\{[^}]*width:\s*76px/s);

        // Juego apaisado: cabecera compacta, tutorial sin scroll y pestañas en columnas para 560-639 px
        const apJuego = extraerBloqueMedia(cssJuego, /@media\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(apJuego, /\.juego-herramientas\s+\.btn-icono\s*\{[^}]*width:\s*36px/s);
        assert.match(apJuego, /\.chip-online-btn\s*\{[^}]*min-height:\s*36px/s);
        assert.match(apJuego, /\.tutorial-card\s+\.btn\s*\{[^}]*min-height:\s*38px/s);

        const ap560a639 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*560px\)\s*and\s*\(max-width:\s*639px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(ap560a639, /\.mejoras-lista[\s\S]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
        assert.match(ap560a639, /\.aspectos-rejilla\s*\{[^}]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s);

        // Minimapa en Canvas 2D: en móvil apaisado pantalla completa (844x390) usa r=30 sin pisar .hud-objetivo-fila (76 px)
        const sb = { window: {}, Math, Number };
        vm.runInNewContext(codigoArte, sb);
        const Arte = sb.window.ValleArte;
        const medir = (ancho, alto, hudAbajo = 50) => {
            const arcs = [];
            const noop = () => {};
            const ctx = {
                save: noop, restore: noop, beginPath: noop, fill: noop, stroke: noop,
                clip: noop, fillRect: noop,
                arc(x, y, r) { arcs.push({ x, y, r }); },
            };
            Arte.dibujarMinimapa(ctx, ancho, alto, 1150, { x: 0, y: 0 }, new Map(), new Map(), null, false, hudAbajo, 1.0);
            return arcs[0] || null;
        };

        const mMovil = medir(390, 420, 68);
        const mApBajo = medir(780, 295, 50);
        const mApFs = medir(844, 390, 50);
        const mTab = medir(590, 480, 58);
        const mEsc = medir(1060, 560, 58);

        assert.equal(mMovil && mMovil.r, 25);
        assert.equal(mApBajo && mApBajo.r, 25);
        assert.equal(mApFs && mApFs.r, 30, 'minimapa en apaisado pantalla completa (844x390) usa radio intermedio r=30');
        assert.ok(844 - (mApFs.x - mApFs.r) <= 76, 'minimapa en 844x390 deja libre la zona reservada a .hud-objetivo-fila (76 px)');
        assert.equal(mTab && mTab.r, 32);
        assert.equal(mEsc && mEsc.r, 39);
    });
});

describe('Revisión final de errores para visitantes nuevos en celular', () => {
    it('muestra estados vacíos claros antes de entrar, respalda avisos con toast, recupera desde Cuenta y actualiza zonas', () => {
        const vistaJuego = leerArchivo('vistas', 'secciones', 'juego.php');
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');

        const posSec = vistaJuego.indexOf('<section id="juego"');
        const posAncla = vistaJuego.indexOf('id="games"');
        assert.ok(posSec >= 0 && posAncla > posSec, '#games va dentro de <section id="juego"> sin crear doble hueco');
        assert.equal(vistaJuego.includes('<td'), false, 'juego.php no agrega celdas <td>');
        for (const id of ['resumenAspectos', 'resumenRacha', 'rachaCalendario', 'cofreDiarioCaja', 'resumenLogros', 'miPuestoNota']) {
            assert.match(vistaJuego, new RegExp(`id="${id}"[^>]*\\bhidden\\b`), `#${id} inicia oculto antes de entrar`);
        }
        assert.equal((vistaJuego.match(/class="vacio-juego"/g) || []).length, 5, 'todas las pestañas de progreso muestran mensaje inicial claro');

        let nowMs = 5000;
        const rectEscenario = { left: 0, top: -600, width: 390, height: 420, bottom: -180, right: 390 };
        const noop = () => {};
        const ctxStub = {
            setTransform: noop, save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
            beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, fill: noop, stroke: noop,
            fillRect: noop, strokeRect: noop, setLineDash: noop, clearRect: noop, fillText: noop,
            strokeText: noop, arc: noop, clip: noop,
        };
        const canvas = mkEl({ width: 390, height: 420, getContext: () => ctxStub, getBoundingClientRect: () => rectEscenario });
        const escenario = mkEl({ getBoundingClientRect: () => rectEscenario });
        const previewEntrada = mkEl();
        const previewAspecto = mkEl();
        const elEntrada = mkEl({ hidden: false });
        const formEntrar = mkEl();
        const inputApodoIni = mkEl({ value: 'AndinoBO' });
        const btnEntrarJuego = mkEl({ textContent: 'Jugar ahora' });
        const errorEntrada = mkEl({ hidden: true });
        const elAvisoConexion = mkEl({ hidden: true });
        const elAvisoTitulo = mkEl();
        const elAvisoDetalle = mkEl();
        const elAvisoFs = mkEl({ hidden: true });
        const elAvisoFsTexto = mkEl();
        const elOnlineChip = mkEl();
        const elSalaPanel = mkEl({ hidden: true });
        const elSalaTitulo = mkEl();
        const elSalaLista = mkEl();
        const btnRefrescarSala = mkEl({ hidden: false });
        const elPanelProgreso = mkEl();
        const btnRefrescarRanking = mkEl();
        const formCambiarApodo = mkEl();
        const inputNuevoApodo = mkEl();
        const btnGenerarCodigo = mkEl();
        const formRecuperarPanel = mkEl();
        const inputCodigoPanel = mkEl();
        const resumenAspectos = mkEl({ hidden: true });
        const resumenRacha = mkEl({ hidden: true });
        const rachaCalendario = mkEl({ hidden: true });
        const cofreDiarioCaja = mkEl({ hidden: true });
        const resumenLogros = mkEl({ hidden: true });
        const miPuestoNota = mkEl({ hidden: true });
        const guiaZonasJuego = mkEl({ hidden: true });
        const elZonaChip = mkEl({ hidden: true });
        const listaMisiones = mkEl();

        const tabMejoras = mkEl({ dataset: { tab: 'mejoras' } });
        const tabMisiones = mkEl({ dataset: { tab: 'misiones' } });
        const tabCuenta = mkEl({ dataset: { tab: 'cuenta' } });
        const panelMejoras = mkEl({ id: 'tab-mejoras', hidden: false });
        const panelMisiones = mkEl({ id: 'tab-misiones', hidden: true });
        const panelCuenta = mkEl({ id: 'tab-cuenta', hidden: true });

        const mapaDom = {
            juegoCanvas: canvas,
            escenarioJuego: escenario,
            previewEntrada,
            previewAspecto,
            juegoEntrada: elEntrada,
            formEntrarJuego: formEntrar,
            inputApodoInicial: inputApodoIni,
            btnEntrarJuego,
            errorEntrada,
            juegoAvisoConexion: elAvisoConexion,
            juegoAvisoTitulo: elAvisoTitulo,
            juegoAvisoDetalle: elAvisoDetalle,
            juegoAvisoFs: elAvisoFs,
            juegoAvisoFsTexto: elAvisoFsTexto,
            juegoOnlineChip: elOnlineChip,
            juegoSalaPanel: elSalaPanel,
            juegoSalaTitulo: elSalaTitulo,
            listaSalaJuego: elSalaLista,
            btnRefrescarSala,
            juegoPanelProgreso: elPanelProgreso,
            btnRefrescarRanking,
            formCambiarApodo,
            inputNuevoApodo,
            btnGenerarCodigo,
            formRecuperarPanel,
            inputCodigoPanel,
            resumenAspectos,
            resumenRacha,
            rachaCalendario,
            cofreDiarioCaja,
            resumenLogros,
            miPuestoNota,
            guiaZonasJuego,
            hudZonaChip: elZonaChip,
            listaMisiones,
            listaMejoras: mkEl(),
            listaAspectos: mkEl(),
            listaLogros: mkEl(),
            listaRankingJuego: mkEl(),
            juegoHud: mkEl({ hidden: true }),
            juegoAvisos: mkEl(),
            hudObjetivoCaja: mkEl({ hidden: true }),
            hudObjetivoTexto: mkEl(),
            hudEmotesCaja: mkEl({ hidden: true }),
            emotesBandeja: mkEl({ hidden: true }),
            hudHabilidades: mkEl({ hidden: true }),
            juegoTutorial: mkEl({ hidden: true }),
            juegoOnline: mkEl(),
        };

        const sockets = [];
        const FakeWs = crearFakeWsClass(sockets, 0);

        let ioCb = null;
        const timeouts = new Map();
        let nextTimer = 1;
        const previewsDibujados = [];
        const toasts = [];

        const doc = {
            hidden: false,
            fullscreenElement: null,
            activeElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll(sel) {
                if (sel === '.juego-tab') return [tabMejoras, tabMisiones, tabCuenta];
                if (sel === '.juego-tab-cuerpo') return [panelMejoras, panelMisiones, panelCuenta];
                return [];
            },
            createElement: () => mkEl(),
            createTextNode: (t) => ({ textContent: t }),
            addEventListener() {},
        };

        const sb = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            localStorage: {
                getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : ''),
                setItem() {},
            },
            performance: { now: () => nowMs },
            WebSocket: FakeWs,
            IntersectionObserver: class {
                constructor(cb) { ioCb = cb; }
                observe() {}
            },
            iudexMostrarToast: (msg) => toasts.push(msg),
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }],
                SOMBREROS: ['ninguno'],
                AURAS: ['ninguna'],
                MASCOTAS: ['ninguna'],
                indiceColor: () => 0,
                indiceDe: () => 0,
                dibujarPreviewChispin(c) { previewsDibujados.push(c); },
                dibujarFondoMundo() {},
                dibujarMinimapa() {},
                dibujarJoystick() {},
                dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: () => 1,
            cancelAnimationFrame() {},
            setTimeout: (fn, ms) => { const id = nextTimer++; timeouts.set(id, { fn, ms }); return id; },
            clearTimeout: (id) => { timeouts.delete(id); },
            setInterval: () => nextTimer++,
            clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean, Date,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);
        ioCb([{ isIntersecting: false }]);

        // 1) Vista previa de Aspectos dibujada al cargar y botón Actualizar de sala oculto antes de entrar
        assert.equal(previewsDibujados.includes(previewAspecto), true, 'dibuja el Chispín inicial en la vista previa de Aspectos');
        elOnlineChip.click();
        assert.equal(btnRefrescarSala.hidden, true, 'oculta Actualizar en sala antes de iniciar sesión');

        // 2) Acciones del panel antes de entrar informan por toast en vez de fallar en silencio
        btnRefrescarRanking.click();
        assert.match(toasts.at(-1), /Entra primero/i);
        btnGenerarCodigo.click();
        assert.match(toasts.at(-1), /Entra primero/i);
        inputNuevoApodo.value = 'NuevoNombre';
        formCambiarApodo.emit('submit', { preventDefault() {} });
        assert.match(toasts.at(-1), /Entra primero/i);

        // 3) Recuperación desde pestaña Cuenta funciona antes de entrar y conserva el código si falla
        inputCodigoPanel.value = '';
        formRecuperarPanel.emit('submit', { preventDefault() {} });
        assert.match(toasts.at(-1), /código de recuperación/i);

        inputCodigoPanel.value = 'ABCD-EFGH-JKLM';
        formRecuperarPanel.emit('submit', { preventDefault() {} });
        assert.equal(sockets.length, 1);
        const ws1 = sockets[0];
        ws1.readyState = FakeWs.OPEN;
        ws1.emit('open');
        assert.deepEqual(ws1.sent[0], { t: 'recuperar', codigo: 'ABCD-EFGH-JKLM' });

        ws1.emit('message', { data: JSON.stringify({ t: 'error', codigo: 'recuperar', texto: 'Código de recuperación no válido.' }) });
        assert.equal(errorEntrada.hidden, false);
        assert.equal(toasts.at(-1), 'Código de recuperación no válido.', 'muestra el error por toast si la arena está fuera de vista');
        assert.equal(inputCodigoPanel.value, 'ABCD-EFGH-JKLM', 'no borra el código ingresado si hubo error');

        // 4) Botón Jugar ahora muestra estado de carga y avisa dentro del modal si la conexión cae (sin taparlo con juegoAvisoFs)
        formEntrar.emit('submit', { preventDefault() {} });
        assert.equal(btnEntrarJuego.textContent, 'Entrando…');
        assert.equal(btnEntrarJuego.attrs['aria-busy'], 'true');
        ws1.readyState = FakeWs.CLOSED;
        ws1.emit('close', { code: 1006 });
        assert.equal(btnEntrarJuego.textContent, 'Jugar ahora');
        assert.equal(btnEntrarJuego.attrs['aria-busy'], 'false');
        assert.equal(errorEntrada.hidden, false, 'muestra error de conexión dentro del modal de entrada');
        assert.equal(elAvisoFs.hidden, true, 'no superpone el banner de arena sobre el modal de entrada fuera de pantalla completa');

        // 5) Reconecta, autentica, muestra cajas de Misiones y respalda avisos de Cuenta con toast
        for (const item of [...timeouts.values()]) item.fn();
        assert.equal(sockets.length, 2);
        const ws2 = sockets[1];
        ws2.readyState = FakeWs.OPEN;
        ws2.emit('open');

        const catalogoTest = {
            mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
            zonas: [
                { id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60% regeneración', color: '#ff8419' },
                { id: 'bosque', idx: 1, nombre: 'Bosque Brisa', efecto: '+12% velocidad', color: '#34d399' },
            ],
            bonoEquipo: [{ aliados: 0, etiqueta: '' }],
            aspectos: { color: [{ id: 'turquesa', nombre: 'Turquesa', hex: '#2dd4c5', req: { tipo: 'gratis' } }], sombrero: [], aura: [], mascota: [] },
            emotes: [{ id: 'hola', texto: '¡Hola!' }],
            logros: [],
            rachaRecompensas: [{ dia: 1, chispas: 15, xp: 0, etiqueta: '+15 ✨' }],
        };
        const perfilTest = {
            id: 1, apodo: 'AndinoBO', nivel: 2, xp: 10, xpSiguiente: 120, chispas: 30, estilo: null,
            mejoras: {},
            desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
            equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
            racha: { actual: 1, mejor: 1 },
            cofreDiario: { completadas: 1, total: 3, reclamado: false, chispas: 60, xp: 120 },
            misiones: [{ id: 'cristales', titulo: 'Recoge cristales', actual: 1, meta: 20, chispas: 35, completada: false }],
            logros: [],
            stats: { cristales: 1, monstruos: 0, zonasVistas: ['plaza', 'bosque'] },
        };
        ws2.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false, token: 'tok-revfinal-1234567890123456789012345678',
                catalogo: catalogoTest, perfil: perfilTest,
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        assert.equal(elEntrada.hidden, true);
        assert.equal(btnEntrarJuego.textContent, 'Jugar ahora');
        assert.equal(inputCodigoPanel.value, '');

        // Cambiar apodo con error conserva el texto y avisa por toast; al aceptarse limpia el input
        inputNuevoApodo.value = 'ab';
        formCambiarApodo.emit('submit', { preventDefault() {} });
        ws2.emit('message', { data: JSON.stringify({ t: 'aviso', texto: 'El apodo debe tener al menos 3 caracteres.' }) });
        assert.equal(inputNuevoApodo.value, 'ab', 'conserva el apodo escrito si fue rechazado');
        assert.match(toasts.at(-1), /3 caracteres/);

        inputNuevoApodo.value = 'SolAndino';
        formCambiarApodo.emit('submit', { preventDefault() {} });
        ws2.emit('message', { data: JSON.stringify({ t: 'perfil', perfil: { ...perfilTest, apodo: 'SolAndino' } }) });
        ws2.emit('message', { data: JSON.stringify({ t: 'aviso', texto: 'Apodo actualizado: SolAndino' }) });
        assert.equal(inputNuevoApodo.value, '', 'limpia el campo de apodo cuando el cambio fue aceptado');
        assert.equal(toasts.at(-1), 'Apodo actualizado: SolAndino');

        // 6) Guía de zonas en Misiones actualiza «Aquí» aunque se cambie de zona con otra pestaña abierta
        tabMisiones.click();
        assert.equal(resumenRacha.hidden, false);
        assert.equal(rachaCalendario.hidden, false);
        assert.equal(cofreDiarioCaja.hidden, false);
        ws2.emit('message', { data: JSON.stringify({ t: 'w', on: 1, me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0] }) });
        assert.match(textoArbol(guiaZonasJuego.children[1].children[0]), /Aquí/);
        assert.doesNotMatch(textoArbol(guiaZonasJuego.children[1].children[1]), /Aquí/);

        tabMejoras.click();
        ws2.emit('message', { data: JSON.stringify({ t: 'w', on: 1, me: [-500, -470, 100, 100, 0, 0, 0, 0, 0, 1] }) });
        tabMisiones.click();
        assert.doesNotMatch(textoArbol(guiaZonasJuego.children[1].children[0]), /Aquí/, 'quita Aquí de la zona anterior');
        assert.match(textoArbol(guiaZonasJuego.children[1].children[1]), /Aquí/, 'marca Aquí en la zona nueva al volver a Misiones');

        // 7) Desconexión dentro de la arena muestra #juegoAvisoFs incluso fuera de pantalla completa
        ws2.readyState = FakeWs.CLOSED;
        ws2.emit('close', { code: 4002 });
        assert.equal(elAvisoFs.hidden, false, 'muestra aviso de desconexión sobre la arena en modo normal');
        assert.match(elAvisoFsTexto.textContent, /inactividad/i);
    });

    it('expone iudexMostrarToast en sitio.js y evita que Escape cierre dos capas al cerrar Donaciones', () => {
        const jsSitio = leerArchivo('js', 'sitio.js');
        const toastEl = mkEl({ hidden: true });
        const anunciadorSr = mkEl();
        const btnCerrar = mkEl();
        const btnAbrir = mkEl();
        const modal = mkEl({ hidden: true, querySelectorAll: () => [btnCerrar] });
        const docL = {};
        const doc = {
            hidden: false,
            activeElement: null,
            documentElement: {
                getAttribute: () => 'dark',
                setAttribute() {},
                classList: mkClassList(),
                scrollHeight: 2000,
            },
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            getElementById(id) {
                if (id === 'toastAviso') return toastEl;
                if (id === 'anunciadorSr') return anunciadorSr;
                if (id === 'donationModal') return modal;
                if (id === 'btnCerrarDonacion') return btnCerrar;
                return null;
            },
            querySelector: () => null,
            querySelectorAll: (sel) => (sel === '[data-abrir-donacion]' ? [btnAbrir] : []),
            addEventListener(t, fn) { (docL[t] ||= []).push(fn); },
        };
        const sb = {
            document: doc,
            location: { protocol: 'https:', href: 'https://iudexweb.cerice360.com/' },
            navigator: {},
            localStorage: { getItem: () => null, setItem() {} },
            matchMedia: () => ({ matches: false }),
            scrollY: 0,
            innerHeight: 844,
            innerWidth: 390,
            addEventListener() {},
            requestAnimationFrame: () => 1,
            setTimeout: () => 1,
            clearTimeout() {},
            setInterval: () => 1,
            clearInterval() {},
            Math, Date, Number, String, Boolean, Array, Object,
        };
        sb.window = sb;
        vm.runInNewContext(jsSitio, sb);

        assert.equal(typeof sb.window.iudexMostrarToast, 'function');
        sb.window.iudexMostrarToast('Código copiado.');
        assert.equal(toastEl.hidden, false);
        assert.equal(toastEl.textContent, 'Código copiado.');

        btnAbrir.click();
        assert.equal(modal.hidden, false);
        assert.equal(doc.body.classList.contains('modal-abierto'), true);

        let prevented = 0;
        let stopped = 0;
        for (const fn of docL.keydown || []) {
            fn({ key: 'Escape', preventDefault() { prevented++; }, stopImmediatePropagation() { stopped++; } });
        }
        assert.equal(modal.hidden, true);
        assert.equal(doc.body.classList.contains('modal-abierto'), false);
        assert.equal(prevented, 1);
        assert.equal(stopped, 1, 'frena propagación de Escape para no cerrar capas del juego debajo');

        // Con el modal ya cerrado, Escape no debe detener otros listeners
        for (const fn of docL.keydown || []) {
            fn({ key: 'Escape', preventDefault() { prevented++; }, stopImmediatePropagation() { stopped++; } });
        }
        assert.equal(stopped, 1);
    });

    it('evita desborde en cabecera EN VIVO a 320-360 px, protege Miércoles en agenda y corrige márgenes de salto', () => {
        const cssBase = leerCss('base.css');
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        const ancla = extraerBloque(cssBase, '.ancla-salto');
        assert.match(ancla, /position:\s*absolute/);
        assert.match(ancla, /scroll-margin-top:\s*calc\(var\(--barra-altura\) \+ 22px\)/);

        const apLayout = extraerBloqueMedia(cssLayout, /@media\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(apLayout, /\.ancla-salto\s*\{[^}]*scroll-margin-top:\s*calc\(var\(--barra-altura\) \+ 12px\)/s);

        assert.match(extraerBloque(cssLayout, '.tabla-agenda th:first-child,\n.tabla-agenda td:first-child'), /width:\s*96px/);
        const media360 = extraerBloqueMedia(cssLayout, /@media\s*\(max-width:\s*360px\)\s*\{/);
        assert.match(media360, /\.barra-interior\s*\{[^}]*gap:\s*6px/s);
        assert.match(media360, /\.marca-texto small\s*\{[^}]*display:\s*none/s);
        assert.match(media360, /\.pildora-vivo-mini\s*\{[^}]*padding:\s*6px 9px/s);
        assert.match(media360, /\.tabla-agenda th:first-child,\s*\.tabla-agenda td:first-child\s*\{[^}]*width:\s*90px/s);

        const alertaFs = extraerBloque(cssJuego, '.juego-alerta-fs');
        assert.match(alertaFs, /display:\s*flex/);
        const panelProg = extraerBloque(cssJuego, '.juego-panel-progreso');
        assert.match(panelProg, /scroll-margin-top:\s*calc\(var\(--barra-altura\) \+ 14px\)/);
        assert.match(panelProg, /scroll-margin-bottom:\s*calc\(var\(--nav-movil-altura\) \+ 14px\)/);
    });

    it('usa español boliviano consistente en el aviso del Coloso Dorado y en la validación de apodos', () => {
        const corto = validarApodo('ab');
        assert.equal(corto.ok, false);
        assert.match(corto.error, /3 caracteres/);
        assert.doesNotMatch(corto.error, /letras/i);

        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T22:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('AndinoBO', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.4 });
            mundo.establecerEnVivo(true);
            const j = mundo.unirJugador(cuenta, ahora);
            j.avisos.length = 0;
            mundo.generarJefe(ahora + 100);
            assert.equal(j.avisos.some((a) => a.includes('Derrótenlo por la Corona')), true);
            assert.equal(j.avisos.some((a) => /vencedlo/i.test(a)), false);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('Accesibilidad y textos (ronda 2): contraste AA, teclado, foco, lectores de pantalla y redacción clara', () => {
    it('corrige contraste AA en banner EN VIVO, Onda Chispa, recargas y estilos deshabilitados, más foco y objetivos táctiles', () => {
        const cssBase = leerCss('base.css');
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        // 1) Banner EN VIVO: todas las paradas del gradiente superan 4.5:1 con texto blanco y subtítulo usa #ffffff
        const banner = extraerBloque(cssLayout, '.banner-vivo');
        const paradasBanner = (banner.match(/linear-gradient\([^)]+\)/) || [''])[0].match(/#[0-9a-f]{6}/gi) || [];
        assert.ok(paradasBanner.length >= 3);
        for (const hex of paradasBanner) {
            assert.ok(contrasteRgb([255, 255, 255], parseHex(hex)) >= 4.5, `texto blanco en .banner-vivo (${hex}) cumple AA`);
        }
        assert.match(extraerBloque(cssLayout, '.banner-vivo-sub'), /color:\s*#ffffff;/i);

        // 2) Botón Onda Chispa: tinta oscura sobre todas las paradas del gradiente cumple AA (>= 4.5:1)
        const btnNova = extraerBloque(cssJuego, '.btn-hab-nova');
        const colorNova = (btnNova.match(/color:\s*(#[0-9a-f]{6})/i) || [])[1];
        const paradasNova = (btnNova.match(/radial-gradient\([^)]+\)/) || [''])[0].match(/#[0-9a-f]{6}/gi) || [];
        assert.ok(colorNova && paradasNova.length >= 3);
        for (const hex of paradasNova) {
            assert.ok(contrasteRgb(parseHex(colorNova), parseHex(hex)) >= 4.5, `tinta ${colorNova} en .btn-hab-nova (${hex}) cumple AA`);
        }

        // 3) Recarga de habilidades no atenúa la capa de cuenta atrás .hab-cd y estilos bloqueados no usan opacity
        assert.doesNotMatch(cssJuego, /(?:^|\n)\.btn-habilidad\.en-recarga\s*\{[^}]*opacity:/s);
        assert.match(extraerBloque(cssJuego, '.btn-habilidad.en-recarga .ic,\n.btn-habilidad.en-recarga .hab-nombre,\n.btn-habilidad.en-recarga .hab-tecla'), /opacity:\s*0\.45;/);
        assert.match(extraerBloque(cssJuego, '.hab-cd'), /background:\s*rgba\(11,\s*14,\s*23,\s*0\.88\)/);

        const estiloDis = extraerBloque(cssJuego, '.estilo-card:disabled');
        assert.doesNotMatch(estiloDis, /opacity:/);
        assert.match(estiloDis, /background:\s*var\(--fondo-elevado\)/);
        assert.match(estiloDis, /border-style:\s*dashed/);

        const bOsc = extraerBloque(cssBase, ':root');
        const bCla = extraerBloque(cssBase, 'html[data-theme="light"]');
        const token = (b, n) => (b.match(new RegExp(`${n}:\\s*(#[0-9a-f]{6})`, 'i')) || [])[1];
        assert.ok(contrasteRgb(parseHex(token(bOsc, '--texto-suave')), parseHex(token(bOsc, '--fondo-elevado'))) >= 4.5);
        assert.ok(contrasteRgb(parseHex(token(bCla, '--texto-suave')), parseHex(token(bCla, '--fondo-elevado'))) >= 4.5);

        // 4) Focos de alto contraste sobre botones con fondo de acento, touch-action táctil y botones HUD cómodos
        assert.match(extraerBloque(cssBase, 'a,\nbutton,\nsummary'), /touch-action:\s*manipulation;/);
        assert.match(extraerBloque(cssBase, '.btn-primario:focus-visible,\n.saltar-contenido:focus-visible'), /outline-color:\s*var\(--texto\);/);
        assert.match(extraerBloque(cssLayout, '.periodos button[aria-pressed="true"]:focus-visible'), /outline-color:\s*var\(--texto\);/);
        assert.match(extraerBloque(cssJuego, '.hud-chispas'), /min-width:\s*44px;[\s\S]*min-height:\s*44px;/);
        assert.match(extraerBloque(cssJuego, '.hud-objetivo'), /min-height:\s*28px;/);
    });

    it('en sitio.js y comunidad.js anuncia tema y periodo, aísla el fondo del modal QR y conserva el foco al volver arriba o cambiar periodo', async () => {
        const jsSitio = leerArchivo('js', 'sitio.js');
        const jsComunidad = leerArchivo('js', 'comunidad.js');

        // 1) sitio.js: iudexAnunciarSr, anuncio de tema con guarda de secuencia, aislamiento de modal y foco en volverAlInicio
        let temaActual = 'dark';
        const anunciadorSr = mkEl('div');
        const btnTema = mkEl('button');
        const btnAbrir = mkEl('button');
        const btnCerrar = mkEl('button');
        const btnVolver = mkEl('button');
        const contenido = mkEl('main', { id: 'contenido' });
        const modal = mkEl('div', { hidden: true, querySelectorAll: () => [btnCerrar] });

        const headerFondo = mkEl('header');
        headerFondo.inert = false;
        const mainFondo = mkEl('main');
        mainFondo.inert = false;
        const extraFondo = mkEl('div');
        extraFondo.setAttribute('aria-hidden', 'false');
        extraFondo.inert = true;

        const scrollCalls = [];
        const timers = [];
        const docSitio = {
            hidden: false,
            activeElement: btnAbrir,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: {
                classList: mkClassList(),
                getAttribute: () => temaActual,
                setAttribute(_k, v) { temaActual = v; },
                scrollHeight: 1600,
            },
            getElementById(id) {
                if (id === 'themeToggle') return btnTema;
                if (id === 'anunciadorSr') return anunciadorSr;
                if (id === 'donationModal') return modal;
                if (id === 'btnCerrarDonacion') return btnCerrar;
                if (id === 'btnVolverArriba') return btnVolver;
                if (id === 'contenido') return contenido;
                return null;
            },
            querySelector: () => null,
            querySelectorAll(sel) {
                if (sel === '[data-abrir-donacion]') return [btnAbrir];
                if (String(sel).includes('header.barra-superior')) return [headerFondo, mainFondo, extraFondo];
                return [];
            },
            addEventListener() {},
        };
        const sbSitio = {
            document: docSitio,
            localStorage: { getItem: () => null, setItem() {} },
            matchMedia: () => ({ matches: false }),
            addEventListener() {},
            scrollY: 600,
            pageYOffset: 600,
            innerHeight: 844,
            scrollTo(opts) { scrollCalls.push(opts); },
            setInterval: () => 1,
            setTimeout: (fn) => { timers.push(fn); return timers.length; },
            clearTimeout() {},
            requestAnimationFrame: () => 1,
            Date, Math, Number, Array, Object, String, Boolean, Map,
        };
        sbSitio.window = sbSitio;
        vm.runInNewContext(jsSitio, sbSitio);

        assert.equal(typeof sbSitio.window.iudexAnunciarSr, 'function');

        // Cambio de tema anuncia y la guarda de secuencia impide que un temporizador viejo pise al nuevo
        btnTema.click();
        sbSitio.window.iudexAnunciarSr('Anuncio más reciente.');
        assert.equal(timers.length, 2);
        timers[0]();
        assert.equal(anunciadorSr.textContent, '', 'descarta temporizador obsoleto');
        timers[1]();
        assert.equal(anunciadorSr.textContent, 'Anuncio más reciente.');

        timers.length = 0;
        btnTema.click();
        timers[0]();
        assert.equal(anunciadorSr.textContent, 'Tema oscuro activado.');

        // Modal QR aísla el fondo con aria-hidden + inert y restaura exactamente el estado previo al cerrar
        btnAbrir.click();
        assert.equal(modal.hidden, false);
        assert.equal(headerFondo.attrs['aria-hidden'], 'true');
        assert.equal(headerFondo.inert, true);
        assert.equal(mainFondo.attrs['aria-hidden'], 'true');
        assert.equal(extraFondo.attrs['aria-hidden'], 'true');

        btnCerrar.click();
        assert.equal(modal.hidden, true);
        assert.equal(headerFondo.attrs['aria-hidden'], undefined);
        assert.equal(headerFondo.inert, false);
        assert.equal(mainFondo.attrs['aria-hidden'], undefined);
        assert.equal(extraFondo.attrs['aria-hidden'], 'false', 'restaura valor previo de aria-hidden');
        assert.equal(extraFondo.inert, true, 'restaura valor previo de inert');

        // Volver arriba desplaza al inicio y lleva foco sin salto a #contenido
        btnVolver.click();
        assert.equal(scrollCalls.length, 1);
        assert.equal(scrollCalls[0].top, 0);
        assert.equal(contenido.focusCount, 1);
        assert.equal(contenido.lastFocusOpts && contenido.lastFocusOpts.preventScroll, true);

        // 2) comunidad.js: botón de estado vacío cambia de periodo, anuncia en lector de pantalla y conserva el foco en #periodos
        const anunciosCom = [];
        const nodosCom = {
            comunidad: mkEl('section'),
            rankings: mkEl('div'),
            comunidadEspera: mkEl('div'),
            'ranking-likes': mkEl('ol'),
            'ranking-diamantes': mkEl('ol'),
            regalos: mkEl('div'),
            regalosLista: mkEl('ul'),
            periodos: mkEl('div'),
        };
        class FakeCE { constructor(t, init) { this.type = t; this.detail = init && init.detail; } }
        vm.runInNewContext(jsComunidad, {
            window: {
                addEventListener() {},
                dispatchEvent() {},
                iudexAnunciarSr(msg) { anunciosCom.push(msg); },
            },
            document: {
                hidden: false,
                getElementById: (id) => nodosCom[id] || null,
                createElement: (tag) => mkEl(tag),
                createElementNS: (_ns, tag) => mkEl(tag),
                createTextNode: (t) => ({ textContent: String(t) }),
                addEventListener() {},
            },
            navigator: { onLine: true },
            fetch: () => Promise.resolve({
                status: 200, ok: true, headers: { get: () => null },
                json: async () => ({
                    conectado: true, en_vivo: true,
                    ranking: {
                        likes: { semana: [{ puesto: 1, nombre: 'Ana', valor: 50, avatar: null }], hoy: [], mes: [], total: [] },
                        diamantes: { semana: [], hoy: [], mes: [], total: [{ puesto: 1, nombre: 'Beto', valor: 10, avatar: null }] },
                    },
                    regalos: [],
                }),
            }),
            CustomEvent: FakeCE,
            AbortController,
            setInterval: () => 1, setTimeout: () => 1, clearTimeout() {},
            JSON, Promise, Number, Array, Object, String, Boolean,
        });
        for (let i = 0; i < 8; i++) await Promise.resolve();

        const liVacioDiam = nodosCom['ranking-diamantes'].children[0];
        const btnOtro = liVacioDiam.children.find((n) => n && n.tag === 'button');
        assert.ok(btnOtro, 'muestra botón para pasar al periodo con datos');
        btnOtro.click();

        assert.equal(anunciosCom.includes('Mostrando ranking de Siempre.'), true, 'anuncia el cambio de periodo');
        const btnSiempre = nodosCom.periodos.children.find((b) => b.dataset.periodo === 'total');
        assert.equal(btnSiempre.attrs['aria-pressed'], 'true');
        assert.equal(btnSiempre.focusCount, 1, 'mueve el foco al botón de periodo correspondiente');
    });

    it('en cliente.js, vistas y servidor-juego mejora teclado, foco, lecturas sin emoji ni siglas y redacción clara', () => {
        const { ESTILOS, ZONAS } = require('../servidor-juego/constantes');
        const jsServidor = leerArchivo('servidor-juego', 'index.js');
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');
        const vistaCab = leerArchivo('vistas', 'secciones', 'cabecera.php');
        const vistaHor = leerArchivo('vistas', 'secciones', 'horario.php');
        const vistaJuego = leerArchivo('vistas', 'secciones', 'juego.php');

        // 1) Textos limpios en servidor-juego y vistas PHP sin romper reglas fijas ni la presentación
        assert.doesNotMatch(ESTILOS.guardian.desc, /\+50% más|máx\./);
        assert.match(ESTILOS.guardian.desc, /vida máxima/);
        assert.doesNotMatch(ESTILOS.explorador.desc, /✨/);
        assert.match(ESTILOS.explorador.desc, /chispas/);
        assert.doesNotMatch(ZONAS.bosque.efecto, /✨/);
        const fenix = ASPECTOS.mascota.find((m) => m.id === 'fenix');
        assert.ok(fenix && !fenix.efectoTexto.includes('✨') && fenix.efectoTexto.includes('vida máxima'));
        assert.equal(jsServidor.includes('otra pestaña o dispositivo.'), true);
        assert.equal(jsServidor.includes('otra pestaña o equipo.'), false);

        assert.equal((vistaHor.match(/<td>/g) || []).length, 2);
        assert.equal(vistaJuego.includes('<td'), false);
        assert.equal((vistaJuego.match(/role="progressbar"/g) || []).length, 3);
        assert.equal(
            vistaCab.includes('¿Qué tal? Soy Iudex, con i latina, por si no sabían, esta es mi web y mi espacio seguro; aquí pueden ver mis otras redes y cuánto falta para el próximo directo. Mmm, pues, aparte de streamer porque me dio la gana, soy estudiante de ingeniería y hago mis propios programas, por ejemplo esta página hecha con código puro y mi propio servidor web en casa.'),
            true
        );

        // 2) Simulación completa de accesibilidad y teclado en cliente.js
        const docL = {};
        const anunciosJuego = [];
        const tabMejoras = mkEl('button', { dataset: { tab: 'mejoras' } });
        const tabAspectos = mkEl('button', { dataset: { tab: 'aspectos' } });
        const tabMisiones = mkEl('button', { dataset: { tab: 'misiones' } });
        const tabLogros = mkEl('button', { dataset: { tab: 'logros' } });
        const panelMejoras = mkEl('div', { id: 'tab-mejoras', hidden: false });
        const panelAspectos = mkEl('div', { id: 'tab-aspectos', hidden: true });
        const panelMisiones = mkEl('div', { id: 'tab-misiones', hidden: true });
        const panelLogros = mkEl('div', { id: 'tab-logros', hidden: true });

        const inputApodoIni = mkEl('input', { value: 'Mateo' });
        const inputCodigoIni = mkEl('input', { value: '' });
        const formEntrar = mkEl('form');
        const formRecupIni = mkEl('form');
        const errorEntrada = mkEl('p', { hidden: true });
        const inputNuevoApodo = mkEl('input', { value: '' });
        const formCambiarApodo = mkEl('form');
        const inputCodigoPanel = mkEl('input', { value: '' });
        const formRecuperarPanel = mkEl('form');

        const elOnlineChip = mkEl('button');
        const elSalaPanel = mkEl('div', { hidden: true });
        const elSalaLista = mkEl('ul');
        const elTutorial = mkEl('div', { hidden: true });
        const btnAbrirTutorial = mkEl('button');
        const btnCerrarTutorial = mkEl('button');
        const btnEmotesAbrir = mkEl('button');
        const emotesBandeja = mkEl('div', { hidden: true });
        const btnHabImpulso = mkEl('button');
        const elCdImpulso = mkEl('span', { hidden: true });
        const btnHabNova = mkEl('button');
        const elCdNova = mkEl('span', { hidden: true });
        const btnHudChispas = mkEl('button');
        const hudObjetivoTexto = mkEl('button');
        const hudZonaChip = mkEl('button', { hidden: true });
        const hudEquipoChip = mkEl('button', { hidden: true });
        const juegoEventoChip = mkEl('span', { hidden: true });
        const eventoSemanalCaja = mkEl('div', { hidden: true });
        const cajaEstiloJuego = mkEl('div', { hidden: true });
        const listaMejoras = mkEl('div');
        const listaAspectos = mkEl('div');
        const resumenRacha = mkEl('div', { hidden: true });
        const rachaCalendario = mkEl('div', { hidden: true });
        const cofreDiarioCaja = mkEl('div', { hidden: true });
        const guiaZonasJuego = mkEl('div', { hidden: true });
        const listaMisiones = mkEl('div');
        const listaLogros = mkEl('div');

        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const mapaDom = {
            juegoCanvas: mkEl('canvas', {
                width: 900, height: 560,
                getContext: () => ({ setTransform() {}, save() {}, restore() {}, clearRect() {} }),
                getBoundingClientRect: () => ({ ...rectEsc }),
                setPointerCapture() {}, releasePointerCapture() {},
            }),
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoEntrada: mkEl('div', { hidden: false }),
            juegoTutorial: elTutorial,
            btnJuegoTutorial: btnAbrirTutorial,
            btnCerrarTutorial,
            formEntrarJuego: formEntrar,
            inputApodoInicial: inputApodoIni,
            formRecuperarInicial: formRecupIni,
            inputCodigoInicial: inputCodigoIni,
            errorEntrada,
            formCambiarApodo,
            inputNuevoApodo,
            formRecuperarPanel,
            inputCodigoPanel,
            juegoOnline: mkEl('strong'),
            juegoOnlineChip: elOnlineChip,
            juegoSalaPanel: elSalaPanel,
            juegoSalaTitulo: mkEl('strong'),
            listaSalaJuego: elSalaLista,
            btnRefrescarSala: mkEl('button'),
            hudEmotesCaja: mkEl('div', { hidden: true }),
            btnEmotesAbrir,
            emotesBandeja,
            hudHabilidades: mkEl('div', { hidden: true }),
            btnHabImpulso,
            cdImpulso: elCdImpulso,
            btnHabNova,
            cdNova: elCdNova,
            btnHudChispas,
            hudChispas: mkEl('strong'),
            hudObjetivoCaja: mkEl('div', { hidden: true }),
            hudObjetivoTexto,
            hudZonaChip,
            hudEquipoChip,
            juegoEventoChip,
            eventoSemanalCaja,
            cajaEstiloJuego,
            listaMejoras,
            listaAspectos,
            resumenRacha,
            rachaCalendario,
            cofreDiarioCaja,
            guiaZonasJuego,
            listaMisiones,
            listaLogros,
            listaRankingJuego: mkEl('ol'),
            juegoAvisos: mkEl('div'),
            hudPistaInicio: mkEl('div', { hidden: true }),
            juegoCelebracion: mkEl('div', { hidden: true }),
            hudTeclas: mkEl('div', { hidden: true }),
        };

        const sockets = [];
        let ioCb = null;
        const FakeWs = crearFakeWsClass(sockets, 1);

        const doc = {
            hidden: false, fullscreenElement: null, activeElement: btnAbrirTutorial,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector(sel) {
                if (sel === '.juego-tab[data-tab="mejoras"]') return tabMejoras;
                if (sel === '.juego-tab[data-tab="aspectos"]') return tabAspectos;
                if (sel === '.juego-tab[data-tab="misiones"]') return tabMisiones;
                return null;
            },
            querySelectorAll(sel) {
                if (sel === '.juego-tab') return [tabMejoras, tabAspectos, tabMisiones, tabLogros];
                if (sel === '.juego-tab-cuerpo') return [panelMejoras, panelAspectos, panelMisiones, panelLogros];
                return [];
            },
            createElement: (tag) => mkEl(tag),
            createElementNS: (_ns, tag) => mkEl(tag),
            createTextNode: (t) => ({ textContent: String(t) }),
            addEventListener(t, fn) { (docL[t] ||= []).push(fn); },
        };
        const sb = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => 5000 },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            iudexAnunciarSr: (msg) => anunciosJuego.push(msg),
            iudexMostrarToast() {},
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5', hex2: '#0f766e' }],
                SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0,
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarMinimapa() {}, dibujarJoystick() {}, dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: () => 1, cancelAnimationFrame() {},
            setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean, Date,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        // A) aria-invalid focalizado solo en el campo con error y se limpia al editar
        formRecupIni.emit('submit', { preventDefault() {} });
        assert.equal(inputCodigoIni.attrs['aria-invalid'], 'true');
        assert.equal(inputApodoIni.attrs['aria-invalid'], undefined, 'no marca inválido el campo de apodo');
        assert.equal(inputCodigoIni.focusCount, 1);
        inputCodigoIni.emit('input');
        assert.equal(inputCodigoIni.attrs['aria-invalid'], undefined, 'limpia aria-invalid al escribir');

        // B) Autenticación y datos de prueba
        formEntrar.emit('submit', { preventDefault() {} });
        const ws = sockets[0];
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false,
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40,
                    mejoras: [{ id: 'fuerza', nombre: 'Fuerza', desc: '+6% daño', maxNivel: 5, costos: [25, 55, 110, 195, 315], porNivel: 0.06 }],
                    estilos: [{ id: 'guardian', nombre: 'Guardián del Valle', rol: 'Soporte', desc: ESTILOS.guardian.desc, color: '#34d399' }],
                    zonas: [
                        { id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60% regeneración', color: '#ff8419' },
                        { id: 'bosque', idx: 1, nombre: 'Bosque Brisa', efecto: ZONAS.bosque.efecto, color: '#2dd4c5' },
                    ],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }, { aliados: 1, etiqueta: 'Equipo +10% XP' }],
                    eventoSemanal: {
                        id: 'fiebre_cristales',
                        nombre: 'Lluvia Cristalina',
                        desc: '+30% chispas en cristales',
                        etiquetaCorta: 'Lluvia Cristalina (+30% ✨)',
                    },
                    aspectos: {
                        color: [
                            { id: 'turquesa', nombre: 'Turquesa', hex: '#2dd4c5', req: { tipo: 'gratis' } },
                            { id: 'coral', nombre: 'Coral Vivo', hex: '#fb7185', req: { tipo: 'chispas', valor: 250 } },
                        ],
                        sombrero: [], aura: [], mascota: [],
                    },
                    emotes: [{ id: 'hola', texto: '¡Hola!' }],
                    logros: [{ id: 'cazador_novato', titulo: 'Defensor del Valle', desc: 'Derrota 15 monstruos', campo: 'monstruos', meta: 15, xp: 60, chispas: 35 }],
                    rachaRecompensas: [{ dia: 1, chispas: 15, xp: 0, etiqueta: '+15 ✨' }],
                },
                perfil: {
                    id: 1, apodo: 'Mateo', nivel: 4, xp: 20, xpSiguiente: 335, chispas: 100, estilo: null,
                    mejoras: { fuerza: 0 },
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    siguienteRacha: { dia: 2, chispas: 25, xp: 25, etiqueta: '+25 ✨ · +25 XP' },
                    cofreDiario: { completadas: 1, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [{ id: 'cristales', titulo: 'Recoge cristales', actual: 4, meta: 20, chispas: 35, completada: false }],
                    logros: [], stats: { cristales: 5, monstruos: 2, zonasVistas: ['plaza', 'bosque'] },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });

        // C) Atajos del juego se ignoran cuando el juego está fuera de pantalla y se activan cuando está visible
        ioCb([{ isIntersecting: false }]);
        ws.sent.length = 0;
        for (const fn of docL.keydown || []) {
            fn({ key: 'e', preventDefault() {} });
            fn({ key: '1', preventDefault() {} });
        }
        assert.equal(ws.sent.length, 0, 'no dispara habilidades ni emotes con el juego fuera de pantalla');

        ioCb([{ isIntersecting: true }]);
        ws.sent.length = 0;
        for (const fn of docL.keydown || []) fn({ key: 'e', preventDefault() {} });
        assert.deepEqual(ws.sent[0], { t: 'hab', id: 'nova' });

        // D) Escape cierra el panel de sala y devuelve foco a #juegoOnlineChip; cardinales usan sr-only
        elOnlineChip.click();
        assert.equal(elSalaPanel.hidden, false);
        ws.emit('message', {
            data: JSON.stringify({
                t: 'sala',
                sala: {
                    total: 2,
                    jugadores: [
                        { id: 1, apodo: 'Mateo', nivel: 4, color: 'turquesa', zonaIdx: 0, estilo: null, cerca: false, pausado: false },
                        { id: 2, apodo: 'Luna', nivel: 5, color: 'turquesa', zonaIdx: 1, estilo: 'guardian', cerca: false, pausado: false },
                    ],
                },
            }),
        });
        const badgeLuna = elSalaLista.children[1].children[2];
        assert.equal(badgeLuna.children.some((n) => n.className === 'sr-only' && n.textContent === 'Noroeste'), true);
        for (const fn of docL.keydown || []) fn({ key: 'Escape', preventDefault() {} });
        assert.equal(elSalaPanel.hidden, true);
        assert.equal(elOnlineChip.attrs['aria-expanded'], 'false');
        assert.equal(elOnlineChip.focusCount, 1);

        // E) Emote elegido con teclado devuelve foco al botón de emotes; clic en fondo cierra tutorial
        btnEmotesAbrir.click({ detail: 0 });
        emotesBandeja.children[0].click({ detail: 0 });
        assert.equal(emotesBandeja.hidden, true);
        assert.equal(btnEmotesAbrir.focusCount, 1);
        assert.match(emotesBandeja.children.at(-1).textContent, /chispas y vida/);

        btnAbrirTutorial.click();
        assert.equal(elTutorial.hidden, false);
        elTutorial.emit('click', { target: {} });
        assert.equal(elTutorial.hidden, false, 'clic dentro de la tarjeta no cierra el tutorial');
        elTutorial.emit('click', { target: elTutorial });
        assert.equal(elTutorial.hidden, true, 'clic en el fondo cierra el tutorial');

        // F) Recarga accesible en botón de habilidad + aria-label descriptivos en HUD
        ws.emit('message', {
            data: JSON.stringify({ t: 'w', on: 2, me: [0, 0, 90, 100, 15, 0, 0, 0, 1, 0] }),
        });
        assert.equal(elCdImpulso.textContent, '1.5');
        assert.equal(elCdImpulso.attrs['aria-hidden'], 'true');
        assert.equal(btnHabImpulso.attrs['aria-disabled'], 'true');
        assert.equal(btnHabImpulso.attrs['aria-label'], 'Impulso en recarga, 1.5 segundos');
        assert.match(hudZonaChip.attrs['aria-label'], /Zona actual: Plaza Central/);
        assert.match(hudEquipoChip.attrs['aria-label'], /Equipo \+10% XP/);
        assert.match(hudObjetivoTexto.attrs['aria-label'], /35 chispas.*Misiones/);

        ws.emit('message', {
            data: JSON.stringify({ t: 'w', on: 2, me: [0, 0, 90, 100, 0, 0, 0, 0, 1, 0] }),
        });
        assert.equal(btnHabImpulso.attrs['aria-disabled'], undefined);
        assert.equal(btnHabImpulso.attrs['aria-label'], 'Impulso (Espacio)');

        // G) Badges, evento semanal, Misiones, Logros, Aspectos con vista previa anunciada y formularios de Cuenta
        const badgeMej = tabMejoras.querySelector('.tab-badge');
        assert.ok(badgeMej && badgeMej.children.some((n) => n.className === 'sr-only' && n.textContent.includes('1 mejora disponible')));
        const badgeMis = tabMisiones.querySelector('.tab-badge');
        assert.ok(badgeMis && badgeMis.children.some((n) => n.className === 'sr-only' && n.textContent.includes('1 de 3 completadas')));
        assert.equal(juegoEventoChip.children.some((n) => n.className === 'sr-only' && n.textContent.includes('+30% chispas')), true);

        tabMisiones.click();
        assert.match(eventoSemanalCaja.children[1].textContent, /hora de Bolivia/);
        assert.match(resumenRacha.children[1].textContent, /chispas/);
        assert.equal(resumenRacha.children[1].textContent.includes('✨'), false);
        assert.match(cofreDiarioCaja.children[1].textContent, /\+60 chispas y \+120 XP/);
        assert.match(textoArbol(guiaZonasJuego.children[1].children[1]), /Noroeste, visitada/);

        tabLogros.click();
        assert.match(textoArbol(listaLogros.children[0]), /Premio: 35 chispas/);

        tabAspectos.click();
        const btnCoral = listaAspectos.children[1];
        assert.match(btnCoral.attrs['aria-label'], /Coral Vivo\. 250 chispas\. Toca para ver vista previa/);
        btnCoral.click();
        assert.equal(anunciosJuego.some((m) => m.includes('Vista previa de Coral Vivo')), true);

        btnHudChispas.click({ detail: 0 });
        assert.equal(tabMejoras.focusCount, 1, 'activar chispas por teclado enfoca la pestaña Mejoras');

        formCambiarApodo.emit('submit', { preventDefault() {} });
        assert.equal(inputNuevoApodo.attrs['aria-invalid'], 'true');
        assert.equal(inputNuevoApodo.focusCount, 1);
        inputNuevoApodo.emit('input');
        assert.equal(inputNuevoApodo.attrs['aria-invalid'], undefined);

        formRecuperarPanel.emit('submit', { preventDefault() {} });
        assert.equal(inputCodigoPanel.attrs['aria-invalid'], 'true');
        assert.equal(inputCodigoPanel.focusCount, 1);
        assert.equal(mapaDom.juegoAvisos.children.length, 1, 'reemplaza avisos previos sin desbordar ni fallar en móvil');
        assert.match(mapaDom.juegoAvisos.children[0].textContent, /código de recuperación/i);
        inputCodigoPanel.emit('input');
        assert.equal(inputCodigoPanel.attrs['aria-invalid'], undefined);
    });

    it('contiene todos los .sr-only dentro de contenedores desplazables y resiste avisos consecutivos sin firstElementChild', () => {
        const cssLayout = leerArchivo('css', 'layout.css');
        const cssJuego = leerArchivo('css', 'juego.css');
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');

        // Evita que position: absolute en .sr-only escape de tiras/tablas con overflow-x y desborde la página en celular
        for (const sel of ['.galeria-tira', '.galeria-tarjeta', '.tabla-envoltorio', '.canal-tarjeta', '.btn-contacto']) {
            assert.match(extraerBloque(cssLayout, sel), /position:\s*relative;/, `${sel} contiene sus descendientes .sr-only`);
        }
        assert.match(extraerBloque(cssLayout, '.galeria-tarjeta'), /overflow:\s*hidden;/);
        for (const sel of ['.juego-tabs', '.juego-tab']) {
            assert.match(extraerBloque(cssJuego, sel), /position:\s*relative;/, `${sel} contiene badges con .sr-only`);
        }

        // mostrarAvisoFlotante tolera contenedores sin firstElementChild sin lanzar TypeError
        const avisoSinFirst = mkEl('div');
        delete avisoSinFirst.firstElementChild;
        Object.defineProperty(avisoSinFirst, 'firstElementChild', { value: undefined });
        const formApodo = mkEl('form');
        const inputApodo = mkEl('input', { value: '' });
        const formRecup = mkEl('form');
        const inputRecup = mkEl('input', { value: '' });
        const rect = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const dom = {
            juegoCanvas: mkEl('canvas', {
                width: 900, height: 560,
                getContext: () => ({ setTransform() {}, save() {}, restore() {}, clearRect() {} }),
                getBoundingClientRect: () => ({ ...rect }),
            }),
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ ...rect }) }),
            juegoEntrada: mkEl('div', { hidden: false }),
            formEntrarJuego: mkEl('form'),
            inputApodoInicial: mkEl('input', { value: 'Mateo' }),
            formCambiarApodo: formApodo,
            inputNuevoApodo: inputApodo,
            formRecuperarPanel: formRecup,
            inputCodigoPanel: inputRecup,
            juegoAvisos: avisoSinFirst,
        };
        const sockets = [];
        let ioCb = null;
        const FakeWs = crearFakeWsClass(sockets, 1);
        const sb = {
            document: {
                hidden: false, fullscreenElement: null,
                body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
                documentElement: { classList: mkClassList() },
                getElementById: (id) => dom[id] || null,
                querySelector: () => null, querySelectorAll: () => [],
                createElement: (tag) => mkEl(tag),
                createElementNS: (_ns, tag) => mkEl(tag),
                createTextNode: (t) => ({ textContent: String(t) }),
                addEventListener() {},
            },
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1, innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => 5000 },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }], SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0,
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarMinimapa() {}, dibujarJoystick() {}, dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: () => 1, cancelAnimationFrame() {},
            setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean, Date,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);
        dom.formEntrarJuego.emit('submit', { preventDefault() {} });
        sockets[0].emit('open');
        sockets[0].emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false,
                catalogo: { mapaRadio: 1150, mejoras: [], estilos: [], zonas: [], bonoEquipo: [], aspectos: { color: [], sombrero: [], aura: [], mascota: [] }, emotes: [], logros: [], rachaRecompensas: [] },
                perfil: { id: 1, apodo: 'Mateo', nivel: 1, xp: 0, xpSiguiente: 85, chispas: 0, mejoras: {}, desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] }, equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' }, racha: { actual: 1, mejor: 1 }, misiones: [], logros: [], stats: { cristales: 1, monstruos: 0 } },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        ioCb([{ isIntersecting: true }]);

        assert.doesNotThrow(() => {
            formApodo.emit('submit', { preventDefault() {} });
            formRecup.emit('submit', { preventDefault() {} });
        });
        assert.equal(avisoSinFirst.children.length, 2);
    });
});

describe('Diseño de creador (ronda 3): acabados celular-primero, contraste AA y jerarquía de secciones', () => {
    it('en vistas PHP enriquece portada, cabecera de reloj GMT-4 y podio respetando contratos fijos', () => {
        const vistaCab = leerArchivo('vistas', 'secciones', 'cabecera.php');
        const vistaHor = leerArchivo('vistas', 'secciones', 'horario.php');
        const vistaCom = leerArchivo('vistas', 'secciones', 'comunidad.php');

        assert.match(vistaCab, /<radialGradient\s+id="gradPortadaSol"/);
        assert.match(vistaCab, /fill="url\(#gradPortadaSol\)"/);
        const idsGrad = [...vistaCab.matchAll(/<(?:linear|radial)Gradient\s+id="([^"]+)"/g)].map((m) => m[1]);
        assert.equal(new Set(idsGrad).size, idsGrad.length, 'todos los gradientes SVG de cabecera tienen ID único');
        assert.equal(
            vistaCab.includes('¿Qué tal? Soy Iudex, con i latina, por si no sabían, esta es mi web y mi espacio seguro; aquí pueden ver mis otras redes y cuánto falta para el próximo directo. Mmm, pues, aparte de streamer porque me dio la gana, soy estudiante de ingeniería y hago mis propios programas, por ejemplo esta página hecha con código puro y mi propio servidor web en casa.'),
            true,
            'la presentación permanece intacta'
        );

        assert.match(vistaHor, /<span class="reloj-titulo">/);
        assert.match(vistaHor, /<span class="reloj-gmt">GMT-4<\/span>/);
        assert.equal((vistaHor.match(/<td>/g) || []).length, 2, 'horario.php mantiene exactamente 2 <td> por día (14 en total)');
        assert.equal(vistaCab.includes('<td'), false);
        assert.equal(vistaCom.includes('<td'), false);
        assert.match(vistaCom, /circle cx="130" cy="48" r="34"/);
        assert.doesNotMatch(vistaCab + vistaHor + vistaCom, /fonts\.googleapis|cdn\.|unpkg\./i);
    });

    it('en base.css y layout.css pule controles, portada, horario, podio, galería y barra móvil con contraste AA', () => {
        const cssBase = leerCss('base.css');
        const cssLayout = leerCss('layout.css');

        // Controles táctiles, chips y botones secundarios en tema claro sin romper :disabled ni :hover
        assert.match(extraerBloque(cssBase, '.chip-acento'), /border:\s*1px solid/);
        assert.match(extraerBloque(cssBase, '.chip-turquesa'), /border:\s*1px solid/);
        assert.match(extraerBloque(cssBase, 'html[data-theme="light"] .btn-secundario:not(:disabled)'), /background:\s*var\(--superficie\);/);
        assert.match(extraerBloque(cssBase, 'html[data-theme="light"] .btn-secundario:not(:disabled):hover'), /border-color:\s*var\(--acento\);/);
        assert.match(extraerBloque(cssBase, 'html[data-theme="light"] .btn-icono:not(:disabled):hover'), /border-color:\s*var\(--acento\);/);

        // Identidad editorial en secciones, portada, redes y barra inferior móvil
        assert.match(extraerBloque(cssLayout, '.seccion-ceja::before'), /transform:\s*rotate\(45deg\);/);
        assert.match(extraerBloque(cssLayout, '.cabina-sello::before'), /transform:\s*rotate\(45deg\);/);
        assert.match(extraerBloque(cssLayout, '#horario.tarjeta-seccion'), /radial-gradient/);
        assert.match(extraerBloque(cssLayout, '#comunidad.tarjeta-seccion'), /radial-gradient/);
        assert.match(extraerBloque(cssLayout, '#galeria.tarjeta-seccion'), /radial-gradient/);
        assert.match(extraerBloque(cssLayout, '#contacto.tarjeta-seccion'), /radial-gradient/);
        assert.match(extraerBloque(cssLayout, '.tarjeta-apoyar::before'), /height:\s*3px;/);
        assert.match(extraerBloque(cssLayout, '.comunidad-vitrina::before'), /height:\s*3px;/);

        const bioClaro = extraerBloque(cssLayout, 'html[data-theme="light"] .hero-bio');
        assert.match(bioClaro, /border-left-color:\s*var\(--turquesa-vivo\);/, 'conserva el borde turquesa de .hero-bio en tema claro');
        assert.match(extraerBloque(cssLayout, 'html[data-theme="light"] .tarjeta-red:not(.red-juego):hover'), /background:\s*var\(--superficie-3\);/);
        const angosto479 = extraerBloqueMedia(cssLayout, /@media\s*\(max-width:\s*479px\)\s*\{/);
        assert.match(angosto479, /\.tarjeta-red\.red-juego\s+\.red-flecha\s*\{[^}]*display:\s*block/s);

        // Reloj GMT-4, agenda por día sin romper hover de filas pares, podio en píldoras y galería
        assert.match(extraerBloque(cssLayout, '.reloj-gmt'), /border-radius:\s*var\(--radio-pill\);/);
        assert.match(extraerBloque(cssLayout, '.dia-celda > span:first-child'), /font-weight:\s*700;/);
        assert.match(extraerBloque(cssLayout, '.tabla-agenda tbody tr:not(.hoy) td:first-child'), /inset 3px 0 0/);
        assert.match(extraerBloque(cssLayout, 'html[data-theme="light"] .tabla-agenda tbody tr:nth-child(even):not(.hoy):not(:hover)'), /background:\s*#f8f3ea;/);
        assert.match(extraerBloque(cssLayout, '.ranking-columna::before'), /height:\s*3px;/);
        assert.match(extraerBloque(cssLayout, '.ranking-columna:last-child::before'), /var\(--turquesa-vivo\)/);
        assert.match(extraerBloque(cssLayout, '.puesto-numero:not(.puesto-medalla)'), /border-radius:\s*9px;/);
        assert.match(extraerBloque(cssLayout, '.puesto-valor'), /background:\s*var\(--superficie-2\);/);
        assert.match(extraerBloque(cssLayout, '.galeria-arte::after'), /pointer-events:\s*none;/);
        assert.match(extraerBloque(cssLayout, '.galeria-accion'), /border-radius:\s*var\(--radio-pill\);/);
        assert.match(extraerBloque(cssLayout, '.barra-inferior'), /gap:\s*3px;/);
        assert.match(extraerBloque(cssLayout, '.nav-movil-juego:not(.activo)'), /box-shadow:\s*inset 0 0 0 1px/);

        // Contraste WCAG AA matemático en tema claro y tema oscuro para los nuevos acabados
        const bOsc = extraerBloque(cssBase, ':root');
        const bCla = extraerBloque(cssBase, 'html[data-theme="light"]');
        const tok = (b, n) => (b.match(new RegExp(`${n}:\\s*(#[0-9a-f]{6})`, 'i')) || [])[1];
        const rgbaTok = (b, n) => {
            const m = b.match(new RegExp(`${n}:\\s*rgba\\(\\s*(\\d+),\\s*(\\d+),\\s*(\\d+),\\s*([0-9.]+)\\s*\\)`));
            assert.ok(m, `debe existir token rgba ${n}`);
            return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], a: Number(m[4]) };
        };

        const txtCla = parseHex(tok(bCla, '--texto'));
        const txtSuaveCla = parseHex(tok(bCla, '--texto-suave'));
        const supCla = parseHex(tok(bCla, '--superficie'));
        const sup2Cla = parseHex(tok(bCla, '--superficie-2'));
        const translCla = parseHex(tok(bCla, '--superficie-transl'));
        const turqCla = parseHex(tok(bCla, '--turquesa'));
        const turqSuaveCla = rgbaTok(bCla, '--turquesa-suave');

        const txtOsc = parseHex(tok(bOsc, '--texto'));
        const sup2Osc = parseHex(tok(bOsc, '--superficie-2'));
        const translOsc = parseHex(tok(bOsc, '--superficie-transl'));
        const turqOsc = parseHex(tok(bOsc, '--turquesa'));
        const turqSuaveOsc = rgbaTok(bOsc, '--turquesa-suave');

        const paradasBioCla = bioClaro.match(/#[0-9a-f]{6}/gi) || [];
        assert.ok(paradasBioCla.length >= 3);
        for (const h of paradasBioCla) {
            assert.ok(contrasteRgb(txtCla, parseHex(h)) >= 4.5, `texto en .hero-bio claro (${h}) cumple AA`);
        }

        const filaParCla = parseHex('#f8f3ea');
        assert.ok(contrasteRgb(txtCla, filaParCla) >= 4.5, 'día/tema en fila par clara cumple AA');
        assert.ok(contrasteRgb(txtSuaveCla, filaParCla) >= 4.5, 'texto secundario en fila par clara cumple AA');
        assert.ok(contrasteRgb(txtOsc, sup2Osc) >= 4.5, 'píldora de puntaje oscura cumple AA');
        assert.ok(contrasteRgb(txtCla, sup2Cla) >= 4.5, 'píldora de puntaje clara cumple AA');

        const fondoJuegoOsc = mezclar(turqSuaveOsc.rgb, turqSuaveOsc.a, translOsc);
        const fondoJuegoCla = mezclar(turqSuaveCla.rgb, turqSuaveCla.a, translCla);
        assert.ok(contrasteRgb(turqOsc, fondoJuegoOsc) >= 4.5, 'acceso Juego en barra móvil oscura cumple AA');
        assert.ok(contrasteRgb(turqCla, fondoJuegoCla) >= 4.5, 'acceso Juego en barra móvil clara cumple AA');

        const coloresGalCla = [
            tok(bCla, '--acento'),
            tok(bCla, '--turquesa'),
            (extraerBloque(cssLayout, 'html[data-theme="light"] .tono-amatista').match(/--gal-col:\s*(#[0-9a-f]{6})/i) || [])[1],
            (extraerBloque(cssLayout, 'html[data-theme="light"] .tono-coral').match(/--gal-col:\s*(#[0-9a-f]{6})/i) || [])[1],
            tok(bCla, '--dorado'),
        ];
        for (const hex of coloresGalCla) {
            assert.ok(hex, 'cada categoría de galería tiene color válido en tema claro');
            const fg = parseHex(hex);
            const bg = mezclar(fg, 0.08, supCla);
            assert.ok(contrasteRgb(fg, bg) >= 4.5, `píldora .galeria-accion (${hex}) en tema claro cumple AA`);
        }
    });
});

describe('Arte expresivo de Valle Chispa (ronda 3): pieles, biomas, monstruos, efectos y menús', () => {
    it('en arte.js dibuja patrones por piel, biomas detallados, monstruos, Colosos y minimapa respetando presupuestos de caché', () => {
        const codigoArte = leerArchivo('js', 'juego', 'arte.js');
        assert.equal(/shadowBlur\s*=/.test(codigoArte), false, 'arte.js nunca usa shadowBlur');
        assert.equal(/\b(?:bezierCurveTo|arcTo|roundRect)\s*\(/.test(codigoArte), false, 'arte.js solo usa primitivas Canvas 2D universales');

        let offCanvases = 0;
        const crearCtx = () => {
            const noop = () => {};
            const st = { clip: 0, drawImage: 0, gradR: 0, gradL: 0, measure: 0, arcs: 0, lines: 0 };
            return {
                st,
                save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
                setTransform: noop, beginPath: noop, closePath: noop, moveTo: noop,
                quadraticCurveTo: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop,
                setLineDash: noop, clearRect: noop, fillText: noop,
                lineTo() { st.lines++; },
                clip() { st.clip++; },
                drawImage() { st.drawImage++; },
                createRadialGradient() { st.gradR++; return { addColorStop: noop }; },
                createLinearGradient() { st.gradL++; return { addColorStop: noop }; },
                measureText(s) { st.measure++; return { width: String(s).length * 7 }; },
                arc(_x, _y, r) {
                    if (!Number.isFinite(r) || r < 0) throw new RangeError(`arc inválido: ${r}`);
                    st.arcs++;
                },
                ellipse(_x, _y, rx, ry) {
                    if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx < 0 || ry < 0) {
                        throw new RangeError(`ellipse inválida: ${rx}, ${ry}`);
                    }
                },
            };
        };

        const sb = {
            window: {},
            document: {
                createElement(tag) {
                    if (tag !== 'canvas') return null;
                    offCanvases++;
                    const g = crearCtx();
                    return { width: 0, height: 0, getContext: () => g };
                },
            },
            Math, Number, Map, WeakMap,
        };
        vm.runInNewContext(codigoArte, sb);
        const Arte = sb.window.ValleArte;

        // 1) Catálogo completo: las 12 pieles, 12 sombreros, 10 auras, 8 mascotas (con parpadeo de buhito),
        //    cristales en cuadrantes negativos, los 5 monstruos y ambos Colosos con todas sus banderas
        const ctxCatalogo = crearCtx();
        assert.doesNotThrow(() => {
            for (let i = 0; i < Arte.COLORES.length; i++) {
                Arte.dibujarChispin(ctxCatalogo, 0, 0, {
                    id: i + 1, apodo: 'Andino', nivel: 14,
                    colorIdx: i,
                    sombreroIdx: i % Arte.SOMBREROS.length,
                    auraIdx: i % Arte.AURAS.length,
                    mascotaIdx: i % Arte.MASCOTAS.length,
                    hp: i === 2 ? 20 : 100, mhp: 100,
                    flags: i === 3 ? 2 : 0,
                    esYo: true, combo: i === 4 ? 5 : 0,
                    dirX: 0.9, dirY: -0.2, mov: 0.85,
                    emoteTexto: i === 5 ? '¡Hola!' : '',
                    emoteTono: 'saludo',
                }, i === 7 ? 4.52 : 1.8);
            }
            for (const [cx, cy] of [[-500, -470], [500, -470], [-500, 470], [500, 470], [0, 0]]) {
                Arte.dibujarFondoMundo(ctxCatalogo, cx, cy, 390, 420, 1150, 2.2, cx === 0, 0.88);
                Arte.dibujarCristal(ctxCatalogo, cx, cy, 2, 0.15);
            }
            for (let m = 0; m <= 4; m++) {
                for (const fl of [0, 1, 2]) Arte.dibujarMonstruo(ctxCatalogo, -120 + m * 60, -80, m, 35, 80, fl, 2.6);
            }
            for (const dorado of [false, true]) {
                for (const fl of [0, 1, 2, 4, 7]) Arte.dibujarJefe(ctxCatalogo, 0, 0, dorado, 320, 1000, fl, 2.6);
            }
            Arte.dibujarProyectil(ctxCatalogo, -40, 20, 12, -5, true, 1.7);
            const cPrev = { width: 112, height: 112, getContext: () => crearCtx() };
            Arte.dibujarPreviewChispin(cPrev, { color: 'galaxia', sombrero: 'flor', aura: 'constelacion', mascota: 'buhito' }, 4.52);
        });

        // 2) Presupuesto por cuadro en un lienzo de juego real: 0 clip(), 2 offscreen y cachés acotados
        const ctxEscena = crearCtx();
        for (let f = 0; f < 10; f++) {
            const t = f * 0.12;
            Arte.dibujarFondoMundo(ctxEscena, 0, 0, 390, 420, 1150, t, false, 0.9);
            Arte.dibujarChispin(ctxEscena, 0, 0, {
                id: 1, apodo: 'Andino', nivel: 6, colorIdx: 0, sombreroIdx: 6, auraIdx: 1, mascotaIdx: 7,
                hp: 80, mhp: 100, flags: 0, esYo: true, dirX: 1, dirY: 0, mov: 0.7, emoteTexto: '¡Hola!',
            }, t);
            for (let m = 0; m <= 4; m++) Arte.dibujarMonstruo(ctxEscena, m * 20, 10, m, 40, 80, 0, t);
            Arte.dibujarJefe(ctxEscena, 40, -30, true, 400, 1000, 2, t);
            Arte.dibujarMinimapa(ctxEscena, 390, 420, 1150, { x: 0, y: 0 }, new Map(), new Map(), null, false, 72, t);
            Arte.dibujarJoystick(ctxEscena, { activo: true, origenX: 80, origenY: 300, puntaX: 110, puntaY: 290, radio: 52 });
        }
        assert.equal(ctxEscena.st.clip, 0, 'el lienzo principal mantiene 0 llamadas a clip()');
        assert.equal(offCanvases, 2, 'conserva exactamente 2 lienzos offscreen (terreno y minimapa)');
        assert.ok(ctxEscena.st.gradR <= 8, `mantiene gradientes radiales acotados (obtuvo ${ctxEscena.st.gradR})`);
        assert.ok(ctxEscena.st.gradL <= 5, `mantiene gradientes lineales acotados (obtuvo ${ctxEscena.st.gradL})`);
        assert.ok(ctxEscena.st.measure <= 6, `mantiene medidas de texto cacheadas (obtuvo ${ctxEscena.st.measure})`);
    });

    it('en cliente.js renderiza motas de las 5 zonas, chispas direccionales, cortes críticos, luz de nivel y rayos de jefe', () => {
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');
        assert.equal(/shadowBlur\s*=/.test(jsCliente), false, 'cliente.js nunca usa shadowBlur');

        let nowMs = 3000;
        let lineCalls = 0;
        let fillRectCalls = 0;
        let strokeRectCalls = 0;
        let arcCalls = 0;
        let estrellaCalls = 0;
        const rafCola = [];
        let ioCb = null;
        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };

        const ctx = {
            setTransform() {}, save() {}, restore() {}, clearRect() {},
            translate() {}, scale() {}, rotate() {}, beginPath() {}, closePath() {},
            moveTo() {},
            lineTo() { lineCalls++; },
            fill() {}, stroke() {}, setLineDash() {},
            fillRect() { fillRectCalls++; },
            strokeRect() { strokeRectCalls++; },
            fillText() {}, strokeText() {},
        };

        const mapaDom = {
            juegoCanvas: {
                width: 900, height: 560, getContext: () => ctx,
                getBoundingClientRect: () => ({ ...rectEsc }),
                setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {},
            },
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoEntrada: mkEl('div', { hidden: false }),
            juegoTutorial: mkEl('div', { hidden: true }),
            formEntrarJuego: mkEl('form'),
            inputApodoInicial: mkEl('input', { value: 'ChispaFX' }),
            juegoOnline: mkEl('strong'),
            juegoAvisos: mkEl('div'),
            hudPistaInicio: mkEl('div', { hidden: true }),
            juegoCelebracion: mkEl('div', { hidden: true }),
            hudObjetivoCaja: mkEl('div', { hidden: true }),
            hudObjetivoTexto: mkEl('button'),
            hudEmotesCaja: mkEl('div', { hidden: true }),
            btnEmotesAbrir: mkEl('button'),
            emotesBandeja: mkEl('div', { hidden: true }),
            hudHabilidades: mkEl('div', { hidden: true }),
            btnHabImpulso: mkEl('button'),
            btnHabNova: mkEl('button'),
            hudTeclas: mkEl('div', { hidden: true }),
            errorEntrada: mkEl('p', { hidden: true }),
            listaMejoras: mkEl('div'),
            listaAspectos: mkEl('div'),
            listaMisiones: mkEl('div'),
            listaLogros: mkEl('div'),
            listaRankingJuego: mkEl('ol'),
        };

        const sockets = [];
        const FakeWs = crearFakeWsClass(sockets, 1);

        const sb = {
            document: {
                hidden: false, fullscreenElement: null,
                body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
                documentElement: { classList: mkClassList() },
                getElementById: (id) => mapaDom[id] || null,
                querySelector: () => null, querySelectorAll: () => [],
                createElement: (tag) => mkEl(tag),
                createElementNS: (_ns, tag) => mkEl(tag),
                createTextNode: (t) => ({ textContent: String(t) }),
                addEventListener() {},
            },
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1, innerHeight: 844,
            matchMedia: () => ({ matches: false }),
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => nowMs },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5', brillo: '#99f6e4' }],
                SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0,
                arcSeguro() { arcCalls++; return true; },
                dibujarEstrella() { estrellaCalls++; return true; },
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarMinimapa() {}, dibujarJoystick() {}, dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {},
            setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        mapaDom.formEntrarJuego.emit('submit', { preventDefault() {} });
        const ws = sockets[0];
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: true,
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                    zonas: [
                        { id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' },
                        { id: 'bosque', idx: 1, nombre: 'Bosque Brisa', efecto: '+10%', color: '#2dd4c5' },
                        { id: 'forja', idx: 2, nombre: 'Forja Chispa', efecto: '+12%', color: '#fb923c' },
                        { id: 'cima', idx: 3, nombre: 'Cima Estelar', efecto: '-15%', color: '#a78bfa' },
                        { id: 'lago', idx: 4, nombre: 'Lago Cuarzo', efecto: '+25%', color: '#38bdf8' },
                    ],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                    aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                    emotes: [{ id: 'hola', texto: '¡Hola!' }], logros: [], rachaRecompensas: [],
                },
                perfil: {
                    id: 1, apodo: 'ChispaFX', nivel: 5, xp: 10, xpSiguiente: 437, chispas: 90, estilo: 'cazador',
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 5, monstruos: 2 },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        ioCb([{ isIntersecting: true }]);

        // Dispara todos los nuevos efectos de combate, curación, nivel, derrota de jefe y daño recibido
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2, lv: 1,
                me: [0, 0, 80, 100, 0, 0, 0, 3, 1, 0],
                pm: [[2, 'Luna', 6, 0, 0, 0, 0, 2]],
                ps: [[2, 70, 0, 100, 100, 0]],
                ev: [
                    { tipo: 'h', x: 40, y: 10, d: 42, crit: 1, pid: 1 },
                    { tipo: 'd', x: 0, y: 0, pid: 1 },
                    { tipo: 'hl', x: 0, y: -15, v: 24, pid: 1, de: 2 },
                    { tipo: 'lv', x: 0, y: 0, pid: 1, lv: 6, bono: 27 },
                    { tipo: 'jko', x: 20, y: 20, dorado: 1 },
                    { tipo: 't', x: 50, y: 0, r: 80, ms: 600, dorado: 0 },
                    { tipo: 'hd', x: 0, y: -10, d: 15, pid: 1 },
                ],
            }),
        });
        nowMs += 40;
        assert.doesNotThrow(() => {
            for (const fn of rafCola.splice(0, rafCola.length)) fn();
        });
        assert.ok(lineCalls >= 24, `dibuja chispas direccionales, cortes críticos, mira de telégrafo, cruz curativa y rayos de jefe (obtuvo ${lineCalls})`);
        assert.ok(fillRectCalls >= 1, 'dibuja la columna vertical de luz al subir de nivel');
        assert.ok(strokeRectCalls >= 2, 'dibuja el doble marco carmesí suave al recibir daño');
        assert.ok(arcCalls >= 10 && estrellaCalls >= 8, 'dibuja orbe curativo, anillos de efectos y chispas festivas en directo');

        // Recorre las 5 zonas (incluyendo Bosque Brisa con luciérnagas de doble halo) sin errores
        for (const zIdx of [1, 2, 3, 4]) {
            ws.emit('message', { data: JSON.stringify({ t: 'w', on: 2, lv: 0, me: [0, 0, 80, 100, 0, 0, 0, 0, 0, zIdx] }) });
            nowMs += 20;
            assert.doesNotThrow(() => {
                for (const fn of rafCola.splice(0, rafCola.length)) fn();
            });
        }
    });

    it('en juego.php y juego.css integra iconos en pestañas, acabados de menús y contraste AA en tema oscuro y claro', () => {
        const vistaJuego = leerArchivo('vistas', 'secciones', 'juego.php');
        const iconosSvg = leerArchivo('vistas', 'iconos.php');
        const cssBase = leerCss('base.css');
        const cssJuego = leerCss('juego.css');

        // Las 6 pestañas usan iconos válidos del sprite local con aria-hidden="true"
        const mTabs = vistaJuego.match(/class="juego-tabs"[^>]*>([\s\S]*?)<\/div>/);
        assert.ok(mTabs);
        const iconosTabs = [...mTabs[1].matchAll(/<svg class="ic ic-mini" aria-hidden="true"><use href="#(ic-[a-z-]+)"\/><\/svg>/g)].map((m) => m[1]);
        assert.equal(iconosTabs.length, 6, 'las 6 pestañas de progreso muestran icono propio');
        for (const icId of iconosTabs) {
            assert.equal(iconosSvg.includes(`id="${icId}"`), true, `el icono ${icId} existe en iconos.php`);
        }

        // Acabados visuales de arena EN VIVO, barra HUD, panel, atributos, aspectos, ranking y cuenta
        assert.match(extraerBloque(cssJuego, 'body[data-en-vivo="1"] .escenario-juego'), /rgba\(251,\s*191,\s*36/);
        assert.match(extraerBloque(cssJuego, '.barra-hud'), /box-shadow:\s*inset 0 1px 2px/);
        assert.match(extraerBloque(cssJuego, '.juego-panel-progreso::before'), /height:\s*2px;/);
        assert.match(extraerBloque(cssJuego, '.juego-tab[aria-selected="true"] .ic'), /color:\s*var\(--acento\);/);
        assert.match(extraerBloque(cssJuego, '.atributo-chip::before'), /border-radius:\s*50%;/);
        for (let n = 1; n <= 5; n++) {
            assert.match(cssJuego, new RegExp(`\\.atributo-chip:nth-child\\(${n}\\)\\s*\\{\\s*--attr-col:`));
        }
        assert.match(extraerBloque(cssJuego, '.aspecto-card:hover .aspecto-mini-canvas'), /scale\(1\.08\)/);
        assert.match(extraerBloque(cssJuego, '.mision-barra span'), /border-radius:\s*4px;/);
        assert.match(cssJuego, /(?:^|\n)\.logro-card\s*\{\s*border-left:\s*3px solid var\(--borde-fuerte\);/);
        assert.match(extraerBloque(cssJuego, '.ranking-juego-xp'), /border-radius:\s*var\(--radio-pill\);/);
        assert.match(extraerBloque(cssJuego, '.cuenta-bloque'), /border-top:\s*2\.5px solid var\(--borde-fuerte\);/);

        // Sin degradar GPU en HUD
        for (const sel of ['.hud-objetivo', '.hud-zona', '.hud-chispas']) {
            assert.doesNotMatch(extraerBloque(cssJuego, sel), /backdrop-filter/, `${sel} evita backdrop-filter`);
        }

        // Contraste AA verificado en oscuro y claro para píldoras de puntaje y vista previa de aspectos
        for (const [selTema, nombre] of [[':root', 'oscuro'], ['html[data-theme="light"]', 'claro']]) {
            const b = extraerBloque(cssBase, selTema);
            const tok = (k) => (b.match(new RegExp(`${k}:\\s*(#[0-9a-f]{6})`, 'i')) || [])[1];
            const txt = parseHex(tok('--texto'));
            const txtSuave = parseHex(tok('--texto-suave'));
            const turq = parseHex(tok('--turquesa'));
            const sup = parseHex(tok('--superficie'));
            const sup2 = parseHex(tok('--superficie-2'));
            assert.ok(contrasteRgb(txt, sup2) >= 4.5, `.ranking-juego-xp en tema ${nombre} cumple AA`);
            assert.ok(contrasteRgb(txtSuave, sup) >= 4.5, `.aspectos-preview-nota en tema ${nombre} cumple AA`);
            assert.ok(contrasteRgb(turq, sup) >= 4.5, `.aspectos-preview-nota.en-preview en tema ${nombre} cumple AA`);
        }
    });
});

describe('Jugar con otros (ronda 2): rescate con Onda, ola de saludos, equipo en jefe/Destello y seguimiento en radar', () => {
    it('reanima aliados caídos con Onda Chispa aplicando anti-multiboxing, doble enfriamiento tras reconexión y persistencia', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            almacen.cargar();
            const c1 = almacen.crearCuenta('Rescatista', ahora).cuenta;
            const c2 = almacen.crearCuenta('CaidoUno', ahora).cuenta;
            const c3 = almacen.crearCuenta('CaidoDos', ahora).cuenta;
            const c4 = almacen.crearCuenta('OtroHeroe', ahora).cuenta;
            const cClon = almacen.crearCuenta('ClonMismaIP', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.4 });

            const j1 = mundo.unirJugador(c1, ahora, { ipClave: 'ip-1' });
            const j2 = mundo.unirJugador(c2, ahora, { ipClave: 'ip-2' });
            const j3 = mundo.unirJugador(c3, ahora, { ipClave: 'ip-3' });
            const j4 = mundo.unirJugador(c4, ahora, { ipClave: 'ip-4' });
            const jClon = mundo.unirJugador(cClon, ahora, { ipClave: 'ip-1' });
            mundo.monstruos.clear();
            mundo.cristales.clear();

            j1.x = 0; j1.y = 0;
            j2.x = 60; j2.y = 0;
            j3.x = 400; j3.y = 0;
            j4.x = 420; j4.y = 0;
            jClon.x = -400; jClon.y = 0;

            // 1) Rescate legítimo (IP distinta) reanima al instante con 55% HP, premia, avanza meta 'cooperar' y habilita agradecer
            const metaCoop = mundo.generarMetaEquipo(ahora + 100, 'cooperar');
            j2.hp = 0;
            j2.muertoHasta = ahora + 2800;
            const xp1Antes = c1.xpTotal;
            const ch1Antes = c1.chispas;
            mundo.limpiarEventos();

            assert.equal(mundo.usarHabilidad(c1.id, 'nova', ahora + 200).ok, true);
            assert.equal(j2.muertoHasta, 0, 'Onda Chispa reanima inmediatamente al aliado caído');
            assert.equal(j2.hp, Math.round(j2.maxHp * RESCATE_HP_FRAC));
            assert.ok(j2.inmuneHasta > ahora + 200, 'el aliado rescatado recibe inmunidad breve');
            assert.equal(c1.stats.rescates, 1);
            assert.equal(c1.stats.curaciones, 1);
            assert.equal(c1.xpTotal - xp1Antes, RESCATE_XP);
            assert.equal(c1.chispas - ch1Antes, RESCATE_CHISPAS);
            assert.equal(metaCoop.actual, 1, 'rescatar a un compañero avanza la Meta en Equipo cooperar');

            const paq1 = mundo.generarPaquetePara(c1.id, ahora + 200).paquete;
            const paq2 = mundo.generarPaquetePara(c2.id, ahora + 200).paquete;
            assert.equal((paq1.ev || []).some((e) => e.tipo === 'res' && e.pid === c2.id && e.de === c1.id && e.xp === RESCATE_XP), true);
            assert.equal((paq2.ev || []).some((e) => e.tipo === 'res' && e.pid === c2.id && e.de === c1.id), true);

            // El aliado rescatado puede agradecer de inmediato para activar Saludo en equipo
            assert.equal(mundo.enviarEmote(c2.id, 'gracias', ahora + 900), true);
            assert.equal(c1.stats.saludosEquipo, 1);
            assert.equal(c2.stats.saludosEquipo, 1);

            // 2) Anti-abuso: enfriamiento del rescatador sobrevive a desconexión/reconexión rápida
            mundo.quitarJugador(c1.id, ahora + 1200);
            const tRe = ahora + 10500; // Nova ya recargó (9s), pero COOLDOWN_RESCATE_MS (20s) sigue activo
            const j1Re = mundo.unirJugador(c1, tRe, { ipClave: 'ip-1' });
            j1Re.x = 390; j1Re.y = 0;
            j3.hp = 0;
            j3.muertoHasta = tRe + 2500;
            const xpAntesCd = c1.xpTotal;
            mundo.limpiarEventos();
            assert.equal(mundo.usarHabilidad(c1.id, 'nova', tRe + 100).ok, true);
            assert.equal(j3.muertoHasta, 0, 'sigue reanimando al compañero para buena jugabilidad');
            assert.equal(c1.stats.rescates, 1, 'no premia ni suma stats dentro del enfriamiento de 20s tras reconectar');
            assert.equal(c1.xpTotal, xpAntesCd);

            // 3) Anti-abuso: enfriamiento del jugador rescatado (25s) evita farmeo rotando entre distintos rescatadores
            j4.x = 70; j4.y = 0;
            j2.hp = 0;
            j2.muertoHasta = tRe + 2500;
            const xp4Antes = c4.xpTotal;
            assert.equal(mundo.usarHabilidad(c4.id, 'nova', tRe + 200).ok, true);
            assert.equal(j2.muertoHasta, 0);
            assert.equal(c4.stats.rescates, 0, 'no premia rescatar de nuevo al mismo objetivo antes de 25s');
            assert.equal(c4.xpTotal, xp4Antes);

            // 4) Anti-multiboxing: rescatar a un clon de la misma IP tras pasar el cooldown reanima sin dar recompensa
            const tPostCd = ahora + 200 + COOLDOWN_RESCATE_MS + COOLDOWN_RESCATADO_MS;
            j1Re.x = -390; j1Re.y = 0;
            j1Re.ultimaActividadMs = tPostCd;
            jClon.ultimaActividadMs = tPostCd;
            jClon.hp = 0;
            jClon.muertoHasta = tPostCd + 2500;
            const xpAntesClon = c1.xpTotal;
            mundo.limpiarEventos();
            assert.equal(mundo.usarHabilidad(c1.id, 'nova', tPostCd + 100).ok, true);
            assert.equal(jClon.muertoHasta, 0);
            assert.equal(c1.stats.rescates, 1, 'misma IP nunca otorga stats ni premio por rescate');
            assert.equal(c1.xpTotal, xpAntesClon);
            const evClon = mundo.eventos.find((e) => e.tipo === 'res' && e.pid === cClon.id);
            assert.ok(evClon && evClon.xp === undefined && evClon.ch === undefined);

            // 5) Persistencia de stats.rescates en disco
            assert.equal(almacen.guardarAhora(tPostCd + 500), true);
            const a2 = new AlmacenJuego({ carpeta: dir });
            assert.equal(a2.cargar(), true);
            assert.equal(a2.obtenerPorId(c1.id).stats.rescates, 1);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('soporta ola de saludos en grupo (3+), llegada jn_in anti-spam, equipo en Jefe/Destello, sinergia jefe-meta y delta mtt', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const cA = almacen.crearCuenta('Ana', ahora).cuenta;
            const cB = almacen.crearCuenta('Beto', ahora).cuenta;
            const cC = almacen.crearCuenta('Camila', ahora).cuenta;
            const cClon = almacen.crearCuenta('ClonA', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            // 1) Llegada jn_in: se emite al entrar el 2.º jugador, pero NO en reconexión rápida (anti-spam)
            const jA = mundo.unirJugador(cA, ahora, { ipClave: 'ip-a' });
            assert.equal(mundo.eventos.some((e) => e.tipo === 'jn_in'), false, 'el primer jugador en sala vacía no emite llegada');
            mundo.limpiarEventos();
            const jB = mundo.unirJugador(cB, ahora + 100, { ipClave: 'ip-b' });
            assert.equal(mundo.eventos.some((e) => e.tipo === 'jn_in' && e.pid === cB.id), true, 'el 2.º jugador emite efecto visual de llegada');
            mundo.quitarJugador(cB.id, ahora + 200);
            mundo.limpiarEventos();
            const jB2 = mundo.unirJugador(cB, ahora + 500, { ipClave: 'ip-b' });
            assert.equal(mundo.eventos.some((e) => e.tipo === 'jn_in' && e.pid === cB.id), false, 'reconexión rápida no spamea efecto de llegada');

            const jC = mundo.unirJugador(cC, ahora + 600, { ipClave: 'ip-c' });
            const jClon = mundo.unirJugador(cClon, ahora + 700, { ipClave: 'ip-a' });
            mundo.monstruos.clear();
            mundo.cristales.clear();
            jA.x = 0; jA.y = 0;
            jB2.x = 50; jB2.y = 0;
            jC.x = -50; jC.y = 0;
            jClon.x = 20; jClon.y = 20;

            // 2) Ola de saludos en grupo de 3: A y B se saludan, y C también cobra al sumarse 800ms después sin duplicar a A/B
            const xpBAntes = cB.xpTotal;
            const xpCAntes = cC.xpTotal;
            assert.equal(mundo.enviarEmote(cA.id, 'hola', ahora + 1000), true);
            assert.equal(mundo.enviarEmote(cB.id, 'hola', ahora + 1400), true);
            assert.equal(cA.stats.saludosEquipo, 1);
            assert.equal(cB.stats.saludosEquipo, 1);
            const xpBTrasSaludo = cB.xpTotal;
            assert.equal(xpBTrasSaludo - xpBAntes, SALUDO_EQUIPO_XP);

            mundo.limpiarEventos();
            assert.equal(mundo.enviarEmote(cC.id, 'hola', ahora + 2200), true);
            assert.equal(cC.stats.saludosEquipo, 1, 'el 3.er jugador no queda excluido de la ola de saludos');
            assert.equal(cC.xpTotal - xpCAntes, SALUDO_EQUIPO_XP);
            assert.equal(cA.stats.saludosEquipo, 1, 'A no cobra doble');
            assert.equal(cB.stats.saludosEquipo, 1, 'B no cobra doble');
            assert.equal(cB.xpTotal, xpBTrasSaludo);
            const evSal3 = mundo.eventos.find((e) => e.tipo === 'sal' && e.pid === cC.id);
            assert.ok(evSal3 && evSal3.solo1 === 1, 'marca solo1: 1 cuando el aliado ya estaba en enfriamiento');

            // 3) Catálogo público expone minAporte/xp/chispas de Metas y delta mt envía mtt sin alterar la tupla de 5 elementos
            const cat = catalogoPublico();
            assert.equal(cat.metasEquipo[0].minAporte, 2);
            assert.equal(cat.metasEquipo[0].xp, META_EQUIPO_XP);
            assert.equal(cat.metasEquipo[0].chispas, META_EQUIPO_CHISPAS);

            const metaCoop = mundo.generarMetaEquipo(ahora + 2400, 'cooperar');
            const paqMt1 = mundo.generarPaquetePara(cA.id, ahora + 2500).paquete;
            assert.equal(paqMt1.mt.length, 5);
            assert.ok(Number.isInteger(paqMt1.mtt) && paqMt1.mtt >= 118 && paqMt1.mtt <= 120);
            const paqMt2 = mundo.generarPaquetePara(cA.id, ahora + 2600).paquete;
            assert.equal(paqMt2.mt, undefined);
            assert.equal(paqMt2.mtt, undefined, 'mtt solo se envía en deltas de mt');

            // 4) Contador de héroes en Coloso (j[7], anti-multiboxing) y sinergia con Meta en Equipo al vencerlo juntos
            jC.x = 700; jC.y = 0; // lejos del jefe
            const jefe = mundo.generarJefe(ahora + 2700);
            jB2.x = 700; jB2.y = 0;
            // Solo A + ClonA (misma IP) cerca del jefe -> cuenta 1 héroe único -> j mantiene longitud 7
            const paqJSolo = mundo.generarPaquetePara(cA.id, ahora + 2750).paquete;
            assert.equal(paqJSolo.j.length, 7, 'misma IP no infla el contador de héroes en el Coloso');

            jB2.x = 60; jB2.y = 0;
            const paqJDuo = mundo.generarPaquetePara(cA.id, ahora + 2800).paquete;
            assert.equal(paqJDuo.j.length, 8);
            assert.equal(paqJDuo.j[7], 2, 'muestra ×2 héroes de IP distinta luchando contra el Coloso');

            // Vencer al Coloso en equipo aporta +2 a la Meta en Equipo 'cooperar'
            const actualAntesJefe = metaCoop.actual;
            mundo._danarJefe(80, cA, jA, ahora + 2850, true);
            jefe.hp = 40;
            mundo._danarJefe(80, cB, jB2, ahora + 2900, true);
            assert.equal(mundo.jefe, null);
            assert.equal(metaCoop.actual, Math.min(metaCoop.meta, actualAntesJefe + 2), 'vencer al Coloso en equipo impulsa la meta cooperativa');

            // 5) Contador de equipo en Destello de Zona (dz[4], anti-multiboxing)
            const d = mundo.generarDestello(ahora + 3000, 'bosque');
            jA.x = d.x; jA.y = d.y;
            jClon.x = d.x + 10; jClon.y = d.y;
            jB2.x = 400; jB2.y = 400;
            mundo.tick(50, ahora + 3050);
            const paqDzSolo = mundo.generarPaquetePara(cA.id, ahora + 3050).paquete;
            assert.equal(paqDzSolo.dz.length, 4, 'misma IP dentro del Destello no activa indicador ×2');

            jB2.x = d.x + 20; jB2.y = d.y;
            mundo.tick(50, ahora + 3100);
            const paqDzDuo = mundo.generarPaquetePara(cA.id, ahora + 3100).paquete;
            assert.equal(paqDzDuo.dz.length, 5);
            assert.equal(paqDzDuo.dz[4], 2, 'reporta ×2 jugadores de IP distinta dentro del Destello');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('en arte.js dibuja insignia + RESCATAR, marco de compañero seguido, Destello ×2 y anillo dorado en minimapa sin romper cachés', () => {
        const codigoArte = fs.readFileSync(path.join(__dirname, '..', 'js', 'juego', 'arte.js'), 'utf8');
        assert.equal(/shadowBlur\s*=/.test(codigoArte), false);
        assert.equal(/\b(?:bezierCurveTo|arcTo|roundRect)\s*\(/.test(codigoArte), false);

        const textos = [];
        const arcs = [];
        let offCanvases = 0;
        const crearCtx = () => {
            const noop = () => {};
            return {
                clipCount: 0,
                save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
                beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
                quadraticCurveTo: noop, fill: noop, stroke: noop, fillRect: noop, strokeRect: noop,
                setLineDash: noop, clearRect: noop, drawImage: noop,
                clip() { this.clipCount++; },
                measureText: (s) => ({ width: String(s).length * 7 }),
                fillText(txt) { textos.push(String(txt)); },
                arc(x, y, r) {
                    if (!Number.isFinite(r) || r < 0) throw new RangeError(`arc inválido: ${r}`);
                    arcs.push({ x, y, r });
                },
                ellipse(_x, _y, rx, ry) {
                    if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx < 0 || ry < 0) throw new RangeError('ellipse inválida');
                },
            };
        };

        const sb = {
            window: {},
            document: {
                createElement(tag) {
                    if (tag !== 'canvas') return null;
                    offCanvases++;
                    const g = crearCtx();
                    return { width: 0, height: 0, getContext: () => g };
                },
            },
            Math, Number, Map, WeakMap,
        };
        vm.runInNewContext(codigoArte, sb);
        const Arte = sb.window.ValleArte;
        const ctx = crearCtx();

        assert.doesNotThrow(() => {
            Arte.dibujarChispin(ctx, 0, 0, {
                id: 2, apodo: 'Luna', nivel: 6, colorIdx: 0, sombreroIdx: 1, auraIdx: 0, mascotaIdx: 0,
                hp: 0, mhp: 100, flags: 1, esYo: false, puedeRescatar: true,
            }, 1.5);
            Arte.dibujarChispin(ctx, 0, 0, {
                id: 3, apodo: 'Mateo', nivel: 7, colorIdx: 1, sombreroIdx: 2, auraIdx: 1, mascotaIdx: 1,
                hp: 100, mhp: 100, flags: 0, esYo: false, seguido: true,
            }, 1.5);
            Arte.dibujarDestelloZona(ctx, -500, -470, '#2dd4c5', 12, 1.5, 2);
        });
        assert.equal(textos.includes('+ RESCATAR'), true, 'muestra insignia clara de rescate sobre aliado caído');
        assert.equal(textos.includes('DESTELLO ×2 · 12s'), true, 'muestra contador cooperativo en la baliza de Destello');

        arcs.length = 0;
        Arte.dibujarMinimapa(ctx, 390, 420, 1150, { x: 0, y: 0 }, new Map(), new Map(), null, false, 72, 1.0, null, 0, null, null, [300, -250]);
        assert.ok(arcs.some((a) => Math.abs(a.r - 2.3) < 0.01), 'minimapa marca con punto y anillo dorado al compañero seguido');
        assert.equal(ctx.clipCount, 0, 'el lienzo principal sigue con 0 llamadas a clip()');
        assert.ok(offCanvases <= 2);
    });

    it('en juego.php, juego.css y cliente.js integra rescate, seguimiento en sala/radar, calificación/tiempo de Meta y contraste AA', () => {
        const vistaJuego = leerArchivo('vistas', 'secciones', 'juego.php');
        const cssBase = leerCss('base.css');
        const cssJuego = leerCss('juego.css');
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');

        // Contratos fijos HTML y salud CSS
        assert.equal((vistaJuego.match(/class="vacio-juego"/g) || []).length, 5, 'mantiene 5 estados vacíos');
        assert.match(vistaJuego, /id="juegoSalaResumen"[^>]*\bhidden\b/);
        assert.match(extraerBloque(cssJuego, '.btn-seguir-aliado'), /min-height:\s*44px/);
        assert.match(extraerBloque(cssJuego, '.sala-jugador-item'), /flex-wrap:\s*wrap/);
        assert.doesNotMatch(extraerBloque(cssJuego, '.hud-meta.calificado'), /backdrop-filter/);
        assert.doesNotMatch(extraerBloque(cssJuego, '.hud-meta.urgente'), /backdrop-filter/);

        // Contraste AA verificado en oscuro y claro para nuevos controles multijugador
        for (const [selTema, nombre] of [[':root', 'oscuro'], ['html[data-theme="light"]', 'claro']]) {
            const b = extraerBloque(cssBase, selTema);
            const tok = (k) => (b.match(new RegExp(`${k}:\\s*(#[0-9a-f]{6})`, 'i')) || [])[1];
            const txt = parseHex(tok('--texto'));
            const txtSuave = parseHex(tok('--texto-suave'));
            const sup = parseHex(tok('--superficie'));
            const sup2 = parseHex(tok('--superficie-2'));
            const dorado = parseHex(tok('--dorado'));
            const tintaSeg = nombre === 'oscuro' ? parseHex('#140a02') : parseHex('#ffffff');
            assert.ok(contrasteRgb(txtSuave, sup) >= 4.5, `.juego-sala-resumen en tema ${nombre} cumple AA`);
            assert.ok(contrasteRgb(txt, sup2) >= 4.5, `.btn-seguir-aliado en tema ${nombre} cumple AA`);
            assert.ok(contrasteRgb(tintaSeg, dorado) >= 4.5, `.btn-seguir-aliado.activo en tema ${nombre} cumple AA`);
        }
        assert.ok(contrasteHex('#a7f3d0', '#0b0e17') >= 4.5, '.hud-meta.calificado cumple AA');
        assert.ok(contrasteHex('#ffe4e6', '#0b0e17') >= 4.5, '.hud-meta.urgente cumple AA');

        // Simulación cliente.js: llegada, Coloso ×3, Destello ×2, Meta calificación/cuenta atrás, Seguir, Rescate y ¡GG!
        let nowMs = 5000;
        const textosCanvas = [];
        const guias = [];
        const chispinesDib = [];
        let segMinimap = null;
        let dzEquipoDib = 0;
        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const ctx = {
            setTransform() {}, save() {}, restore() {}, clearRect() {},
            translate() {}, scale() {}, rotate() {}, beginPath() {}, closePath() {},
            moveTo() {}, lineTo() {}, fill() {}, stroke() {}, setLineDash() {}, strokeRect() {},
            fillText(txt) { textosCanvas.push(String(txt)); },
            strokeText() {},
        };

        const juegoOnlineChip = mkEl('button');
        const juegoSalaPanel = mkEl('div', { hidden: true });
        const juegoSalaResumen = mkEl('p', { hidden: true });
        const listaSalaJuego = mkEl('ul');
        const hudJefeNombre = mkEl('div');
        const hudObjetivoTexto = mkEl('button');
        const hudMetaChip = mkEl('button', { hidden: true });
        const metaEquipoCaja = mkEl('div', { hidden: true });
        const btnSaludoRapido = mkEl('button', { hidden: true });
        const btnHabNova = mkEl('button');
        const juegoAvisos = mkEl('div');
        const tabMejoras = mkEl('button', { dataset: { tab: 'mejoras' } });
        const tabMisiones = mkEl('button', { dataset: { tab: 'misiones' } });

        const mapaDom = {
            juegoCanvas: {
                width: 900, height: 560, getContext: () => ctx,
                getBoundingClientRect: () => ({ ...rectEsc }),
                setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {},
            },
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoOnline: mkEl('strong'),
            juegoOnlineChip,
            juegoSalaPanel,
            juegoSalaTitulo: mkEl('strong'),
            juegoSalaResumen,
            listaSalaJuego,
            btnRefrescarSala: mkEl('button'),
            hudJefeEspera: mkEl('div'),
            hudJefeReloj: mkEl('strong'),
            hudJefeBarraCaja: mkEl('div', { hidden: true }),
            hudJefeNombre,
            hudJefeBarra: mkEl('span'),
            hudJefeHp: mkEl('small'),
            hudObjetivoCaja: mkEl('div', { hidden: true }),
            hudObjetivoTexto,
            hudMetaChip,
            metaEquipoCaja,
            btnSaludoRapido,
            btnHabNova,
            btnHabImpulso: mkEl('button'),
            juegoAvisos,
            juegoEntrada: mkEl('div', { hidden: false }),
            juegoTutorial: mkEl('div', { hidden: true }),
            formEntrarJuego: mkEl('form'),
            inputApodoInicial: mkEl('input', { value: 'Mateo' }),
            hudEmotesCaja: mkEl('div', { hidden: true }),
            btnEmotesAbrir: mkEl('button'),
            emotesBandeja: mkEl('div', { hidden: true }),
            hudHabilidades: mkEl('div', { hidden: true }),
            hudTeclas: mkEl('div', { hidden: true }),
            hudPistaInicio: mkEl('div', { hidden: true }),
            juegoCelebracion: mkEl('div', { hidden: true }),
            celebracionTitulo: mkEl('strong'),
            celebracionSub: mkEl('span'),
            errorEntrada: mkEl('p', { hidden: true }),
            listaMejoras: mkEl('div'),
            listaAspectos: mkEl('div'),
            listaMisiones: mkEl('div'),
            listaLogros: mkEl('div'),
            listaRankingJuego: mkEl('ol'),
            cofreDiarioCaja: mkEl('div'),
            rachaCalendario: mkEl('div'),
            resumenRacha: mkEl('div'),
        };

        const sockets = [];
        const rafCola = [];
        let ioCb = null;
        const FakeWs = crearFakeWsClass(sockets, 1);

        const sb = {
            document: {
                hidden: false, fullscreenElement: null,
                body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
                documentElement: { classList: mkClassList() },
                getElementById: (id) => mapaDom[id] || null,
                querySelector: () => null,
                querySelectorAll: (sel) => (sel === '.juego-tab' ? [tabMejoras, tabMisiones] : []),
                createElement: (tag) => mkEl(tag),
                createElementNS: (_ns, tag) => mkEl(tag),
                createTextNode: (t) => ({ textContent: String(t) }),
                addEventListener() {},
            },
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1,
            innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {} },
            performance: { now: () => nowMs },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5', hex2: '#0f766e' }],
                SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0, arcSeguro() {},
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarJoystick() {}, dibujarJefe() {},
                dibujarIndicadorJefe() {}, dibujarIndicadorDestello() {},
                dibujarDestelloZona(_c, _x, _y, _col, _seg, _t, eq) { dzEquipoDib = eq || 0; },
                dibujarChispin(_c, _x, _y, opts) { chispinesDib.push({ id: opts.id, puedeRescatar: Boolean(opts.puedeRescatar), seguido: Boolean(opts.seguido) }); },
                dibujarIndicadorAliados(_c, _w, _h, _cx, _cy, ax, ay, etq, col) { guias.push({ ax, ay, etq, col }); },
                dibujarMinimapa(_c, _w, _h, _r, _yo, _rem, _mon, _j, _lv, _hud, _t, _dz, _m, _lej, _pings, seg) {
                    segMinimap = Array.isArray(seg) ? [...seg] : seg;
                },
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {}, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean, Date,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        mapaDom.formEntrarJuego.emit('submit', { preventDefault() {} });
        const ws = sockets[0];
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false,
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                    zonas: [
                        { id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' },
                        { id: 'bosque', idx: 1, nombre: 'Bosque Brisa', efecto: '+10%', color: '#2dd4c5' },
                    ],
                    bonoEquipo: [
                        { aliados: 0, xpMult: 1, danioMult: 1, etiqueta: '' },
                        { aliados: 1, xpMult: 1.1, danioMult: 1.05, etiqueta: 'Equipo +10% XP' },
                    ],
                    metasEquipo: [{ id: 'cristales', idx: 0, titulo: 'Cosecha en equipo', desc: 'Recojan cristales entre todos', minAporte: 2, xp: 40, chispas: 18 }],
                    aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                    emotes: [{ id: 'hola', texto: '¡Hola!' }, { id: 'gracias', texto: '¡Gracias!' }, { id: 'gg', texto: '¡GG!' }],
                    logros: [], rachaRecompensas: [{ dia: 1, chispas: 15, xp: 0, etiqueta: '+15 ✨' }],
                },
                perfil: {
                    id: 1, apodo: 'Mateo', nivel: 5, xp: 20, xpSiguiente: 437, chispas: 80, estilo: null,
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 5, monstruos: 2, zonasVistas: ['plaza'] },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        ioCb([{ isIntersecting: true }]);

        // 1) Transición de 1 -> 2 conectados avisa llegada y jn_in cercano ofrece saludar en 1 toque
        ws.emit('message', { data: JSON.stringify({ t: 'w', on: 1, me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0] }) });
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 1, 0],
                pm: [[2, 'Luna', 6, 0, 0, 0, 0, 2]],
                ps: [[2, 70, 0, 100, 100, 0]],
                ev: [{ tipo: 'jn_in', x: 70, y: 0, pid: 2 }],
            }),
        });
        assert.equal(juegoAvisos.children.some((n) => n.textContent.includes('Llegó un compañero')), true);
        assert.equal(btnSaludoRapido.hidden, false);
        assert.equal(btnSaludoRapido.textContent, '¡Hola Luna!');

        // 2) Meta en Equipo muestra tiempo urgente y calificación; luego pasa a calificado
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 1, 0],
                mt: [0, 6, 18, 2, 1],
                mtt: 18,
            }),
        });
        assert.equal(hudMetaChip.textContent, 'Meta 6/18 · ×2 · 18s');
        assert.equal(hudMetaChip.classList.contains('urgente'), true);
        assert.equal(hudMetaChip.classList.contains('calificado'), false);
        tabMisiones.click();
        assert.match(metaEquipoCaja.children[2].textContent, /Tu aporte: 1\/2.*te falta 1/);

        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 1, 0],
                mt: [0, 7, 18, 2, 2],
                mtt: 40,
            }),
        });
        assert.equal(hudMetaChip.textContent, 'Meta 7/18 · ×2');
        assert.equal(hudMetaChip.classList.contains('calificado'), true);
        assert.equal(hudMetaChip.classList.contains('urgente'), false);
        assert.equal(metaEquipoCaja.classList.contains('calificado'), true);
        assert.match(metaEquipoCaja.children[2].textContent, /¡Calificado! Tu aporte: 2/);

        // 3) Coloso ×3 y Destello ×2 reflejados en HUD y lienzo
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 3,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 2, 0],
                j: [88, 0, 0, 0, 500, 1000, 0, 3],
            }),
        });
        assert.equal(hudJefeNombre.textContent, 'Coloso Umbral · ×3');

        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 3,
                me: [-500, -470, 100, 100, 0, 0, 0, 0, 1, 1],
                dz: [1, -500, -470, 14, 2],
            }),
        });
        assert.match(hudObjetivoTexto.textContent, /Destello ×2/);
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.equal(dzEquipoDib, 2, 'pasa el número de jugadores en equipo al dibujo del Destello');

        // 4) Sala muestra resumen y botón Seguir (hijo índice 3); seguir guía flecha y minimapa
        juegoOnlineChip.click();
        ws.emit('message', {
            data: JSON.stringify({
                t: 'sala',
                sala: {
                    total: 2,
                    jugadores: [
                        { id: 1, apodo: 'Mateo', nivel: 5, color: 'turquesa', zonaIdx: 0, estilo: null, cerca: false, pausado: false },
                        { id: 2, apodo: 'Luna', nivel: 6, color: 'turquesa', zonaIdx: 1, estilo: 'guardian', cerca: false, pausado: false },
                    ],
                },
            }),
        });
        assert.equal(juegoSalaResumen.hidden, false);
        assert.match(juegoSalaResumen.textContent, /Seguir/);
        const btnSeguirLuna = listaSalaJuego.children[1].children[3];
        assert.ok(btnSeguirLuna && btnSeguirLuna.textContent === 'Seguir');
        btnSeguirLuna.click();
        assert.equal(listaSalaJuego.children[1].children[3].textContent, 'Siguiendo');
        assert.equal(listaSalaJuego.children[1].children[3].attrs['aria-pressed'], 'true');

        guias.length = 0;
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0],
                ps: [[2, 420, 0, 100, 100, 0]],
            }),
        });
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.equal(guias.length, 1);
        assert.equal(guias[0].etq, 'Luna');
        assert.equal(guias[0].col, '#fde047');
        assert.deepEqual(segMinimap, [420, 0], 'minimapa recibe la posición del compañero seguido');

        // 5) Aliado caído cercano enciende Onda y marca puedeRescatar; evento res muestra texto y botón ¡Gracias!
        chispinesDib.length = 0;
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0],
                ps: [[2, 70, 0, 0, 100, 1]],
            }),
        });
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.equal(btnHabNova.classList.contains('aliado-herido'), true, 'aliado caído cercano ilumina Onda Chispa');
        assert.equal(chispinesDib.some((c) => c.id === 2 && c.puedeRescatar), true);

        textosCanvas.length = 0;
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 1, 0],
                ps: [[2, 70, 0, 55, 100, 0]],
                ev: [
                    { tipo: 'res', x: 70, y: 0, pid: 2, de: 1, xp: 14, ch: 4 },
                    { tipo: 'res', x: 0, y: 0, pid: 1, de: 2 },
                ],
            }),
        });
        assert.equal(btnSaludoRapido.textContent, '¡Gracias Luna!', 'al ser rescatado ofrece agradecer en 1 toque');
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.equal(textosCanvas.some((t) => t.includes('¡Rescate! +14 XP · +4 ✨')), true);
        assert.equal(textosCanvas.some((t) => t.includes('¡Rescatado por Luna!')), true);

        // 6) Victoria cooperativa en Coloso ofrece botón rápido ¡GG en equipo!
        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 1, 0],
                ev: [{ tipo: 'jwin', x: 0, y: 0, pid: 1, xp: 207, ch: 52, eq: 2 }],
            }),
        });
        assert.equal(btnSaludoRapido.textContent, '¡GG en equipo!');
    });
});

describe('Tema oscuro, tableta, escritorio y móvil apaisado (acabado a medida por pantalla)', () => {
    it('eleva capas flotantes, matiza tarjetas, hunde campos editables y corrige botones deshabilitados en tema oscuro con contraste AA', () => {
        const cssBase = leerCss('base.css');
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');

        // Tarjetas de comunidad/contacto con matiz direccional, chip neutro legible y capas flotantes elevadas en oscuro
        assert.match(extraerBloque(cssLayout, '.comunidad-vitrina .chip-neutro'), /background:\s*var\(--superficie\);/);
        assert.match(extraerBloque(cssLayout, '.canal-tarjeta'), /linear-gradient\(135deg,\s*var\(--superficie-2\)/);
        assert.match(extraerBloque(cssLayout, '.btn-contacto'), /linear-gradient\(135deg,\s*var\(--superficie-2\)/);
        assert.match(extraerBloque(cssLayout, '.contacto-grupo:last-child .btn-contacto'), /var\(--turquesa\)/);
        assert.match(extraerBloque(cssLayout, '.modal-donacion-caja'), /radial-gradient\(/);
        assert.match(extraerBloque(cssLayout, '.modal-donacion-caja::before'), /height:\s*3px;/);
        assert.match(extraerBloque(cssLayout, '.btn-volver-arriba'), /background:\s*var\(--superficie-2\);/);
        assert.match(extraerBloque(cssLayout, '.toast-aviso'), /background:\s*var\(--superficie-2\);/);
        assert.match(extraerBloque(cssLayout, 'html[data-theme="light"] .btn-volver-arriba:not(:hover),\nhtml[data-theme="light"] .toast-aviso'), /background:\s*var\(--superficie\);/);

        // Campos de texto hundidos en oscuro y cascada corregida para botones deshabilitados dentro del panel de juego
        const inpOsc = extraerBloque(cssJuego, '.juego-form input,\n.cuenta-form input');
        assert.match(inpOsc, /background:\s*var\(--fondo-elevado\);/);
        assert.match(inpOsc, /inset 0 2px 5px/);
        assert.match(extraerBloque(cssJuego, 'html[data-theme="light"] .juego-form input,\nhtml[data-theme="light"] .cuenta-form input'), /background:\s*var\(--superficie-2\);/);
        assert.match(cssJuego, /html\[data-theme="light"\]\s+\.juego-form input:focus[\s\S]*border-color:\s*var\(--turquesa\);/);
        assert.match(extraerBloque(cssJuego, '.juego-panel-progreso .btn-secundario:not(:disabled):hover'), /color-mix\(in srgb,\s*var\(--acento\)/);
        assert.match(extraerBloque(cssJuego, '.juego-panel-progreso .btn:disabled'), /background:\s*var\(--superficie-2\);[\s\S]*color:\s*var\(--texto-suave\);/);

        // Verificación matemática de contraste WCAG AA (>= 4.5:1) para todas las superficies oscuras nuevas
        const bOsc = extraerBloque(cssBase, ':root');
        const tok = (k) => (bOsc.match(new RegExp(`${k}:\\s*(#[0-9a-f]{6})`, 'i')) || [])[1];
        const txtOsc = parseHex(tok('--texto'));
        const txtSuaveOsc = parseHex(tok('--texto-suave'));
        const acentoOsc = parseHex(tok('--acento'));
        const turqOsc = parseHex(tok('--turquesa'));
        const elevOsc = parseHex(tok('--fondo-elevado'));
        const supOsc = parseHex(tok('--superficie'));
        const sup2Osc = parseHex(tok('--superficie-2'));
        const sup3Osc = parseHex(tok('--superficie-3'));

        assert.ok(contrasteRgb(txtOsc, elevOsc) >= 4.5, 'texto de campos hundidos en oscuro cumple AA');
        assert.ok(contrasteRgb(txtSuaveOsc, elevOsc) >= 4.5, 'placeholder de campos hundidos en oscuro cumple AA');
        assert.ok(contrasteRgb(txtOsc, sup2Osc) >= 4.5, 'toast flotante oscuro cumple AA');
        assert.ok(contrasteRgb(acentoOsc, sup2Osc) >= 4.5, 'botón volver arriba oscuro cumple AA');
        assert.ok(contrasteRgb(txtOsc, mezclar(acentoOsc, 0.12, sup3Osc)) >= 4.5, 'hover de botón secundario en panel oscuro cumple AA');
        assert.ok(contrasteRgb(txtSuaveOsc, supOsc) >= 4.5, 'chip neutro elevado en vitrina oscura cumple AA');
        assert.ok(contrasteRgb(acentoOsc, mezclar(acentoOsc, 0.15, sup2Osc)) >= 4.5, 'elemento activo en dock de tableta oscuro cumple AA');
        assert.ok(contrasteRgb(turqOsc, mezclar(turqOsc, 0.15, sup2Osc)) >= 4.5, 'acceso Juego en dock de tableta oscuro cumple AA');
    });

    it('afina tableta (640-899 px) y escritorio (>= 900 px) sin cortes en Comunidad, reloj, pestañas, atajos ni auras', () => {
        const cssLayout = leerArchivo('css', 'layout.css');
        const cssJuego = leerArchivo('css', 'juego.css');

        // Tableta: dock proporcionado con Comunidad holgada y elevación oscura, reloj agrupado al centro, regalo único completo
        const m640 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*640px\)\s*\{/);
        assert.match(m640, /\.regalo:only-child\s*\{[^}]*grid-column:\s*1 \/ -1/s);

        const tabLayout = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*640px\)\s*and\s*\(max-width:\s*899px\)\s*\{/);
        assert.match(tabLayout, /\.barra-inferior\s*\{[^}]*grid-template-columns:[^;]*1\.32fr/s, 'reserva ancho extra a Comunidad en el dock de tableta');
        assert.match(tabLayout, /html\[data-theme="dark"\]\s+\.barra-inferior\s*\{[^}]*background:\s*var\(--superficie-2\)/s);
        assert.match(tabLayout, /\.nav-movil-item\s*\{[^}]*white-space:\s*nowrap/s);
        assert.match(tabLayout, /\.reloj-panel\s*\{[^}]*grid-template-rows:\s*1fr auto 1fr/s, 'centra verticalmente el bloque de reloj junto a la caja del directo');
        assert.match(tabLayout, /\.reloj-encabezado\s*\{[^}]*align-self:\s*end/s);
        assert.match(tabLayout, /\.reloj-fecha\s*\{[^}]*align-self:\s*start/s);

        // Tableta en Valle Chispa: las 6 pestañas visibles en rejilla 3×2 y 8 mascotas sin hueco final
        const tabJuego = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*640px\)\s*and\s*\(max-width:\s*899px\)\s*\{/);
        assert.match(tabJuego, /\.juego-tabs\s*\{[^}]*display:\s*grid[^}]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s);
        assert.match(tabJuego, /\.aspectos-rejilla\s*\{[^}]*repeat\(6,\s*minmax\(0,\s*1fr\)\)/s);
        assert.match(tabJuego, /\.aspecto-card:nth-last-child\(2\):nth-child\(3n \+ 1\),\s*\.aspecto-card:last-child:nth-child\(3n \+ 2\)\s*\{[^}]*grid-column:\s*span 3/s);

        // Escritorio: cabina agrupada sin hueco offline, tabla flush al fondo, HUD panorámico, 6 pestañas a 900-1059 px,
        // 10 auras equilibradas y teclas Espacio/E sin recortar en los botones circulares
        const esc900 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*900px\)\s*\{/);
        assert.match(esc900, /\.hero-identidad\s+\.hero-ctas\s*\{[^}]*margin-top:\s*auto/s);
        assert.match(esc900, /\.cabina-tarjeta\s*\{[^}]*justify-content:\s*flex-start/s);
        assert.match(esc900, /\.cabina-tarjeta\s+\.cabina-hoy\s*\{[^}]*margin-top:\s*auto/s);
        assert.match(esc900, /\.tabla-agenda\s*\{[^}]*height:\s*100%/s);

        const juego900 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*900px\)\s*\{/);
        assert.match(juego900, /\.hud-barras\s*\{[^}]*width:\s*136px/s);
        assert.match(juego900, /\.hud-centro\s*\{[^}]*340px/s);
        assert.match(juego900, /\.aspecto-card:nth-last-child\(2\):nth-child\(4n \+ 1\),\s*\.aspecto-card:last-child:nth-child\(4n \+ 2\)\s*\{[^}]*grid-column:\s*span 2/s);

        const juego900a1059 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*900px\)\s*and\s*\(max-width:\s*1059px\)\s*\{/);
        assert.match(juego900a1059, /\.juego-tab\s*\{[^}]*padding:\s*7px 9px/s);

        assert.match(extraerBloque(cssJuego, '.hab-cd'), /border-radius:\s*50%;/);
        const teclas900 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*900px\)\s*and\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)\s*\{/);
        assert.match(teclas900, /\.btn-habilidad\s*\{[^}]*overflow:\s*visible/s);
        assert.match(teclas900, /\.btn-habilidad\s+\.hab-tecla\s*\{[^}]*top:\s*-8px[^}]*translateX\(-50%\)/s);
    });

    it('ajusta móvil apaisado al alto útil real con respaldos vh, sin desborde de Miércoles ni choques en celebraciones y minimapa', () => {
        const cssLayout = leerArchivo('css', 'layout.css');
        const cssJuego = leerArchivo('css', 'juego.css');

        // Layout apaisado: barra inferior oscura limpia, periodos/pie compactos, respaldo vh en QR y Miércoles+HOY sin desbordar
        const apLayout = extraerBloqueMedia(cssLayout, /@media\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(apLayout, /html\[data-theme="dark"\]\s+\.barra-inferior\s*\{[^}]*background:\s*var\(--superficie-transl\)/s);
        assert.match(apLayout, /\.periodos\s+button\s*\{[^}]*min-height:\s*36px/s);
        assert.match(apLayout, /\.pie-enlaces\s+a\s*\{[^}]*min-height:\s*36px/s);
        assert.match(apLayout, /\.modal-donacion-caja\s+\.qr-imagen\s*\{[^}]*50vh[^}]*50dvh/s);

        const ap560 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*560px\)\s*and\s*\(max-width:\s*639px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(ap560, /\.comunidad-hub\s*\{[^}]*grid-template-columns:/s);
        assert.match(ap560, /\.rankings,[\s\S]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);

        const ap600 = extraerBloqueMedia(cssLayout, /@media\s*\(min-width:\s*600px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(ap600, /\.dia-celda\s*\{[^}]*font-size:\s*0\.82rem[^}]*flex-wrap:\s*wrap/s);
        assert.match(ap600, /\.reloj-encabezado,[\s\S]*align-self:\s*auto/s);

        // Juego apaisado: arena entera entre barras, pestañas en 1 fila, celebración despejada, respaldo vh y teléfonos >= 900 px
        assert.match(extraerBloque(cssJuego, '.escenario-juego'), /height:\s*min\(64vh,\s*500px\);[\s\S]*height:\s*min\(64svh,\s*500px\);/);

        const apJuego = extraerBloqueMedia(cssJuego, /@media\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(apJuego, /\.escenario-juego\s*\{[^}]*100vh - var\(--barra-altura\) - var\(--nav-movil-altura\)[^}]*100svh - var\(--barra-altura\) - var\(--nav-movil-altura\)/s);
        assert.match(apJuego, /\.hab-tecla\s*\{[^}]*display:\s*none/s);
        assert.match(apJuego, /\.juego-celebracion\s*\{[^}]*top:\s*44%/s);
        assert.match(apJuego, /\.juego-tabs\s*\{[^}]*display:\s*flex/s);
        assert.match(apJuego, /\.subtab-btn\s*\{[^}]*min-height:\s*36px/s);
        assert.match(apJuego, /\.racha-dia\s*\{[^}]*min-height:\s*44px/s);

        const ap560Juego = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*560px\)\s*and\s*\(max-width:\s*639px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(ap560Juego, /\.aspecto-card:last-child:nth-child\(3n \+ 1\)\s*\{[^}]*grid-column:\s*1 \/ -1/s);

        const ap440 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*640px\)\s*and\s*\(min-height:\s*440px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(ap440, /\.hud-objetivo-fila\s*\{[^}]*calc\(100% - 102px\)/s);

        const ap900Juego = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*900px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)\s*\{/);
        assert.match(ap900Juego, /\.escenario-juego\s*\{[^}]*100vh - var\(--barra-altura\) - 18px[^}]*100svh - var\(--barra-altura\) - 18px/s);
    });

    it('separa el foco de entradas de Valle Chispa en tema oscuro y claro respetando cascada y contraste AA', () => {
        const cssBase = leerArchivo('css', 'base.css');
        const cssJuego = leerArchivo('css', 'juego.css');

        const focoOscuro = extraerBloque(cssJuego, '.juego-form input:focus,\n.cuenta-form input:focus');
        assert.match(focoOscuro, /border-color:\s*var\(--turquesa\);/);
        assert.match(focoOscuro, /box-shadow:\s*0 0 0 3px var\(--turquesa-suave\);/);

        const focoClaro = extraerBloque(cssJuego, 'html[data-theme="light"] .juego-form input:focus,\nhtml[data-theme="light"] .cuenta-form input:focus');
        assert.match(focoClaro, /border-color:\s*var\(--turquesa\);/);
        assert.match(focoClaro, /box-shadow:\s*0 0 0 3px var\(--turquesa-suave\);/);

        const idxBaseClaro = cssJuego.indexOf('html[data-theme="light"] .juego-form input,\nhtml[data-theme="light"] .cuenta-form input');
        const idxFocoClaro = cssJuego.indexOf('html[data-theme="light"] .juego-form input:focus,\nhtml[data-theme="light"] .cuenta-form input:focus');
        assert.ok(idxBaseClaro >= 0 && idxFocoClaro > idxBaseClaro, 'el foco claro debe ir después de la regla base clara para ganar en la cascada');

        const bClaro = extraerBloque(cssBase, 'html[data-theme="light"]');
        const tokClaro = (k) => (bClaro.match(new RegExp(`${k}:\\s*(#[0-9a-f]{6})`, 'i')) || [])[1];
        const sup2Claro = parseHex(tokClaro('--superficie-2'));
        assert.ok(contrasteRgb(parseHex(tokClaro('--texto')), sup2Claro) >= 4.5, 'texto de campos en tema claro cumple AA');
        assert.ok(contrasteRgb(parseHex(tokClaro('--texto-suave')), sup2Claro) >= 4.5, 'placeholder de campos en tema claro cumple AA');
        assert.ok(contrasteRgb(parseHex(tokClaro('--turquesa')), sup2Claro) >= 3.0, 'borde de foco turquesa en tema claro cumple contraste gráfico AA');
    });
});

describe('Revisión final de errores (ronda 2): sesión vencida, avisos en móvil, solapes HUD y códigos pegados', () => {
    it('rechaza un token vencido o rotado en otro dispositivo sin crear cuenta aleatoria y limpia la sesión en el cliente', () => {
        const dir = carpetaTemporal();
        class FakeSrvWs extends EventEmitter {
            constructor() { super(); this.readyState = 1; this.bufferedAmount = 0; this.enviados = []; }
            send(s) { this.enviados.push(JSON.parse(s)); }
            close() { this.readyState = 3; this.emit('close'); }
            terminate() { this.close(); }
            ping() {}
        }
        const srv = crearServidorJuego({
            carpeta: dir,
            salirProceso: false,
            ws: {
                WebSocketServer: class extends EventEmitter { handleUpgrade() {} close(cb) { if (cb) cb(); } },
                WebSocket: { OPEN: 1, CLOSED: 3 },
            },
        });
        let tokenViejo = '';
        try {
            const wsA = new FakeSrvWs();
            const sesA = srv.conectarSocket(wsA, '198.51.100.71');
            srv.manejarMensaje(wsA, sesA, { t: 'hola', apodo: 'AndinoBO' });
            const bienvA = wsA.enviados.find((m) => m.t === 'bienvenida');
            tokenViejo = bienvA.token;

            // Recuperar en otro dispositivo rota el token e invalida el anterior
            const wsB = new FakeSrvWs();
            const sesB = srv.conectarSocket(wsB, '198.51.100.72');
            srv.manejarMensaje(wsB, sesB, { t: 'recuperar', codigo: bienvA.codigoRecuperacion });
            assert.equal(srv.almacen.cuentas.size, 1);

            // Volver con el token viejo (sin pedir apodo nuevo) devuelve error 'token' y NO crea cuenta aleatoria
            const wsC = new FakeSrvWs();
            const sesC = srv.conectarSocket(wsC, '198.51.100.73');
            srv.manejarMensaje(wsC, sesC, { t: 'hola', token: tokenViejo });
            assert.equal(wsC.enviados.length, 1);
            assert.equal(wsC.enviados[0].t, 'error');
            assert.equal(wsC.enviados[0].codigo, 'token');
            assert.match(wsC.enviados[0].texto, /otro dispositivo/i);
            assert.equal(srv.almacen.cuentas.size, 1, 'no crea una cuenta nueva silenciosa cuando el token caducó');

            // Si el jugador sí elige crear cuenta nueva enviando apodo, sigue funcionando normal
            wsC.enviados.length = 0;
            srv.manejarMensaje(wsC, sesC, { t: 'hola', token: tokenViejo, apodo: 'NuevoBO' });
            assert.equal(wsC.enviados.some((m) => m.t === 'bienvenida' && m.perfil.apodo === 'NuevoBO'), true);
            assert.equal(srv.almacen.cuentas.size, 2);
        } finally {
            srv.apagar(0);
            fs.rmSync(dir, { recursive: true, force: true });
        }

        // En cliente.js: al recibir error 'token', borra el token guardado, mantiene #juegoEntrada y no molesta con toast en portada
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');
        const mem = new Map([['valle_chispa_token', tokenViejo], ['valle_chispa_tutorial', '1']]);
        const toasts = [];
        const sockets = [];
        const rectFuera = { width: 390, height: 420, top: 1200, bottom: 1620, left: 0, right: 390 };
        const elEntrada = mkEl({ hidden: false });
        const errorEntrada = mkEl({ hidden: true });
        const elAvisoConexion = mkEl({ hidden: true });
        const inputApodoIni = mkEl();
        const inputCodigoIni = mkEl();
        const inputCodigoPanel = mkEl();

        const mapaDom = {
            juegoCanvas: mkEl({
                width: 390, height: 420,
                getContext: () => ({ setTransform() {}, save() {}, restore() {}, clearRect() {} }),
                getBoundingClientRect: () => ({ ...rectFuera }),
            }),
            escenarioJuego: mkEl({ getBoundingClientRect: () => ({ ...rectFuera }) }),
            juegoEntrada: elEntrada,
            errorEntrada,
            juegoAvisoConexion: elAvisoConexion,
            juegoAvisoTitulo: mkEl(),
            juegoAvisoDetalle: mkEl(),
            inputApodoInicial: inputApodoIni,
            inputCodigoInicial: inputCodigoIni,
            inputCodigoPanel,
            juegoAvisos: mkEl(),
            juegoHud: mkEl({ hidden: true }),
            juegoTutorial: mkEl({ hidden: true }),
            juegoOnline: mkEl(),
        };

        const FakeCliWs = crearFakeWsClass(sockets, 0);

        const sb = {
            document: {
                hidden: false, fullscreenElement: null,
                body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
                documentElement: { classList: mkClassList() },
                getElementById: (id) => mapaDom[id] || null,
                querySelector: () => null, querySelectorAll: () => [],
                createElement: () => mkEl(), createTextNode: (t) => ({ textContent: t }),
                addEventListener() {},
            },
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1, innerHeight: 844,
            localStorage: {
                getItem: (k) => (mem.has(k) ? mem.get(k) : null),
                setItem: (k, v) => mem.set(k, String(v)),
                removeItem: (k) => mem.delete(k),
            },
            performance: { now: () => 5000 },
            WebSocket: FakeCliWs,
            IntersectionObserver: class { observe() {} },
            iudexMostrarToast: (m) => toasts.push(m),
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }], SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0,
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarMinimapa() {}, dibujarJoystick() {}, dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: () => 1, cancelAnimationFrame() {},
            setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        assert.equal(sockets.length, 1);
        const ws = sockets[0];
        ws.readyState = FakeCliWs.OPEN;
        ws.emit('open');
        assert.deepEqual(ws.sent[0], { t: 'hola', token: tokenViejo });

        ws.emit('message', {
            data: JSON.stringify({
                t: 'error',
                codigo: 'token',
                texto: 'Tu sesión venció o se abrió en otro dispositivo. Elige un apodo o usa tu código.',
            }),
        });
        assert.equal(mem.has('valle_chispa_token'), false, 'borra el token vencido de localStorage');
        assert.equal(elEntrada.hidden, false, 'mantiene visible la pantalla de entrada');
        assert.equal(errorEntrada.hidden, false, 'muestra el aviso dentro del modal de entrada');
        assert.match(errorEntrada.textContent, /otro dispositivo/i);
        assert.equal(inputApodoIni.attrs['aria-invalid'], undefined);
        assert.equal(inputCodigoIni.attrs['aria-invalid'], undefined);
        assert.equal(toasts.length, 0, 'no dispara toast innecesario arriba en la portada');

        ws.readyState = FakeCliWs.CLOSED;
        ws.emit('close', { code: 4001 });
        assert.equal(elAvisoConexion.hidden, true, 'ignora cierre 4001 al ya no existir token pendiente');
    });

    it('muestra toast cuando los avisos de la arena quedan cubiertos por el modal o la barra fija y marca el campo correcto en Cuenta', async () => {
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');
        const rect = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const toasts = [];
        let copiado = '';
        let ioCb = null;

        const elEntrada = mkEl({ hidden: false });
        const errorEntrada = mkEl({ hidden: true });
        const formEntrar = mkEl();
        const inputApodoIni = mkEl({ value: 'AndinoBO' });
        const btnEntrarJuego = mkEl({ textContent: 'Jugar ahora' });
        const formRecupIni = mkEl();
        const inputCodigoIni = mkEl({ value: 'ABCD-2345-EFGH' });
        const formRecuperarPanel = mkEl();
        const inputCodigoPanel = mkEl({ value: 'XXXX-YYYY-ZZZZ' });
        const formCambiarApodo = mkEl();
        const inputNuevoApodo = mkEl({ value: 'ab' });
        const btnGenerarCodigo = mkEl();
        const btnCopiarCodigo = mkEl();
        const cajaCodigoRecup = mkEl({ hidden: true });
        const textoCodigoRecup = mkEl();
        const juegoAvisos = mkEl();

        const mapaDom = {
            juegoCanvas: mkEl({
                width: 390, height: 420,
                getContext: () => ({ setTransform() {}, save() {}, restore() {}, clearRect() {} }),
                getBoundingClientRect: () => ({ ...rect }),
            }),
            escenarioJuego: mkEl({ getBoundingClientRect: () => ({ ...rect }) }),
            juegoEntrada: elEntrada,
            errorEntrada,
            formEntrarJuego: formEntrar,
            inputApodoInicial: inputApodoIni,
            btnEntrarJuego,
            formRecuperarInicial: formRecupIni,
            inputCodigoInicial: inputCodigoIni,
            formRecuperarPanel,
            inputCodigoPanel,
            formCambiarApodo,
            inputNuevoApodo,
            btnGenerarCodigo,
            btnCopiarCodigo,
            cajaCodigoRecup,
            textoCodigoRecup,
            juegoAvisos,
            juegoHud: mkEl({ hidden: true }),
            juegoTutorial: mkEl({ hidden: true }),
            juegoOnline: mkEl(),
            hudObjetivoCaja: mkEl({ hidden: true }),
            hudObjetivoTexto: mkEl(),
            hudEmotesCaja: mkEl({ hidden: true }),
            emotesBandeja: mkEl({ hidden: true }),
            hudHabilidades: mkEl({ hidden: true }),
            listaMejoras: mkEl(),
            listaAspectos: mkEl(),
            listaMisiones: mkEl(),
            listaLogros: mkEl(),
            listaRankingJuego: mkEl(),
        };

        const sockets = [];
        const FakeWs = crearFakeWsClass(sockets, 0);

        const sb = {
            document: {
                hidden: false, fullscreenElement: null,
                body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
                documentElement: { classList: mkClassList() },
                getElementById: (id) => mapaDom[id] || null,
                querySelector: () => null, querySelectorAll: () => [],
                createElement: () => mkEl(), createTextNode: (t) => ({ textContent: t }),
                addEventListener() {},
            },
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1, innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {}, removeItem() {} },
            performance: { now: () => 5000 },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            iudexMostrarToast: (m) => toasts.push(m),
            iudexCopiarTexto: async (t) => { copiado = t; return true; },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }], SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0,
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarMinimapa() {}, dibujarJoystick() {}, dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener() {},
            requestAnimationFrame: () => 1, cancelAnimationFrame() {},
            setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);
        ioCb([{ isIntersecting: true }]);

        // 1) Con #juegoEntrada visible (z-index 10), tocar acciones del panel usa toast en vez de quedar tapado en #juegoAvisos
        btnGenerarCodigo.click();
        assert.match(toasts.at(-1), /Entra primero/i);
        assert.equal(juegoAvisos.children.length, 0, 'no esconde el aviso detrás del modal de entrada');

        // 2) Cambiar de «Jugar ahora» a «Recuperar progreso» limpia el estado «Entrando…»
        formEntrar.emit('submit', { preventDefault() {} });
        assert.equal(btnEntrarJuego.textContent, 'Entrando…');
        const ws = sockets[0];
        ws.readyState = FakeWs.OPEN;
        ws.emit('open');
        formRecupIni.emit('submit', { preventDefault() {} });
        assert.equal(btnEntrarJuego.textContent, 'Jugar ahora');
        assert.equal(btnEntrarJuego.attrs['aria-busy'], 'false');

        // 3) Error de recuperación enviada desde Cuenta marca #inputCodigoPanel y muestra toast aunque la arena intersecte
        formRecuperarPanel.emit('submit', { preventDefault() {} });
        ws.emit('message', { data: JSON.stringify({ t: 'error', codigo: 'recuperar', texto: 'Código de recuperación no válido.' }) });
        assert.equal(inputCodigoPanel.attrs['aria-invalid'], 'true', 'marca aria-invalid en el campo de Cuenta');
        assert.equal(inputCodigoIni.attrs['aria-invalid'], undefined, 'no marca el campo oculto de entrada');
        assert.equal(toasts.at(-1), 'Código de recuperación no válido.');

        // 4) Al entrar con bienvenida y código inicial, muestra el aviso de cuenta tras ocultar #juegoEntrada
        formEntrar.emit('submit', { preventDefault() {} });
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false, codigoRecuperacion: 'ABCD-2345-EFGH',
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                    zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                    aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                    emotes: [], logros: [], rachaRecompensas: [],
                },
                perfil: {
                    id: 1, apodo: 'AndinoBO', nivel: 1, xp: 0, xpSiguiente: 85, chispas: 20, estilo: null,
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 1, monstruos: 0 },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        assert.equal(elEntrada.hidden, true);
        assert.equal(inputCodigoPanel.attrs['aria-invalid'], undefined, 'limpia aria-invalid de Cuenta al autenticarse');
        assert.equal(juegoAvisos.children.some((n) => n.textContent.includes('Cuenta lista')), true);

        // 5) En móvil bajando al panel (bottom=100 detrás de la barra superior, aunque enPantalla siga true), usa toast
        rect.top = -320;
        rect.bottom = 100;
        toasts.length = 0;

        btnCopiarCodigo.click();
        for (let i = 0; i < 4; i++) await Promise.resolve();
        assert.equal(copiado, 'ABCD-2345-EFGH');
        assert.equal(toasts.at(-1), 'Código copiado.', 'copiar código avisa con toast cuando #juegoAvisos queda detrás de la barra superior');

        ws.emit('message', { data: JSON.stringify({ t: 'codigo', codigoRecuperacion: 'WXYZ-6789-MNPR' }) });
        assert.equal(toasts.at(-1), 'Nuevo código de recuperación generado.');

        formCambiarApodo.emit('submit', { preventDefault() {} });
        ws.emit('message', { data: JSON.stringify({ t: 'aviso', texto: 'El apodo debe tener al menos 3 caracteres.' }) });
        assert.equal(toasts.at(-1), 'El apodo debe tener al menos 3 caracteres.');

        // 6) Al subir de nuevo a la arena visible (bottom=440), los avisos vuelven a mostrarse dentro del juego
        rect.top = 20;
        rect.bottom = 440;
        ws.emit('message', { data: JSON.stringify({ t: 'aviso', texto: '¡Listo en la arena!' }) });
        assert.equal(juegoAvisos.children.some((n) => n.textContent === '¡Listo en la arena!'), true);
    });

    it('evita solapes en HUD móvil/plegable y CTAs EN VIVO estrechos, y admite códigos pegados con espacios', () => {
        const cssLayout = leerCss('layout.css');
        const cssJuego = leerCss('juego.css');
        const vistaJuego = leerArchivo('vistas', 'secciones', 'juego.php');
        const vistaHor = leerArchivo('vistas', 'secciones', 'horario.php');

        // Códigos de recuperación pegados con espacios o guiones no se recortan en el input
        assert.match(vistaJuego, /id="inputCodigoInicial"[\s\S]*?maxlength="32"/);
        assert.match(vistaJuego, /id="inputCodigoPanel"[^>]*maxlength="32"/);
        assert.equal(normalizarCodigoRecuperacion('  abcd - 2345 - efgh  '), 'ABCD-2345-EFGH');
        assert.equal((vistaHor.match(/<td>/g) || []).length, 2, 'horario.php mantiene exactamente 2 <td> por fila (14 en total)');
        assert.equal(vistaJuego.includes('<td'), false, 'juego.php sigue sin celdas <td>');
        assert.equal((vistaJuego.match(/role="progressbar"/g) || []).length, 3);
        assert.equal((vistaJuego.match(/class="vacio-juego"/g) || []).length, 5);

        // Saludo rápido acotado contra Impulso sin bloquear el joystick en el espacio libre
        const hudEmotes = extraerBloque(cssJuego, '.hud-emotes');
        assert.match(hudEmotes, /right:\s*10px;/);
        assert.match(hudEmotes, /pointer-events:\s*none;/);
        assert.match(extraerBloque(cssJuego, '.hud-emotes-fila'), /max-width:\s*calc\(100%\s*-\s*132px\);/);
        assert.match(extraerBloque(cssJuego, '.btn-saludo-rapido'), /min-width:\s*0;[\s\S]*pointer-events:\s*auto;/);
        assert.match(extraerBloque(cssJuego, '.btn-emote-toggle'), /flex-shrink:\s*0;[\s\S]*pointer-events:\s*auto;/);
        assert.match(extraerBloque(cssJuego, '.emotes-bandeja'), /pointer-events:\s*auto;/);
        assert.match(extraerBloque(cssJuego, '.escenario-juego.pantalla-completa .hud-emotes'), /env\(safe-area-inset-right\)/);

        const media580 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*580px\)\s*\{/);
        assert.match(media580, /\.hud-emotes-fila\s*\{[^}]*calc\(100% - 146px\)/s);

        // Celulares grandes (420-579 px): holgura para minimapa de radio 32
        const media420 = extraerBloqueMedia(cssJuego, /@media\s*\(min-width:\s*420px\)\s*and\s*\(max-width:\s*579px\)\s*\{/);
        assert.match(media420, /\.hud-objetivo-fila\s*\{[^}]*calc\(100% - 88px\)/s);
        assert.match(media420, /\.escenario-juego\.pantalla-completa\s+\.hud-objetivo-fila\s*\{[^}]*88px - env\(safe-area-inset-left\) - env\(safe-area-inset-right\)/s);

        // Portada EN VIVO en celulares <= 375 px apila CTAs para que «Jugar Valle Chispa ×2» no desborde
        const media375 = extraerBloqueMedia(cssLayout, /@media\s*\(max-width:\s*375px\)\s*\{/);
        assert.match(media375, /body\[data-en-vivo="1"\]\s+\.hero-ctas\s*\{[^}]*grid-template-columns:\s*1fr/s);
    });
});

describe('Revisión del servidor del juego y api: errores reales, trampas, progreso y casos límite', () => {
    it('leerEstadoStudio rechaza tipos o futuros inválidos y ControladorIp tolera retroceso de reloj', () => {
        const dir = carpetaTemporal();
        try {
            const archivo = path.join(dir, 'studio.json');
            fs.writeFileSync(archivo, JSON.stringify({ recibido: true, en_vivo: true }));
            assert.deepEqual(leerEstadoStudio(archivo, 100 * 1000), { conectado: false, enVivo: false });

            fs.writeFileSync(archivo, JSON.stringify({ recibido: '1000', en_vivo: true }));
            assert.deepEqual(leerEstadoStudio(archivo, 1010 * 1000), { conectado: false, enVivo: false });

            fs.writeFileSync(archivo, JSON.stringify({ recibido: 5000, en_vivo: true }));
            assert.deepEqual(leerEstadoStudio(archivo, 1000 * 1000), { conectado: false, enVivo: false });
            assert.deepEqual(leerEstadoStudio(archivo, 4970 * 1000), { conectado: true, enVivo: true });
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }

        const ctrl = new ControladorIp(4, 5, 60000, 4, 60000);
        ctrl.registrarFalloRecuperacion('9.9.9.9', 5000);
        const espera = ctrl.registrarFalloRecuperacion('9.9.9.9', 5500);
        assert.ok(espera >= 2000);
        assert.equal(ctrl.permitirRecuperacion('9.9.9.9', 6000), false, 'bloquea dentro de la espera exponencial');
        assert.equal(ctrl.permitirRecuperacion('9.9.9.9', 4000), true, 'no queda bloqueado si el reloj retrocede');
    });

    it('bloquea dígitos iniciales ante palabras prohibidas y suplantación pegada de Iudex sin falsos positivos', () => {
        const prohibidos = [
            '99mod', '123mod', '99mod99', '123culo', '123cu10', '007sex', '77hdp', '123owner',
            'soyiudexfan', 'realiudexfan', 'iudexlivefan', 'iudexrealjr',
        ];
        for (const malo of prohibidos) {
            assert.equal(validarApodo(malo).ok, false, `debería rechazar "${malo}"`);
        }
        const validos = ['99Chispa', '2026Año', '123Modelo', 'Iudex_Fan', 'TeamIudex', 'ClubIudex'];
        for (const ok of validos) {
            assert.equal(validarApodo(ok).ok, true, `debería aceptar "${ok}"`);
        }
    });

    it('no recorta l/i finales al detectar suplantación pegada de Iudex ni permite partir calificadores de fan', () => {
        const prohibidos = [
            'realludexfan', 'real1udexfan', 'canaliudexfan', 'originaliudexjr',
            'reeaaliudexfan', 'soooyiudexfan', 'iudexliivefan', 'faiudexn', 'jiudexr',
        ];
        for (const malo of prohibidos) {
            assert.equal(validarApodo(malo).ok, false, `debería rechazar "${malo}"`);
        }
        const validos = ['clubiudex', 'iudexlover', 'miniiudex'];
        for (const ok of validos) {
            assert.equal(validarApodo(ok).ok, true, `debería aceptar "${ok}"`);
        }
    });

    it('AlmacenJuego protege progreso ante retroceso de reloj, sanea diario en vistaPublicaPerfil y limpia lock tras error', () => {
        const dir = carpetaTemporal();
        try {
            const dia1 = Date.parse('2026-12-27T16:00:00Z'); // Domingo 2026-12-27 BO (2026-W52)
            const dia2 = Date.parse('2026-12-28T16:00:00Z'); // Lunes 2026-12-28 BO (2026-W53)
            const dia3 = Date.parse('2026-12-29T16:00:00Z'); // Martes 2026-12-29 BO (2026-W53)
            const almacen = new AlmacenJuego({ carpeta: dir });
            almacen.cargar();
            const { cuenta } = almacen.crearCuenta('RelojBO', dia1);

            const r2 = almacen.actualizarDiaYSemana(cuenta, dia2);
            assert.equal(r2.rachaSubio, true);
            assert.equal(cuenta.racha.actual, 2);
            cuenta.semanal.xp = 420;
            const misionesDia2 = misionesDelDia(claveDiaBolivia(dia2));
            cuenta.diario.progreso[misionesDia2[0].campo] = misionesDia2[0].meta;
            cuenta.diario.reclamadas.push(misionesDia2[0].id);
            cuenta.diario.cofreReclamado = true;
            cuenta.diario.zonasHoy = ['plaza', 'bosque'];
            const chAntesRetroceso = cuenta.chispas;

            // Retroceso de reloj al día anterior: no borra racha, misiones ni XP semanal
            const retro = almacen.actualizarDiaYSemana(cuenta, dia1);
            assert.equal(retro.rachaSubio, false);
            assert.equal(cuenta.racha.actual, 2);
            assert.equal(cuenta.racha.ultimoDia, claveDiaBolivia(dia2));
            assert.equal(cuenta.semanal.xp, 420);
            assert.equal(cuenta.diario.cofreReclamado, true);
            assert.equal(cuenta.chispas, chAntesRetroceso);

            // Volver al día 2 no entrega otro bono de racha duplicado
            const reDia2 = almacen.actualizarDiaYSemana(cuenta, dia2);
            assert.equal(reDia2.rachaSubio, false);
            assert.equal(cuenta.racha.actual, 2);
            assert.equal(cuenta.chispas, chAntesRetroceso);

            // vistaPublicaPerfil al día siguiente no muestra el progreso ni el cofre del día anterior
            const vistaDia3 = almacen.vistaPublicaPerfil(cuenta, dia3);
            assert.equal(vistaDia3.cofreDiario.reclamado, false);
            assert.equal(vistaDia3.cofreDiario.completadas, 0);
            assert.equal(vistaDia3.misiones.every((m) => m.actual === 0 && !m.completada), true);
            assert.deepEqual(vistaDia3.stats.zonasHoy, []);

            // Error de escritura en lockfile limpia el archivo vacío para no bloquear guardados
            const writeOriginal = fs.writeFileSync;
            fs.writeFileSync = (target, ...resto) => {
                if (typeof target === 'number') {
                    const err = new Error('ENOSPC');
                    err.code = 'ENOSPC';
                    throw err;
                }
                return writeOriginal.call(fs, target, ...resto);
            };
            try {
                assert.throws(() => almacen._adquirirLock(dia3), /ENOSPC/);
                assert.equal(fs.existsSync(almacen.archivoLock), false, 'limpia el lockfile vacío tras fallo de escritura');
            } finally {
                fs.writeFileSync = writeOriginal;
            }
            assert.equal(almacen.guardarAhora(dia3), true, 'el siguiente guardado funciona sin quedar bloqueado');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('MundoJuego bloquea multiboxing por desconexión en Jefe, protege HP en KO, prioriza eventos críticos y pausa Destello/Meta', () => {
        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z'); // W52: evento energia_total (sin bono extra de jefe)
            const almacen = new AlmacenJuego({ carpeta: dir });
            const c1 = almacen.crearCuenta('Lider', ahora).cuenta;
            const c2 = almacen.crearCuenta('ClonUno', ahora).cuenta;
            const c3 = almacen.crearCuenta('ClonDos', ahora).cuenta;
            const c4 = almacen.crearCuenta('RealOtro', ahora).cuenta;
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });

            // 1) Multiboxing: 3 cuentas de la misma IP golpean al Jefe y 2 se desconectan antes del golpe final -> 1 héroe único
            const j1 = mundo.unirJugador(c1, ahora, { ipClave: 'ip-misma' });
            const j2 = mundo.unirJugador(c2, ahora, { ipClave: 'ip-misma' });
            const j3 = mundo.unirJugador(c3, ahora, { ipClave: 'ip-misma' });
            mundo.monstruos.clear();
            mundo.cristales.clear();

            const jefe1 = mundo.generarJefe(ahora + 100);
            mundo._danarJefe(50, c1, j1, ahora + 120, false);
            mundo._danarJefe(50, c2, j2, ahora + 130, false);
            mundo._danarJefe(50, c3, j3, ahora + 140, false);
            mundo.quitarJugador(c2.id, ahora + 150);
            mundo.quitarJugador(c3.id, ahora + 160);

            mundo.limpiarEventos();
            jefe1.hp = 30;
            mundo._danarJefe(50, c1, j1, ahora + 180, true);
            assert.equal(mundo.jefe, null);
            const evWin1 = mundo.eventos.find((e) => e.tipo === 'jwin' && e.pid === c1.id);
            assert.ok(evWin1);
            assert.equal(evWin1.eq, undefined, 'clones desconectados de la misma IP no activan bono de equipo');
            assert.equal(evWin1.xp, JEFE_CONFIG.xpRecompensa, 'no infla XP con multiboxing por desconexión');
            assert.equal(evWin1.ch, JEFE_CONFIG.chispasRecompensa, 'no infla chispas con multiboxing por desconexión');
            assert.equal(mundo.cristales.size, JEFE_CONFIG.cristalesDrop, 'no infla la lluvia de cristales del Jefe');

            // Dos jugadores reales de IP distinta donde uno cae justo antes de vencer al Jefe sí cuentan ×2
            const j4 = mundo.unirJugador(c4, ahora + 200, { ipClave: 'ip-otra' });
            mundo.cristales.clear();
            const jefe2 = mundo.generarJefe(ahora + 220);
            mundo._danarJefe(50, c1, j1, ahora + 230, false);
            mundo._danarJefe(50, c4, j4, ahora + 240, false);
            mundo.quitarJugador(c4.id, ahora + 250);
            mundo.limpiarEventos();
            jefe2.hp = 30;
            mundo._danarJefe(50, c1, j1, ahora + 260, true);
            const evWin2 = mundo.eventos.find((e) => e.tipo === 'jwin' && e.pid === c1.id);
            assert.ok(evWin2 && evWin2.eq === 2, 'compañero real de otra IP sí cuenta para bono ×2');

            // 2) Subir de nivel estando KO no restaura HP antes de reaparecer, y HP fraccional vivo nunca se envía como 0
            const j4Re = mundo.unirJugador(c4, ahora + 300, { ipClave: 'ip-otra' });
            j4Re.hp = 0;
            j4Re.muertoHasta = ahora + 3000;
            c4.xp = xpParaSiguienteNivel(c4.nivel) - 5;
            const nivelAntesKo = c4.nivel;
            mundo._otorgarRecompensa(c4, j4Re, 20, 0, ahora + 350, { esJuego: false });
            assert.equal(c4.nivel, nivelAntesKo + 1);
            assert.equal(j4Re.hp, 0, 'subir de nivel en estado KO no deja HP lleno mientras sigue caído');

            j1.muertoHasta = 0;
            j1.hp = 0.4;
            const paqHp = mundo.generarPaquetePara(c1.id, ahora + 360).paquete;
            assert.equal(paqHp.me[2], 1, 'un jugador vivo con <1 HP nunca reporta 0 en la instantánea');

            // 3) Con 180 eventos rutinarios llenos, los eventos críticos (t, lv, jko) siguen pasando
            mundo.limpiarEventos();
            for (let i = 0; i < 200; i++) {
                mundo._registrarEvento({ tipo: 'b', x: 0, y: 0, tx: 10, ty: 0, c: 0, pid: c1.id });
            }
            assert.equal(mundo.eventos.length, 180, 'los eventos rutinarios siguen acotados a 180');
            mundo._registrarEvento({ tipo: 't', x: 0, y: 0, r: 100, ms: 1000 });
            mundo._registrarEvento({ tipo: 'lv', x: 0, y: 0, pid: c1.id, lv: 5, bono: 25 });
            mundo._registrarEvento({ tipo: 'jko', x: 0, y: 0 });
            assert.equal(mundo.eventos.some((e) => e.tipo === 't'), true, 'no descarta telégrafos bajo carga');
            assert.equal(mundo.eventos.some((e) => e.tipo === 'lv'), true, 'no descarta subidas de nivel bajo carga');
            assert.equal(mundo.eventos.some((e) => e.tipo === 'jko'), true, 'no descarta derrota de jefe bajo carga');

            // 4) Onda Chispa curando <1 HP a un aliado no emite evento hl con valor 0
            j1.x = 0; j1.y = 0; j1.hp = j1.maxHp; j1.cdNovaHasta = 0;
            j4Re.x = 40; j4Re.y = 0; j4Re.muertoHasta = 0; j4Re.hp = j4Re.maxHp - 0.4;
            mundo.limpiarEventos();
            assert.equal(mundo.usarHabilidad(c1.id, 'nova', ahora + 400).ok, true);
            assert.equal(mundo.eventos.some((e) => e.tipo === 'hl' && e.pid === c4.id && e.v === 0), false, 'no emite texto flotante +0');

            // 5) Emote inicial funciona con timestamp bajo y con todos pausados no caducan Destello ni Meta cooperativa
            j4Re.ultimoEmoteMs = 0;
            assert.equal(mundo.enviarEmote(c4.id, 'hola', 1000), true, 'permite el primer emote aunque ahoraMs < enfriamiento');

            const tPausa = ahora + 10000;
            const dAct = mundo.generarDestello(tPausa, 'bosque');
            const mCoop = mundo.generarMetaEquipo(tPausa, 'cooperar');
            mundo.establecerPausa(c1.id, true, tPausa);
            mundo.establecerPausa(c4.id, true, tPausa);
            const expDzAntes = dAct.expiraMs;
            const expMtAntes = mCoop.expiraMs;
            for (let i = 1; i <= 200; i++) {
                mundo.tick(100, tPausa + i * 100);
            }
            assert.ok(mundo.destello === dAct && dAct.expiraMs >= expDzAntes + 20000, 'pausa el reloj del Destello activo');
            assert.ok(mundo.metaEquipo === mCoop && mCoop.expiraMs >= expMtAntes + 20000, 'no cancela Meta cooperativa mientras todos están pausados');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('servidor-juego revierte rotar_codigo ante contención de lock, rechaza token corrupto y termina sockets colgados', () => {
        const dir = carpetaTemporal();
        class FakeWs extends EventEmitter {
            constructor(diferirClose = false) {
                super();
                this.diferirClose = diferirClose;
                this.readyState = 1;
                this.bufferedAmount = 0;
                this.enviados = [];
                this.cerradoCon = null;
                this.terminado = false;
            }
            send(s) { this.enviados.push(JSON.parse(s)); }
            close(code, reason) {
                this.cerradoCon = { code, reason };
                if (this.diferirClose) {
                    this.readyState = 2;
                } else {
                    this.readyState = 3;
                    this.emit('close', code, reason);
                }
            }
            terminate() {
                this.terminado = true;
                if (this.readyState === 3) return;
                this.readyState = 3;
                this.emit('close', 1006, 'terminated');
            }
            ping() {}
        }
        const srv = crearServidorJuego({
            carpeta: dir,
            salirProceso: false,
            ws: {
                WebSocketServer: class extends EventEmitter { handleUpgrade() {} close(cb) { if (cb) cb(); } },
                WebSocket: { OPEN: 1, CLOSED: 3 },
            },
        });
        try {
            // 1) Token corrupto/corto sin apodo devuelve error 'token' y NO crea cuenta aleatoria
            const wsTok = new FakeWs(false);
            const sesTok = srv.conectarSocket(wsTok, '198.51.100.81');
            srv.manejarMensaje(wsTok, sesTok, { t: 'hola', token: 'corto' });
            assert.equal(wsTok.enviados.length, 1);
            assert.equal(wsTok.enviados[0].t, 'error');
            assert.equal(wsTok.enviados[0].codigo, 'token');
            assert.equal(srv.almacen.cuentas.size, 0, 'un token truncado no crea cuenta nueva silenciosa');

            // 2) rotar_codigo con lock activo (guardarAhora devuelve false) revierte recupHash y no entrega código sin persistir
            const ws1 = new FakeWs(false);
            const ses1 = srv.conectarSocket(ws1, '198.51.100.82');
            srv.manejarMensaje(ws1, ses1, { t: 'hola', apodo: 'CodigoSeguro' });
            const bienv1 = ws1.enviados.find((m) => m.t === 'bienvenida');
            const codigoInicial = bienv1.codigoRecuperacion;
            assert.ok(codigoInicial);

            fs.writeFileSync(srv.almacen.archivoLock, `${process.pid}:${Date.now()}:ajeno\n`);
            const lenAntes = ws1.enviados.length;
            srv.manejarMensaje(ws1, ses1, { t: 'rotar_codigo' });
            fs.unlinkSync(srv.almacen.archivoLock);

            const nuevosMsg = ws1.enviados.slice(lenAntes);
            assert.equal(nuevosMsg.some((m) => m.t === 'codigo'), false, 'no entrega un código que no se pudo guardar');
            assert.equal(nuevosMsg.some((m) => m.t === 'aviso' && /No se pudo guardar/.test(m.texto)), true);
            assert.ok(srv.almacen.recuperarPorCodigo(codigoInicial), 'conserva funcionando el código anterior');

            // 3) Socket sin autenticar que ignora close(4001) es terminado por revisarLatido para liberar cupo e IP
            const wsColgado = new FakeWs(true);
            assert.equal(srv.controlIp.intentarConectar('198.51.100.83'), true);
            const sesColgado = srv.conectarSocket(wsColgado, '198.51.100.83');
            const base = sesColgado.conectadoEn;

            srv.revisarLatido(base + 15000);
            assert.equal(wsColgado.cerradoCon && wsColgado.cerradoCon.code, 4001);
            assert.equal(wsColgado.terminado, false, 'primero intenta cierre limpio');
            assert.equal(srv.clientes.has(wsColgado), true);

            srv.revisarLatido(base + 21000);
            assert.equal(wsColgado.terminado, true, 'termina sockets colgados tras 5 s sin confirmar cierre');
            assert.equal(srv.clientes.has(wsColgado), false, 'libera la entrada en clientes');
            assert.equal(srv.controlIp.conexiones.get('198.51.100.83'), undefined, 'libera el cupo de conexiones por IP');
        } finally {
            srv.apagar(0);
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('Simplificación (ronda 2): utilidades unificadas en servidor, cliente y comunidad', () => {
    it('mantiene poda de mapas, curación unificada, tabla de monstruos por zona, enfriamientos y filtro leetspeak', () => {
        // 1) Filtro: MAPA_LEET_B hereda 0->o sin duplicarlo y bloquea variantes combinadas
        assert.equal(validarApodo('cu10').ok, false);
        assert.equal(validarApodo('p0rn0').ok, false);
        assert.equal(validarApodo('Chispa01').ok, true);

        const dir = carpetaTemporal();
        try {
            const ahora = Date.parse('2026-12-26T18:00:00Z');
            const almacen = new AlmacenJuego({ carpeta: dir });
            const { cuenta } = almacen.crearCuenta('LimpioBO', ahora);
            const mundo = new MundoJuego(almacen, { ahoraMs: ahora, rng: () => 0.5 });
            const j = mundo.unirJugador(cuenta, ahora, { ipClave: 'ip-1' });

            // 2) _podarMapasAuxiliares poda los tres mapas con la misma regla de caducidad
            mundo.estadoDesconexion.set(901, { desconectadoEn: ahora - 400000 });
            mundo.estadoDesconexion.set(902, { desconectadoEn: ahora - 1000 });
            mundo.ultimoSembrado.set(901, ahora - (COOLDOWN_SEMBRADO_MS + 1000));
            mundo.ultimoSembrado.set(902, ahora - 1000);
            mundo.ultimoSembrado.set(903, ahora - (COOLDOWN_SEMBRADO_MS - 1000));
            mundo.ultimoJoinEv.set(901, ahora - 60000);
            mundo.ultimoJoinEv.set(902, ahora - 1000);
            mundo._podarMapasAuxiliares(ahora);
            assert.equal(mundo.estadoDesconexion.has(901), false);
            assert.equal(mundo.estadoDesconexion.has(902), true);
            assert.equal(mundo.ultimoSembrado.has(901), false, 'poda sembrados vencidos más allá de COOLDOWN_SEMBRADO_MS');
            assert.equal(mundo.ultimoSembrado.has(902), true);
            assert.equal(mundo.ultimoSembrado.has(903), true, 'conserva sembrados vigentes dentro de COOLDOWN_SEMBRADO_MS');
            assert.equal(mundo.ultimoJoinEv.has(901), false);
            assert.equal(mundo.ultimoJoinEv.has(902), true);

            // 3) _curarEntidad omite eventos <1 HP, limita a maxHp y preserva de cuando aplica
            mundo.limpiarEventos();
            j.hp = j.maxHp - 0.3;
            assert.ok(mundo._curarEntidad(j, 5) < 1);
            assert.equal(mundo.eventos.length, 0, 'no emite evento hl por fracciones menores a 1 HP');
            assert.equal(mundo._curarEntidad(j, 5), 0, 'no cura cuando ya tiene la vida llena');

            j.hp = 60;
            assert.equal(mundo._curarEntidad(j, 15, 77), 15);
            assert.equal(j.hp, 75);
            const evHl = mundo.eventos.find((e) => e.tipo === 'hl');
            assert.ok(evHl && evHl.v === 15 && evHl.pid === cuenta.id && evHl.de === 77);

            // 4) Tabla de monstruos por zona conserva las probabilidades y respaldos de las 5 zonas
            assert.equal(mundo._elegirMonstruoPorZona({ id: 'bosque' }, 0.95, 0, 2), 'prisma');
            assert.equal(mundo._elegirMonstruoPorZona({ id: 'bosque' }, 0.95, 2, 2), 'brumita');
            assert.equal(mundo._elegirMonstruoPorZona({ id: 'forja' }, 0.80, 0, 2), 'centinela');
            assert.equal(mundo._elegirMonstruoPorZona({ id: 'forja' }, 0.99, 2, 2), 'centinela');
            assert.equal(mundo._elegirMonstruoPorZona({ id: 'cima' }, 0.60, 0, 2), 'vortice');
            assert.equal(mundo._elegirMonstruoPorZona({ id: 'cima' }, 0.95, 2, 2), 'vortice');
            assert.equal(mundo._elegirMonstruoPorZona({ id: 'lago' }, 0.99, 2, 2), 'vortice');
            assert.equal(mundo._elegirMonstruoPorZona({ id: 'plaza' }, 0.99, 2, 2), 'espino');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }

        // 5) Enfriamientos unificados en servidor-juego/index.js (apodo y ranking)
        const dirSrv = carpetaTemporal();
        class FakeSrvWs extends EventEmitter {
            constructor() { super(); this.readyState = 1; this.bufferedAmount = 0; this.enviados = []; }
            send(s) { this.enviados.push(JSON.parse(s)); }
            close() { this.readyState = 3; this.emit('close'); }
            terminate() { this.close(); }
            ping() {}
        }
        const srv = crearServidorJuego({
            carpeta: dirSrv,
            salirProceso: false,
            ws: {
                WebSocketServer: class extends EventEmitter { handleUpgrade() {} close(cb) { if (cb) cb(); } },
                WebSocket: { OPEN: 1, CLOSED: 3 },
            },
        });
        try {
            const ws = new FakeSrvWs();
            const ses = srv.conectarSocket(ws, '198.51.100.91');
            srv.manejarMensaje(ws, ses, { t: 'hola', apodo: 'InicialBO' });
            ws.enviados.length = 0;

            srv.manejarMensaje(ws, ses, { t: 'ranking' });
            srv.manejarMensaje(ws, ses, { t: 'ranking' });
            assert.equal(ws.enviados.filter((m) => m.t === 'ranking').length, 1, 'limita solicitudes repetidas de ranking');

            srv.manejarMensaje(ws, ses, { t: 'apodo', apodo: 'PrimeroBO' });
            srv.manejarMensaje(ws, ses, { t: 'apodo', apodo: 'SegundoBO' });
            assert.equal(
                ws.enviados.some((m) => m.t === 'aviso' && /Espera unos segundos/.test(m.texto)),
                true,
                'respeta el enfriamiento al cambiar de apodo'
            );
        } finally {
            srv.apagar(0);
            fs.rmSync(dirSrv, { recursive: true, force: true });
        }
    });

    it('mantiene cierre limpio en segundo plano, premios flotantes, subtabs y refresco diferido en cliente.js y comunidad.js', async () => {
        // 1) comunidad.js: pageshow en segundo plano pospone la consulta hasta que la pestaña vuelve a ser visible
        const jsCom = leerArchivo('js', 'comunidad.js');
        let fetchCount = 0;
        const docComL = {};
        const winComL = {};
        const docCom = {
            hidden: false,
            getElementById: (id) => (id === 'comunidad' ? mkEl('section') : null),
            addEventListener(t, fn) { (docComL[t] ||= []).push(fn); },
        };
        class FakeCE { constructor(t, init) { this.type = t; this.detail = init && init.detail; } }
        vm.runInNewContext(jsCom, {
            window: { addEventListener(t, fn) { (winComL[t] ||= []).push(fn); }, dispatchEvent() {} },
            document: docCom,
            navigator: { onLine: true },
            fetch: () => {
                fetchCount++;
                return Promise.resolve({
                    status: 200, ok: true, headers: { get: () => null },
                    json: async () => ({ conectado: true, en_vivo: false, ranking: null, regalos: [] }),
                });
            },
            CustomEvent: FakeCE,
            AbortController,
            setInterval: () => 1, setTimeout: () => 1, clearTimeout() {},
            JSON, Promise,
        });
        for (let i = 0; i < 6; i++) await Promise.resolve();
        assert.equal(fetchCount, 1);

        docCom.hidden = true;
        for (const fn of winComL.pageshow || []) fn({ persisted: true });
        assert.equal(fetchCount, 1, 'no dispara fetch durante pageshow si la pestaña sigue oculta');
        docCom.hidden = false;
        for (const fn of docComL.visibilitychange || []) fn();
        assert.equal(fetchCount, 2, 'ejecuta el refresco pendiente al volver visible');

        // 2) cliente.js: error offline, premios flotantes sin chispas, subtabs de ranking y cierre en online oculto
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');
        const textosCanvas = [];
        const rafCola = [];
        const sockets = [];
        const winL = {};
        let ioCb = null;
        const FakeWs = crearFakeWsClass(sockets, 0);
        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };

        const formEntrar = mkEl('form');
        const errorEntrada = mkEl('p', { hidden: true });
        const tabRanking = mkEl('button', { dataset: { tab: 'ranking' } });
        const subSemanal = mkEl('button', { dataset: { rank: 'semanal' } });
        const subHist = mkEl('button', { dataset: { rank: 'historico' } });
        const listaRanking = mkEl('ol');
        const miPuestoNota = mkEl('p');

        const mapaDom = {
            juegoCanvas: mkEl('canvas', {
                width: 390, height: 420,
                getContext: () => ({
                    setTransform() {}, save() {}, restore() {}, clearRect() {},
                    translate() {}, scale() {}, rotate() {}, beginPath() {}, closePath() {},
                    moveTo() {}, lineTo() {}, fill() {}, stroke() {}, setLineDash() {}, strokeRect() {},
                    fillText(txt) { textosCanvas.push(String(txt)); },
                    strokeText() {},
                }),
                getBoundingClientRect: () => ({ ...rectEsc }),
            }),
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoEntrada: mkEl('div', { hidden: false }),
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoTutorial: mkEl('div', { hidden: true }),
            formEntrarJuego: formEntrar,
            inputApodoInicial: mkEl('input', { value: 'Andino' }),
            errorEntrada,
            juegoAvisoConexion: mkEl('div', { hidden: true }),
            juegoAvisoTitulo: mkEl('strong'),
            juegoAvisoDetalle: mkEl('span'),
            juegoAvisos: mkEl('div'),
            juegoOnline: mkEl('strong'),
            listaMejoras: mkEl('div'),
            listaAspectos: mkEl('div'),
            listaMisiones: mkEl('div'),
            listaLogros: mkEl('div'),
            listaRankingJuego: listaRanking,
            miPuestoNota,
        };

        const docL = {};
        const memCli = new Map([['valle_chispa_tutorial', '1']]);
        const doc = {
            hidden: false, fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll(sel) {
                if (sel === '.juego-tab') return [tabRanking];
                if (sel === '.ranking-juego-modos .subtab-btn') return [subSemanal, subHist];
                return [];
            },
            createElement: (tag) => mkEl(tag),
            createTextNode: (t) => ({ textContent: String(t) }),
            addEventListener(t, fn) { (docL[t] ||= []).push(fn); },
        };
        const nav = { onLine: false };
        const sb = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: nav,
            devicePixelRatio: 1, innerHeight: 844,
            localStorage: {
                getItem: (k) => (memCli.has(k) ? memCli.get(k) : null),
                setItem: (k, v) => memCli.set(k, String(v)),
                removeItem: (k) => memCli.delete(k),
            },
            performance: { now: () => 5000 },
            WebSocket: FakeWs,
            IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5', hex2: '#0f766e' }],
                SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0, arcSeguro() {},
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarMinimapa() {}, dibujarJoystick() {}, dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener(t, fn) { (winL[t] ||= []).push(fn); },
            requestAnimationFrame: (fn) => { rafCola.push(fn); return rafCola.length; },
            cancelAnimationFrame() {}, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        // Sin internet muestra aviso dentro del modal de entrada
        formEntrar.emit('submit', { preventDefault() {} });
        assert.equal(errorEntrada.hidden, false);
        assert.match(errorEntrada.textContent, /Sin conexión a internet/);

        // Al volver señal conecta, autentica y valida subtabs de ranking y textos flotantes sin chispas
        nav.onLine = true;
        for (const fn of winL.online || []) fn();
        assert.equal(sockets.length, 1);
        const ws = sockets[0];
        ws.readyState = FakeWs.OPEN;
        ws.emit('open');
        ws.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false, token: 'tok-simp-r2-123456789012345678901234567890',
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                    zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                    aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                    emotes: [], logros: [], rachaRecompensas: [],
                },
                perfil: {
                    id: 1, apodo: 'Andino', nivel: 2, xp: 10, xpSiguiente: 120, chispas: 20, estilo: null,
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 1, monstruos: 1 },
                },
                rankings: {
                    semana: '2026-W52',
                    semanal: [{ id: 1, puesto: 1, apodo: 'Andino', nivel: 2, xp: 100, color: 'turquesa' }],
                    historico: [{ id: 2, puesto: 1, apodo: 'Leyenda', nivel: 9, xp: 9000, color: 'turquesa' }],
                    miPosSemanal: 1, miPosHistorica: 2,
                },
            }),
        });
        ioCb([{ isIntersecting: true }]);

        tabRanking.click();
        subHist.click();
        assert.equal(subHist.attrs['aria-pressed'], 'true');
        assert.equal(subSemanal.attrs['aria-pressed'], 'false');
        assert.match(miPuestoNota.textContent, /Ranking histórico total/);
        assert.match(textoArbol(listaRanking.children[0]), /Leyenda/);

        ws.emit('message', {
            data: JSON.stringify({
                t: 'w', on: 2,
                me: [0, 0, 100, 100, 0, 0, 0, 0, 0, 0],
                ev: [
                    { tipo: 'mk', x: 10, y: 0, pid: 1, xp: 12, ch: 0 },
                    { tipo: 'hlb', x: 0, y: 0, pid: 1, n: 1, xp: 8, ch: 0 },
                    { tipo: 'esq', x: 0, y: 0, pid: 1, xp: 8, ch: 0 },
                    { tipo: 'sal', x: 0, y: 0, tx: 20, ty: 0, pid: 1, pid2: 2, xp: 6, ch: 0 },
                    { tipo: 'dzcoop', x: 0, y: 0, pid: 1, xp: 5, ch: 0 },
                ],
            }),
        });
        for (const fn of rafCola.splice(0, rafCola.length)) fn();
        assert.equal(textosCanvas.includes('+12 XP'), true);
        assert.equal(textosCanvas.includes('¡Curaste! +8 XP'), true);
        assert.equal(textosCanvas.includes('¡Esquive! +8 XP'), true);
        assert.equal(textosCanvas.includes('¡Buen equipo! +6 XP'), true);
        assert.equal(textosCanvas.includes('¡Destello en equipo! +5 XP'), true);

        // Recuperar red estando la pestaña oculta cierra el socket zombi limpio y reconecta al volver visible
        for (const fn of winL.offline || []) fn();
        doc.hidden = true;
        for (const fn of winL.online || []) fn();
        assert.equal(ws.closed, true, 'cierra el socket zombi en segundo plano al cambiar de red');
        assert.equal(ws.closeCode, 4008);
        assert.equal(sockets.length, 1, 'no abre nuevo socket mientras la pestaña sigue oculta');

        doc.hidden = false;
        for (const fn of docL.visibilitychange || []) fn();
        assert.equal(sockets.length, 2, 'reconecta automáticamente al regresar a primer plano');
    });

    it('cierra sockets zombis al recuperar red incluso sin token guardado y respeta sockets sanos', () => {
        const jsCliente = leerArchivo('js', 'juego', 'cliente.js');
        const sockets = [];
        const winL = {};
        const FakeWs = crearFakeWsClass(sockets, 0);
        const rectEsc = { width: 390, height: 420, top: 20, bottom: 440, left: 0, right: 390 };
        const btnReintentar = mkEl('button');
        const elEntrada = mkEl('div', { hidden: false });
        const elAvisoConexion = mkEl('div', { hidden: true });
        const elAvisoTitulo = mkEl('strong');
        const elAvisoDetalle = mkEl('span');

        const mapaDom = {
            juegoCanvas: mkEl('canvas', {
                width: 390, height: 420,
                getContext: () => ({ setTransform() {}, save() {}, restore() {}, clearRect() {} }),
                getBoundingClientRect: () => ({ ...rectEsc }),
            }),
            escenarioJuego: mkEl('div', { getBoundingClientRect: () => ({ ...rectEsc }) }),
            juegoEntrada: elEntrada,
            juegoHud: mkEl('div', { hidden: true, offsetTop: 6, offsetHeight: 54, offsetLeft: 6, offsetWidth: 378 }),
            juegoTutorial: mkEl('div', { hidden: true }),
            juegoAvisoConexion: elAvisoConexion,
            juegoAvisoTitulo: elAvisoTitulo,
            juegoAvisoDetalle: elAvisoDetalle,
            btnJuegoReintentar: btnReintentar,
            juegoAvisos: mkEl('div'),
            juegoOnline: mkEl('strong'),
            listaMejoras: mkEl('div'),
            listaAspectos: mkEl('div'),
            listaMisiones: mkEl('div'),
            listaLogros: mkEl('div'),
            listaRankingJuego: mkEl('ol'),
        };

        const doc = {
            hidden: false, fullscreenElement: null,
            body: { dataset: { enVivo: '0' }, classList: mkClassList(), append() {} },
            documentElement: { classList: mkClassList() },
            getElementById: (id) => mapaDom[id] || null,
            querySelector: () => null,
            querySelectorAll: () => [],
            createElement: (tag) => mkEl(tag),
            createTextNode: (t) => ({ textContent: String(t) }),
            addEventListener() {},
        };
        const sb = {
            document: doc,
            location: { protocol: 'https:', host: 'iudexweb.cerice360.com' },
            navigator: { onLine: true },
            devicePixelRatio: 1, innerHeight: 844,
            localStorage: { getItem: (k) => (k === 'valle_chispa_tutorial' ? '1' : null), setItem() {}, removeItem() {} },
            performance: { now: () => 5000 },
            WebSocket: FakeWs,
            IntersectionObserver: class { observe() {} },
            ValleArte: {
                COLORES: [{ id: 'turquesa', hex: '#2dd4c5' }], SOMBREROS: ['ninguno'], AURAS: ['ninguna'], MASCOTAS: ['ninguna'],
                indiceColor: () => 0, indiceDe: () => 0,
                dibujarPreviewChispin() {}, dibujarFondoMundo() {}, dibujarMinimapa() {}, dibujarJoystick() {}, dibujarChispin() {},
            },
            ValleAudio: {
                activar() {}, estaActivo: () => true, activarMusica() {}, estaMusicaActiva: () => true,
                iniciarMusica() {}, detenerMusica() {}, pausarMusica() {}, fijarAmbiente() {}, desbloquear() {}, tocar() {},
            },
            addEventListener(t, fn) { (winL[t] ||= []).push(fn); },
            requestAnimationFrame: () => 1, cancelAnimationFrame() {},
            setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
            Math, Number, Map, Set, Array, Object, JSON, String, Boolean,
        };
        sb.window = sb;
        vm.runInNewContext(jsCliente, sb);

        // 1) En pantalla de entrada sin token: offline + online cierra el socket zombi y limpia el aviso obsoleto
        btnReintentar.click();
        assert.equal(sockets.length, 1);
        const ws1 = sockets[0];
        ws1.readyState = FakeWs.OPEN;
        ws1.emit('open');

        for (const fn of winL.offline || []) fn();
        assert.equal(elAvisoConexion.hidden, false);
        doc.hidden = true;
        for (const fn of winL.online || []) fn();
        assert.equal(ws1.closed, true, 'cierra socket zombi en pantalla de entrada aunque no haya token');
        assert.equal(ws1.closeCode, 4008);
        assert.equal(sockets.length, 1, 'no abre socket ocioso sin sesión pendiente');
        assert.equal(elAvisoConexion.hidden, true, 'oculta el aviso de sin conexión al quedar lista la entrada');

        // 2) Dentro de la arena sin token guardado: cierra el socket zombi y ofrece Reintentar
        doc.hidden = false;
        btnReintentar.click();
        assert.equal(sockets.length, 2);
        const ws2 = sockets[1];
        ws2.readyState = FakeWs.OPEN;
        ws2.emit('open');
        ws2.emit('message', {
            data: JSON.stringify({
                t: 'bienvenida', enVivo: false,
                catalogo: {
                    mapaRadio: 1150, nivelEstilo: 5, costoCambioEstilo: 40, mejoras: [], estilos: [],
                    zonas: [{ id: 'plaza', idx: 0, nombre: 'Plaza Central', efecto: '+60%', color: '#ff8419' }],
                    bonoEquipo: [{ aliados: 0, etiqueta: '' }],
                    aspectos: { color: [], sombrero: [], aura: [], mascota: [] },
                    emotes: [], logros: [], rachaRecompensas: [],
                },
                perfil: {
                    id: 1, apodo: 'SinToken', nivel: 1, xp: 0, xpSiguiente: 85, chispas: 20, estilo: null,
                    mejoras: {},
                    desbloqueados: { color: ['turquesa'], sombrero: ['ninguno'], aura: ['ninguna'], mascota: ['ninguna'] },
                    equipado: { color: 'turquesa', sombrero: 'ninguno', aura: 'ninguna', mascota: 'ninguna' },
                    racha: { actual: 1, mejor: 1 },
                    cofreDiario: { completadas: 0, total: 3, reclamado: false, chispas: 60, xp: 120 },
                    misiones: [], logros: [], stats: { cristales: 1, monstruos: 1 },
                },
                rankings: { semana: '2026-W52', semanal: [], historico: [], miPosSemanal: null, miPosHistorica: null },
            }),
        });
        assert.equal(elEntrada.hidden, true);

        for (const fn of winL.offline || []) fn();
        doc.hidden = true;
        for (const fn of winL.online || []) fn();
        assert.equal(ws2.closed, true, 'cierra socket zombi dentro de la arena aunque no haya token guardado');
        assert.equal(ws2.closeCode, 4008);
        assert.equal(sockets.length, 2);
        assert.equal(elAvisoConexion.hidden, false);
        assert.equal(elAvisoTitulo.textContent, 'Conexión interrumpida');

        // 3) Un evento online sin caída previa no interrumpe un socket OPEN sano
        doc.hidden = false;
        btnReintentar.click();
        assert.equal(sockets.length, 3);
        const ws3 = sockets[2];
        ws3.readyState = FakeWs.OPEN;
        ws3.emit('open');
        for (const fn of winL.online || []) fn();
        assert.equal(ws3.closed, false, 'mantiene abierto un socket sano si no hubo offline previo');
    });
});
