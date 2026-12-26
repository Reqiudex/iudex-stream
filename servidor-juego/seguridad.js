'use strict';

const crypto = require('node:crypto');
const net = require('node:net');

const ALFABETO_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CLAVES_PROHIBIDAS_JSON = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_MAPA_IPS = 4000;

function hashSecreto(valor) {
    return crypto.createHash('sha256').update(String(valor), 'utf8').digest('hex');
}

/** Comparacion en tiempo constante para hashes hexadecimales. */
function compararHashSeguro(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
        return false;
    }
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

function generarToken() {
    return crypto.randomBytes(32).toString('hex');
}

/** Codigo legible de 12 caracteres (XXXX-XXXX-XXXX, ~59.4 bits de entropia sin sesgo modulo). */
function generarCodigoRecuperacion() {
    let salida = '';
    for (let i = 0; i < 12; i++) {
        salida += ALFABETO_CODIGO[crypto.randomInt(0, ALFABETO_CODIGO.length)];
        if (i === 3 || i === 7) salida += '-';
    }
    return salida;
}

function normalizarCodigoRecuperacion(entrada) {
    if (typeof entrada !== 'string') return null;
    if (entrada.length > 32) return null;
    const limpio = entrada.toUpperCase().replace(/[\s-]+/g, '');
    if (limpio.length !== 12) return null;
    for (const ch of limpio) {
        if (!ALFABETO_CODIGO.includes(ch)) return null;
    }
    return `${limpio.slice(0, 4)}-${limpio.slice(4, 8)}-${limpio.slice(8, 12)}`;
}

/**
 * Analiza JSON de forma defensiva contra bombas de anidamiento, exceso de claves
 * y contaminacion de prototipos (__proto__, constructor, prototype).
 */
function parsearJsonSeguro(texto, opciones = {}) {
    if (typeof texto !== 'string') {
        return { ok: false, motivo: 'tipo' };
    }
    const maxBytes = opciones.maxBytes ?? 2048;
    const maxProfundidad = opciones.maxProfundidad ?? 6;
    const maxClaves = opciones.maxClaves ?? 24;
    const soloObjetoPlano = opciones.soloObjetoPlano !== false;

    if (texto.length === 0 || Buffer.byteLength(texto, 'utf8') > maxBytes) {
        return { ok: false, motivo: 'tamano' };
    }

    // Escaneo O(N) de profundidad antes de JSON.parse para bloquear bombas de pila
    let profundidad = 0;
    let enCadena = false;
    let escapado = false;
    for (let i = 0; i < texto.length; i++) {
        const ch = texto[i];
        if (enCadena) {
            if (escapado) {
                escapado = false;
            } else if (ch === '\\') {
                escapado = true;
            } else if (ch === '"') {
                enCadena = false;
            }
            continue;
        }
        if (ch === '"') {
            enCadena = true;
        } else if (ch === '{' || ch === '[') {
            profundidad++;
            if (profundidad > maxProfundidad) {
                return { ok: false, motivo: 'profundidad' };
            }
        } else if (ch === '}' || ch === ']') {
            profundidad--;
        }
    }

    let clavePeligrosa = false;
    let totalClaves = 0;
    let valor;
    try {
        valor = JSON.parse(texto, (clave, val) => {
            if (clave !== '') {
                if (CLAVES_PROHIBIDAS_JSON.has(clave)) {
                    clavePeligrosa = true;
                    return undefined;
                }
                totalClaves++;
                if (totalClaves > maxClaves) {
                    throw new Error('exceso_claves');
                }
            }
            return val;
        });
    } catch (err) {
        return { ok: false, motivo: err && err.message === 'exceso_claves' ? 'claves' : 'json' };
    }

    if (clavePeligrosa) {
        return { ok: false, motivo: 'prototipo' };
    }
    if (soloObjetoPlano && (!valor || typeof valor !== 'object' || Array.isArray(valor))) {
        return { ok: false, motivo: 'estructura' };
    }
    return { ok: true, valor };
}

function normalizarIp(ip) {
    if (!ip || typeof ip !== 'string') return 'desconocida';
    let limpia = ip.trim().toLowerCase();
    if (limpia.startsWith('::ffff:')) {
        limpia = limpia.slice(7);
    }
    // Quitar puerto IPv4 si viene en formato ip:puerto
    if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(limpia)) {
        limpia = limpia.split(':')[0];
    }
    return limpia || 'desconocida';
}

