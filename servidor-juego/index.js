'use strict';

const http = require('node:http');
const { WebSocketServer, WebSocket } = require('ws');
const {
    TICK_MS,
    SNAPSHOT_CADA,
    MAX_JUGADORES_SALA,
    MAX_CONEXIONES_IP,
    MAX_PAYLOAD_BYTES,
    catalogoPublico,
    recompensaRacha,
} = require('./constantes');
const { leerEstadoStudio, rutaArchivoStudio } = require('./bolivia');
const { validarApodo, apodoAleatorio } = require('./filtro');
const {
    hashSecreto,
    parsearJsonSeguro,
    extraerIpCliente,
    validarOrigen,
    LimitadorCubeta,
    ControladorIp,
} = require('./seguridad');
const { AlmacenJuego } = require('./almacen');
const { MundoJuego } = require('./mundo');

const PUERTO = Number.parseInt(process.env.JUEGO_PUERTO || '3001', 10) || 3001;
const HOST = process.env.JUEGO_HOST || '127.0.0.1';
const ARCHIVO_STUDIO = rutaArchivoStudio();

const MAX_BUFFER_SNAPSHOT_BYTES = 64 * 1024;
const MAX_BUFFER_DESCONEXION_BYTES = 256 * 1024;
const MAX_SIN_AUTH_GLOBAL = 25;
const MAX_SIN_AUTH_POR_IP = 2;
const TIMEOUT_SIN_AUTH_MS = 12000;
const MAX_INFRACCIONES = 8;
const MAX_FALLOS_RECUP_SOCKET = 4;

const almacen = new AlmacenJuego();
almacen.cargar();

const mundo = new MundoJuego(almacen);
const controlIp = new ControladorIp(MAX_CONEXIONES_IP);
const clientes = new Map(); // ws -> { ip, cuentaId, limitador, vivo, conectadoEn, ... }
const socketPorCuenta = new Map(); // cuentaId -> ws

function contarSinAuth(ipFiltro = null) {
    let total = 0;
    for (const s of clientes.values()) {
        if (!s.cuentaId && (!ipFiltro || s.ip === ipFiltro)) {
            total++;
        }
    }
    return total;
}

function enviar(ws, obj, esSnapshot = false) {
    if (ws.readyState !== WebSocket.OPEN) return false;
    if (ws.bufferedAmount > MAX_BUFFER_DESCONEXION_BYTES) {
        ws.terminate();
        return false;
    }
    if (esSnapshot && ws.bufferedAmount > MAX_BUFFER_SNAPSHOT_BYTES) {
        return false;
    }
    ws.send(JSON.stringify(obj));
    return true;
}

function refrescarStudio() {
    const estado = leerEstadoStudio(ARCHIVO_STUDIO);
    mundo.establecerEnVivo(estado.enVivo);
}

refrescarStudio();

const servidorHttp = http.createServer((req, res) => {
    if (req.url === '/salud') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
            ok: true,
            jugadores: mundo.jugadores.size,
            monstruos: mundo.monstruos.size,
            jefeActivo: Boolean(mundo.jefe),
            enVivo: mundo.enVivo,
            eventoSemanal: mundo.eventoSemanalActual().id,
        }));
        return;
    }
    res.writeHead(426, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Usa WebSocket en /ws');
});

// Endurecimiento HTTP contra conexiones lentas o cabeceras abusivas
servidorHttp.headersTimeout = 10000;
servidorHttp.requestTimeout = 15000;
servidorHttp.keepAliveTimeout = 15000;
servidorHttp.maxHeadersCount = 40;

const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_PAYLOAD_BYTES,
    perMessageDeflate: false, // Previene bombas de descompresion WebSocket
});

servidorHttp.on('upgrade', (req, socket, head) => {
    const ruta = (req.url || '/').split('?')[0];
    if (ruta !== '/' && ruta !== '/ws') {
        socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
    }

    if (!validarOrigen(req)) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
    }

    if (clientes.size >= MAX_JUGADORES_SALA) {
        socket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
    }

    const ip = extraerIpCliente(req);
    const ahora = Date.now();

    if (!controlIp.permitirHandshake(ip, ahora)) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
    }

    if (contarSinAuth() >= MAX_SIN_AUTH_GLOBAL || contarSinAuth(ip) >= MAX_SIN_AUTH_POR_IP) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
    }

    if (!controlIp.intentarConectar(ip)) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, ip);
    });
});

