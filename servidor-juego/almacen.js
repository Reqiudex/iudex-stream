'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {
    MAX_NIVEL,
    MEJORAS,
    ESTILOS,
    ASPECTOS,
    ZONAS_LISTA,
    LOGROS,
    MISIONES_PLANTILLAS,
    COFRE_DIARIO,
    xpParaSiguienteNivel,
    recompensaNivelChispas,
    recompensaRacha,
    siguienteRachaCuenta,
    sincronizarDesbloqueosProgreso,
    atributosBaseCuenta,
    eventoSemanalParaSemana,
} = require('./constantes');
const {
    claveDiaBolivia,
    diaAnterior,
    claveSemanaBolivia,
    rutaDatos,
} = require('./bolivia');
const {
    CLAVES_PROHIBIDAS_JSON,
    hashSecreto,
    compararHashSeguro,
    generarToken,
    generarCodigoRecuperacion,
    normalizarCodigoRecuperacion,
} = require('./seguridad');
const { sanearApodoAlmacenado } = require('./filtro');

const VERSION_DATOS = 1;
const INTERVALO_GUARDADO_MS = 5000;
const INTERVALO_GUARDADO_URGENTE_MS = 1000;
const MAX_CUENTAS_MEMORIA = 50000;
const MAX_BYTES_ALMACEN = 64 * 1024 * 1024;
const MAX_ENTERO_DATO = 1e12;
const LOCK_OBSOLETO_MS = 30000;
const LOCK_GRACIA_VACIO_MS = 2000;
const MAX_RESPALDOS_CORRUPTOS = 3;
const CACHE_RANKING_MS = 8000;

function enteroSeguro(v, min = 0, max = MAX_ENTERO_DATO, defecto = min) {
    const n = Number(v);
    if (!Number.isFinite(n)) return defecto;
    return Math.max(min, Math.min(max, Math.floor(n)));
}