function esLoopback(ip) {
    const n = normalizarIp(ip);
    return n === '127.0.0.1' || n === '::1';
}

/**
 * Extrae la IP real del cliente sin fiarse de cabeceras falsificadas por el cliente.
 * - Si la conexion no llega desde loopback (Apache local), ignora todas las cabeceras.
 * - Si llega desde Apache (loopback):
 *   - Con proxiesConfiables === 1 (solo Apache): usa X-Iudex-Peer (sobreescrita por Apache
 *     con REMOTE_ADDR) o el ultimo elemento de X-Forwarded-For (el que anadio Apache).
 *   - Con proxiesConfiables > 1 (ej. Nginx/Cloudflare + Apache): toma el elemento a
 *     `proxiesConfiables` saltos desde la DERECHA de X-Forwarded-For, ignorando cualquier
 *     valor inyectado a la izquierda por el cliente.
 */
function extraerIpCliente(req, opciones = {}) {
    const remota = normalizarIp(req && req.socket ? req.socket.remoteAddress : '');
    if (!esLoopback(remota)) {
        return remota;
    }

    const cabeceras = (req && req.headers) || {};

    // La web llega por Cloudflare: el proxy intermedio pone la misma dirección a todos, y esta
    // cabecera (que Cloudflare fija y el visitante no puede escribir) trae la de cada uno.
    const porCloudflare = normalizarIp(String(cabeceras["cf-connecting-ip"] || ""));
    if (net.isIP(porCloudflare) !== 0) {
        return porCloudflare;
    }

    const hops = Math.max(1, Number.parseInt(String(opciones.proxiesConfiables ?? process.env.JUEGO_PROXIES_CONFIABLES ?? '1'), 10) || 1);

    if (hops === 1 && typeof cabeceras['x-iudex-peer'] === 'string') {
        const peer = normalizarIp(cabeceras['x-iudex-peer']);
        if (net.isIP(peer) !== 0) {
            return peer;
        }
    }

    const xff = cabeceras['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
        const lista = xff
            .split(',')
            .map((parte) => normalizarIp(parte))
            .filter((ip) => net.isIP(ip) !== 0);
        if (lista.length > 0) {
            const idx = Math.max(0, lista.length - hops);
            return lista[idx];
        }
    }

    return remota;
}

/**
 * Comprueba la cabecera Origin en el handshake WebSocket.
 * Acepta origenes de la lista explicita (si se configura) o mismo Host que la peticion.
 */
function validarOrigen(req, origenesPermitidos = null) {
    const cabeceras = (req && req.headers) || {};
    const origen = cabeceras.origin;
    if (typeof origen !== 'string' || !origen.trim()) {
        return false;
    }
    let url;
    try {
        url = new URL(origen);
    } catch {
        return false;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return false;
    }

    const lista = Array.isArray(origenesPermitidos) && origenesPermitidos.length > 0
        ? origenesPermitidos.map((s) => String(s).trim().toLowerCase().replace(/\/+$/, '')).filter(Boolean)
        : (process.env.JUEGO_ORIGENES || '')
            .split(',')
            .map((s) => s.trim().toLowerCase().replace(/\/+$/, ''))
            .filter(Boolean);

    if (lista.length > 0) {
        return lista.includes(url.origin.toLowerCase());
    }

    const host = String(cabeceras.host || '').trim().toLowerCase();
    if (!host) return false;
    const puertoDefecto = url.protocol === 'https:' ? ':443' : ':80';
    const hostNorm = host.endsWith(puertoDefecto) ? host.slice(0, -puertoDefecto.length) : host;
    return url.host.toLowerCase() === hostNorm;
}

/** Limitador por cubeta de fichas (token bucket) sin temporizadores por cliente. */
class LimitadorCubeta {
    constructor(capacidad, recargaPorSegundo) {
        this.capacidad = capacidad;
        this.recargaPorMs = recargaPorSegundo / 1000;
        this.fichas = capacidad;
        this.ultimoMs = Date.now();
    }