function completarEntrada(ws, sesion, cuenta, extras = {}) {
    // Si esta cuenta ya estaba conectada en otra pestana, cerramos la anterior limpiamente.
    const anterior = socketPorCuenta.get(cuenta.id);
    if (anterior && anterior !== ws) {
        enviar(anterior, { t: 'aviso', texto: 'Tu cuenta se abrió en otra pestaña o equipo.' });
        anterior.close(4000, 'Sesion reemplazada');
    }

    sesion.cuentaId = cuenta.id;
    socketPorCuenta.set(cuenta.id, ws);
    const ahora = Date.now();
    mundo.unirJugador(cuenta, ahora, { ipClave: hashSecreto(sesion.ip) });

    const evento = mundo.eventoSemanalActual(ahora);
    const bienvenida = {
        t: 'bienvenida',
        enVivo: mundo.enVivo,
        catalogo: catalogoPublico(evento),
        perfil: almacen.vistaPublicaPerfil(cuenta, ahora),
        rankings: almacen.obtenerRankings(ahora, cuenta.id),
    };
    if (extras.token) bienvenida.token = extras.token;
    if (extras.codigoRecuperacion) bienvenida.codigoRecuperacion = extras.codigoRecuperacion;
    if (extras.bonoRacha) {
        const manana = recompensaRacha(Math.min(7, cuenta.racha.actual + 1));
        const partes = [`¡Racha ${cuenta.racha.actual}d! +${extras.bonoRacha} ✨`];
        if (extras.bonoRachaXp) partes.push(`+${extras.bonoRachaXp} XP`);
        if (extras.aspectoRacha) partes.push(extras.aspectoRacha);
        partes.push(`Mañana: ${manana.etiqueta}`);
        bienvenida.avisoRacha = partes.join(' · ');
    }
    enviar(ws, bienvenida);
}

function registrarInfraccion(ws, sesion) {
    sesion.infracciones++;
    if (sesion.infracciones > MAX_INFRACCIONES) {
        ws.close(1008, 'Mensajes invalidos o excesivos');
    }
}