function esClaveDiaValida(v) {
    return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function esClaveSemanaValida(v) {
    return typeof v === 'string' && /^\d{4}-W\d{2}$/.test(v);
}

function esHashHexValido(v) {
    return typeof v === 'string' && /^[0-9a-f]{64}$/i.test(v);
}

function misionesDelDia(claveDia) {
    // Seleccion determinista de 3 misiones distintas para el dia de Bolivia.
    const hash = crypto.createHash('sha256').update(`misiones:${claveDia}`).digest();
    const copia = [...MISIONES_PLANTILLAS];
    const elegidas = [];
    for (let i = 0; i < 3 && copia.length > 0; i++) {
        const idx = hash[i] % copia.length;
        elegidas.push(copia.splice(idx, 1)[0]);
    }
    return elegidas;
}

function mejorasIniciales() {
    const out = {};
    for (const id of Object.keys(MEJORAS)) {
        out[id] = 0;
    }
    return out;
}

function desbloqueadosIniciales() {
    const out = {};
    for (const [cat, lista] of Object.entries(ASPECTOS)) {
        out[cat] = lista.filter((a) => a.req.tipo === 'gratis').map((a) => a.id);
    }
    return out;
}

const ASPECTOS_IDS_VALIDOS = {};
for (const [cat, lista] of Object.entries(ASPECTOS)) {
    ASPECTOS_IDS_VALIDOS[cat] = new Set(lista.map((a) => a.id));
}
const ZONAS_IDS_VALIDAS = new Set(ZONAS_LISTA.map((z) => z.id));
const LOGROS_IDS_VALIDOS = new Set(LOGROS.map((l) => l.id));
const MISIONES_IDS_VALIDAS = new Set(MISIONES_PLANTILLAS.map((m) => m.id));

function progresoDiarioVacio() {
    return {
        cristales: 0,
        monstruos: 0,
        habilidades: 0,
        jefeGolpes: 0,
        xp: 0,
        emotes: 0,
        zonas: 0,
        combo3: 0,
        cristalesEspeciales: 0,
        destellos: 0,
        esquives: 0,
    };
}

function diarioVacio(dia) {
    return {
        dia,
        progreso: progresoDiarioVacio(),
        reclamadas: [],
        cofreReclamado: false,
        zonasHoy: [],
    };
}

function calcularChecksumDatos(version, siguienteId, cuentasObj) {
    const canonico = JSON.stringify({ version, siguienteId, cuentas: cuentasObj });
    return crypto.createHash('sha256').update(canonico, 'utf8').digest('hex');
}

function parsearArchivoSeguro(texto) {
    let contaminado = false;
    const parsed = JSON.parse(texto, (clave, val) => {
        if (clave !== '' && CLAVES_PROHIBIDAS_JSON.has(clave)) {
            contaminado = true;
            return undefined;
        }
        return val;
    });
    if (contaminado || !parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
    }
    if (parsed.version !== VERSION_DATOS || !parsed.cuentas || typeof parsed.cuentas !== 'object' || Array.isArray(parsed.cuentas)) {
        return null;
    }
    if (Object.prototype.hasOwnProperty.call(parsed, 'checksum')) {
        if (typeof parsed.checksum !== 'string' || parsed.checksum.length !== 64) {
            return null;
        }
        const esperado = calcularChecksumDatos(parsed.version, parsed.siguienteId, parsed.cuentas);
        if (!compararHashSeguro(parsed.checksum, esperado)) {
            return null;
        }
    }
    return parsed;
}

function procesoVivo(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch (err) {
        return err && err.code === 'EPERM';
    }
}

function sincronizarDirectorio(carpeta) {
    let dirFd = null;
    try {
        dirFd = fs.openSync(carpeta, 'r');
        fs.fsyncSync(dirFd);
    } catch {
        // Algunos sistemas de archivos no admiten fsync en directorios; no es fatal.
    } finally {
        if (dirFd !== null) {
            try { fs.closeSync(dirFd); } catch { /* ignore */ }
        }
    }
}

function escribirAtomico(destino, texto, antesDeRenombrar = null) {
    const temporal = `${destino}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    let fd = null;
    try {
        fd = fs.openSync(temporal, 'w', 0o640);
        fs.writeFileSync(fd, texto, 'utf8');
        fs.fsyncSync(fd);
        fs.closeSync(fd);
        fd = null;
        if (antesDeRenombrar) antesDeRenombrar();
        fs.renameSync(temporal, destino);
    } catch (err) {
        if (fd !== null) {
            try { fs.closeSync(fd); } catch { /* ignore */ }
        }
        try { fs.unlinkSync(temporal); } catch { /* ignore */ }
        throw err;
    }
}

class AlmacenJuego {
    constructor(opciones = {}) {
        this.carpeta = rutaDatos(opciones.carpeta);
        this.archivo = path.join(this.carpeta, 'juego.json');
        this.respaldo = path.join(this.carpeta, 'juego.json.bak');
        this.archivoLock = path.join(this.carpeta, 'juego.json.lock');
        this.maxCuentas = Math.max(10, Number(opciones.maxCuentas) || MAX_CUENTAS_MEMORIA);
        this.siguienteId = 1;
        this.cuentas = new Map();
        this.porTokenHash = new Map();
        this.porRecupHash = new Map();
        this.sucio = false;
        this.urgenteGuardar = false;
        this.ultimoGuardadoMs = 0;
        this.ultimoIntentoGuardadoMs = 0;
        this.cargadoOk = false;
        this.guardando = false;
        this.pendienteGuardar = false;
        this._lockTokenActual = '';
        this._cacheRanking = null;
    }

    _leerYValidarArchivo(ruta) {
        try {
            const stat = fs.statSync(ruta);
            if (!stat.isFile() || stat.size === 0 || stat.size > MAX_BYTES_ALMACEN) {
                return null;
            }
            const texto = fs.readFileSync(ruta, 'utf8');
            return parsearArchivoSeguro(texto);
        } catch {
            return null;
        }
    }

    _limpiarTemporalesHuerfanos() {
        try {
            const entradas = fs.readdirSync(this.carpeta);
            const ahora = Date.now();
            for (const nombre of entradas) {
                if (!((nombre.startsWith('juego.json.') || nombre.startsWith('juego.json.bak.')) && nombre.endsWith('.tmp'))) {
                    continue;
                }
                const ruta = path.join(this.carpeta, nombre);
                try {
                    const m = /^juego\.json(?:\.bak)?\.(\d+)\.[0-9a-f]+\.tmp$/i.exec(nombre);
                    const pid = m ? Number.parseInt(m[1], 10) : NaN;
                    const stat = fs.statSync(ruta);
                    const esNuestro = pid === process.pid;
                    const huerfano = !Number.isInteger(pid) || !procesoVivo(pid) || (ahora - stat.mtimeMs > LOCK_OBSOLETO_MS);
                    if (esNuestro || huerfano) {
                        fs.unlinkSync(ruta);
                    }
                } catch {
                    // Mejor esfuerzo.
                }
            }
        } catch {
            // La carpeta aún puede no existir.
        }
    }

    /** Aparta un archivo corrupto sin destruirlo cuando tampoco existe un respaldo válido. */
    _cuarentenarArchivoCorrupto() {
        try {
            const stat = fs.statSync(this.archivo);
            if (!stat.isFile()) return;
            const destino = `${this.archivo}.corrupto.${Date.now()}`;
            fs.renameSync(this.archivo, destino);
            // Acotar el número de copias en cuarentena para no llenar el disco
            const corruptos = fs.readdirSync(this.carpeta)
                .filter((n) => n.startsWith('juego.json.corrupto.'))
                .sort();
            while (corruptos.length > MAX_RESPALDOS_CORRUPTOS) {
                const viejo = corruptos.shift();
                if (viejo) {
                    try { fs.unlinkSync(path.join(this.carpeta, viejo)); } catch { /* ignore */ }
                }
            }
        } catch {
            // Si no se puede mover (ej. permisos), no bloqueamos el arranque.
        }
    }

    cargar() {
        this._limpiarTemporalesHuerfanos();
        const datosPrincipal = this._leerYValidarArchivo(this.archivo);
        const datosRespaldo = datosPrincipal ? null : this._leerYValidarArchivo(this.respaldo);
        const datos = datosPrincipal || datosRespaldo;

        this.cuentas.clear();
        this.porTokenHash.clear();
        this.porRecupHash.clear();
        this.siguienteId = 1;
        this._cacheRanking = null;
        this.sucio = false;
        this.urgenteGuardar = false;
        this.cargadoOk = true;

        if (!datos) {
            if (fs.existsSync(this.archivo)) {
                this._cuarentenarArchivoCorrupto();
            }
            return false;
        }

        if (!datosPrincipal && datosRespaldo) {
            // Se restauró desde juego.json.bak: reescribir juego.json lo antes posible.
            this.sucio = true;
            this.urgenteGuardar = true;
        }

        const sigRaw = Number(datos.siguienteId);
        this.siguienteId = (Number.isSafeInteger(sigRaw) && sigRaw >= 1 && sigRaw <= MAX_ENTERO_DATO) ? sigRaw : 1;
        for (const clave of Object.keys(datos.cuentas)) {
            const cuenta = datos.cuentas[clave];
            if (!cuenta || typeof cuenta !== 'object' || !cuenta.id || !esHashHexValido(cuenta.tokenHash)) continue;
            const saneada = this._sanearCuenta(cuenta);
            if (!Number.isSafeInteger(saneada.id) || saneada.id < 1) continue;
            if (this.cuentas.has(saneada.id) || this.porTokenHash.has(saneada.tokenHash)) continue;
            if (saneada.recupHash && this.porRecupHash.has(saneada.recupHash)) {
                saneada.recupHash = '';
            }
            this.cuentas.set(saneada.id, saneada);
            this.porTokenHash.set(saneada.tokenHash, saneada.id);
            if (saneada.recupHash) {
                this.porRecupHash.set(saneada.recupHash, saneada.id);
            }
            if (saneada.id >= this.siguienteId && saneada.id < Number.MAX_SAFE_INTEGER) {
                this.siguienteId = saneada.id + 1;
            }
        }
        if (this.cuentas.size > this.maxCuentas) {
            this._podarInactivasSiExceso(Date.now());
        }
        return true;
    }

    _sanearCuenta(c) {
        const ahora = Date.now();
        const mejoras = mejorasIniciales();
        if (c.mejoras && typeof c.mejoras === 'object') {
            for (const [id, def] of Object.entries(MEJORAS)) {
                if (Object.prototype.hasOwnProperty.call(c.mejoras, id)) {
                    mejoras[id] = enteroSeguro(c.mejoras[id], 0, def.maxNivel, 0);
                }
            }
        }
        const desbBase = desbloqueadosIniciales();
        const desbloqueados = {};
        for (const cat of Object.keys(ASPECTOS)) {
            const validos = ASPECTOS_IDS_VALIDOS[cat];
            const crudos = c.desbloqueados && Object.prototype.hasOwnProperty.call(c.desbloqueados, cat) && Array.isArray(c.desbloqueados[cat])
                ? c.desbloqueados[cat].filter((id) => typeof id === 'string' && validos.has(id))
                : [];
            desbloqueados[cat] = [...new Set([...desbBase[cat], ...crudos])];
        }
        const eqCrudo = c.equipado && typeof c.equipado === 'object' ? c.equipado : {};
        const equipado = {
            color: Object.prototype.hasOwnProperty.call(eqCrudo, 'color') && desbloqueados.color.includes(eqCrudo.color) ? eqCrudo.color : 'turquesa',
            sombrero: Object.prototype.hasOwnProperty.call(eqCrudo, 'sombrero') && desbloqueados.sombrero.includes(eqCrudo.sombrero) ? eqCrudo.sombrero : 'ninguno',
            aura: Object.prototype.hasOwnProperty.call(eqCrudo, 'aura') && desbloqueados.aura.includes(eqCrudo.aura) ? eqCrudo.aura : 'ninguna',
            mascota: Object.prototype.hasOwnProperty.call(eqCrudo, 'mascota') && desbloqueados.mascota.includes(eqCrudo.mascota) ? eqCrudo.mascota : 'ninguna',
        };
        const estilo = typeof c.estilo === 'string' && Object.prototype.hasOwnProperty.call(ESTILOS, c.estilo)
            ? c.estilo
            : null;
        const progresoSaneado = progresoDiarioVacio();
        if (c.diario && c.diario.progreso && typeof c.diario.progreso === 'object') {
            for (const clave of Object.keys(progresoSaneado)) {
                if (Object.prototype.hasOwnProperty.call(c.diario.progreso, clave)) {
                    progresoSaneado[clave] = enteroSeguro(c.diario.progreso[clave], 0, MAX_ENTERO_DATO, 0);
                }
            }
        }
        const rachaActual = enteroSeguro(c.racha?.actual, 1, 100000, 1);
        const rachaMejor = Math.max(rachaActual, enteroSeguro(c.racha?.mejor, 1, 100000, 1));
        const cuentaSaneada = {
            id: enteroSeguro(c.id, 0, Number.MAX_SAFE_INTEGER, 0),
            apodo: sanearApodoAlmacenado(c.apodo),
            tokenHash: esHashHexValido(c.tokenHash) ? c.tokenHash.toLowerCase() : '',
            recupHash: esHashHexValido(c.recupHash) ? c.recupHash.toLowerCase() : '',
            nivel: enteroSeguro(c.nivel, 1, MAX_NIVEL, 1),
            xp: enteroSeguro(c.xp, 0, MAX_ENTERO_DATO, 0),
            xpTotal: enteroSeguro(c.xpTotal, 0, MAX_ENTERO_DATO, 0),
            chispas: enteroSeguro(c.chispas, 0, MAX_ENTERO_DATO, 0),
            estilo,
            mejoras,
            equipado,
            desbloqueados,
            stats: {
                cristales: enteroSeguro(c.stats?.cristales, 0, MAX_ENTERO_DATO, 0),
                monstruos: enteroSeguro(c.stats?.monstruos, 0, MAX_ENTERO_DATO, 0),
                prismas: enteroSeguro(c.stats?.prismas, 0, MAX_ENTERO_DATO, 0),
                jefes: enteroSeguro(c.stats?.jefes, 0, MAX_ENTERO_DATO, 0),
                jefesDorados: enteroSeguro(c.stats?.jefesDorados, 0, MAX_ENTERO_DATO, 0),
                curaciones: enteroSeguro(c.stats?.curaciones, 0, MAX_ENTERO_DATO, 0),
                rescates: enteroSeguro(c.stats?.rescates, 0, MAX_ENTERO_DATO, 0),
                killsEquipo: enteroSeguro(c.stats?.killsEquipo, 0, MAX_ENTERO_DATO, 0),
                mejorCombo: enteroSeguro(c.stats?.mejorCombo, 0, MAX_ENTERO_DATO, 0),
                destellos: enteroSeguro(c.stats?.destellos, 0, MAX_ENTERO_DATO, 0),
                cofresDiarios: enteroSeguro(c.stats?.cofresDiarios, 0, MAX_ENTERO_DATO, 0),
                esquives: enteroSeguro(c.stats?.esquives, 0, MAX_ENTERO_DATO, 0),
                saludosEquipo: enteroSeguro(c.stats?.saludosEquipo, 0, MAX_ENTERO_DATO, 0),
                metasEquipo: enteroSeguro(c.stats?.metasEquipo, 0, MAX_ENTERO_DATO, 0),
                zonasVistas: Array.isArray(c.stats?.zonasVistas)
                    ? [...new Set(c.stats.zonasVistas.filter((z) => typeof z === 'string' && ZONAS_IDS_VALIDAS.has(z)))]
                    : [],
            },
            logros: Array.isArray(c.logros)
                ? [...new Set(c.logros.filter((x) => typeof x === 'string' && LOGROS_IDS_VALIDOS.has(x)))]
                : [],
            racha: {
                actual: rachaActual,
                mejor: rachaMejor,
                ultimoDia: esClaveDiaValida(c.racha?.ultimoDia) ? c.racha.ultimoDia : '',
            },
            diario: {
                dia: esClaveDiaValida(c.diario?.dia) ? c.diario.dia : '',
                progreso: progresoSaneado,
                reclamadas: Array.isArray(c.diario?.reclamadas)
                    ? [...new Set(c.diario.reclamadas.filter((x) => typeof x === 'string' && MISIONES_IDS_VALIDAS.has(x)))]
                    : [],
                cofreReclamado: Boolean(c.diario?.cofreReclamado),
                zonasHoy: Array.isArray(c.diario?.zonasHoy)
                    ? [...new Set(c.diario.zonasHoy.filter((z) => typeof z === 'string' && ZONAS_IDS_VALIDAS.has(z)))]
                    : [],
            },
            semanal: {
                semana: esClaveSemanaValida(c.semanal?.semana) ? c.semanal.semana : '',
                xp: enteroSeguro(c.semanal?.xp, 0, MAX_ENTERO_DATO, 0),
            },
            creadoEn: enteroSeguro(c.creadoEn, 0, 8.64e15, ahora),
            ultimoEn: enteroSeguro(c.ultimoEn, 0, 8.64e15, ahora),
        };
        sincronizarDesbloqueosProgreso(cuentaSaneada, true);
        return cuentaSaneada;
    }

    marcarSucio() {
        this.sucio = true;
    }

    marcarUrgente() {
        this.sucio = true;
        this.urgenteGuardar = true;
    }

    guardarSiSucio(ahoraMs = Date.now()) {
        if (!this.sucio) return false;
        const intervalo = this.urgenteGuardar ? INTERVALO_GUARDADO_URGENTE_MS : INTERVALO_GUARDADO_MS;
        const referencia = Math.max(this.ultimoGuardadoMs, this.ultimoIntentoGuardadoMs);
        if (ahoraMs >= referencia && ahoraMs - referencia < intervalo) return false;
        this.ultimoIntentoGuardadoMs = ahoraMs;
        return this.guardarAhora(ahoraMs);
    }

    _adquirirLock(ahoraMs) {
        fs.mkdirSync(this.carpeta, { recursive: true });
        for (let intento = 0; intento < 2; intento++) {
            try {
                const tokenLock = `${process.pid}:${ahoraMs}:${crypto.randomBytes(6).toString('hex')}`;
                const fd = fs.openSync(this.archivoLock, 'wx', 0o640);
                try {
                    fs.writeFileSync(fd, `${tokenLock}\n`, 'utf8');
                } catch (errEscritura) {
                    try { fs.closeSync(fd); } catch { /* ignore */ }
                    try { fs.unlinkSync(this.archivoLock); } catch { /* ignore */ }
                    throw errEscritura;
                }
                fs.closeSync(fd);
                this._lockTokenActual = tokenLock;
                return true;
            } catch (err) {
                if (!err || err.code !== 'EEXIST') throw err;
                // Comprobar si el lock es huérfano (proceso caído o caducado) sin romper uno recién abierto
                let obsoleto = false;
                try {
                    const stat = fs.statSync(this.archivoLock);
                    const edadMs = Date.now() - stat.mtimeMs;
                    const contenido = fs.readFileSync(this.archivoLock, 'utf8').trim();
                    if (contenido === '') {
                        obsoleto = edadMs > LOCK_GRACIA_VACIO_MS;
                    } else {
                        const pid = Number.parseInt(contenido.split(':')[0], 10);
                        if (edadMs > LOCK_OBSOLETO_MS || !procesoVivo(pid)) {
                            obsoleto = true;
                        }
                    }
                } catch {
                    obsoleto = true;
                }
                if (obsoleto) {
                    try { fs.unlinkSync(this.archivoLock); } catch { /* ignore */ }
                    continue;
                }
                return false;
            }
        }
        return false;
    }

    _liberarLock() {
        const esperado = this._lockTokenActual;
        this._lockTokenActual = '';
        if (!esperado) return;
        try {
            const actual = fs.readFileSync(this.archivoLock, 'utf8').trim();
            if (actual === esperado) {
                fs.unlinkSync(this.archivoLock);
            }
        } catch {
            // Ya fue liberado o reemplazado tras caducar.
        }
    }

    _rotarRespaldoAtomico() {
        // Una sola lectura atómica: evita TOCTOU y doble lectura en disco, y nunca pisa un buen .bak con datos rotos
        let texto = null;
        try {
            const stat = fs.statSync(this.archivo);
            if (!stat.isFile() || stat.size === 0 || stat.size > MAX_BYTES_ALMACEN) return;
            texto = fs.readFileSync(this.archivo, 'utf8');
            if (!parsearArchivoSeguro(texto)) return;
        } catch {
            return;
        }
        try {
            escribirAtomico(this.respaldo, texto);
        } catch {
            // Mejor esfuerzo al rotar el respaldo.
        }
    }

    /**
     * Escritura atómica con lockfile contra carreras, checksum SHA-256,
     * respaldo atómico y fsync de archivo + directorio para resistir reinicios bruscos.
     */
    guardarAhora(ahoraMs = Date.now()) {
        // Evitar sobreescribir un archivo existente con un almacen vacio si nunca se cargo
        if (!this.cargadoOk && this.cuentas.size === 0 && fs.existsSync(this.archivo)) {
            return false;
        }
        if (this.guardando) {
            this.pendienteGuardar = true;
            return false;
        }
        this.guardando = true;
        let lockAdquirido = false;
        try {
            do {
                this.pendienteGuardar = false;
                lockAdquirido = this._adquirirLock(ahoraMs);
                if (!lockAdquirido) {
                    return false;
                }

                const cuentasObj = Object.fromEntries(this.cuentas.entries());
                const checksum = calcularChecksumDatos(VERSION_DATOS, this.siguienteId, cuentasObj);
                const texto = JSON.stringify({
                    version: VERSION_DATOS,
                    checksum,
                    guardadoEn: ahoraMs,
                    siguienteId: this.siguienteId,
                    cuentas: cuentasObj,
                });
                try {
                    escribirAtomico(this.archivo, texto, () => this._rotarRespaldoAtomico());
                    sincronizarDirectorio(this.carpeta);
                    this.sucio = false;
                    this.urgenteGuardar = false;
                    this.ultimoGuardadoMs = ahoraMs;
                    this.ultimoIntentoGuardadoMs = ahoraMs;
                } finally {
                    this._liberarLock();
                    lockAdquirido = false;
                }
            } while (this.pendienteGuardar);
            return true;
        } finally {
            if (lockAdquirido) this._liberarLock();
            this.guardando = false;
        }
    }

    _eliminarCuentaInterna(cuenta) {
        this.cuentas.delete(cuenta.id);
        this.porTokenHash.delete(cuenta.tokenHash);
        if (cuenta.recupHash) this.porRecupHash.delete(cuenta.recupHash);
        this._cacheRanking = null;
    }

    /** Poda por niveles para acotar estrictamente memoria y tamano en disco. */
    _podarInactivasSiExceso(ahoraMs, idsProtegidos = null) {
        if (this.cuentas.size < this.maxCuentas) return;
        const meta = Math.max(1, Math.floor(this.maxCuentas * 0.9));
        const protegido = (id) => Boolean(idsProtegidos && idsProtegidos.has(id));

        // Nivel 1: cuentas con 0 XP inactivas > 7 dias
        const corte7d = ahoraMs - 7 * 86400 * 1000;
        for (const c of [...this.cuentas.values()]) {
            if (this.cuentas.size <= meta) return;
            if (!protegido(c.id) && c.xpTotal === 0 && c.ultimoEn < corte7d) {
                this._eliminarCuentaInterna(c);
            }
        }

        // Nivel 2: cuentas de nivel bajo inactivas > 30 dias
        const corte30d = ahoraMs - 30 * 86400 * 1000;
        for (const c of [...this.cuentas.values()]) {
            if (this.cuentas.size <= meta) return;
            if (!protegido(c.id) && c.nivel <= 2 && c.xpTotal < 150 && c.ultimoEn < corte30d) {
                this._eliminarCuentaInterna(c);
            }
        }

        // Nivel 3: tope duro de memoria/disco (descarta las mas inactivas con menor progreso)
        if (this.cuentas.size >= this.maxCuentas) {
            const candidatas = [...this.cuentas.values()]
                .filter((c) => !protegido(c.id))
                .sort((a, b) => a.xpTotal - b.xpTotal || a.ultimoEn - b.ultimoEn);
            for (const c of candidatas) {
                if (this.cuentas.size <= meta) break;
                this._eliminarCuentaInterna(c);
            }
        }
        this._cacheRanking = null;
    }

    _generarCodigoUnico() {
        for (let i = 0; i < 8; i++) {
            const codigo = generarCodigoRecuperacion();
            const hash = hashSecreto(codigo);
            if (!this.porRecupHash.has(hash)) {
                return { codigo, hash };
            }
        }
        const codigo = generarCodigoRecuperacion();
        return { codigo, hash: hashSecreto(codigo) };
    }

    crearCuenta(apodo, ahoraMs = Date.now(), idsProtegidos = null) {
        this._podarInactivasSiExceso(ahoraMs, idsProtegidos);
        const id = this.siguienteId++;
        const token = generarToken();
        const { codigo: codigoRecuperacion, hash: recupHash } = this._generarCodigoUnico();
        const tokenHash = hashSecreto(token);
        const hoy = claveDiaBolivia(ahoraMs);
        const semana = claveSemanaBolivia(ahoraMs);

        const cuenta = this._sanearCuenta({
            id,
            apodo,
            tokenHash,
            recupHash,
            nivel: 1,
            xp: 0,
            xpTotal: 0,
            chispas: 20, // pequeno empujon inicial
            estilo: null,
            racha: { actual: 1, mejor: 1, ultimoDia: hoy },
            diario: diarioVacio(hoy),
            semanal: { semana, xp: 0 },
            creadoEn: ahoraMs,
            ultimoEn: ahoraMs,
        });

        this.cuentas.set(id, cuenta);
        this.porTokenHash.set(tokenHash, id);
        this.porRecupHash.set(recupHash, id);
        this.marcarSucio();
        return { cuenta, token, codigoRecuperacion };
    }

    obtenerPorId(id) {
        return this.cuentas.get(id) || null;
    }

    autenticarToken(token, ahoraMs = Date.now()) {
        if (typeof token !== 'string' || token.length < 32 || token.length > 128) {
            return null;
        }
        const hash = hashSecreto(token);
        const id = this.porTokenHash.get(hash);
        if (!id) return null;
        const cuenta = this.cuentas.get(id);
        if (!cuenta || !compararHashSeguro(cuenta.tokenHash, hash)) return null;
        const cambioDia = this.actualizarDiaYSemana(cuenta, ahoraMs);
        cuenta.ultimoEn = ahoraMs;
        this.marcarSucio();
        return { cuenta, ...cambioDia };
    }

    recuperarPorCodigo(codigoEntrada, ahoraMs = Date.now()) {
        const normalizado = normalizarCodigoRecuperacion(codigoEntrada);
        if (!normalizado) return null;
        const hash = hashSecreto(normalizado);
        const id = this.porRecupHash.get(hash);
        if (!id) return null;
        const cuenta = this.cuentas.get(id);
        if (!cuenta || !compararHashSeguro(cuenta.recupHash, hash)) return null;

        // Rotamos el token de sesion para el nuevo dispositivo; el codigo se conserva
        // hasta que el jugador decida generar uno nuevo.
        this.porTokenHash.delete(cuenta.tokenHash);
        const nuevoToken = generarToken();
        cuenta.tokenHash = hashSecreto(nuevoToken);
        this.porTokenHash.set(cuenta.tokenHash, cuenta.id);

        const cambioDia = this.actualizarDiaYSemana(cuenta, ahoraMs);
        cuenta.ultimoEn = ahoraMs;
        this.marcarSucio();
        return { cuenta, token: nuevoToken, ...cambioDia };
    }

    rotarCodigoRecuperacion(cuenta) {
        if (cuenta.recupHash) {
            this.porRecupHash.delete(cuenta.recupHash);
        }
        const { codigo: nuevoCodigo, hash: nuevoHash } = this._generarCodigoUnico();
        cuenta.recupHash = nuevoHash;
        this.porRecupHash.set(cuenta.recupHash, cuenta.id);
        this.marcarSucio();
        return nuevoCodigo;
    }

    restaurarRecupHash(cuenta, recupHashAnterior) {
        if (cuenta.recupHash) {
            this.porRecupHash.delete(cuenta.recupHash);
        }
        cuenta.recupHash = esHashHexValido(recupHashAnterior) ? recupHashAnterior.toLowerCase() : '';
        if (cuenta.recupHash) {
            this.porRecupHash.set(cuenta.recupHash, cuenta.id);
        }
    }

    actualizarDiaYSemana(cuenta, ahoraMs = Date.now()) {
        const hoy = claveDiaBolivia(ahoraMs);
        const semana = claveSemanaBolivia(ahoraMs);
        let rachaSubio = false;
        let bonoRacha = 0;
        let bonoRachaXp = 0;
        let aspectoRacha = null;

        if (!cuenta.semanal.semana || cuenta.semanal.semana < semana) {
            cuenta.semanal = { semana, xp: 0 };
            this.marcarSucio();
        }

        if (!cuenta.racha.ultimoDia || cuenta.racha.ultimoDia < hoy) {
            const ayer = diaAnterior(hoy);
            if (cuenta.racha.ultimoDia === ayer) {
                cuenta.racha.actual += 1;
            } else {
                cuenta.racha.actual = 1;
            }
            if (cuenta.racha.actual > cuenta.racha.mejor) {
                cuenta.racha.mejor = cuenta.racha.actual;
            }
            cuenta.racha.ultimoDia = hoy;

            const rec = recompensaRacha(cuenta.racha.actual);
            bonoRacha = rec.chispas;
            bonoRachaXp = rec.xp || 0;
            cuenta.chispas += bonoRacha;

            if (bonoRachaXp > 0) {
                cuenta.xp += bonoRachaXp;
                cuenta.xpTotal += bonoRachaXp;
                cuenta.semanal.xp += bonoRachaXp;
                let subidas = 0;
                while (cuenta.nivel < MAX_NIVEL && subidas < 100) {
                    const req = xpParaSiguienteNivel(cuenta.nivel);
                    if (!Number.isFinite(cuenta.xp) || cuenta.xp < req) break;
                    cuenta.xp -= req;
                    cuenta.nivel += 1;
                    subidas += 1;
                    cuenta.chispas += recompensaNivelChispas(cuenta.nivel);
                }
                sincronizarDesbloqueosProgreso(cuenta, false);
            }

            if (rec.aspecto) {
                const lista = cuenta.desbloqueados[rec.aspecto.cat];
                if (Array.isArray(lista) && !lista.includes(rec.aspecto.id)) {
                    lista.push(rec.aspecto.id);
                    aspectoRacha = rec.aspecto.nombre;
                }
            }

            rachaSubio = true;
            this.marcarSucio();
        }

        if (!cuenta.diario.dia || cuenta.diario.dia < hoy) {
            cuenta.diario = diarioVacio(hoy);
            this.marcarSucio();
        }

        return { rachaSubio, bonoRacha, bonoRachaXp, aspectoRacha };
    }

    _recalcularCacheRanking(semana, ahoraMs) {
        const todas = [...this.cuentas.values()];

        const semanalOrden = todas
            .map((c) => ({
                id: c.id,
                apodo: c.apodo,
                nivel: c.nivel,
                color: c.equipado.color,
                xp: c.semanal.semana === semana ? c.semanal.xp : 0,
            }))
            .filter((x) => x.xp > 0)
            .sort((a, b) => b.xp - a.xp || b.nivel - a.nivel || a.id - b.id);

        const historicoOrden = todas
            .map((c) => ({
                id: c.id,
                apodo: c.apodo,
                nivel: c.nivel,
                color: c.equipado.color,
                xp: c.xpTotal,
                jefes: c.stats.jefes,
            }))
            .filter((x) => x.xp > 0)
            .sort((a, b) => b.xp - a.xp || b.nivel - a.nivel || a.id - b.id);

        const posSemanalPorId = new Map();
        for (let i = 0; i < semanalOrden.length; i++) {
            posSemanalPorId.set(semanalOrden[i].id, i + 1);
        }
        const posHistoricaPorId = new Map();
        for (let i = 0; i < historicoOrden.length; i++) {
            posHistoricaPorId.set(historicoOrden[i].id, i + 1);
        }

        this._cacheRanking = {
            semana,
            calculadoEn: ahoraMs,
            semanal: semanalOrden.slice(0, 15).map((x, i) => ({ puesto: i + 1, ...x })),
            historico: historicoOrden.slice(0, 15).map((x, i) => ({ puesto: i + 1, ...x })),
            posSemanalPorId,
            posHistoricaPorId,
        };
        return this._cacheRanking;
    }

    obtenerRankings(ahoraMs = Date.now(), miCuentaId = null) {
        const semana = claveSemanaBolivia(ahoraMs);
        const usarCache = this.cuentas.size > 500
            && this._cacheRanking
            && this._cacheRanking.semana === semana
            && Math.abs(ahoraMs - this._cacheRanking.calculadoEn) < CACHE_RANKING_MS;

        const datos = usarCache ? this._cacheRanking : this._recalcularCacheRanking(semana, ahoraMs);

        return {
            semana: datos.semana,
            semanal: datos.semanal,
            historico: datos.historico,
            miPosSemanal: miCuentaId ? (datos.posSemanalPorId.get(miCuentaId) || null) : null,
            miPosHistorica: miCuentaId ? (datos.posHistoricaPorId.get(miCuentaId) || null) : null,
        };
    }

    vistaPublicaPerfil(cuenta, ahoraMs = Date.now()) {
        const hoy = claveDiaBolivia(ahoraMs);
        const semana = claveSemanaBolivia(ahoraMs);
        const diarioEsHoy = cuenta.diario.dia === hoy;
        const progresoHoy = diarioEsHoy ? cuenta.diario.progreso : null;
        const reclamadasHoy = diarioEsHoy ? cuenta.diario.reclamadas : [];
        const misiones = misionesDelDia(hoy).map((m) => ({
            id: m.id,
            titulo: m.titulo,
            meta: m.meta,
            actual: Math.min(m.meta, (progresoHoy && progresoHoy[m.campo]) || 0),
            completada: reclamadasHoy.includes(m.id),
            xp: m.xp,
            chispas: m.chispas,
        }));
        const completadas = misiones.filter((m) => m.completada).length;

        return {
            id: cuenta.id,
            apodo: cuenta.apodo,
            nivel: cuenta.nivel,
            xp: cuenta.xp,
            xpSiguiente: xpParaSiguienteNivel(cuenta.nivel),
            xpTotal: cuenta.xpTotal,
            chispas: cuenta.chispas,
            estilo: cuenta.estilo || null,
            atributos: atributosBaseCuenta(cuenta),
            mejoras: { ...cuenta.mejoras },
            equipado: { ...cuenta.equipado },
            desbloqueados: {
                color: [...cuenta.desbloqueados.color],
                sombrero: [...cuenta.desbloqueados.sombrero],
                aura: [...cuenta.desbloqueados.aura],
                mascota: [...cuenta.desbloqueados.mascota],
            },
            stats: {
                ...cuenta.stats,
                zonasVistas: [...(cuenta.stats.zonasVistas || [])],
                zonasHoy: diarioEsHoy ? [...(cuenta.diario.zonasHoy || [])] : [],
                zonasExploradas: (cuenta.stats.zonasVistas || []).length,
            },
            logros: [...cuenta.logros],
            racha: { ...cuenta.racha },
            siguienteRacha: siguienteRachaCuenta(cuenta),
            misiones,
            cofreDiario: {
                reclamado: diarioEsHoy && Boolean(cuenta.diario.cofreReclamado),
                completadas,
                total: misiones.length,
                chispas: COFRE_DIARIO.chispas,
                xp: COFRE_DIARIO.xp,
            },
            semanalXp: cuenta.semanal.semana === semana ? cuenta.semanal.xp : 0,
            eventoSemanal: eventoSemanalParaSemana(semana),
        };
    }
}

module.exports = {
    AlmacenJuego,
    misionesDelDia,
    mejorasIniciales,
    desbloqueadosIniciales,
    calcularChecksumDatos,
};