    consumir(cantidad = 1, ahoraMs = Date.now()) {
        const transcurrido = Math.max(0, ahoraMs - this.ultimoMs);
        this.ultimoMs = ahoraMs;
        this.fichas = Math.min(this.capacidad, this.fichas + transcurrido * this.recargaPorMs);
        if (this.fichas < cantidad) {
            return false;
        }
        this.fichas -= cantidad;
        return true;
    }
}

/**
 * Control de conexiones simultaneas, ritmo de handshakes, creacion de cuentas
 * y fuerza bruta de recuperacion (por IP y global, con tope estricto de memoria).
 */
class ControladorIp {
    constructor(
        maxConexionesPorIp = 4,
        maxIntentosRecup = 8,
        ventanaRecupMs = 15 * 60 * 1000,
        maxCreaciones = 20,
        ventanaCreacionesMs = 15 * 60 * 1000,
        opciones = {}
    ) {
        this.maxConexionesPorIp = maxConexionesPorIp;
        this.maxIntentosRecup = maxIntentosRecup;
        this.ventanaRecupMs = ventanaRecupMs;
        this.maxCreaciones = maxCreaciones;
        this.ventanaCreacionesMs = ventanaCreacionesMs;

        this.maxHandshakesPorIp = opciones.maxHandshakesPorIp ?? 60;
        this.ventanaHandshakeMs = opciones.ventanaHandshakeMs ?? 60 * 1000;
        this.maxHandshakesGlobales = opciones.maxHandshakesGlobales ?? 150;
        this.ventanaHandshakeGlobalMs = opciones.ventanaHandshakeGlobalMs ?? 10 * 1000;

        this.maxCreacionesGlobales = opciones.maxCreacionesGlobales ?? 60;
        this.maxRecupGlobales = opciones.maxRecupGlobales ?? 60;
        this.ventanaRecupGlobalMs = opciones.ventanaRecupGlobalMs ?? 5 * 60 * 1000;

        this.conexiones = new Map();
        this.recuperaciones = new Map();
        this.creaciones = new Map();
        this.handshakes = new Map();
        this.fallosRecup = new Map(); // ip -> { cuenta, bloqueoHasta, ultimoMs }

        this.handshakesGlobales = [];
        this.creacionesGlobales = [];
        this.recupGlobales = [];
    }

    _acotarMapa(mapa) {
        while (mapa.size >= MAX_MAPA_IPS) {
            const primeraClave = mapa.keys().next().value;
            if (primeraClave === undefined) break;
            mapa.delete(primeraClave);
        }
    }

    _podarGlobal(lista, ventanaMs, ahoraMs) {
        let corte = 0;
        while (corte < lista.length && (ahoraMs - lista[corte] >= ventanaMs || lista[corte] > ahoraMs + 60000)) {
            corte++;
        }
        if (corte > 0) lista.splice(0, corte);
    }

    /**
     * Comprueba primero el límite por IP y luego el global antes de consumir cualquiera de los dos.
     * Evita que una sola IP saturada agote la cuota global del resto de jugadores.
     */
    _consumirPorIpYGlobal(mapa, ip, maxIp, ventanaIpMs, listaGlobal, maxGlobal, ventanaGlobalMs, ahoraMs) {
        if (mapa.size > 500) {
            this.limpiar(ahoraMs);
        }
        const marcas = (mapa.get(ip) || []).filter((t) => ahoraMs >= t && ahoraMs - t < ventanaIpMs);
        if (marcas.length >= maxIp) {
            mapa.set(ip, marcas);
            return false;
        }
        this._podarGlobal(listaGlobal, ventanaGlobalMs, ahoraMs);
        if (listaGlobal.length >= maxGlobal) {
            if (marcas.length > 0) mapa.set(ip, marcas);
            else mapa.delete(ip);
            return false;
        }
        if (!mapa.has(ip)) {
            this._acotarMapa(mapa);
        }
        marcas.push(ahoraMs);
        mapa.set(ip, marcas);
        listaGlobal.push(ahoraMs);
        return true;
    }

    permitirHandshake(ip, ahoraMs = Date.now()) {
        return this._consumirPorIpYGlobal(
            this.handshakes, ip, this.maxHandshakesPorIp, this.ventanaHandshakeMs,
            this.handshakesGlobales, this.maxHandshakesGlobales, this.ventanaHandshakeGlobalMs,
            ahoraMs
        );
    }