function manejarMensaje(ws, sesion, datos) {
    if (!datos || typeof datos !== 'object' || typeof datos.t !== 'string' || datos.t.length > 24) {
        registrarInfraccion(ws, sesion);
        return;
    }
    const ahora = Date.now();

    // Antes de autenticarse solo se aceptan "hola" y "recuperar"
    if (!sesion.cuentaId) {
        if (datos.t === 'hola') {
            if (typeof datos.token === 'string' && datos.token.length >= 32 && datos.token.length <= 128) {
                const res = almacen.autenticarToken(datos.token, ahora);
                if (res) {
                    completarEntrada(ws, sesion, res.cuenta, {
                        bonoRacha: res.bonoRacha,
                        bonoRachaXp: res.bonoRachaXp,
                        aspectoRacha: res.aspectoRacha,
                    });
                    return;
                }
            }
            if (!controlIp.permitirCreacionCuenta(sesion.ip, ahora)) {
                enviar(ws, { t: 'error', codigo: 'limite', texto: 'Demasiadas cuentas nuevas desde esta red. Espera unos minutos.' });
                return;
            }
            let apodo = apodoAleatorio();
            if (typeof datos.apodo === 'string' && datos.apodo.trim() !== '') {
                const rev = validarApodo(datos.apodo);
                if (!rev.ok) {
                    enviar(ws, { t: 'error', codigo: 'apodo', texto: rev.error });
                    return;
                }
                apodo = rev.apodo;
            }
            const creada = almacen.crearCuenta(apodo, ahora, new Set(socketPorCuenta.keys()));
            completarEntrada(ws, sesion, creada.cuenta, {
                token: creada.token,
                codigoRecuperacion: creada.codigoRecuperacion,
            });
            return;
        }

        if (datos.t === 'recuperar') {
            if (!controlIp.permitirRecuperacion(sesion.ip, ahora)) {
                enviar(ws, { t: 'error', codigo: 'limite', texto: 'Demasiados intentos. Espera unos minutos.' });
                return;
            }
            const res = typeof datos.codigo === 'string' ? almacen.recuperarPorCodigo(datos.codigo, ahora) : null;
            if (!res) {
                controlIp.registrarFalloRecuperacion(sesion.ip, ahora);
                sesion.fallosRecup++;
                enviar(ws, { t: 'error', codigo: 'recuperar', texto: 'Código de recuperación no válido.' });
                if (sesion.fallosRecup >= MAX_FALLOS_RECUP_SOCKET) {
                    ws.close(1008, 'Demasiados intentos fallidos');
                }
                return;
            }
            controlIp.registrarExitoRecuperacion(sesion.ip);
            completarEntrada(ws, sesion, res.cuenta, {
                token: res.token,
                bonoRacha: res.bonoRacha,
                bonoRachaXp: res.bonoRachaXp,
                aspectoRacha: res.aspectoRacha,
            });
            return;
        }

        registrarInfraccion(ws, sesion);
        return;
    }

    const cuenta = almacen.obtenerPorId(sesion.cuentaId);
    if (!cuenta) return;

    switch (datos.t) {
        case 'in': {
            if (typeof datos.dx !== 'number' || typeof datos.dy !== 'number') {
                registrarInfraccion(ws, sesion);
                break;
            }
            if (Number.isFinite(datos.dx) && Number.isFinite(datos.dy)) {
                mundo.establecerEntrada(sesion.cuentaId, datos.dx, datos.dy, ahora);
            }
            break;
        }
        case 'hab': {
            if (datos.id === 'impulso' || datos.id === 'nova') {
                mundo.usarHabilidad(sesion.cuentaId, datos.id, ahora);
            } else {
                registrarInfraccion(ws, sesion);
            }
            break;
        }
        case 'emote': {
            if (typeof datos.id === 'string' && datos.id.length <= 24) {
                mundo.enviarEmote(sesion.cuentaId, datos.id, ahora);
            } else {
                registrarInfraccion(ws, sesion);
            }
            break;
        }
        case 'pausa': {
            if (typeof datos.v === 'boolean') {
                mundo.establecerPausa(sesion.cuentaId, datos.v, ahora);
            }
            break;
        }
        case 'estilo': {
            if (typeof datos.id !== 'string' || datos.id.length > 24) {
                registrarInfraccion(ws, sesion);
                break;
            }
            const res = mundo.elegirEstilo(sesion.cuentaId, datos.id, ahora);
            if (!res.ok) {
                enviar(ws, { t: 'aviso', texto: res.error });
            } else if (!res.sinCambio) {
                enviar(ws, { t: 'perfil', perfil: almacen.vistaPublicaPerfil(cuenta, ahora) });
            }
            break;
        }
        case 'mejora': {
            if (typeof datos.id !== 'string' || datos.id.length > 24) {
                registrarInfraccion(ws, sesion);
                break;
            }
            const res = mundo.comprarMejora(sesion.cuentaId, datos.id, ahora);
            if (!res.ok) {
                enviar(ws, { t: 'aviso', texto: res.error });
            } else {
                enviar(ws, { t: 'perfil', perfil: almacen.vistaPublicaPerfil(cuenta, ahora) });
            }
            break;
        }
        case 'aspecto': {
            if (typeof datos.cat !== 'string' || typeof datos.id !== 'string' || datos.cat.length > 24 || datos.id.length > 32) {
                registrarInfraccion(ws, sesion);
                break;
            }
            const res = mundo.seleccionarAspecto(sesion.cuentaId, datos.cat, datos.id, ahora);
            if (!res.ok) {
                enviar(ws, { t: 'aviso', texto: res.error });
            } else if (!res.sinCambio) {
                enviar(ws, { t: 'perfil', perfil: almacen.vistaPublicaPerfil(cuenta, ahora) });
            }
            break;
        }
        case 'apodo': {
            if (typeof datos.apodo !== 'string' || datos.apodo.length > 64) {
                registrarInfraccion(ws, sesion);
                break;
            }
            if (ahora - sesion.ultimoApodoMs < 5000) {
                enviar(ws, { t: 'aviso', texto: 'Espera unos segundos antes de cambiar tu apodo otra vez.' });
                break;
            }
            const rev = validarApodo(datos.apodo);
            if (!rev.ok) {
                enviar(ws, { t: 'aviso', texto: rev.error });
                break;
            }
            sesion.ultimoApodoMs = ahora;
            mundo.cambiarApodo(sesion.cuentaId, rev.apodo);
            enviar(ws, { t: 'perfil', perfil: almacen.vistaPublicaPerfil(cuenta, ahora) });
            enviar(ws, { t: 'aviso', texto: `Apodo actualizado: ${rev.apodo}` });
            break;
        }
        case 'rotar_codigo': {
            if (ahora - sesion.ultimoCodigoMs < 10000) {
                enviar(ws, { t: 'aviso', texto: 'Espera unos segundos antes de generar otro código.' });
                break;
            }
            sesion.ultimoCodigoMs = ahora;
            const codigo = almacen.rotarCodigoRecuperacion(cuenta);
            enviar(ws, { t: 'codigo', codigoRecuperacion: codigo });
            break;
        }
        case 'ranking': {
            if (ahora - sesion.ultimoRankingMs < 2500) break;
            sesion.ultimoRankingMs = ahora;
            enviar(ws, { t: 'ranking', rankings: almacen.obtenerRankings(ahora, cuenta.id) });
            break;
        }
        case 'recuperar': {
            if (!controlIp.permitirRecuperacion(sesion.ip, ahora)) {
                enviar(ws, { t: 'aviso', texto: 'Demasiados intentos. Espera unos minutos.' });
                break;
            }
            const res = typeof datos.codigo === 'string' ? almacen.recuperarPorCodigo(datos.codigo, ahora) : null;
            if (!res) {
                controlIp.registrarFalloRecuperacion(sesion.ip, ahora);
                sesion.fallosRecup++;
                enviar(ws, { t: 'aviso', texto: 'Código de recuperación no válido.' });
                if (sesion.fallosRecup >= MAX_FALLOS_RECUP_SOCKET) {
                    ws.close(1008, 'Demasiados intentos fallidos');
                }
                break;
            }
            controlIp.registrarExitoRecuperacion(sesion.ip);
            mundo.quitarJugador(sesion.cuentaId, ahora);
            if (socketPorCuenta.get(sesion.cuentaId) === ws) {
                socketPorCuenta.delete(sesion.cuentaId);
            }
            completarEntrada(ws, sesion, res.cuenta, {
                token: res.token,
                bonoRacha: res.bonoRacha,
                bonoRachaXp: res.bonoRachaXp,
                aspectoRacha: res.aspectoRacha,
            });
            break;
        }
        default:
            registrarInfraccion(ws, sesion);
            break;
    }
}

