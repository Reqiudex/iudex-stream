'use strict';

const http = require('node:http');
const {
    TICK_MS,
    SNAPSHOT_CADA,
    MAX_JUGADORES_SALA,
    MAX_CONEXIONES_IP,
    MAX_PAYLOAD_BYTES,
    catalogoPublico,
    formatearAvisoRacha,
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

const MAX_BUFFER_SNAPSHOT_BYTES = 64 * 1024;
const MAX_BUFFER_DESCONEXION_BYTES = 256 * 1024;
const MAX_SIN_AUTH_GLOBAL = 25;
const MAX_SIN_AUTH_POR_IP = 4;
const TIMEOUT_SIN_AUTH_MS = 12000;
const MAX_INFRACCIONES = 8;
const MAX_FALLOS_RECUP_SOCKET = 4;

function crearServidorJuego(opciones = {}) {
    const { WebSocketServer, WebSocket } = opciones.ws || require('ws');
    const puerto = opciones.puerto ?? PUERTO;
    const host = opciones.host ?? HOST;
    const archivoStudio = opciones.rutaStudio || rutaArchivoStudio(opciones.carpeta);
    const salirProceso = opciones.salirProceso === true;

    const almacen = new AlmacenJuego({ carpeta: opciones.carpeta });
    almacen.cargar();

    const mundo = new MundoJuego(almacen, opciones.mundoOpciones || {});
    const controlIp = new ControladorIp(
        opciones.maxConexionesIp ?? MAX_CONEXIONES_IP,
        undefined,
        undefined,
        undefined,
        undefined,
        opciones.controlIpOpciones || {}
    );
    const clientes = new Map(); // ws -> { ip, cuentaId, limitador, vivo, conectadoEn, cerrado, ... }
    const socketPorCuenta = new Map(); // cuentaId -> ws
    let upgradesEnCurso = 0;
    let apagando = false;
    let timerTick = null;
    let timerStudio = null;
    let timerLatido = null;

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
        if (!ws || ws.readyState !== WebSocket.OPEN) return false;
        if (ws.bufferedAmount > MAX_BUFFER_DESCONEXION_BYTES) {
            try { ws.terminate(); } catch { /* ignore */ }
            return false;
        }
        if (esSnapshot && ws.bufferedAmount > MAX_BUFFER_SNAPSHOT_BYTES) {
            return false;
        }
        try {
            ws.send(JSON.stringify(obj));
            return true;
        } catch {
            try { ws.terminate(); } catch { /* ignore */ }
            return false;
        }
    }

    /** Persiste de inmediato operaciones críticas (recuperación, rotación de código y cuentas nuevas). */
    function persistirCritico(ahora, forzar = true) {
        try {
            if (forzar || almacen.cuentas.size <= 2000 || (ahora - almacen.ultimoGuardadoMs) >= 1000 || ahora < almacen.ultimoGuardadoMs) {
                if (!almacen.guardarAhora(ahora)) {
                    almacen.marcarUrgente();
                    return !forzar;
                }
            } else {
                almacen.marcarUrgente();
            }
            return true;
        } catch (err) {
            console.error('iudex-juego: error al guardar operación crítica:', err && err.message ? err.message : String(err));
            almacen.marcarUrgente();
            return false;
        }
    }

    function refrescarStudio() {
        const estado = leerEstadoStudio(archivoStudio);
        mundo.establecerEnVivo(estado.enVivo);
    }

    refrescarStudio();

    const servidorHttp = http.createServer((req, res) => {
        if (req.url === '/salud') {
            res.writeHead(200, {
                'Content-Type': 'application/json; charset=utf-8',
                Connection: 'close',
            });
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
        res.writeHead(426, {
            'Content-Type': 'text/plain; charset=utf-8',
            Connection: 'close',
        });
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
        perMessageDeflate: false, // Previene bombas de descompresión WebSocket
    });

    function rechazarUpgrade(socket, estado) {
        const respuesta = `HTTP/1.1 ${estado}\r\nConnection: close\r\n\r\n`;
        if (socket && typeof socket.on === 'function') {
            socket.on('error', () => {});
        }
        try {
            if (typeof socket.end === 'function') {
                socket.end(respuesta);
            } else {
                socket.write(respuesta);
                socket.destroy();
            }
        } catch {
            try { socket.destroy(); } catch { /* ignore */ }
        }
    }

    function manejarUpgrade(req, socket, head) {
        if (apagando) {
            rechazarUpgrade(socket, '503 Service Unavailable');
            return;
        }

        const ruta = (req.url || '/').split('?')[0];
        if (ruta !== '/' && ruta !== '/ws') {
            rechazarUpgrade(socket, '404 Not Found');
            return;
        }

        if (!validarOrigen(req)) {
            rechazarUpgrade(socket, '403 Forbidden');
            return;
        }

        if (clientes.size + upgradesEnCurso >= MAX_JUGADORES_SALA) {
            rechazarUpgrade(socket, '503 Service Unavailable');
            return;
        }

        const ip = extraerIpCliente(req);
        const ahora = Date.now();

        if (!controlIp.permitirHandshake(ip, ahora)) {
            rechazarUpgrade(socket, '429 Too Many Requests');
            return;
        }

        if (contarSinAuth() + upgradesEnCurso >= MAX_SIN_AUTH_GLOBAL || contarSinAuth(ip) >= MAX_SIN_AUTH_POR_IP) {
            rechazarUpgrade(socket, '429 Too Many Requests');
            return;
        }

        if (!controlIp.intentarConectar(ip)) {
            rechazarUpgrade(socket, '429 Too Many Requests');
            return;
        }

        upgradesEnCurso++;
        let liberado = false;
        const liberarAntesDeConexion = () => {
            if (liberado) return;
            liberado = true;
            upgradesEnCurso = Math.max(0, upgradesEnCurso - 1);
            controlIp.desconectar(ip);
        };
        socket.once('close', liberarAntesDeConexion);

        try {
            wss.handleUpgrade(req, socket, head, (ws) => {
                if (liberado || apagando) {
                    liberarAntesDeConexion();
                    try { ws.terminate(); } catch { /* ignore */ }
                    return;
                }
                liberado = true;
                upgradesEnCurso = Math.max(0, upgradesEnCurso - 1);
                if (typeof socket.removeListener === 'function') {
                    socket.removeListener('close', liberarAntesDeConexion);
                }
                wss.emit('connection', ws, req, ip);
            });
        } catch {
            liberarAntesDeConexion();
            try { socket.destroy(); } catch { /* ignore */ }
        }
    }

    servidorHttp.on('upgrade', manejarUpgrade);

    function completarEntrada(ws, sesion, cuenta, extras = {}) {
        const ahora = Date.now();
        // Si esta cuenta ya estaba conectada en otra pestaña, preservamos su estado real antes de cerrarla.
        const anterior = socketPorCuenta.get(cuenta.id);
        if (anterior && anterior !== ws) {
            const sesionAnterior = clientes.get(anterior);
            if (sesionAnterior) {
                sesionAnterior.cuentaId = null;
                sesionAnterior.cerrado = true;
                sesionAnterior.cerradoEn = ahora;
            }
            mundo.quitarJugador(cuenta.id, ahora);
            socketPorCuenta.delete(cuenta.id);
            enviar(anterior, { t: 'aviso', texto: 'Tu cuenta se abrió en otra pestaña o dispositivo.' });
            try { anterior.close(4000, 'Sesión reemplazada'); } catch { /* ignore */ }
        }

        sesion.cuentaId = cuenta.id;
        socketPorCuenta.set(cuenta.id, ws);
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
            bienvenida.avisoRacha = formatearAvisoRacha(cuenta, extras);
        }
        enviar(ws, bienvenida);
    }

    function cerrarSesion(ws, sesion, codigo, razon, ahora = Date.now()) {
        if (!sesion.cerrado) {
            sesion.cerrado = true;
            sesion.cerradoEn = ahora;
        }
        try { ws.close(codigo, razon); } catch { /* ignore */ }
    }

    function terminarSesion(ws, sesion, ahora) {
        sesion.cerrado = true;
        sesion.cerradoEn = ahora;
        try { ws.terminate(); } catch { /* ignore */ }
    }

    function enEnfriamiento(ultimoMs, cdMs, ahora) {
        return ultimoMs > 0 && ahora >= ultimoMs && (ahora - ultimoMs) < cdMs;
    }

    function registrarInfraccion(ws, sesion) {
        sesion.infracciones++;
        if (sesion.infracciones > MAX_INFRACCIONES) {
            cerrarSesion(ws, sesion, 1008, 'Mensajes inválidos o excesivos');
        }
    }

    function manejarRecuperacion(ws, sesion, datos, ahora) {
        const autenticado = Boolean(sesion.cuentaId);
        const avisarFallo = (codigo, texto) => {
            enviar(ws, autenticado ? { t: 'aviso', texto } : { t: 'error', codigo, texto });
        };
        if (!controlIp.permitirRecuperacion(sesion.ip, ahora)) {
            avisarFallo('limite', 'Demasiados intentos. Espera unos minutos.');
            return;
        }
        const res = typeof datos.codigo === 'string' ? almacen.recuperarPorCodigo(datos.codigo, ahora) : null;
        if (!res) {
            controlIp.registrarFalloRecuperacion(sesion.ip, ahora);
            sesion.fallosRecup++;
            avisarFallo('recuperar', 'Código de recuperación no válido.');
            if (sesion.fallosRecup >= MAX_FALLOS_RECUP_SOCKET) {
                cerrarSesion(ws, sesion, 1008, 'Demasiados intentos fallidos');
            }
            return;
        }
        controlIp.registrarExitoRecuperacion(sesion.ip);
        sesion.fallosRecup = 0;
        persistirCritico(ahora, true);
        if (autenticado) {
            mundo.quitarJugador(sesion.cuentaId, ahora);
            if (socketPorCuenta.get(sesion.cuentaId) === ws) {
                socketPorCuenta.delete(sesion.cuentaId);
            }
        }
        completarEntrada(ws, sesion, res.cuenta, {
            token: res.token,
            bonoRacha: res.bonoRacha,
            bonoRachaXp: res.bonoRachaXp,
            aspectoRacha: res.aspectoRacha,
        });
    }

    function manejarMensaje(ws, sesion, datos) {
        if (apagando || sesion.cerrado) return;
        if (!datos || typeof datos !== 'object' || typeof datos.t !== 'string' || datos.t.length > 24) {
            registrarInfraccion(ws, sesion);
            return;
        }
        const ahora = Date.now();

        // Antes de autenticarse solo se aceptan "hola" y "recuperar"
        if (!sesion.cuentaId) {
            if (datos.t === 'hola') {
                if (typeof datos.token === 'string' && datos.token.length > 0) {
                    const res = (datos.token.length >= 32 && datos.token.length <= 128)
                        ? almacen.autenticarToken(datos.token, ahora)
                        : null;
                    if (res) {
                        completarEntrada(ws, sesion, res.cuenta, {
                            bonoRacha: res.bonoRacha,
                            bonoRachaXp: res.bonoRachaXp,
                            aspectoRacha: res.aspectoRacha,
                        });
                        return;
                    }
                    if (typeof datos.apodo !== 'string') {
                        enviar(ws, {
                            t: 'error',
                            codigo: 'token',
                            texto: 'Tu sesión venció o se abrió en otro dispositivo. Elige un apodo o usa tu código.',
                        });
                        return;
                    }
                }
                // Validar el apodo antes de consumir cuota de creación de cuentas.
                let apodo = apodoAleatorio();
                if (typeof datos.apodo === 'string' && datos.apodo.trim() !== '') {
                    const rev = validarApodo(datos.apodo);
                    if (!rev.ok) {
                        enviar(ws, { t: 'error', codigo: 'apodo', texto: rev.error });
                        return;
                    }
                    apodo = rev.apodo;
                }
                if (!controlIp.permitirCreacionCuenta(sesion.ip, ahora)) {
                    enviar(ws, { t: 'error', codigo: 'limite', texto: 'Demasiadas cuentas nuevas desde esta red. Espera unos minutos.' });
                    return;
                }
                const creada = almacen.crearCuenta(apodo, ahora, new Set(socketPorCuenta.keys()));
                persistirCritico(ahora, false);
                completarEntrada(ws, sesion, creada.cuenta, {
                    token: creada.token,
                    codigoRecuperacion: creada.codigoRecuperacion,
                });
                return;
            }

            if (datos.t === 'recuperar') {
                manejarRecuperacion(ws, sesion, datos, ahora);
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
                } else {
                    registrarInfraccion(ws, sesion);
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
                if (enEnfriamiento(sesion.ultimoApodoMs, 5000, ahora)) {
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
                if (enEnfriamiento(sesion.ultimoCodigoMs, 10000, ahora)) {
                    enviar(ws, { t: 'aviso', texto: 'Espera unos segundos antes de generar otro código.' });
                    break;
                }
                const recupHashPrev = cuenta.recupHash;
                const codigo = almacen.rotarCodigoRecuperacion(cuenta);
                if (!persistirCritico(ahora, true)) {
                    almacen.restaurarRecupHash(cuenta, recupHashPrev);
                    enviar(ws, { t: 'aviso', texto: 'No se pudo guardar el nuevo código ahora. Intenta en unos segundos.' });
                    break;
                }
                sesion.ultimoCodigoMs = ahora;
                enviar(ws, { t: 'codigo', codigoRecuperacion: codigo });
                break;
            }
            case 'ranking': {
                if (enEnfriamiento(sesion.ultimoRankingMs, 2500, ahora)) break;
                sesion.ultimoRankingMs = ahora;
                enviar(ws, { t: 'ranking', rankings: almacen.obtenerRankings(ahora, cuenta.id) });
                break;
            }
            case 'sala': {
                if (enEnfriamiento(sesion.ultimoSalaMs, 2500, ahora)) break;
                sesion.ultimoSalaMs = ahora;
                enviar(ws, { t: 'sala', sala: mundo.obtenerResumenSala(sesion.cuentaId, ahora) });
                break;
            }
            case 'recuperar': {
                manejarRecuperacion(ws, sesion, datos, ahora);
                break;
            }
            default:
                registrarInfraccion(ws, sesion);
                break;
        }
    }

    function conectarSocket(ws, ip) {
        const sesion = {
            ip,
            cuentaId: null,
            limitador: new LimitadorCubeta(28, 18),
            infracciones: 0,
            fallosRecup: 0,
            vivo: true,
            cerrado: false,
            cerradoEn: 0,
            conectadoEn: Date.now(),
            ultimoApodoMs: 0,
            ultimoCodigoMs: 0,
            ultimoRankingMs: 0,
            ultimoSalaMs: 0,
        };
        clientes.set(ws, sesion);
        let desconectado = false;

        ws.on('pong', () => {
            sesion.vivo = true;
        });

        ws.on('message', (crudo, esBinario) => {
            if (apagando || sesion.cerrado || ws.readyState !== WebSocket.OPEN) return;
            if (esBinario) {
                cerrarSesion(ws, sesion, 1003, 'Solo JSON');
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
                cerrarSesion(ws, sesion, 1008, 'JSON inválido');
                return;
            }
            try {
                manejarMensaje(ws, sesion, parsed.valor);
            } catch (err) {
                console.error('iudex-juego: error al procesar mensaje:', err && err.message ? err.message : String(err));
                cerrarSesion(ws, sesion, 1008, 'Mensaje rechazado');
            }
        });

        ws.on('close', () => {
            if (desconectado) return;
            desconectado = true;
            sesion.cerrado = true;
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

        return sesion;
    }

    wss.on('connection', (ws, _req, ip) => {
        conectarSocket(ws, ip);
    });

    function iniciar() {
        // Bucle principal (20Hz simulación, 10Hz difusión AOI)
        let contadorTicks = 0;
        let ultimoTickMs = Date.now();

        timerTick = setInterval(() => {
            const ahora = Date.now();
            const dt = ahora - ultimoTickMs;
            ultimoTickMs = ahora;

            try {
                mundo.tick(dt, ahora);
                contadorTicks++;

                if (contadorTicks % SNAPSHOT_CADA === 0) {
                    try {
                        if (clientes.size > 0) {
                            for (const [ws, sesion] of clientes.entries()) {
                                if (!sesion.cuentaId || sesion.cerrado || ws.readyState !== WebSocket.OPEN) continue;
                                // Comprobar contrapresión ANTES de mutar el estado delta de cristales/metadatos del jugador.
                                if (ws.bufferedAmount > MAX_BUFFER_DESCONEXION_BYTES) {
                                    terminarSesion(ws, sesion, ahora);
                                    continue;
                                }
                                if (ws.bufferedAmount > MAX_BUFFER_SNAPSHOT_BYTES) continue;
                                const res = mundo.generarPaquetePara(sesion.cuentaId, ahora, {
                                    respetarPausa: true,
                                    coalescerPerfil: true,
                                });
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
                    } finally {
                        mundo.limpiarEventos();
                    }
                }
            } catch (err) {
                console.error('iudex-juego: error en ciclo de simulación:', err && err.message ? err.message : String(err));
                mundo.limpiarEventos();
            }

            try {
                almacen.guardarSiSucio(ahora);
            } catch (err) {
                console.error('iudex-juego: error al guardar datos:', err && err.message ? err.message : String(err));
            }
        }, TICK_MS);

        // Lectura periódica del estado de Studio (cada 5s)
        timerStudio = setInterval(refrescarStudio, 5000);

        // Latido y limpieza rápida de sockets sin autenticar, caídos o AFK prolongado
        timerLatido = setInterval(() => revisarLatido(Date.now()), 10000);

        servidorHttp.listen(puerto, host, () => {
            console.log(`Valle Chispa escuchando en ${host}:${puerto}`);
        });
    }

    let ciclosLatido = 0;
    function revisarLatido(ahora = Date.now()) {
        ciclosLatido++;
        controlIp.limpiar(ahora);

        for (const [ws, sesion] of clientes.entries()) {
            if (sesion.cerrado) {
                if (ahora < (sesion.cerradoEn || 0) || ahora - (sesion.cerradoEn || 0) >= 5000) {
                    try { ws.terminate(); } catch { /* ignore */ }
                }
                continue;
            }
            if (!sesion.cuentaId && ahora >= sesion.conectadoEn && ahora - sesion.conectadoEn > TIMEOUT_SIN_AUTH_MS) {
                cerrarSesion(ws, sesion, 4001, 'Sin autenticación', ahora);
                continue;
            }
            if (sesion.cuentaId && mundo.estaAfkDesconectable(sesion.cuentaId, ahora)) {
                cerrarSesion(ws, sesion, 4002, 'Inactividad', ahora);
                continue;
            }
            // Ping/pong cada 20s (cada 2 ciclos de 10s)
            if (ciclosLatido % 2 === 0) {
                if (!sesion.vivo) {
                    terminarSesion(ws, sesion, ahora);
                    continue;
                }
                sesion.vivo = false;
                try { ws.ping(); } catch {
                    terminarSesion(ws, sesion, ahora);
                }
            }
        }
    }

    function apagar(codigoSalida = 0) {
        if (apagando) return;
        apagando = true;
        if (timerTick) clearInterval(timerTick);
        if (timerStudio) clearInterval(timerStudio);
        if (timerLatido) clearInterval(timerLatido);
        try {
            if (!almacen.guardarAhora() && almacen.sucio) {
                console.error('iudex-juego: no se pudo adquirir el bloqueo de guardado al apagar.');
            }
        } catch (err) {
            console.error('iudex-juego: error al guardar en apagado:', err && err.message ? err.message : String(err));
        }
        for (const [ws, sesion] of clientes.entries()) {
            cerrarSesion(ws, sesion, 1001, 'Reinicio del servidor');
        }
        let cerradoHttp = false;
        let timerForzar = null;
        const finalizarSalida = () => {
            cerradoHttp = true;
            if (timerForzar) {
                clearTimeout(timerForzar);
                timerForzar = null;
            }
            if (salirProceso) process.exit(codigoSalida);
        };
        wss.close(() => {
            if (servidorHttp.listening) {
                servidorHttp.close(finalizarSalida);
                if (typeof servidorHttp.closeIdleConnections === 'function') {
                    servidorHttp.closeIdleConnections();
                }
                if (!cerradoHttp) {
                    timerForzar = setTimeout(() => {
                        timerForzar = null;
                        for (const ws of clientes.keys()) {
                            try { ws.terminate(); } catch { /* ignore */ }
                        }
                        if (typeof servidorHttp.closeAllConnections === 'function') {
                            servidorHttp.closeAllConnections();
                        }
                    }, 150);
                    if (typeof timerForzar.unref === 'function') timerForzar.unref();
                }
            } else {
                finalizarSalida();
            }
        });
        if (salirProceso) {
            setTimeout(() => process.exit(codigoSalida), 2000).unref();
        }
    }

    return {
        servidorHttp,
        wss,
        almacen,
        mundo,
        controlIp,
        clientes,
        socketPorCuenta,
        manejarUpgrade,
        conectarSocket,
        manejarMensaje,
        refrescarStudio,
        revisarLatido,
        iniciar,
        apagar,
    };
}

if (require.main === module) {
    const servidor = crearServidorJuego({ salirProceso: true });
    process.on('SIGTERM', () => servidor.apagar(0));
    process.on('SIGINT', () => servidor.apagar(0));
    process.on('uncaughtException', (err) => {
        console.error('iudex-juego: excepción no controlada:', err && err.stack ? err.stack : String(err));
        servidor.apagar(1);
    });
    process.on('unhandledRejection', (err) => {
        console.error('iudex-juego: promesa rechazada no controlada:', err && err.stack ? err.stack : String(err));
    });
    servidor.iniciar();
}

module.exports = { crearServidorJuego };
