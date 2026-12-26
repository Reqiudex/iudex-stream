'use strict';

// Pruebas de las reglas de Valle Chispa (sin red): `node --test pruebas/juego.test.js`

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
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
    MAX_CRISTALES_MUNDO,
    COSTO_CAMBIO_ESTILO,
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
    catalogoPublico,
    zonaEnPosicion,
    eventoSemanalParaSemana,
} = require('../servidor-juego/constantes');
const { validarApodo, sanearApodoAlmacenado, apodoAleatorio } = require('../servidor-juego/filtro');
const {
    claveDiaBolivia,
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

function carpetaTemporal() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iudex-juego-test-'));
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