wss.on('connection', (ws, _req, ip) => {
    const sesion = {
        ip,
        cuentaId: null,
        limitador: new LimitadorCubeta(28, 18),
        infracciones: 0,
        fallosRecup: 0,
        vivo: true,
        conectadoEn: Date.now(),
        ultimoApodoMs: 0,
        ultimoCodigoMs: 0,
        ultimoRankingMs: 0,
    };
    clientes.set(ws, sesion);

    ws.on('pong', () => {
        sesion.vivo = true;
    });

    ws.on('message', (crudo, esBinario) => {
        if (esBinario) {
            ws.close(1003, 'Solo JSON');
            return;
        }
        const ahora = Date.now();
        if (!sesion.limitador.consumir(1, ahora)) {
            registrarInfraccion(ws, sesion);
            return;
        }
        const texto = crudo.toString('utf8');
        const parsed = parsearJsonSeguro(texto, {
            maxBytes: MAX_PAYLOAD_BYTES,
            maxProfundidad: 4,
            maxClaves: 16,
            soloObjetoPlano: true,
        });
        if (!parsed.ok) {
            ws.close(1008, 'JSON invalido');
            return;
        }
        try {
            manejarMensaje(ws, sesion, parsed.valor);
        } catch (err) {
            console.error('iudex-juego: error al procesar mensaje:', err && err.message ? err.message : String(err));
            ws.close(1008, 'Mensaje rechazado');
        }
    });

    ws.on('close', () => {
        clientes.delete(ws);
        controlIp.desconectar(ip);
        if (sesion.cuentaId && socketPorCuenta.get(sesion.cuentaId) === ws) {
            socketPorCuenta.delete(sesion.cuentaId);
            mundo.quitarJugador(sesion.cuentaId, Date.now());
        }
    });

    ws.on('error', () => {
        // El cierre se limpia en el evento close.
    });
});