    intentarConectar(ip) {
        const actual = this.conexiones.get(ip) || 0;
        if (actual >= this.maxConexionesPorIp) {
            return false;
        }
        this.conexiones.set(ip, actual + 1);
        return true;
    }

    desconectar(ip) {
        const actual = this.conexiones.get(ip) || 0;
        if (actual <= 1) {
            this.conexiones.delete(ip);
        } else {
            this.conexiones.set(ip, actual - 1);
        }
    }

    permitirRecuperacion(ip, ahoraMs = Date.now()) {
        const fallo = this.fallosRecup.get(ip);
        if (fallo && ahoraMs >= fallo.ultimoMs && ahoraMs < fallo.bloqueoHasta) {
            return false;
        }
        return this._consumirPorIpYGlobal(
            this.recuperaciones, ip, this.maxIntentosRecup, this.ventanaRecupMs,
            this.recupGlobales, this.maxRecupGlobales, this.ventanaRecupGlobalMs,
            ahoraMs
        );
    }

    /** Retroceso exponencial tras códigos de recuperación erróneos para frenar fuerza bruta. */
    registrarFalloRecuperacion(ip, ahoraMs = Date.now()) {
        if (!this.fallosRecup.has(ip)) {
            this._acotarMapa(this.fallosRecup);
        }
        const prev = this.fallosRecup.get(ip);
        const cuenta = (prev && ahoraMs >= prev.ultimoMs && ahoraMs - prev.ultimoMs < this.ventanaRecupMs) ? prev.cuenta + 1 : 1;
        // A partir del 2.º fallo consecutivo aplica espera exponencial (2s, 4s, 8s... hasta 15 min)
        let esperaMs = 0;
        if (cuenta >= this.maxIntentosRecup) {
            esperaMs = this.ventanaRecupMs;
        } else if (cuenta >= 2) {
            esperaMs = Math.min(this.ventanaRecupMs, 1000 * Math.pow(2, cuenta - 1));
        }
        this.fallosRecup.set(ip, {
            cuenta,
            bloqueoHasta: ahoraMs + esperaMs,
            ultimoMs: ahoraMs,
        });
        return esperaMs;
    }

    registrarExitoRecuperacion(ip) {
        this.fallosRecup.delete(ip);
    }

    permitirCreacionCuenta(ip, ahoraMs = Date.now()) {
        return this._consumirPorIpYGlobal(
            this.creaciones, ip, this.maxCreaciones, this.ventanaCreacionesMs,
            this.creacionesGlobales, this.maxCreacionesGlobales, this.ventanaCreacionesMs,
            ahoraMs
        );
    }

    _podarMapa(mapa, ventanaMs, ahoraMs) {
        for (const [ip, marcas] of mapa.entries()) {
            const vigentes = marcas.filter((t) => ahoraMs >= t && ahoraMs - t < ventanaMs);
            if (vigentes.length === 0) mapa.delete(ip);
            else mapa.set(ip, vigentes);
        }
    }

    limpiar(ahoraMs = Date.now()) {
        this._podarMapa(this.recuperaciones, this.ventanaRecupMs, ahoraMs);
        this._podarMapa(this.creaciones, this.ventanaCreacionesMs, ahoraMs);
        this._podarMapa(this.handshakes, this.ventanaHandshakeMs, ahoraMs);
        for (const [ip, info] of this.fallosRecup.entries()) {
            if (ahoraMs >= info.bloqueoHasta && (ahoraMs - info.ultimoMs >= this.ventanaRecupMs || ahoraMs < info.ultimoMs)) {
                this.fallosRecup.delete(ip);
            }
        }
        this._podarGlobal(this.handshakesGlobales, this.ventanaHandshakeGlobalMs, ahoraMs);
        this._podarGlobal(this.creacionesGlobales, this.ventanaCreacionesMs, ahoraMs);
        this._podarGlobal(this.recupGlobales, this.ventanaRecupGlobalMs, ahoraMs);
    }
}

module.exports = {
    ALFABETO_CODIGO,
    CLAVES_PROHIBIDAS_JSON,
    hashSecreto,
    compararHashSeguro,
    generarToken,
    generarCodigoRecuperacion,
    normalizarCodigoRecuperacion,
    parsearJsonSeguro,
    normalizarIp,
    esLoopback,
    extraerIpCliente,
    validarOrigen,
    LimitadorCubeta,
    ControladorIp,
};