// Bucle principal (20Hz simulacion, 10Hz difusion AOI)
let contadorTicks = 0;
let ultimoTickMs = Date.now();

const timerTick = setInterval(() => {
    const ahora = Date.now();
    const dt = ahora - ultimoTickMs;
    ultimoTickMs = ahora;

    mundo.tick(dt, ahora);
    contadorTicks++;

    if (contadorTicks % SNAPSHOT_CADA === 0) {
        if (clientes.size > 0) {
            for (const [ws, sesion] of clientes.entries()) {
                if (!sesion.cuentaId || ws.readyState !== WebSocket.OPEN) continue;
                const res = mundo.generarPaquetePara(sesion.cuentaId, ahora);
                if (!res) continue;
                enviar(ws, res.paquete, true);
                if (res.perfilSucio) {
                    const cuenta = almacen.obtenerPorId(sesion.cuentaId);
                    if (cuenta) {
                        enviar(ws, { t: 'perfil', perfil: almacen.vistaPublicaPerfil(cuenta, ahora) });
                    }
                }
                if (res.avisos) {
                    for (const texto of res.avisos) {
                        enviar(ws, { t: 'aviso', texto });
                    }
                }
            }
        }
        mundo.limpiarEventos();
    }

    try {
        almacen.guardarSiSucio(ahora);
    } catch (err) {
        console.error('iudex-juego: error al guardar datos:', err.message);
    }
}, TICK_MS);

// Lectura periodica del estado de Studio (cada 5s)
const timerStudio = setInterval(refrescarStudio, 5000);

// Latido y limpieza rapida de sockets sin autenticar, caidos o AFK prolongado
let ciclosLatido = 0;
const timerLatido = setInterval(() => {
    const ahora = Date.now();
    ciclosLatido++;
    controlIp.limpiar(ahora);

    for (const [ws, sesion] of clientes.entries()) {
        if (!sesion.cuentaId && ahora - sesion.conectadoEn > TIMEOUT_SIN_AUTH_MS) {
            ws.close(4001, 'Sin autenticacion');
            continue;
        }
        if (sesion.cuentaId && mundo.estaAfkDesconectable(sesion.cuentaId, ahora)) {
            ws.close(4002, 'Inactividad');
            continue;
        }
        // Ping/pong cada 20s (cada 2 ciclos de 10s)
        if (ciclosLatido % 2 === 0) {
            if (!sesion.vivo) {
                ws.terminate();
                continue;
            }
            sesion.vivo = false;
            ws.ping();
        }
    }
}, 10000);

let apagando = false;
function apagar(codigoSalida = 0) {
    if (apagando) return;
    apagando = true;
    clearInterval(timerTick);
    clearInterval(timerStudio);
    clearInterval(timerLatido);
    try {
        almacen.guardarAhora();
    } catch (err) {
        console.error('iudex-juego: error al guardar en apagado:', err.message);
    }
    for (const ws of clientes.keys()) {
        ws.close(1001, 'Reinicio del servidor');
    }
    wss.close(() => {
        servidorHttp.close(() => process.exit(codigoSalida));
    });
    setTimeout(() => process.exit(codigoSalida), 2000).unref();
}

process.on('SIGTERM', () => apagar(0));
process.on('SIGINT', () => apagar(0));
process.on('uncaughtException', (err) => {
    console.error('iudex-juego: excepcion no controlada:', err && err.stack ? err.stack : String(err));
    apagar(1);
});
process.on('unhandledRejection', (err) => {
    console.error('iudex-juego: promesa rechazada no controlada:', err && err.stack ? err.stack : String(err));
});

servidorHttp.listen(PUERTO, HOST, () => {
    console.log(`Valle Chispa escuchando en ${HOST}:${PUERTO}`);
});
