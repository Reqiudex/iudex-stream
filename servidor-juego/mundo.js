'use strict';

const {
    MAPA_RADIO,
    AOI_RADIO,
    MAX_PROYECTILES,
    MAX_CRISTALES_MUNDO,
    MAX_MONSTRUOS_MUNDO,
    AFK_INACTIVO_MS,
    AFK_DESCONEXION_MS,
    PAUSA_DESCONEXION_MS,
    MAX_NIVEL,
    MAX_XP_JUEGO_POR_MINUTO,
    MAX_CRISTALES_POR_MINUTO,
    MAX_KILLS_POR_MINUTO,
    COOLDOWN_SEMBRADO_MS,
    JUGADOR_RADIO,
    HP_BASE,
    VELOCIDAD_BASE,
    ATAQUE_DANIO_BASE,
    ATAQUE_RANGO,
    ATAQUE_CADENCIA_MS,
    IMAN_BASE,
    RESPAWN_MS,
    INMUNIDAD_RESPAWN_MS,
    EMOTE_ENFRIAMIENTO_MS,
    COMBO_VENTANA_MS,
    RADIO_BONO_EQUIPO,
    BONO_EQUIPO_NIVELES,
    NIVEL_ESTILO,
    COSTO_CAMBIO_ESTILO,
    COOLDOWN_CAMBIO_ESTILO_MS,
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
    RADIO_SALUDO_EQUIPO,
    VENTANA_SALUDO_EQUIPO_MS,
    COOLDOWN_SALUDO_EQUIPO_MS,
    SALUDO_EQUIPO_XP,
    SALUDO_EQUIPO_CHISPAS,
    SALUDO_EQUIPO_CURA,
    CRISTAL_VITAL_CURA,
    CRISTAL_VITAL_CURA_ALIADO,
    CRISTAL_VITAL_RADIO_ALIADO,
    DESTELLO_COOP_XP,
    DESTELLO_COOP_CHISPAS,
    META_EQUIPO_PRIMER_APARICION_MS,
    META_EQUIPO_PAUSA_MS,
    META_EQUIPO_DURACION_MS,
    META_EQUIPO_COOLDOWN_PREMIO_MS,
    META_EQUIPO_XP,
    META_EQUIPO_CHISPAS,
    META_EQUIPO_CURA,
    METAS_EQUIPO,
    ESTILOS,
    ZONAS,
    ZONAS_LISTA,
    DESTELLO_PRIMER_APARICION_MS,
    DESTELLO_INTERVALO_MS,
    DESTELLO_DURACION_MS,
    DESTELLO_PULSO_MS,
    DESTELLO_RADIO,
    DESTELLO_LLEGADA_XP,
    DESTELLO_LLEGADA_CHISPAS,
    HABILIDADES,
    MEJORAS,
    ASPECTOS,
    COFRE_DIARIO,
    EMOTES_MAP,
    LOGROS,
    MONSTRUOS,
    JEFE_INTERVALO_MS,
    JEFE_PRIMER_APARICION_MS,
    JEFE_CONFIG,
    xpParaSiguienteNivel,
    recompensaNivelChispas,
    formatearAvisoRacha,
    aspectoPorId,
    sincronizarDesbloqueosProgreso,
    zonaEnPosicion,
    eventoSemanalParaSemana,
} = require('./constantes');
const { misionesDelDia } = require('./almacen');
const { claveDiaBolivia, claveSemanaBolivia } = require('./bolivia');

const COLORES_IDX = new Map(ASPECTOS.color.map((a, i) => [a.id, i]));
const SOMBREROS_IDX = new Map(ASPECTOS.sombrero.map((a, i) => [a.id, i]));
const AURAS_IDX = new Map(ASPECTOS.aura.map((a, i) => [a.id, i]));
const MASCOTAS_IDX = new Map(ASPECTOS.mascota.map((a, i) => [a.id, i]));
const MASCOTAS_DEF = new Map(ASPECTOS.mascota.map((a) => [a.id, a.efecto || {}]));
const MONSTRUO_TIPO_IDX = { brumita: 0, espino: 1, vortice: 2, centinela: 3, prisma: 4 };
const ESTILOS_IDX = { cazador: 1, guardian: 2, explorador: 3 };
const ZONAS_EXTERIORES = ZONAS_LISTA.filter((z) => z.id !== 'plaza');

const MAX_JUGADORES_PAQUETE = 36;
const MAX_CRISTALES_PAQUETE = 48;
const MAX_EVENTOS_PAQUETE = 44;
const MAX_EVENTOS_NORMALES = 180;
const MAX_EVENTOS_TOTALES = 480;
const EVENTOS_CRITICOS = new Set(['t', 'tl', 'jn', 'ko', 'res', 'lv', 'ms', 'cf', 'rc', 'jko', 'jwin', 'mwin', 'dz', 'dzin', 'dzcoop']);
const INTERVALO_PAUSA_SNAPSHOT_MS = 2500;
const INTERVALO_PERFIL_COALESCIDO_MS = 350;
const DEMORA_PROTECCION_PAUSA_MS = 1500;
const VENTANA_RECONEXION_ESTADO_MS = 15000;
const RETENCION_ESTADO_DESC_MS = 300000;
const MAX_ESTADOS_DESCONEXION = 2000;

function limitarAlMapa(x, y, radioEntidad) {
    const maxR = Math.max(10, MAPA_RADIO - radioEntidad);
    const d2 = x * x + y * y;
    if (d2 <= maxR * maxR) return [x, y];
    const d = Math.sqrt(d2) || 1;
    return [(x / d) * maxR, (y / d) * maxR];
}

function distancia2(x1, y1, x2, y2) {
    const dx = x1 - x2;
    const dy = y1 - y2;
    return dx * dx + dy * dy;
}

const TABLA_MONSTRUOS_ZONA = {
    bosque: [[[0.56, 'brumita'], [0.78, 'espino'], [0.92, 'vortice']], 'brumita'],
    forja: [[[0.18, 'brumita'], [0.56, 'espino'], [0.74, 'vortice'], [0.96, 'centinela']], 'centinela'],
    cima: [[[0.22, 'brumita'], [0.42, 'espino'], [0.78, 'vortice'], [0.86, 'centinela']], 'vortice'],
    lago: [[[0.42, 'brumita'], [0.62, 'espino'], [0.86, 'vortice'], [0.94, 'centinela']], 'vortice'],
    plaza: [[[0.40, 'brumita'], [0.68, 'espino'], [0.86, 'vortice'], [0.94, 'centinela']], 'espino'],
};

function enfriamientoListo(ultimoMs, cdMs, ahoraMs) {
    return ultimoMs <= 0 || ahoraMs < ultimoMs || (ahoraMs - ultimoMs) >= cdMs;
}

function mismaIp(a, b) {
    return Boolean(a && b && a.ipClave && b.ipClave && a.ipClave === b.ipClave);
}

function registrarIpUnica(ips, claveIp) {
    if (!claveIp) return true;
    if (ips.has(claveIp)) return false;
    ips.add(claveIp);
    return true;
}

function filtrarCuracionesVigentes(mapa, ahoraMs) {
    const vigentes = new Map();
    if (mapa instanceof Map) {
        for (const [pid, ts] of mapa.entries()) {
            if (ahoraMs >= ts && ahoraMs - ts < 6000) vigentes.set(pid, ts);
        }
    }
    return vigentes;
}

function podarMapaPorEdad(mapa, ahoraMs, edadMaxMs, extraerTs) {
    if (mapa.size === 0) return;
    for (const [id, val] of mapa.entries()) {
        if (ahoraMs - extraerTs(val) > edadMaxMs) mapa.delete(id);
    }
    while (mapa.size > MAX_ESTADOS_DESCONEXION) {
        const k = mapa.keys().next().value;
        if (k === undefined) break;
        mapa.delete(k);
    }
}

class MundoJuego {
    constructor(almacen, opciones = {}) {
        this.almacen = almacen;
        this.rng = opciones.rng || Math.random;
        this.enVivo = false;

        this.jugadores = new Map(); // idCuenta -> estado vivo
        this.monstruos = new Map();
        this.cristales = new Map();
        this.proyectiles = [];
        this.eventos = [];

        // Estado retenido tras desconexion para impedir trampas de reconectar (resetear cooldowns/HP/spawn)
        this.estadoDesconexion = new Map(); // idCuenta -> { hp, muertoHasta, cdImpulsoHasta, ... }
        this.ultimoSembrado = new Map(); // idCuenta -> timestamp ms
        this.ultimoJoinEv = new Map(); // idCuenta -> timestamp ms (anti-spam de efecto de llegada)

        this.sigIdMonstruo = 1;
        this.sigIdCristal = 1;
        this.sigIdProyectil = 1;

        const ini = opciones.ahoraMs || Date.now();
        this.ultimoAhoraMs = ini;
        this.jefe = null;
        this.proximoJefeMs = ini + JEFE_PRIMER_APARICION_MS;
        this.jefeAviso10sEnviado = false;
        this.destello = null;
        this.proximoDestelloMs = ini + DESTELLO_PRIMER_APARICION_MS;
        this.ultimaZonaDestello = null;
        this.metaEquipo = null;
        this.proximaMetaMs = ini + META_EQUIPO_PRIMER_APARICION_MS;
        this.ultimaMetaId = null;
        this.ultimoSpawnMs = ini;
        this.vacioDesdeMs = ini;
    }

    establecerEnVivo(enVivo) {
        this.enVivo = Boolean(enVivo);
    }

    eventoSemanalActual(ahoraMs = Date.now()) {
        return eventoSemanalParaSemana(claveSemanaBolivia(ahoraMs));
    }

    _estiloCuenta(cuenta) {
        if (!cuenta || typeof cuenta.estilo !== 'string') return null;
        return Object.prototype.hasOwnProperty.call(ESTILOS, cuenta.estilo) ? ESTILOS[cuenta.estilo] : null;
    }

    _efectoMascota(cuenta) {
        if (!cuenta || !cuenta.equipado) return {};
        return MASCOTAS_DEF.get(cuenta.equipado.mascota) || {};
    }

    _zonaJugador(j) {
        return j ? zonaEnPosicion(j.x, j.y) : ZONAS.plaza;
    }

    _bonoEquipoJugador(j) {
        const idx = Math.max(0, Math.min(BONO_EQUIPO_NIVELES.length - 1, j ? (j.aliadosCerca || 0) : 0));
        return BONO_EQUIPO_NIVELES[idx];
    }

    // --- Estadisticas derivadas (autoritativas: mejoras + estilo Nv.5 + mascota + zona + equipo) ---
    maxHpJugador(cuenta) {
        const estilo = this._estiloCuenta(cuenta);
        const masc = this._efectoMascota(cuenta);
        return HP_BASE
            + (cuenta.mejoras.vitalidad || 0) * MEJORAS.vitalidad.porNivel
            + (estilo ? (estilo.hpExtra || 0) : 0)
            + (masc.hpExtra || 0);
    }

    velocidadJugador(cuenta, j = null) {
        const estilo = this._estiloCuenta(cuenta);
        const masc = this._efectoMascota(cuenta);
        const zona = this._zonaJugador(j);
        const multCombo = j && j.combo >= 5 ? 1.08 : j && j.combo >= 3 ? 1.04 : 1;
        return VELOCIDAD_BASE
            * (1 + (cuenta.mejoras.agilidad || 0) * MEJORAS.agilidad.porNivel)
            * (estilo ? (estilo.velMult || 1) : 1)
            * (masc.velMult || 1)
            * (zona.velMult || 1)
            * multCombo;
    }

    danioJugador(cuenta, j = null) {
        const estilo = this._estiloCuenta(cuenta);
        const masc = this._efectoMascota(cuenta);
        const zona = this._zonaJugador(j);
        const equipo = this._bonoEquipoJugador(j);
        return Math.round(
            ATAQUE_DANIO_BASE
            * (1 + (cuenta.mejoras.fuerza || 0) * MEJORAS.fuerza.porNivel)
            * (estilo ? (estilo.danioMult || 1) : 1)
            * (masc.danioMult || 1)
            * (zona.danioMult || 1)
            * equipo.danioMult
        );
    }

    rangoAtaqueJugador(cuenta) {
        const estilo = this._estiloCuenta(cuenta);
        return ATAQUE_RANGO + (estilo ? (estilo.rangoExtra || 0) : 0);
    }

    radioImanJugador(cuenta, j = null) {
        const estilo = this._estiloCuenta(cuenta);
        const masc = this._efectoMascota(cuenta);
        const zona = this._zonaJugador(j);
        const base = IMAN_BASE
            + (cuenta.mejoras.iman || 0) * MEJORAS.iman.porNivel
            + (estilo ? (estilo.imanExtra || 0) : 0)
            + (masc.imanExtra || 0);
        return Math.round(base * (zona.imanMult || 1));
    }

    enfriamientoHabilidadMs(cuenta, idHabilidad, j = null, ahoraMs = Date.now()) {
        if (!Object.prototype.hasOwnProperty.call(HABILIDADES, idHabilidad)) return 5000;
        const base = HABILIDADES[idHabilidad].enfriamientoMs;
        const reduccion = (cuenta.mejoras.recarga || 0) * MEJORAS.recarga.porNivel;
        const estilo = this._estiloCuenta(cuenta);
        const masc = this._efectoMascota(cuenta);
        const zona = this._zonaJugador(j);
        const evento = this.eventoSemanalActual(ahoraMs);
        const multEstilo = (idHabilidad === 'impulso' && estilo && estilo.cdImpulsoMult)
            ? estilo.cdImpulsoMult
            : (idHabilidad === 'nova' && estilo && estilo.cdNovaMult)
                ? estilo.cdNovaMult
                : 1;
        const multMasc = masc.cdMult || 1;
        const multZona = zona.cdMult || 1;
        const multEvento = evento.cdMult || 1;
        return Math.max(1200, Math.round(base * (1 - reduccion) * multEstilo * multMasc * multZona * multEvento));
    }

    _avisar(j, texto) {
        if (!j || !texto) return;
        if (j.avisos.length >= 4) j.avisos.shift();
        j.avisos.push(texto);
    }

    _estaProtegidoPausa(j, ahoraMs) {
        return j.pausado && ahoraMs >= j.pausadoDesde + DEMORA_PROTECCION_PAUSA_MS;
    }

    estaAfkDesconectable(cuentaId, ahoraMs = Date.now()) {
        const j = this.jugadores.get(cuentaId);
        if (!j) return false;
        if (j.pausado) {
            return j.pausadoDesde > 0 && (ahoraMs - j.pausadoDesde) >= PAUSA_DESCONEXION_MS;
        }
        return (ahoraMs - j.ultimaActividadMs) >= AFK_DESCONEXION_MS;
    }

    _consumirTopeJuego(j, campo, cantidad, limite, ahoraMs) {
        if (!j) return cantidad;
        if (ahoraMs - j.ventanaMinutoMs >= 60000 || ahoraMs < j.ventanaMinutoMs) {
            j.ventanaMinutoMs = ahoraMs;
            j.xpMinuto = 0;
            j.cristalesMinuto = 0;
            j.killsMinuto = 0;
        }
        const restante = Math.max(0, limite - j[campo]);
        const otorgable = Math.min(cantidad, restante);
        j[campo] += otorgable;
        return otorgable;
    }

    _podarMapasAuxiliares(ahoraMs) {
        podarMapaPorEdad(this.estadoDesconexion, ahoraMs, RETENCION_ESTADO_DESC_MS, (est) => est.desconectadoEn);
        podarMapaPorEdad(this.ultimoSembrado, ahoraMs, COOLDOWN_SEMBRADO_MS, (ts) => ts);
        podarMapaPorEdad(this.ultimoJoinEv, ahoraMs, 30000, (ts) => ts);
    }

    _curarEntidad(ent, cantidad, deId = null) {
        if (!ent || cantidad <= 0 || ent.hp >= ent.maxHp) return 0;
        const antes = ent.hp;
        ent.hp = Math.min(ent.maxHp, ent.hp + cantidad);
        const curado = ent.hp - antes;
        if (curado >= 1) {
            const ev = { tipo: 'hl', x: Math.round(ent.x), y: Math.round(ent.y - 24), v: Math.round(curado), pid: ent.id };
            if (deId !== null) ev.de = deId;
            this._registrarEvento(ev);
        }
        return curado;
    }

    // --- Ciclo de vida de jugadores ---
    unirJugador(cuenta, ahoraMs = Date.now(), opciones = {}) {
        this.ultimoAhoraMs = Math.max(this.ultimoAhoraMs, ahoraMs);
        // Si la cuenta ya estaba activa (p. ej. reemplazo de pestaña), preservamos su estado real primero.
        if (this.jugadores.has(cuenta.id)) {
            this.quitarJugador(cuenta.id, ahoraMs);
        }
        const angulo = this.rng() * Math.PI * 2;
        const radio = 115 + this.rng() * 140;
        const maxHp = this.maxHpJugador(cuenta);
        const prev = this.estadoDesconexion.get(cuenta.id);
        this.estadoDesconexion.delete(cuenta.id);

        const reconexionRapida = Boolean(prev && (ahoraMs - prev.desconectadoEn) < VENTANA_RECONEXION_ESTADO_MS);
        const muertoHasta = prev && prev.muertoHasta > ahoraMs ? prev.muertoHasta : 0;
        const respawnCumplido = Boolean(prev && prev.muertoHasta > 0 && prev.muertoHasta <= ahoraMs);
        const hpInicial = muertoHasta > ahoraMs
            ? 0
            : (reconexionRapida && !respawnCumplido ? Math.max(1, Math.min(maxHp, prev.hp)) : maxHp);
        const inmuneHasta = (reconexionRapida && !respawnCumplido) ? 0 : ahoraMs + INMUNIDAD_RESPAWN_MS;
        const conservaVentana = Boolean(prev && prev.ventanaMinutoMs > 0 && ahoraMs >= prev.ventanaMinutoMs && (ahoraMs - prev.ventanaMinutoMs) < 60000);
        const ultCuracionA = filtrarCuracionesVigentes(prev && prev.ultCuracionA, ahoraMs);

        const xIni = Math.cos(angulo) * radio;
        const yIni = Math.sin(angulo) * radio;

        const entidad = {
            id: cuenta.id,
            ipClave: opciones.ipClave || null,
            x: xIni,
            y: yIni,
            dirX: 1,
            dirY: 0,
            inputX: 0,
            inputY: 0,
            hp: hpInicial,
            maxHp,
            muertoHasta,
            inmuneHasta,
            sigAtaqueMs: Math.max(ahoraMs + 250, (prev && prev.sigAtaqueMs > ahoraMs) ? prev.sigAtaqueMs : 0),
            cdImpulsoHasta: prev && prev.cdImpulsoHasta > ahoraMs ? prev.cdImpulsoHasta : 0,
            cdNovaHasta: prev && prev.cdNovaHasta > ahoraMs ? prev.cdNovaHasta : 0,
            impulsoHasta: 0,
            impulsoInmuneHasta: 0,
            esquiveEnImpulso: false,
            impulsoDirX: 1,
            impulsoDirY: 0,
            impulsoGolpeados: new Set(),
            ultimoEmoteMs: prev && prev.ultimoEmoteMs > 0 ? prev.ultimoEmoteMs : 0,
            ultimoSaludoMs: prev && prev.ultimoSaludoMs > 0 ? prev.ultimoSaludoMs : 0,
            ultimoRescateMs: prev && prev.ultimoRescateMs > 0 ? prev.ultimoRescateMs : 0,
            ultimoRescatadoMs: prev && prev.ultimoRescatadoMs > 0 ? prev.ultimoRescatadoMs : 0,
            ultimoApoyoMs: 0,
            ultimoPremioMetaMs: prev && prev.ultimoPremioMetaMs > 0 ? prev.ultimoPremioMetaMs : 0,
            ultimoCambioEstiloMs: prev && prev.ultimoCambioEstiloMs > 0 ? prev.ultimoCambioEstiloMs : 0,
            ultCuracionA,
            pausado: false,
            pausadoDesde: 0,
            ultimaActividadMs: ahoraMs,
            ultPosActX: xIni,
            ultPosActY: yIni,
            inactivo: false,
            ventanaMinutoMs: conservaVentana ? prev.ventanaMinutoMs : ahoraMs,
            xpMinuto: conservaVentana ? prev.xpMinuto : 0,
            cristalesMinuto: conservaVentana ? prev.cristalesMinuto : 0,
            killsMinuto: conservaVentana ? prev.killsMinuto : 0,
            aliadosCerca: 0,
            zonaIdx: zonaEnPosicion(xIni, yIni).idx,
            combo: 0,
            ultimoKillMs: 0,
            fracXp: 0,
            fracChispas: 0,
            conocidos: new Map(), // idOtro -> versionMeta
            cristalesConocidos: new Set(), // ids de cristales enviados en delta al cliente
            ultimaMetaClave: null,
            ultimoEnvioPausaMs: 0,
            ultimoOnPausa: -1,
            ultimoEnVivoPausa: null,
            versionMeta: 1,
            perfilSucio: true,
            perfilUrgente: true,
            ultimoPerfilMs: 0,
            avisos: [],
        };

        if (this.jugadores.size === 0) {
            this.vacioDesdeMs = 0;
            if (!this.jefe && ahoraMs > this.proximoJefeMs - 10000) {
                this.proximoJefeMs = ahoraMs + JEFE_PRIMER_APARICION_MS;
                this.jefeAviso10sEnviado = false;
            }
            if (!this.destello && ahoraMs > this.proximoDestelloMs - 15000) {
                this.proximoDestelloMs = ahoraMs + DESTELLO_PRIMER_APARICION_MS;
            }
            if (!this.metaEquipo && ahoraMs > this.proximaMetaMs - 6000) {
                this.proximaMetaMs = ahoraMs + META_EQUIPO_PRIMER_APARICION_MS;
            }
        }
        this.jugadores.set(cuenta.id, entidad);
        this._poblarEntorno(ahoraMs);

        // Siembra de bienvenida con cooldown por cuenta para impedir farmeo por reconexion
        const ultSembrado = this.ultimoSembrado.get(cuenta.id) || 0;
        if (ahoraMs - ultSembrado >= COOLDOWN_SEMBRADO_MS) {
            this.ultimoSembrado.set(cuenta.id, ahoraMs);
            this._sembrarBienvenidaCerca(entidad, ahoraMs);
        }

        // Registrar zona inicial y revisar logros pendientes (ej. racha 3/7 dias al volver)
        this._registrarZonaVisitada(cuenta, entidad, zonaEnPosicion(xIni, yIni), ahoraMs);
        this._revisarLogros(cuenta, entidad, ahoraMs);

        // Efecto visual ligero de llegada para jugadores cercanos (sin spam ante reconexiones)
        if (!reconexionRapida && this.jugadores.size > 1) {
            const ultJoin = this.ultimoJoinEv.get(cuenta.id) || 0;
            if (enfriamientoListo(ultJoin, 30000, ahoraMs)) {
                this.ultimoJoinEv.set(cuenta.id, ahoraMs);
                this._registrarEvento({ tipo: 'jn_in', x: Math.round(xIni), y: Math.round(yIni), pid: cuenta.id });
            }
        }
        return entidad;
    }

    quitarJugador(cuentaId, ahoraMs = Date.now()) {
        const j = this.jugadores.get(cuentaId);
        if (j) {
            this.estadoDesconexion.set(cuentaId, {
                hp: j.hp,
                muertoHasta: j.muertoHasta,
                sigAtaqueMs: j.sigAtaqueMs,
                cdImpulsoHasta: j.cdImpulsoHasta,
                cdNovaHasta: j.cdNovaHasta,
                ultimoEmoteMs: j.ultimoEmoteMs,
                ultimoSaludoMs: j.ultimoSaludoMs,
                ultimoRescateMs: j.ultimoRescateMs,
                ultimoRescatadoMs: j.ultimoRescatadoMs,
                ultimoPremioMetaMs: j.ultimoPremioMetaMs,
                ultimoCambioEstiloMs: j.ultimoCambioEstiloMs,
                ventanaMinutoMs: j.ventanaMinutoMs,
                xpMinuto: j.xpMinuto,
                cristalesMinuto: j.cristalesMinuto,
                killsMinuto: j.killsMinuto,
                ultCuracionA: filtrarCuracionesVigentes(j.ultCuracionA, ahoraMs),
                desconectadoEn: ahoraMs,
            });
        }
        this.jugadores.delete(cuentaId);
        for (const otro of this.jugadores.values()) {
            otro.conocidos.delete(cuentaId);
            otro.ultCuracionA.delete(cuentaId);
        }
        if (this.jugadores.size === 0) {
            this.vacioDesdeMs = ahoraMs;
        }
    }

    establecerEntrada(cuentaId, dx, dy, ahoraMs = null) {
        const j = this.jugadores.get(cuentaId);
        if (!j || j.pausado) return;
        if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
        const t = ahoraMs ?? this.ultimoAhoraMs;
        const mag = Math.hypot(dx, dy);
        let nx = 0;
        let ny = 0;
        if (mag >= 0.05) {
            const escala = mag > 1 ? 1 / mag : 1;
            nx = dx * escala;
            ny = dy * escala;
            j.dirX = dx / mag;
            j.dirY = dy / mag;
        }
        if ((nx !== 0 || ny !== 0) && (Math.abs(nx - j.inputX) > 0.08 || Math.abs(ny - j.inputY) > 0.08)) {
            j.ultimaActividadMs = Math.max(j.ultimaActividadMs, t);
            j.inactivo = false;
        }
        j.inputX = nx;
        j.inputY = ny;
    }

    establecerPausa(cuentaId, pausado, ahoraMs = Date.now()) {
        const j = this.jugadores.get(cuentaId);
        if (!j) return;
        const nuevo = Boolean(pausado);
        if (nuevo && !j.pausado) {
            j.pausadoDesde = ahoraMs;
        }
        if (!nuevo && j.pausado) {
            // Desplaza el reloj solo el tiempo pausado: protege pausas legítimas sin permitir reiniciar AFK al alternar pausa.
            const duracionPausa = Math.max(0, ahoraMs - j.pausadoDesde);
            j.ultimaActividadMs = Math.min(ahoraMs, j.ultimaActividadMs + duracionPausa);
            j.pausadoDesde = 0;
            j.ultimoEnvioPausaMs = 0;
            j.ultimoOnPausa = -1;
            j.ultimoEnVivoPausa = null;
            if (j.ultimaMetaClave || this.metaEquipo) j.ultimaMetaClave = '_sync';
            j.inactivo = (ahoraMs - j.ultimaActividadMs) >= AFK_INACTIVO_MS;
        }
        j.pausado = nuevo;
        if (j.pausado) {
            j.inputX = 0;
            j.inputY = 0;
        }
    }

    usarHabilidad(cuentaId, idHabilidad, ahoraMs = Date.now()) {
        const j = this.jugadores.get(cuentaId);
        const cuenta = this.almacen.obtenerPorId(cuentaId);
        if (!j || !cuenta || j.pausado || j.muertoHasta > ahoraMs) {
            return { ok: false };
        }
        const evento = this.eventoSemanalActual(ahoraMs);
        const multHabEvento = evento.danioHabMult || 1;

        if (idHabilidad === 'impulso') {
            if (ahoraMs < j.cdImpulsoHasta) return { ok: false, motivo: 'recarga' };
            const def = HABILIDADES.impulso;
            j.ultimaActividadMs = ahoraMs;
            j.inactivo = false;
            j.cdImpulsoHasta = ahoraMs + this.enfriamientoHabilidadMs(cuenta, 'impulso', j, ahoraMs);
            j.impulsoHasta = ahoraMs + def.duracionMs;
            j.impulsoInmuneHasta = ahoraMs + def.inmunidadMs;
            j.esquiveEnImpulso = false;
            j.inmuneHasta = Math.max(j.inmuneHasta, j.impulsoInmuneHasta);
            const mag = Math.hypot(j.inputX, j.inputY);
            j.impulsoDirX = mag > 0.05 ? j.inputX / mag : j.dirX;
            j.impulsoDirY = mag > 0.05 ? j.inputY / mag : j.dirY;
            j.impulsoGolpeados.clear();
            this._registrarEvento({ tipo: 'd', x: Math.round(j.x), y: Math.round(j.y), pid: j.id });
            this._progresoDiario(cuenta, j, 'habilidades', 1, ahoraMs);
            this._avanzarMetaEquipo('habilidades', 1, [j], ahoraMs);
            return { ok: true };
        }

        if (idHabilidad === 'nova') {
            if (ahoraMs < j.cdNovaHasta) return { ok: false, motivo: 'recarga' };
            const def = HABILIDADES.nova;
            j.ultimaActividadMs = ahoraMs;
            j.inactivo = false;
            j.cdNovaHasta = ahoraMs + this.enfriamientoHabilidadMs(cuenta, 'nova', j, ahoraMs);
            const danio = Math.round(this.danioJugador(cuenta, j) * def.multiplicadorDanio * multHabEvento);

            for (const m of [...this.monstruos.values()]) {
                if (distancia2(j.x, j.y, m.x, m.y) <= (def.radio + m.radio) * (def.radio + m.radio)) {
                    this._danarMonstruo(m, danio, cuenta, j, ahoraMs, true);
                }
            }
            if (this.jefe && distancia2(j.x, j.y, this.jefe.x, this.jefe.y) <= (def.radio + this.jefe.radio) * (def.radio + this.jefe.radio)) {
                this._danarJefe(danio, cuenta, j, ahoraMs, true);
            }

            // Curacion cooperativa (potenciada por estilo Guardian y zona Lago Cuarzo)
            const estilo = this._estiloCuenta(cuenta);
            const zona = this._zonaJugador(j);
            const multCur = (estilo ? (estilo.curacionMult || 1) : 1) * (zona.curacionMult || 1);
            const curPropia = Math.round(def.curacionPropia * multCur);
            const curAliado = Math.round(def.curacionAliado * multCur);
            const radCur = def.radioCuracion + (estilo ? (estilo.radioCuracionExtra || 0) : 0);

            this._curarEntidad(j, curPropia);
            let curados = 0;
            let rescatados = 0;
            if (j.ultCuracionA.size > 0) {
                for (const [pid, ts] of j.ultCuracionA.entries()) {
                    if (ahoraMs - ts >= 6000 || ahoraMs < ts) j.ultCuracionA.delete(pid);
                }
            }
            const rCur2 = radCur * radCur;
            for (const otro of this.jugadores.values()) {
                if (otro.id === j.id || otro.pausado) continue;
                if (distancia2(j.x, j.y, otro.x, otro.y) > rCur2) continue;
                const sonMismaIp = mismaIp(j, otro);

                // Rescate cooperativo: Onda Chispa reanima al instante a compañeros caídos cercanos
                if (otro.muertoHasta > ahoraMs) {
                    otro.muertoHasta = 0;
                    otro.hp = Math.max(1, Math.round(otro.maxHp * RESCATE_HP_FRAC));
                    otro.inmuneHasta = ahoraMs + INMUNIDAD_RESPAWN_MS;
                    otro.perfilSucio = true;

                    const rescLibre = enfriamientoListo(j.ultimoRescateMs, COOLDOWN_RESCATE_MS, ahoraMs);
                    const objLibre = enfriamientoListo(otro.ultimoRescatadoMs, COOLDOWN_RESCATADO_MS, ahoraMs);
                    const evRes = {
                        tipo: 'res',
                        x: Math.round(otro.x),
                        y: Math.round(otro.y),
                        pid: otro.id,
                        de: j.id,
                    };
                    if (!sonMismaIp && !j.inactivo && !otro.inactivo && rescLibre && objLibre) {
                        j.ultimoRescateMs = ahoraMs;
                        otro.ultimoRescatadoMs = ahoraMs;
                        j.ultimoApoyoMs = ahoraMs;
                        rescatados++;
                        cuenta.stats.curaciones += 1;
                        cuenta.stats.rescates = (cuenta.stats.rescates || 0) + 1;
                        const ganadoRes = this._otorgarRecompensa(
                            cuenta, j,
                            RESCATE_XP,
                            RESCATE_CHISPAS,
                            ahoraMs,
                            { esJuego: true }
                        );
                        if (ganadoRes.xp > 0) evRes.xp = ganadoRes.xp;
                        if (ganadoRes.chispas > 0) evRes.ch = ganadoRes.chispas;
                    }
                    this._registrarEvento(evRes);
                    continue;
                }

                const curadoReal = this._curarEntidad(otro, curAliado, j.id);
                // Evitar farmeo de logro curando 0.1 HP o a bots de la misma IP repetidamente
                const ultA = j.ultCuracionA.get(otro.id) || 0;
                if (curadoReal >= 5 && !sonMismaIp && ahoraMs - ultA >= 6000) {
                    j.ultCuracionA.set(otro.id, ahoraMs);
                    j.ultimoApoyoMs = ahoraMs;
                    curados++;
                }
            }
            if (curados > 0) {
                cuenta.stats.curaciones += curados;
                if (!j.inactivo) {
                    const nPremio = Math.min(3, curados);
                    const ganadoCur = this._otorgarRecompensa(
                        cuenta, j,
                        nPremio * CURACION_ALIADO_XP,
                        nPremio * CURACION_ALIADO_CHISPAS,
                        ahoraMs,
                        { esJuego: true }
                    );
                    if (ganadoCur.xp > 0 || ganadoCur.chispas > 0) {
                        this._registrarEvento({
                            tipo: 'hlb',
                            x: Math.round(j.x),
                            y: Math.round(j.y - 34),
                            pid: j.id,
                            n: curados,
                            xp: ganadoCur.xp,
                            ch: ganadoCur.chispas,
                        });
                    }
                }
            }
            const totalCoopNova = Math.min(3, curados + rescatados);
            if (totalCoopNova > 0) {
                this._avanzarMetaEquipo('cooperar', totalCoopNova, [j], ahoraMs);
                this._revisarLogros(cuenta, j, ahoraMs);
            }

            const evNova = { tipo: 'n', x: Math.round(j.x), y: Math.round(j.y), r: def.radio, pid: j.id };
            if (radCur > def.radioCuracion) evNova.rc = radCur;
            this._registrarEvento(evNova);
            this._progresoDiario(cuenta, j, 'habilidades', 1, ahoraMs);
            this._avanzarMetaEquipo('habilidades', 1, [j], ahoraMs);
            return { ok: true };
        }

        return { ok: false, motivo: 'desconocida' };
    }

    enviarEmote(cuentaId, emoteId, ahoraMs = Date.now()) {
        const j = this.jugadores.get(cuentaId);
        const cuenta = this.almacen.obtenerPorId(cuentaId);
        if (!j || !cuenta || j.pausado || j.muertoHasta > ahoraMs || !EMOTES_MAP.has(emoteId)) return false;
        if (!enfriamientoListo(j.ultimoEmoteMs, EMOTE_ENFRIAMIENTO_MS, ahoraMs)) return false;
        j.ultimoEmoteMs = ahoraMs;
        j.ultimaActividadMs = ahoraMs;
        j.inactivo = false;
        this._registrarEvento({ tipo: 'e', x: Math.round(j.x), y: Math.round(j.y), pid: j.id, id: emoteId });
        this._progresoDiario(cuenta, j, 'emotes', 1, ahoraMs);

        // Saludo en equipo: responder a un emote o apoyo cercano da chispas, XP y curación.
        // En grupos de 3+, quien responde también recibe su premio (1 vez cada 25 s) sin duplicar el del aliado.
        if (enfriamientoListo(j.ultimoSaludoMs, COOLDOWN_SALUDO_EQUIPO_MS, ahoraMs)) {
            let mejorLibre = null;
            let mejorLibreD2 = RADIO_SALUDO_EQUIPO * RADIO_SALUDO_EQUIPO;
            let mejorEnCd = null;
            let mejorEnCdD2 = RADIO_SALUDO_EQUIPO * RADIO_SALUDO_EQUIPO;
            for (const otro of this.jugadores.values()) {
                if (otro.id === j.id || otro.pausado || otro.inactivo || otro.muertoHasta > ahoraMs) continue;
                if (mismaIp(j, otro)) continue;
                const ultInteraccion = Math.max(otro.ultimoEmoteMs || 0, otro.ultimoApoyoMs || 0);
                if (ultInteraccion <= 0 || ahoraMs < ultInteraccion || ahoraMs - ultInteraccion > VENTANA_SALUDO_EQUIPO_MS) continue;
                const d2 = distancia2(j.x, j.y, otro.x, otro.y);
                const otroLibre = enfriamientoListo(otro.ultimoSaludoMs, COOLDOWN_SALUDO_EQUIPO_MS, ahoraMs);
                if (otroLibre) {
                    if (d2 <= mejorLibreD2) {
                        mejorLibreD2 = d2;
                        mejorLibre = otro;
                    }
                } else if (d2 <= mejorEnCdD2) {
                    mejorEnCdD2 = d2;
                    mejorEnCd = otro;
                }
            }
            const mejorAliado = mejorLibre || mejorEnCd;
            const otroCobra = Boolean(mejorLibre);
            if (mejorAliado) {
                const cOtro = this.almacen.obtenerPorId(mejorAliado.id);
                if (cOtro) {
                    j.ultimoSaludoMs = ahoraMs;
                    const gJ = this._otorgarRecompensa(cuenta, j, SALUDO_EQUIPO_XP, SALUDO_EQUIPO_CHISPAS, ahoraMs, { esJuego: true });
                    let gO = { xp: 0, chispas: 0 };
                    const premiados = [[j, cuenta]];
                    if (otroCobra) {
                        mejorAliado.ultimoSaludoMs = ahoraMs;
                        gO = this._otorgarRecompensa(cOtro, mejorAliado, SALUDO_EQUIPO_XP, SALUDO_EQUIPO_CHISPAS, ahoraMs, { esJuego: true });
                        premiados.push([mejorAliado, cOtro]);
                    }
                    for (const [ent, cEnt] of premiados) {
                        this._curarEntidad(ent, SALUDO_EQUIPO_CURA);
                        cEnt.stats.saludosEquipo = (cEnt.stats.saludosEquipo || 0) + 1;
                        this._revisarLogros(cEnt, ent, ahoraMs);
                        ent.perfilSucio = true;
                    }
                    this._avanzarMetaEquipo('cooperar', 1, otroCobra ? [j, mejorAliado] : [j], ahoraMs);
                    const evSal = {
                        tipo: 'sal',
                        x: Math.round(j.x),
                        y: Math.round(j.y),
                        tx: Math.round(mejorAliado.x),
                        ty: Math.round(mejorAliado.y),
                        pid: j.id,
                        pid2: mejorAliado.id,
                        xp: Math.max(gJ.xp, gO.xp),
                        ch: Math.max(gJ.chispas, gO.chispas),
                    };
                    if (!otroCobra) evSal.solo1 = 1;
                    this._registrarEvento(evSal);
                }
            }
        }
        return true;
    }

    elegirEstilo(cuentaId, estiloId, ahoraMs = Date.now()) {
        if (typeof estiloId !== 'string' || !Object.prototype.hasOwnProperty.call(ESTILOS, estiloId)) {
            return { ok: false, error: 'Estilo de juego no válido.' };
        }
        const cuenta = this.almacen.obtenerPorId(cuentaId);
        if (!cuenta) return { ok: false, error: 'Cuenta no encontrada.' };
        if (cuenta.nivel < NIVEL_ESTILO) {
            return { ok: false, error: `Alcanza el nivel ${NIVEL_ESTILO} para elegir tu estilo.` };
        }
        if (cuenta.estilo === estiloId) {
            return { ok: true, sinCambio: true };
        }

        const j = this.jugadores.get(cuentaId);
        const yaTenia = cuenta.estilo !== null;
        if (yaTenia) {
            if (j && !enfriamientoListo(j.ultimoCambioEstiloMs, COOLDOWN_CAMBIO_ESTILO_MS, ahoraMs)) {
                return { ok: false, error: 'Espera unos segundos antes de cambiar de estilo.' };
            }
            if (cuenta.chispas < COSTO_CAMBIO_ESTILO) {
                return { ok: false, error: `Necesitas ${COSTO_CAMBIO_ESTILO} chispas para cambiar de estilo.` };
            }
            cuenta.chispas -= COSTO_CAMBIO_ESTILO;
        }

        cuenta.estilo = estiloId;
        if (j) {
            j.ultimoCambioEstiloMs = ahoraMs;
            j.ultimaActividadMs = ahoraMs;
            const nuevoMax = this.maxHpJugador(cuenta);
            const extra = nuevoMax - j.maxHp;
            j.maxHp = nuevoMax;
            if (j.muertoHasta <= ahoraMs) {
                // Solo la primera elección gratuita suma el extra; cambiar de estilo no regala curación.
                j.hp = (!yaTenia && extra > 0) ? Math.min(j.maxHp, j.hp + extra) : Math.min(j.maxHp, j.hp);
            }
            j.versionMeta++;
            j.perfilSucio = true;
            j.perfilUrgente = true;
            this._avisar(j, `Estilo activo: ${ESTILOS[estiloId].nombre}`);
        }
        this._revisarLogros(cuenta, j, ahoraMs);
        this.almacen.marcarSucio();
        return { ok: true, estilo: estiloId };
    }

    comprarMejora(cuentaId, mejoraId, ahoraMs = Date.now()) {
        if (typeof mejoraId !== 'string' || !Object.prototype.hasOwnProperty.call(MEJORAS, mejoraId)) {
            return { ok: false, error: 'Mejora no válida.' };
        }
        const def = MEJORAS[mejoraId];
        const cuenta = this.almacen.obtenerPorId(cuentaId);
        if (!def || !cuenta) return { ok: false, error: 'Mejora no válida.' };
        const actual = cuenta.mejoras[mejoraId] || 0;
        if (actual >= def.maxNivel) {
            return { ok: false, error: 'Esa mejora ya está al máximo.' };
        }
        const costo = def.costos[actual];
        if (cuenta.chispas < costo) {
            return { ok: false, error: `Necesitas ${costo} chispas.` };
        }
        cuenta.chispas -= costo;
        cuenta.mejoras[mejoraId] = actual + 1;

        const j = this.jugadores.get(cuentaId);
        if (j) {
            j.ultimaActividadMs = ahoraMs;
            const nuevoMax = this.maxHpJugador(cuenta);
            const extra = nuevoMax - j.maxHp;
            j.maxHp = nuevoMax;
            if (extra > 0 && j.muertoHasta <= ahoraMs) {
                j.hp = Math.min(j.maxHp, j.hp + extra);
            }
            j.perfilSucio = true;
            j.perfilUrgente = true;
        }
        this.almacen.marcarSucio();
        return { ok: true, nivel: cuenta.mejoras[mejoraId] };
    }

    seleccionarAspecto(cuentaId, categoria, aspectoId, ahoraMs = null) {
        if (typeof categoria !== 'string' || !Object.prototype.hasOwnProperty.call(ASPECTOS, categoria)) {
            return { ok: false, error: 'Categoría no válida.' };
        }
        const t = ahoraMs ?? this.ultimoAhoraMs;
        const cuenta = this.almacen.obtenerPorId(cuentaId);
        const def = aspectoPorId(categoria, aspectoId);
        if (!cuenta || !def) return { ok: false, error: 'Aspecto no encontrado.' };

        const lista = cuenta.desbloqueados[categoria];
        if (!lista.includes(aspectoId)) {
            if (def.req.tipo === 'gratis') {
                lista.push(aspectoId);
            } else if (def.req.tipo === 'nivel') {
                if (cuenta.nivel < def.req.valor) {
                    return { ok: false, error: `Se desbloquea al nivel ${def.req.valor}.` };
                }
                lista.push(aspectoId);
            } else if (def.req.tipo === 'racha') {
                if (cuenta.racha.mejor < def.req.valor) {
                    return { ok: false, error: def.req.texto || `Se desbloquea con ${def.req.valor} días de racha.` };
                }
                lista.push(aspectoId);
            } else if (def.req.tipo === 'chispas') {
                if (cuenta.chispas < def.req.valor) {
                    return { ok: false, error: `Necesitas ${def.req.valor} chispas.` };
                }
                cuenta.chispas -= def.req.valor;
                lista.push(aspectoId);
            } else if (def.req.tipo === 'directo' || def.req.tipo === 'directo_jefe') {
                return { ok: false, error: def.req.texto || 'Solo se consigue mientras Iudex está en directo.' };
            }
        }

        if (cuenta.equipado[categoria] === aspectoId) {
            return { ok: true, sinCambio: true };
        }

        cuenta.equipado[categoria] = aspectoId;
        const j = this.jugadores.get(cuentaId);
        if (j) {
            j.ultimaActividadMs = Math.max(j.ultimaActividadMs, t);
            // Mascotas como Chispa Fénix modifican vida máxima, pero intercambiarlas nunca cura vida gratis.
            j.maxHp = this.maxHpJugador(cuenta);
            if (j.muertoHasta <= t) {
                j.hp = Math.min(j.maxHp, j.hp);
            }
            j.versionMeta++;
            j.perfilSucio = true;
            j.perfilUrgente = true;
        }
        this.almacen.marcarSucio();
        return { ok: true };
    }

    cambiarApodo(cuentaId, nuevoApodo) {
        const cuenta = this.almacen.obtenerPorId(cuentaId);
        if (!cuenta) return false;
        if (cuenta.apodo === nuevoApodo) return true;
        cuenta.apodo = nuevoApodo;
        const j = this.jugadores.get(cuentaId);
        if (j) {
            j.versionMeta++;
            j.perfilSucio = true;
            j.perfilUrgente = true;
        }
        this.almacen.marcarSucio();
        return true;
    }

    _actualizarBonoCercania(ahoraMs) {
        const activos = [];
        for (const j of this.jugadores.values()) {
            j.aliadosCerca = 0;
            if (j.muertoHasta <= ahoraMs && !j.pausado && !j.inactivo) {
                activos.push(j);
            }
        }
        if (activos.length < 2) return;
        const r2 = RADIO_BONO_EQUIPO * RADIO_BONO_EQUIPO;
        for (let i = 0; i < activos.length; i++) {
            const a = activos[i];
            let cuentaAliados = 0;
            const ipsContadas = a.ipClave ? new Set([a.ipClave]) : null;
            for (let k = 0; k < activos.length; k++) {
                if (i === k) continue;
                const b = activos[k];
                if (distancia2(a.x, a.y, b.x, b.y) > r2) continue;
                // Anti-multiboxing: cuentas desde la misma IP no acumulan bono de cercania
                if (ipsContadas && b.ipClave) {
                    if (ipsContadas.has(b.ipClave)) continue;
                    ipsContadas.add(b.ipClave);
                }
                cuentaAliados++;
                if (cuentaAliados >= 3) break;
            }
            a.aliadosCerca = cuentaAliados;
        }
    }

    // --- Paso de simulacion (20Hz) ---
    tick(dtMs, ahoraMs = Date.now()) {
        this.ultimoAhoraMs = Math.max(this.ultimoAhoraMs, ahoraMs);
        const dt = Number.isFinite(dtMs) ? Math.min(0.1, Math.max(0.001, dtMs / 1000)) : 0.05;

        // Modo ahorro cuando no hay nadie conectado (0 jugadores)
        if (this.jugadores.size === 0) {
            if (this.vacioDesdeMs === 0) this.vacioDesdeMs = ahoraMs;
            if (this.jefe && ahoraMs - this.vacioDesdeMs > 60000) {
                this.jefe = null;
                this.proximoJefeMs = ahoraMs + JEFE_PRIMER_APARICION_MS;
                this.jefeAviso10sEnviado = false;
            }
            if (this.destello && ahoraMs - this.vacioDesdeMs > 30000) {
                this.destello = null;
                this.proximoDestelloMs = ahoraMs + DESTELLO_INTERVALO_MS;
            }
            if (this.metaEquipo && ahoraMs - this.vacioDesdeMs > 30000) {
                this.metaEquipo = null;
                this.proximaMetaMs = ahoraMs + META_EQUIPO_PRIMER_APARICION_MS;
            }
            if (this.proyectiles.length > 0) {
                for (let i = this.proyectiles.length - 1; i >= 0; i--) {
                    if (ahoraMs >= this.proyectiles[i].expiraMs) this.proyectiles.splice(i, 1);
                }
            }
            if (ahoraMs - this.ultimoSpawnMs >= 5000 || ahoraMs < this.ultimoSpawnMs) {
                this.ultimoSpawnMs = ahoraMs;
                for (const [cid, c] of this.cristales.entries()) {
                    if (c.expiraMs <= ahoraMs) this.cristales.delete(cid);
                }
                this._podarMapasAuxiliares(ahoraMs);
            }
            return;
        }

        const evento = this.eventoSemanalActual(ahoraMs);

        // Si todos los conectados estan pausados (ej. leyendo el tutorial), pausamos cuentas regresivas
        let todosPausados = true;
        for (const j of this.jugadores.values()) {
            if (!j.pausado) {
                todosPausados = false;
                break;
            }
        }
        if (todosPausados) {
            const pausaMs = Math.round(dt * 1000);
            if (!this.jefe) this.proximoJefeMs += pausaMs;
            if (this.destello) {
                this.destello.expiraMs += pausaMs;
                this.destello.sigPulsoMs += pausaMs;
            } else {
                this.proximoDestelloMs += pausaMs;
            }
            if (this.metaEquipo) {
                this.metaEquipo.expiraMs += pausaMs;
                if (this.metaEquipo.sinEquipoDesdeMs > 0) this.metaEquipo.sinEquipoDesdeMs += pausaMs;
            } else {
                this.proximaMetaMs += pausaMs;
            }
        }

        // 0. Actualizar estado de actividad y bono cooperativo por cercania
        for (const j of this.jugadores.values()) {
            j.inactivo = !j.pausado && (ahoraMs - j.ultimaActividadMs) >= AFK_INACTIVO_MS;
        }
        this._actualizarBonoCercania(ahoraMs);

        // 1. Mover jugadores y manejar reaparicion / impulso / autoataque / recoleccion
        for (const j of this.jugadores.values()) {
            const cuenta = this.almacen.obtenerPorId(j.id);
            if (!cuenta) continue;

            if (j.muertoHasta > 0) {
                if (ahoraMs >= j.muertoHasta) {
                    const ang = this.jefe
                        ? Math.atan2(-this.jefe.y, -this.jefe.x) + (this.rng() - 0.5) * 1.2
                        : this.rng() * Math.PI * 2;
                    const rad = this.jefe ? 235 : 140;
                    const [rx, ry] = limitarAlMapa(Math.cos(ang) * rad, Math.sin(ang) * rad, JUGADOR_RADIO);
                    j.x = rx;
                    j.y = ry;
                    j.hp = j.maxHp;
                    j.muertoHasta = 0;
                    j.combo = 0;
                    j.inmuneHasta = ahoraMs + INMUNIDAD_RESPAWN_MS;
                    j.zonaIdx = zonaEnPosicion(j.x, j.y).idx;
                }
                continue;
            }

            if (j.combo > 0 && ahoraMs - j.ultimoKillMs > COMBO_VENTANA_MS) {
                j.combo = 0;
            }

            if (j.pausado) continue;

            // Movimiento autoritativo acotado a velocidad maxima
            let vel = this.velocidadJugador(cuenta, j);
            let mx = j.inputX;
            let my = j.inputY;

            if (ahoraMs < j.impulsoHasta) {
                vel *= HABILIDADES.impulso.multiplicadorVelocidad;
                mx = j.impulsoDirX;
                my = j.impulsoDirY;
            }

            if (mx !== 0 || my !== 0) {
                const [nx, ny] = limitarAlMapa(j.x + mx * vel * dt, j.y + my * vel * dt, JUGADOR_RADIO);
                j.x = nx;
                j.y = ny;
                if (distancia2(j.x, j.y, j.ultPosActX, j.ultPosActY) >= 144) {
                    j.ultPosActX = j.x;
                    j.ultPosActY = j.y;
                    j.ultimaActividadMs = ahoraMs;
                    j.inactivo = false;
                }
            }

            const zonaActual = zonaEnPosicion(j.x, j.y);
            if (zonaActual.idx !== j.zonaIdx) {
                j.zonaIdx = zonaActual.idx;
                this._registrarZonaVisitada(cuenta, j, zonaActual, ahoraMs);
            }

            // Dano por rastro de Impulso
            if (ahoraMs < j.impulsoHasta) {
                const rImp = HABILIDADES.impulso.radioImpacto;
                const multHabEvento = evento.danioHabMult || 1;
                const dImp = Math.round(this.danioJugador(cuenta, j) * HABILIDADES.impulso.multiplicadorDanio * multHabEvento);
                for (const m of [...this.monstruos.values()]) {
                    if (j.impulsoGolpeados.has(m.id)) continue;
                    if (distancia2(j.x, j.y, m.x, m.y) <= (rImp + m.radio) * (rImp + m.radio)) {
                        j.impulsoGolpeados.add(m.id);
                        this._danarMonstruo(m, dImp, cuenta, j, ahoraMs, true);
                    }
                }
                if (this.jefe && !j.impulsoGolpeados.has('jefe')) {
                    if (distancia2(j.x, j.y, this.jefe.x, this.jefe.y) <= (rImp + this.jefe.radio) * (rImp + this.jefe.radio)) {
                        j.impulsoGolpeados.add('jefe');
                        this._danarJefe(dImp, cuenta, j, ahoraMs, true);
                    }
                }
            }

            // Anti-AFK: jugadores inactivos no recogen cristales ni auto-atacan
            if (!j.inactivo) {
                const rIman = this.radioImanJugador(cuenta, j);
                const rIman2 = rIman * rIman;
                const estilo = this._estiloCuenta(cuenta);
                const masc = this._efectoMascota(cuenta);
                const bonoEq = this._bonoEquipoJugador(j);
                const multXpCristal = (masc.xpMult || 1) * bonoEq.xpMult;
                const multChCristal = (zonaActual.chispasCristalMult || 1)
                    * (estilo ? (estilo.chispasCristalMult || 1) : 1)
                    * (masc.chispasCristalMult || 1)
                    * (evento.chispasCristalMult || 1);

                for (const [cid, c] of this.cristales.entries()) {
                    if (distancia2(j.x, j.y, c.x, c.y) <= rIman2) {
                        this.cristales.delete(cid);
                        if (this._consumirTopeJuego(j, 'cristalesMinuto', 1, MAX_CRISTALES_POR_MINUTO, ahoraMs) === 0) {
                            continue;
                        }
                        const xpAjustado = this._aplicarMultiplicadorConResto(j, 'fracXp', c.xp, multXpCristal);
                        const chAjustado = this._aplicarMultiplicadorConResto(j, 'fracChispas', c.chispas, multChCristal);
                        const ganado = this._otorgarRecompensa(cuenta, j, xpAjustado, chAjustado, ahoraMs, { esJuego: true });
                        cuenta.stats.cristales += 1;
                        this._progresoDiario(cuenta, j, 'cristales', 1, ahoraMs);
                        if (c.tipo >= 1) {
                            this._progresoDiario(cuenta, j, 'cristalesEspeciales', 1, ahoraMs);
                        }
                        this._avanzarMetaEquipo('cristales', 1, [j], ahoraMs);
                        this._revisarDesbloqueoDirecto(cuenta, j);
                        this._revisarLogros(cuenta, j, ahoraMs);
                        if (c.tipo === 3) {
                            this._curarEntidad(j, CRISTAL_VITAL_CURA);
                            const rVit2 = CRISTAL_VITAL_RADIO_ALIADO * CRISTAL_VITAL_RADIO_ALIADO;
                            for (const otro of this.jugadores.values()) {
                                if (otro.id === j.id || otro.muertoHasta > ahoraMs || otro.pausado || otro.hp >= otro.maxHp) continue;
                                if (distancia2(j.x, j.y, otro.x, otro.y) <= rVit2) {
                                    if (this._curarEntidad(otro, CRISTAL_VITAL_CURA_ALIADO, j.id) >= 1 && !mismaIp(j, otro)) {
                                        j.ultimoApoyoMs = ahoraMs;
                                    }
                                }
                            }
                        }
                        const evC = {
                            tipo: 'c',
                            x: Math.round(c.x),
                            y: Math.round(c.y),
                            pid: j.id,
                            xp: ganado.xp,
                        };
                        if (ganado.chispas > 0) evC.ch = ganado.chispas;
                        this._registrarEvento(evC);
                    }
                }

                // Auto-ataque al enemigo mas cercano en rango
                if (ahoraMs >= j.sigAtaqueMs) {
                    const objetivo = this._enemigoMasCercano(j.x, j.y, this.rangoAtaqueJugador(cuenta));
                    if (objetivo) {
                        j.sigAtaqueMs = ahoraMs + ATAQUE_CADENCIA_MS;
                        const danio = this.danioJugador(cuenta, j);
                        const colorIdx = COLORES_IDX.get(cuenta.equipado.color) || 0;
                        this._registrarEvento({
                            tipo: 'b',
                            x: Math.round(j.x),
                            y: Math.round(j.y),
                            tx: Math.round(objetivo.entidad.x),
                            ty: Math.round(objetivo.entidad.y),
                            c: colorIdx,
                            pid: j.id,
                        });
                        if (objetivo.esJefe) {
                            this._danarJefe(danio, cuenta, j, ahoraMs, false);
                        } else {
                            this._danarMonstruo(objetivo.entidad, danio, cuenta, j, ahoraMs, false);
                        }
                    }
                }
            }

            // Regeneracion suave fuera de combate (potenciada en Plaza Central y por mascota Gota)
            if (j.hp < j.maxHp && ahoraMs > j.inmuneHasta) {
                const masc = this._efectoMascota(cuenta);
                const regenBase = 2.4 * (zonaActual.regenMult || 1) + (masc.regenExtra || 0);
                j.hp = Math.min(j.maxHp, j.hp + regenBase * dt);
            }
        }

        // 2. Actualizar monstruos (5 comportamientos distintos)
        for (const m of this.monstruos.values()) {
            this._actualizarMonstruo(m, dt, ahoraMs);
        }

        // 3. Jefe gigante, Destello de Zona y Meta en Equipo
        this._actualizarJefe(dt, ahoraMs);
        this._actualizarDestello(ahoraMs);
        this._actualizarMetaEquipo(ahoraMs, todosPausados);

        // 4. Proyectiles enemigos
        for (let i = this.proyectiles.length - 1; i >= 0; i--) {
            const p = this.proyectiles[i];
            if (ahoraMs >= p.expiraMs) {
                this.proyectiles.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.x * p.x + p.y * p.y > MAPA_RADIO * MAPA_RADIO) {
                this.proyectiles.splice(i, 1);
                continue;
            }
            let impacto = false;
            for (const j of this.jugadores.values()) {
                if (j.muertoHasta > ahoraMs || this._estaProtegidoPausa(j, ahoraMs)) continue;
                if (distancia2(p.x, p.y, j.x, j.y) <= (JUGADOR_RADIO + 9) * (JUGADOR_RADIO + 9)) {
                    this._danarJugador(j, p.danio, ahoraMs);
                    impacto = true;
                    break;
                }
            }
            if (impacto) this.proyectiles.splice(i, 1);
        }

        // 5. Expiracion de cristales y repoblacion periodica
        if (ahoraMs - this.ultimoSpawnMs >= 1500 || ahoraMs < this.ultimoSpawnMs) {
            this.ultimoSpawnMs = ahoraMs;
            for (const [cid, c] of this.cristales.entries()) {
                if (c.expiraMs <= ahoraMs) this.cristales.delete(cid);
            }
            this._poblarEntorno(ahoraMs);
            this._podarMapasAuxiliares(ahoraMs);
        }
    }

    _agregarProyectil(proy) {
        if (this.proyectiles.length >= MAX_PROYECTILES) {
            this.proyectiles.shift();
        }
        this.proyectiles.push(proy);
    }

    _actualizarMonstruo(m, dt, ahoraMs) {
        const def = MONSTRUOS[m.tipo] || MONSTRUOS.brumita;

        // Espino ejecutando embestida
        if (m.embestidaHasta > 0) {
            if (ahoraMs < m.embestidaHasta) {
                const [nx, ny] = limitarAlMapa(
                    m.x + m.espDirX * def.velocidadEmbestida * dt,
                    m.y + m.espDirY * def.velocidadEmbestida * dt,
                    m.radio
                );
                m.x = nx;
                m.y = ny;
                for (const j of this.jugadores.values()) {
                    if (j.muertoHasta > ahoraMs || this._estaProtegidoPausa(j, ahoraMs)) continue;
                    if (distancia2(m.x, m.y, j.x, j.y) <= (m.radio + JUGADOR_RADIO) * (m.radio + JUGADOR_RADIO) && ahoraMs >= m.sigGolpeMs) {
                        m.sigGolpeMs = ahoraMs + 600;
                        this._danarJugador(j, Math.round(m.danio * 1.25), ahoraMs);
                    }
                }
                return;
            }
            m.embestidaHasta = 0;
        }

        // Espino o Centinela cargando ataque avisado
        if (m.cargandoHasta > 0) {
            if (ahoraMs < m.cargandoHasta) {
                return;
            }
            m.cargandoHasta = 0;
            if (def.embiste) {
                m.embestidaHasta = ahoraMs + def.embestidaMs;
                m.cdEspecialHasta = ahoraMs + def.cdEspecialMs;
                return;
            }
            if (def.golpeArea) {
                m.cdEspecialHasta = ahoraMs + def.cdEspecialMs;
                const r2 = def.radioGolpe * def.radioGolpe;
                for (const j of this.jugadores.values()) {
                    if (j.muertoHasta > ahoraMs || this._estaProtegidoPausa(j, ahoraMs)) continue;
                    if (distancia2(m.x, m.y, j.x, j.y) <= r2) {
                        this._danarJugador(j, def.danioGolpe, ahoraMs);
                    }
                }
                this._registrarEvento({
                    tipo: 'jn',
                    x: Math.round(m.x),
                    y: Math.round(m.y),
                    r: def.radioGolpe,
                });
                return;
            }
        }

        const blanco = this._jugadorMasCercano(m.x, m.y, m.rangoAgro, ahoraMs);
        if (!blanco) {
            // Patrulla suave
            if (ahoraMs >= m.sigPatrullaMs) {
                m.sigPatrullaMs = ahoraMs + 2200 + this.rng() * 2500;
                const a = this.rng() * Math.PI * 2;
                m.patX = Math.cos(a) * 0.45;
                m.patY = Math.sin(a) * 0.45;
            }
            const [nx, ny] = limitarAlMapa(
                m.x + m.patX * m.velocidad * dt,
                m.y + m.patY * m.velocidad * dt,
                m.radio
            );
            m.x = nx;
            m.y = ny;
            return;
        }

        const dx = blanco.x - m.x;
        const dy = blanco.y - m.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;

        // Prisma Travieso: huye del jugador evitando quedarse pegado al borde
        if (def.huye) {
            let hx = -ux;
            let hy = -uy;
            const distCentro = Math.hypot(m.x, m.y);
            if (distCentro > MAPA_RADIO - 180 && distCentro > 1) {
                hx += (-m.x / distCentro) * 0.9;
                hy += (-m.y / distCentro) * 0.9;
                const hm = Math.hypot(hx, hy) || 1;
                hx /= hm;
                hy /= hm;
            }
            const [nx, ny] = limitarAlMapa(m.x + hx * m.velocidad * dt, m.y + hy * m.velocidad * dt, m.radio);
            m.x = nx;
            m.y = ny;
            return;
        }

        // Espino: inicia telegrafo de embestida
        if (def.embiste && dist <= 230 && dist >= 70 && ahoraMs >= m.cdEspecialHasta) {
            m.cargandoHasta = ahoraMs + def.cargaMs;
            m.espDirX = ux;
            m.espDirY = uy;
            const [tx, ty] = limitarAlMapa(
                m.x + ux * def.velocidadEmbestida * (def.embestidaMs / 1000),
                m.y + uy * def.velocidadEmbestida * (def.embestidaMs / 1000),
                m.radio
            );
            this._registrarEvento({
                tipo: 'tl',
                x: Math.round(m.x),
                y: Math.round(m.y),
                tx: Math.round(tx),
                ty: Math.round(ty),
                w: 36,
                ms: def.cargaMs,
            });
            return;
        }

        // Centinela: inicia telegrafo de golpe en area
        if (def.golpeArea && dist <= 135 && ahoraMs >= m.cdEspecialHasta) {
            m.cargandoHasta = ahoraMs + def.avisoGolpeMs;
            this._registrarEvento({
                tipo: 't',
                x: Math.round(m.x),
                y: Math.round(m.y),
                r: def.radioGolpe,
                ms: def.avisoGolpeMs,
            });
            return;
        }

        // Vortice: mantiene distancia (se aleja si te acercas demasiado) y dispara
        if (def.dispara) {
            let dir = 0;
            if (dist > 195) dir = 1;
            else if (dist < 115) dir = -0.85;
            if (dir !== 0) {
                const [nx, ny] = limitarAlMapa(
                    m.x + ux * dir * m.velocidad * dt,
                    m.y + uy * dir * m.velocidad * dt,
                    m.radio
                );
                m.x = nx;
                m.y = ny;
            }
            if (ahoraMs >= m.sigDisparoMs && dist <= m.rangoAgro) {
                m.sigDisparoMs = ahoraMs + m.cadenciaDisparoMs;
                this._agregarProyectil({
                    id: this.sigIdProyectil++,
                    x: m.x,
                    y: m.y,
                    vx: ux * 195,
                    vy: uy * 195,
                    danio: m.danio,
                    expiraMs: ahoraMs + 2200,
                    dorado: false,
                });
            }
        } else {
            // Brumita (serpentea) o avance directo
            let mvX = ux;
            let mvY = uy;
            if (def.serpentea && dist > 55) {
                const osc = Math.sin(ahoraMs * 0.0045 + m.id) * 0.42;
                mvX = ux - uy * osc;
                mvY = uy + ux * osc;
                const mag = Math.hypot(mvX, mvY) || 1;
                mvX /= mag;
                mvY /= mag;
            }
            const [nx, ny] = limitarAlMapa(
                m.x + mvX * m.velocidad * dt,
                m.y + mvY * m.velocidad * dt,
                m.radio
            );
            m.x = nx;
            m.y = ny;
        }

        // Dano por contacto
        if (m.danio > 0 && dist <= m.radio + JUGADOR_RADIO && ahoraMs >= m.sigGolpeMs) {
            m.sigGolpeMs = ahoraMs + 900;
            this._danarJugador(blanco, m.danio, ahoraMs);
        }
    }

    _actualizarJefe(dt, ahoraMs) {
        if (!this.jefe) {
            if (this.jugadores.size > 0) {
                const faltaMs = this.proximoJefeMs - ahoraMs;
                const avisoMs = (JEFE_CONFIG.avisoPrevioSeg || 10) * 1000;
                if (faltaMs > 0 && faltaMs <= avisoMs && !this.jefeAviso10sEnviado) {
                    this.jefeAviso10sEnviado = true;
                    const aviso = this.enVivo
                        ? '¡Coloso Dorado en 10s en la Plaza Central!'
                        : '¡Coloso Umbral en 10s en la Plaza Central!';
                    for (const j of this.jugadores.values()) {
                        this._avisar(j, aviso);
                    }
                }
                if (ahoraMs >= this.proximoJefeMs) {
                    this.generarJefe(ahoraMs);
                }
            }
            return;
        }

        const jefe = this.jefe;

        // Paso a Fase 2 al bajar del 50% de vida (suelta 2 Cristales Vitales para dar juego al equipo)
        if (jefe.fase === 1 && jefe.hp <= jefe.maxHp * 0.5) {
            jefe.fase = 2;
            const angBase = this.rng() * Math.PI * 2;
            for (let i = 0; i < 2; i++) {
                const a = angBase + i * Math.PI;
                const [vx, vy] = limitarAlMapa(jefe.x + Math.cos(a) * 155, jefe.y + Math.sin(a) * 155, 24);
                this._crearCristal(vx, vy, 3, ahoraMs);
            }
            const msg = jefe.dorado
                ? '¡Coloso Dorado en furia! Soltó Cristales Vitales'
                : '¡Coloso Umbral en furia! Soltó Cristales Vitales';
            for (const j of this.jugadores.values()) {
                this._avisar(j, msg);
            }
        }

        // Embestida activa del jefe
        if (jefe.embestidaHasta > 0) {
            if (ahoraMs < jefe.embestidaHasta) {
                const [nx, ny] = limitarAlMapa(
                    jefe.x + jefe.embDirX * JEFE_CONFIG.velocidadEmbestida * dt,
                    jefe.y + jefe.embDirY * JEFE_CONFIG.velocidadEmbestida * dt,
                    jefe.radio + 30
                );
                jefe.x = nx;
                jefe.y = ny;
                for (const j of this.jugadores.values()) {
                    if (j.muertoHasta > ahoraMs || this._estaProtegidoPausa(j, ahoraMs)) continue;
                    if (jefe.golpeadosEmbestida.has(j.id)) continue;
                    if (distancia2(jefe.x, jefe.y, j.x, j.y) <= (jefe.radio + JUGADOR_RADIO) * (jefe.radio + JUGADOR_RADIO)) {
                        jefe.golpeadosEmbestida.add(j.id);
                        this._danarJugador(j, JEFE_CONFIG.danioEmbestida, ahoraMs);
                    }
                }
                return;
            }
            jefe.embestidaHasta = 0;
            jefe.golpeadosEmbestida.clear();
            const ciclo = jefe.fase === 2 ? Math.round(JEFE_CONFIG.cicloAtaqueMs * 0.85) : JEFE_CONFIG.cicloAtaqueMs;
            jefe.sigOndaMs = ahoraMs + ciclo;
            return;
        }

        const blanco = this._jugadorMasCercano(jefe.x, jefe.y, 900, ahoraMs);
        if (blanco && jefe.avisoOndaHasta === 0) {
            const dx = blanco.x - jefe.x;
            const dy = blanco.y - jefe.y;
            const dist = Math.hypot(dx, dy) || 1;
            const vel = JEFE_CONFIG.velocidad * (jefe.dorado ? 1.08 : 1) * (jefe.fase === 2 ? 1.12 : 1);
            if (dist > jefe.radio + 24) {
                const [nx, ny] = limitarAlMapa(
                    jefe.x + (dx / dist) * vel * dt,
                    jefe.y + (dy / dist) * vel * dt,
                    jefe.radio + 40
                );
                jefe.x = nx;
                jefe.y = ny;
            }
            if (dist <= jefe.radio + JUGADOR_RADIO && ahoraMs >= jefe.sigGolpeMs) {
                jefe.sigGolpeMs = ahoraMs + 1000;
                this._danarJugador(blanco, JEFE_CONFIG.danioContacto, ahoraMs);
            }
        }

        // Ciclo de 3 ataques telegrafiados faciles de leer y esquivar con un dedo
        if (jefe.avisoOndaHasta === 0 && ahoraMs >= jefe.sigOndaMs) {
            const patron = jefe.indiceAtaque % 3;
            jefe.indiceAtaque++;

            if (patron === 0) {
                jefe.ataqueActual = 'onda';
                jefe.avisoOndaHasta = ahoraMs + JEFE_CONFIG.avisoOndaMs;
                jefe.ondaX = jefe.x;
                jefe.ondaY = jefe.y;
                const evT = {
                    tipo: 't',
                    x: Math.round(jefe.ondaX),
                    y: Math.round(jefe.ondaY),
                    r: JEFE_CONFIG.radioOnda,
                    ms: JEFE_CONFIG.avisoOndaMs,
                };
                if (jefe.dorado) evT.dorado = 1;
                this._registrarEvento(evT);
            } else if (patron === 1) {
                jefe.ataqueActual = 'meteoros';
                jefe.avisoOndaHasta = ahoraMs + JEFE_CONFIG.avisoMeteoroMs;
                const objetivos = [];
                for (const j of this.jugadores.values()) {
                    if (j.muertoHasta > ahoraMs || this._estaProtegidoPausa(j, ahoraMs)) continue;
                    if (distancia2(jefe.x, jefe.y, j.x, j.y) <= 680 * 680) {
                        objetivos.push([j.x, j.y]);
                    }
                    if (objetivos.length >= 3) break;
                }
                while (objetivos.length < 3) {
                    const a = this.rng() * Math.PI * 2;
                    const r = 110 + this.rng() * 190;
                    objetivos.push(limitarAlMapa(jefe.x + Math.cos(a) * r, jefe.y + Math.sin(a) * r, JEFE_CONFIG.radioMeteoro));
                }
                jefe.zonasMeteoro = objetivos;
                for (const [mx, my] of objetivos) {
                    const evM = {
                        tipo: 't',
                        x: Math.round(mx),
                        y: Math.round(my),
                        r: JEFE_CONFIG.radioMeteoro,
                        ms: JEFE_CONFIG.avisoMeteoroMs,
                    };
                    if (jefe.dorado) evM.dorado = 1;
                    this._registrarEvento(evM);
                }
            } else {
                jefe.ataqueActual = 'embestida';
                jefe.avisoOndaHasta = ahoraMs + JEFE_CONFIG.avisoEmbestidaMs;
                let ux = 1;
                let uy = 0;
                if (blanco) {
                    const dx = blanco.x - jefe.x;
                    const dy = blanco.y - jefe.y;
                    const d = Math.hypot(dx, dy) || 1;
                    ux = dx / d;
                    uy = dy / d;
                } else {
                    const a = this.rng() * Math.PI * 2;
                    ux = Math.cos(a);
                    uy = Math.sin(a);
                }
                jefe.embDirX = ux;
                jefe.embDirY = uy;
                const distEmb = JEFE_CONFIG.velocidadEmbestida * (JEFE_CONFIG.duracionEmbestidaMs / 1000);
                const [tx, ty] = limitarAlMapa(jefe.x + ux * distEmb, jefe.y + uy * distEmb, jefe.radio + 30);
                const evTl = {
                    tipo: 'tl',
                    x: Math.round(jefe.x),
                    y: Math.round(jefe.y),
                    tx: Math.round(tx),
                    ty: Math.round(ty),
                    w: JEFE_CONFIG.anchoEmbestida,
                    ms: JEFE_CONFIG.avisoEmbestidaMs,
                };
                if (jefe.dorado) evTl.dorado = 1;
                this._registrarEvento(evTl);
            }
        } else if (jefe.avisoOndaHasta > 0 && ahoraMs >= jefe.avisoOndaHasta) {
            jefe.avisoOndaHasta = 0;
            const ciclo = jefe.fase === 2 ? Math.round(JEFE_CONFIG.cicloAtaqueMs * 0.85) : JEFE_CONFIG.cicloAtaqueMs;

            if (jefe.ataqueActual === 'onda') {
                jefe.sigOndaMs = ahoraMs + ciclo;
                const r2 = JEFE_CONFIG.radioOnda * JEFE_CONFIG.radioOnda;
                for (const j of this.jugadores.values()) {
                    if (j.muertoHasta > ahoraMs || this._estaProtegidoPausa(j, ahoraMs)) continue;
                    if (distancia2(j.x, j.y, jefe.ondaX, jefe.ondaY) <= r2) {
                        this._danarJugador(j, JEFE_CONFIG.danioOnda, ahoraMs);
                    }
                }
                const totalOrbes = jefe.dorado || jefe.fase === 2 ? 10 : 8;
                const fase = this.rng() * Math.PI * 2;
                for (let i = 0; i < totalOrbes; i++) {
                    const a = fase + (i * Math.PI * 2) / totalOrbes;
                    this._agregarProyectil({
                        id: this.sigIdProyectil++,
                        x: jefe.x,
                        y: jefe.y,
                        vx: Math.cos(a) * 165,
                        vy: Math.sin(a) * 165,
                        danio: 16,
                        expiraMs: ahoraMs + 2800,
                        dorado: jefe.dorado,
                    });
                }
                const evJn = {
                    tipo: 'jn',
                    x: Math.round(jefe.ondaX),
                    y: Math.round(jefe.ondaY),
                    r: JEFE_CONFIG.radioOnda,
                };
                if (jefe.dorado) evJn.dorado = 1;
                this._registrarEvento(evJn);
            } else if (jefe.ataqueActual === 'meteoros') {
                jefe.sigOndaMs = ahoraMs + ciclo;
                const r2 = JEFE_CONFIG.radioMeteoro * JEFE_CONFIG.radioMeteoro;
                for (const [mx, my] of jefe.zonasMeteoro || []) {
                    for (const j of this.jugadores.values()) {
                        if (j.muertoHasta > ahoraMs || this._estaProtegidoPausa(j, ahoraMs)) continue;
                        if (distancia2(j.x, j.y, mx, my) <= r2) {
                            this._danarJugador(j, JEFE_CONFIG.danioMeteoro, ahoraMs);
                        }
                    }
                    const evJm = {
                        tipo: 'jn',
                        x: Math.round(mx),
                        y: Math.round(my),
                        r: JEFE_CONFIG.radioMeteoro,
                    };
                    if (jefe.dorado) evJm.dorado = 1;
                    this._registrarEvento(evJm);
                }
                jefe.zonasMeteoro = [];
            } else if (jefe.ataqueActual === 'embestida') {
                jefe.golpeadosEmbestida.clear();
                jefe.embestidaHasta = ahoraMs + JEFE_CONFIG.duracionEmbestidaMs;
            }
        }
    }

    generarJefe(ahoraMs = Date.now()) {
        let activos = 0;
        for (const j of this.jugadores.values()) {
            if (!j.pausado && !j.inactivo) activos++;
        }
        activos = Math.max(1, activos);
        const dorado = this.enVivo;
        const maxHp = Math.round((JEFE_CONFIG.hpBase + activos * JEFE_CONFIG.hpPorJugador) * (dorado ? 1.15 : 1));
        this.jefeAviso10sEnviado = false;
        this.destello = null;
        this.jefe = {
            id: this.sigIdMonstruo++,
            dorado,
            x: 0,
            y: 0,
            hp: maxHp,
            maxHp,
            radio: JEFE_CONFIG.radio,
            fase: 1,
            indiceAtaque: 0,
            ataqueActual: null,
            sigGolpeMs: ahoraMs + 1000,
            sigOndaMs: ahoraMs + 2800,
            avisoOndaHasta: 0,
            ondaX: 0,
            ondaY: 0,
            zonasMeteoro: [],
            embDirX: 1,
            embDirY: 0,
            embestidaHasta: 0,
            golpeadosEmbestida: new Set(),
            danioPorJugador: new Map(),
            golpesPorJugador: new Map(),
            ipPorJugador: new Map(),
        };
        const texto = dorado
            ? '¡Coloso Dorado en el centro! Derrótenlo por la Corona'
            : '¡Coloso Umbral en el centro!';
        for (const j of this.jugadores.values()) {
            this._avisar(j, texto);
        }
        return this.jefe;
    }

    /** Mini-evento cooperativo entre jefes que ilumina una zona exterior con gemas doradas y Prisma. */
    generarDestello(ahoraMs = Date.now(), zonaForzadaId = null) {
        let zona = null;
        if (zonaForzadaId) {
            zona = ZONAS_EXTERIORES.find((z) => z.id === zonaForzadaId) || null;
        }
        if (!zona) {
            const candidatas = ZONAS_EXTERIORES.filter((z) => z.id !== this.ultimaZonaDestello);
            const lista = candidatas.length ? candidatas : ZONAS_EXTERIORES;
            zona = lista[Math.floor(this.rng() * lista.length) % lista.length];
        }
        this.ultimaZonaDestello = zona.id;
        const [x, y] = zona.centro;

        this.destello = {
            zona,
            x,
            y,
            expiraMs: ahoraMs + DESTELLO_DURACION_MS,
            sigPulsoMs: ahoraMs + DESTELLO_PULSO_MS,
            participantes: new Set(),
            dentroUnicos: 0,
        };

        this._soltarPulsoDestello(this.destello, ahoraMs, 3);

        // Asegura un Prisma Travieso cerca del Destello para caza divertida
        const evento = this.eventoSemanalActual(ahoraMs);
        const maxPrismas = (evento.maxPrismas || 2) + 1;
        let prismasActivos = 0;
        for (const m of this.monstruos.values()) {
            if (m.tipo === 'prisma') prismasActivos++;
        }
        if (prismasActivos < maxPrismas && this.monstruos.size < MAX_MONSTRUOS_MUNDO) {
            const ang = this.rng() * Math.PI * 2;
            const [px, py] = limitarAlMapa(x + Math.cos(ang) * 95, y + Math.sin(ang) * 95, 24);
            this._crearMonstruo('prisma', px, py, ahoraMs);
        }

        const texto = `¡Destello en ${zona.nombre}! Ve por gemas doradas y Prisma`;
        for (const j of this.jugadores.values()) {
            this._avisar(j, texto);
        }
        return this.destello;
    }

    _soltarPulsoDestello(destello, ahoraMs, cantidad) {
        for (let i = 0; i < cantidad; i++) {
            const a = this.rng() * Math.PI * 2;
            const r = 42 + this.rng() * 96;
            const [cx, cy] = limitarAlMapa(destello.x + Math.cos(a) * r, destello.y + Math.sin(a) * r, 24);
            const tipo = i === 0 ? 2 : 1;
            this._crearCristal(cx, cy, tipo, ahoraMs);
        }
        this._registrarEvento({
            tipo: 'dz',
            x: Math.round(destello.x),
            y: Math.round(destello.y),
            r: DESTELLO_RADIO,
            z: destello.zona.idx,
        });
    }

    _actualizarDestello(ahoraMs) {
        if (this.jefe) {
            if (this.destello) this.destello = null;
            return;
        }
        if (!this.destello) {
            if (this.jugadores.size > 0 && ahoraMs >= this.proximoDestelloMs && (this.proximoJefeMs - ahoraMs) > 25000) {
                this.generarDestello(ahoraMs);
            }
            return;
        }

        const d = this.destello;
        const r2 = DESTELLO_RADIO * DESTELLO_RADIO;
        const ipsAhora = new Set();
        let unicosAhora = 0;
        for (const j of this.jugadores.values()) {
            if (j.muertoHasta > ahoraMs || j.pausado || j.inactivo) continue;
            if (distancia2(j.x, j.y, d.x, d.y) <= r2) {
                if (registrarIpUnica(ipsAhora, j.ipClave)) unicosAhora++;
                if (!d.participantes.has(j.id)) {
                    d.participantes.add(j.id);
                    const cuenta = this.almacen.obtenerPorId(j.id);
                    if (cuenta) {
                        cuenta.stats.destellos = (cuenta.stats.destellos || 0) + 1;
                        const ganado = this._otorgarRecompensa(cuenta, j, DESTELLO_LLEGADA_XP, DESTELLO_LLEGADA_CHISPAS, ahoraMs, { esJuego: false });
                        this._progresoDiario(cuenta, j, 'destellos', 1, ahoraMs);
                        this._registrarEvento({
                            tipo: 'dzin',
                            x: Math.round(j.x),
                            y: Math.round(j.y - 24),
                            pid: j.id,
                            xp: ganado.xp,
                            ch: ganado.chispas,
                        });
                        this._revisarLogros(cuenta, j, ahoraMs);
                        j.perfilSucio = true;
                        j.perfilUrgente = true;
                        this.almacen.marcarSucio();
                    }
                }
            }
        }
        d.dentroUnicos = unicosAhora;

        if (ahoraMs >= d.expiraMs) {
            this.destello = null;
            this.proximoDestelloMs = ahoraMs + DESTELLO_INTERVALO_MS;
            return;
        }

        if (ahoraMs >= d.sigPulsoMs) {
            d.sigPulsoMs = ahoraMs + DESTELLO_PULSO_MS;
            const dentro = [];
            const ipsDentro = new Set();
            let distintosDentro = 0;
            for (const j of this.jugadores.values()) {
                if (j.muertoHasta > ahoraMs || j.pausado) continue;
                if (distancia2(j.x, j.y, d.x, d.y) <= r2) {
                    if (!j.inactivo) {
                        dentro.push(j);
                        if (registrarIpUnica(ipsDentro, j.ipClave)) distintosDentro++;
                    }
                    this._curarEntidad(j, 8);
                }
            }
            const esCoop = distintosDentro >= 2;
            this._soltarPulsoDestello(d, ahoraMs, esCoop ? 3 : 2);
            if (esCoop) {
                for (const j of dentro) {
                    const cuenta = this.almacen.obtenerPorId(j.id);
                    if (!cuenta) continue;
                    const g = this._otorgarRecompensa(cuenta, j, DESTELLO_COOP_XP, DESTELLO_COOP_CHISPAS, ahoraMs, { esJuego: true });
                    if (g.xp > 0 || g.chispas > 0) {
                        this._registrarEvento({
                            tipo: 'dzcoop',
                            x: Math.round(j.x),
                            y: Math.round(j.y - 28),
                            pid: j.id,
                            xp: g.xp,
                            ch: g.chispas,
                        });
                    }
                }
                this._avanzarMetaEquipo('cooperar', 1, dentro, ahoraMs);
            }
        }
    }

    _contarActivosUnicos(ahoraMs) {
        const ips = new Set();
        let unicos = 0;
        for (const j of this.jugadores.values()) {
            if (j.pausado || j.inactivo || j.muertoHasta > ahoraMs) continue;
            if (registrarIpUnica(ips, j.ipClave)) unicos++;
        }
        return unicos;
    }

    _contarContribuyentesMeta(metaObj, exigirMinimo = false) {
        if (!metaObj || !metaObj.aportes || metaObj.aportes.size === 0) return 0;
        const minAp = exigirMinimo ? metaObj.def.minAporte : 1;
        const ips = new Set();
        let unicos = 0;
        for (const [pid, info] of metaObj.aportes.entries()) {
            if (!info || info.n < minAp) continue;
            const jPart = this.jugadores.get(pid);
            if (exigirMinimo && (!jPart || jPart.inactivo)) continue;
            if (registrarIpUnica(ips, (jPart && jPart.ipClave) || info.ipClave)) unicos++;
        }
        return unicos;
    }

    generarMetaEquipo(ahoraMs = Date.now(), idForzado = null) {
        const activosUnicos = this._contarActivosUnicos(ahoraMs);
        let def = null;
        if (idForzado) {
            def = METAS_EQUIPO.find((m) => m.id === idForzado) || null;
        }
        if (!def) {
            const elegibles = METAS_EQUIPO.filter((m) => (!m.soloConEquipo || activosUnicos >= 2) && m.id !== this.ultimaMetaId);
            const lista = elegibles.length ? elegibles : METAS_EQUIPO.filter((m) => !m.soloConEquipo);
            def = lista[Math.floor(this.rng() * lista.length) % lista.length];
        }
        this.ultimaMetaId = def.id;
        const meta = Math.min(def.max, def.base + Math.max(1, activosUnicos) * def.porJugador);
        this.metaEquipo = {
            def,
            actual: 0,
            meta,
            iniciadaMs: ahoraMs,
            expiraMs: ahoraMs + META_EQUIPO_DURACION_MS,
            sinEquipoDesdeMs: 0,
            aportes: new Map(),
        };
        const aviso = `Meta en equipo: ${def.titulo} (0/${meta})`;
        for (const j of this.jugadores.values()) {
            this._avisar(j, aviso);
        }
        return this.metaEquipo;
    }

    _actualizarMetaEquipo(ahoraMs, todosPausados = false) {
        if (!this.metaEquipo) {
            if (this.jugadores.size > 0 && ahoraMs >= this.proximaMetaMs) {
                if (this._contarActivosUnicos(ahoraMs) >= 1) {
                    this.generarMetaEquipo(ahoraMs);
                }
            }
            return;
        }
        const m = this.metaEquipo;
        if (m.def.soloConEquipo && !todosPausados) {
            if (this._contarActivosUnicos(ahoraMs) < 2) {
                if (m.sinEquipoDesdeMs === 0) m.sinEquipoDesdeMs = ahoraMs;
                else if (ahoraMs - m.sinEquipoDesdeMs >= 15000) {
                    this.metaEquipo = null;
                    this.proximaMetaMs = ahoraMs + 6000;
                    return;
                }
            } else {
                m.sinEquipoDesdeMs = 0;
            }
        }
        if (ahoraMs >= m.expiraMs) {
            this.metaEquipo = null;
            this.proximaMetaMs = ahoraMs + 8000;
        }
    }

    _avanzarMetaEquipo(tipo, cantidad, contribuyentes, ahoraMs) {
        const m = this.metaEquipo;
        if (!m || m.def.id !== tipo || cantidad <= 0) return;
        const validos = [];
        for (const ent of contribuyentes || []) {
            if (ent && !ent.pausado && !ent.inactivo && ent.muertoHasta <= ahoraMs) {
                validos.push(ent);
            }
        }
        if (validos.length === 0) return;

        m.actual = Math.min(m.meta, m.actual + cantidad);
        for (const ent of validos) {
            const prev = m.aportes.get(ent.id);
            m.aportes.set(ent.id, { n: (prev ? prev.n : 0) + cantidad, ipClave: ent.ipClave || null });
        }
        if (m.actual < m.meta) return;

        const contribuyentesUnicos = this._contarContribuyentesMeta(m, true);
        const multEq = contribuyentesUnicos >= 4 ? 1.50 : contribuyentesUnicos === 3 ? 1.40 : contribuyentesUnicos === 2 ? 1.25 : 1;
        const xpBase = Math.round(META_EQUIPO_XP * multEq);
        const chBase = Math.round(META_EQUIPO_CHISPAS * multEq);
        const sufEq = contribuyentesUnicos >= 2 ? ` en equipo (×${contribuyentesUnicos})` : '';

        this.metaEquipo = null;
        this.proximaMetaMs = ahoraMs + META_EQUIPO_PAUSA_MS;

        for (const [pid, info] of m.aportes.entries()) {
            if (!info || info.n < m.def.minAporte) continue;
            const jPart = this.jugadores.get(pid);
            const cPart = this.almacen.obtenerPorId(pid);
            if (!jPart || !cPart || jPart.inactivo) continue;
            if (!enfriamientoListo(jPart.ultimoPremioMetaMs, META_EQUIPO_COOLDOWN_PREMIO_MS, ahoraMs)) {
                continue;
            }
            jPart.ultimoPremioMetaMs = ahoraMs;
            const ganado = this._otorgarRecompensa(cPart, jPart, xpBase, chBase, ahoraMs, { esJuego: false });
            cPart.stats.metasEquipo = (cPart.stats.metasEquipo || 0) + 1;
            if (jPart.muertoHasta <= ahoraMs) {
                this._curarEntidad(jPart, META_EQUIPO_CURA);
            }
            this._avisar(jPart, `¡Meta cumplida${sufEq}: ${m.def.titulo}! +${ganado.xp} XP · +${ganado.chispas} ✨`);
            const evMw = {
                tipo: 'mwin',
                x: Math.round(jPart.x),
                y: Math.round(jPart.y),
                pid: jPart.id,
                id: m.def.idx,
                xp: ganado.xp,
                ch: ganado.chispas,
            };
            if (contribuyentesUnicos >= 2) evMw.eq = contribuyentesUnicos;
            this._registrarEvento(evMw);
            jPart.perfilUrgente = true;
            this._revisarLogros(cPart, jPart, ahoraMs);
        }
    }

    obtenerResumenSala(miCuentaId, ahoraMs = Date.now()) {
        const yo = this.jugadores.get(miCuentaId);
        const rEq2 = RADIO_BONO_EQUIPO * RADIO_BONO_EQUIPO;
        const lista = [];
        for (const j of this.jugadores.values()) {
            const c = this.almacen.obtenerPorId(j.id);
            if (!c) continue;
            const esYo = j.id === miCuentaId;
            const d2 = yo ? distancia2(yo.x, yo.y, j.x, j.y) : 0;
            const descansando = Boolean(j.pausado || j.inactivo);
            lista.push({
                id: j.id,
                apodo: c.apodo,
                nivel: c.nivel,
                color: c.equipado.color,
                zonaIdx: j.zonaIdx || 0,
                estilo: c.estilo || null,
                cerca: !esYo && Boolean(yo) && !descansando && j.muertoHasta <= ahoraMs && d2 <= rEq2,
                pausado: descansando,
                _esYo: esYo ? 1 : 0,
                _d2: d2,
            });
        }
        lista.sort((a, b) => (b._esYo - a._esYo) || (a.pausado - b.pausado) || (a._d2 - b._d2) || (b.nivel - a.nivel));
        const jugadores = lista.slice(0, 16).map(({ _esYo, _d2, ...pub }) => pub);
        return {
            total: this.jugadores.size,
            jugadores,
        };
    }

    _aplicarMultiplicadorConResto(j, campoResto, base, mult) {
        if (base <= 0) return 0;
        if (!Number.isFinite(mult) || mult <= 1.0001) {
            return Math.round(base * (mult || 1));
        }
        const exacto = base * mult;
        let entero = Math.floor(exacto);
        const resto = exacto - entero;
        if (j && resto > 0) {
            j[campoResto] = (j[campoResto] || 0) + resto;
            if (j[campoResto] >= 0.9999) {
                const extra = Math.floor(j[campoResto] + 0.0001);
                entero += extra;
                j[campoResto] -= extra;
            }
        }
        return entero;
    }

    _notificarCambioDia(cuenta, j, cambio, ahoraMs) {
        if (!cambio || !cambio.rachaSubio) return;
        if (j) {
            this._avisar(j, formatearAvisoRacha(cuenta, cambio));
            const evRc = {
                tipo: 'rc',
                x: Math.round(j.x),
                y: Math.round(j.y),
                pid: j.id,
                d: cuenta.racha.actual,
                ch: cambio.bonoRacha,
            };
            if (cambio.bonoRachaXp) evRc.xp = cambio.bonoRachaXp;
            if (cambio.aspectoRacha) evRc.asp = cambio.aspectoRacha;
            this._registrarEvento(evRc);
            j.versionMeta++;
            j.perfilSucio = true;
            j.perfilUrgente = true;
        }
        this._revisarLogros(cuenta, j, ahoraMs);
    }

    _sincronizarDia(cuenta, j, ahoraMs, siempre = false) {
        if (siempre || cuenta.diario.dia !== claveDiaBolivia(ahoraMs)) {
            const cambio = this.almacen.actualizarDiaYSemana(cuenta, ahoraMs);
            this._notificarCambioDia(cuenta, j, cambio, ahoraMs);
        }
    }

    _sumarXpSemanal(cuenta, xp, ahoraMs) {
        const semana = claveSemanaBolivia(ahoraMs);
        if (cuenta.semanal.semana !== semana) {
            cuenta.semanal = { semana, xp: 0 };
        }
        cuenta.semanal.xp += xp;
    }

    _registrarZonaVisitada(cuenta, j, zona, ahoraMs) {
        if (!cuenta || !zona) return;
        this._sincronizarDia(cuenta, j, ahoraMs);
        if (!Array.isArray(cuenta.stats.zonasVistas)) {
            cuenta.stats.zonasVistas = [];
        }
        let nuevaGlobal = false;
        if (!cuenta.stats.zonasVistas.includes(zona.id)) {
            cuenta.stats.zonasVistas.push(zona.id);
            nuevaGlobal = true;
            this.almacen.marcarSucio();
        }
        if (!Array.isArray(cuenta.diario.zonasHoy)) {
            cuenta.diario.zonasHoy = [];
        }
        if (!cuenta.diario.zonasHoy.includes(zona.id)) {
            cuenta.diario.zonasHoy.push(zona.id);
            this._progresoDiario(cuenta, j, 'zonas', 1, ahoraMs);
        }
        if (nuevaGlobal) {
            this._revisarLogros(cuenta, j, ahoraMs);
            if (j) {
                j.perfilSucio = true;
                j.perfilUrgente = true;
            }
        }
    }

    _danarJugador(j, danio, ahoraMs) {
        if (j.muertoHasta > ahoraMs || this._estaProtegidoPausa(j, ahoraMs)) return;
        const cuenta = this.almacen.obtenerPorId(j.id);
        if (ahoraMs < j.inmuneHasta) {
            // Esquive perfecto: atravesar un ataque enemigo durante la inmunidad del Impulso reduce su recarga y premia
            if (cuenta && danio > 0 && !j.inactivo && !j.esquiveEnImpulso && ahoraMs < j.impulsoInmuneHasta) {
                j.esquiveEnImpulso = true;
                j.cdImpulsoHasta = Math.max(ahoraMs + 800, j.cdImpulsoHasta - ESQUIVE_REDUCCION_CD_MS);
                const ganado = this._otorgarRecompensa(cuenta, j, ESQUIVE_XP, ESQUIVE_CHISPAS, ahoraMs, { esJuego: true });
                cuenta.stats.esquives = (cuenta.stats.esquives || 0) + 1;
                this._progresoDiario(cuenta, j, 'esquives', 1, ahoraMs);
                this._revisarLogros(cuenta, j, ahoraMs);
                this._registrarEvento({
                    tipo: 'esq',
                    x: Math.round(j.x),
                    y: Math.round(j.y - 26),
                    pid: j.id,
                    xp: ganado.xp,
                    ch: ganado.chispas,
                });
            }
            return;
        }
        const estilo = this._estiloCuenta(cuenta);
        const reduccion = estilo && estilo.reduccionDanio ? estilo.reduccionDanio : 0;
        const danioFinal = Math.max(1, Math.round(danio * (1 - reduccion)));

        j.hp -= danioFinal;
        j.inmuneHasta = ahoraMs + 380;
        this._registrarEvento({ tipo: 'hd', x: Math.round(j.x), y: Math.round(j.y - 20), d: danioFinal, pid: j.id });
        if (j.hp <= 0) {
            j.hp = 0;
            j.combo = 0;
            j.muertoHasta = ahoraMs + RESPAWN_MS;
            j.inputX = 0;
            j.inputY = 0;
            this._registrarEvento({ tipo: 'ko', x: Math.round(j.x), y: Math.round(j.y), pid: j.id });
        }
    }

    _recompensarEliminacionMonstruo(m, cuentaP, jP, esAsistencia, ahoraMs) {
        const permitidoKill = this._consumirTopeJuego(jP, 'killsMinuto', 1, MAX_KILLS_POR_MINUTO, ahoraMs) > 0;
        const zona = this._zonaJugador(jP);
        const masc = this._efectoMascota(cuentaP);
        const equipo = this._bonoEquipoJugador(jP);
        const evento = this.eventoSemanalActual(ahoraMs);

        const multPrisma = (m.tipo === 'prisma' && evento.prismaMult) ? evento.prismaMult : 1;
        const xpMons = this._aplicarMultiplicadorConResto(jP, 'fracXp', m.xp, (zona.xpMonstruoMult || 1) * (masc.xpMult || 1) * equipo.xpMult * multPrisma);
        const chMons = Math.round(m.chispas * multPrisma);
        let ganadoKill = { xp: 0, chispas: 0 };

        if (permitidoKill) {
            ganadoKill = this._otorgarRecompensa(cuentaP, jP, xpMons, chMons, ahoraMs, { esJuego: true });
        }
        cuentaP.stats.monstruos += 1;
        if (jP.aliadosCerca > 0) {
            cuentaP.stats.killsEquipo = (cuentaP.stats.killsEquipo || 0) + 1;
        }
        if (m.tipo === 'prisma') {
            cuentaP.stats.prismas = (cuentaP.stats.prismas || 0) + 1;
            this._avisar(jP, ganadoKill.chispas > 0 ? `¡Prisma Travieso atrapado! +${ganadoKill.chispas} ✨` : '¡Prisma Travieso atrapado!');
        }
        this._progresoDiario(cuentaP, jP, 'monstruos', 1, ahoraMs);

        // Racha de eliminaciones (combo)
        if (ahoraMs - jP.ultimoKillMs <= COMBO_VENTANA_MS) {
            jP.combo += 1;
        } else {
            jP.combo = 1;
        }
        jP.ultimoKillMs = ahoraMs;
        if (jP.combo > (cuentaP.stats.mejorCombo || 0)) {
            cuentaP.stats.mejorCombo = jP.combo;
        }
        if (jP.combo >= 3 && jP.combo % 3 === 0) {
            this._progresoDiario(cuentaP, jP, 'combo3', 1, ahoraMs);
        }
        if (jP.combo >= 2) {
            this._registrarEvento({ tipo: 'cb', x: Math.round(m.x), y: Math.round(m.y - 24), pid: jP.id, n: jP.combo });
        }
        if (permitidoKill && jP.combo >= 5 && jP.combo % 5 === 0) {
            const bonoCh = Math.min(20, 4 + Math.floor(jP.combo / 5) * 2);
            const bonoXp = Math.min(40, 10 + Math.floor(jP.combo / 5) * 5);
            this._otorgarRecompensa(cuentaP, jP, bonoXp, bonoCh, ahoraMs, { esJuego: true });
            this._avisar(jP, `¡Combo ×${jP.combo}! +${bonoCh} ✨`);
        }

        this._revisarLogros(cuentaP, jP, ahoraMs);
        const evMk = {
            tipo: 'mk',
            x: Math.round(m.x),
            y: Math.round(m.y),
            pid: jP.id,
        };
        const tm = MONSTRUO_TIPO_IDX[m.tipo] || 0;
        if (tm) evMk.tm = tm;
        if (ganadoKill.xp) evMk.xp = ganadoKill.xp;
        if (ganadoKill.chispas) evMk.ch = ganadoKill.chispas;
        if (esAsistencia) evMk.as = 1;
        this._registrarEvento(evMk);
    }

    _danarMonstruo(m, danio, cuenta, j, ahoraMs, esHabilidad) {
        if (!m || m.hp <= 0 || !this.monstruos.has(m.id)) return;
        m.hp -= danio;
        if (!m.danioPorJugador) m.danioPorJugador = new Map();
        m.danioPorJugador.set(cuenta.id, (m.danioPorJugador.get(cuenta.id) || 0) + Math.max(0, danio));
        const evH = { tipo: 'h', x: Math.round(m.x), y: Math.round(m.y - m.radio), d: danio, pid: j.id };
        if (esHabilidad) evH.crit = 1;
        this._registrarEvento(evH);
        this._revisarDesbloqueoDirecto(cuenta, j);
        if (m.hp <= 0) {
            this.monstruos.delete(m.id);
            this._recompensarEliminacionMonstruo(m, cuenta, j, false, ahoraMs);

            // Credito cooperativo: aliados activos que aportaron >=20% de dano tambien cobran el monstruo/Prisma
            const contribMons = [j];
            const umbralAsist = Math.max(15, Math.round(m.maxHp * 0.2));
            const aoi2 = AOI_RADIO * AOI_RADIO;
            for (const [pid, dmg] of m.danioPorJugador.entries()) {
                if (pid === cuenta.id || dmg < umbralAsist) continue;
                const jOtro = this.jugadores.get(pid);
                const cOtro = this.almacen.obtenerPorId(pid);
                if (!jOtro || !cOtro || jOtro.pausado || jOtro.inactivo || jOtro.muertoHasta > ahoraMs) continue;
                if (distancia2(jOtro.x, jOtro.y, m.x, m.y) > aoi2) continue;
                this._recompensarEliminacionMonstruo(m, cOtro, jOtro, true, ahoraMs);
                contribMons.push(jOtro);
            }
            this._avanzarMetaEquipo('monstruos', 1, contribMons, ahoraMs);
            if (j.aliadosCerca > 0 || contribMons.some((e) => e.aliadosCerca > 0)) {
                this._avanzarMetaEquipo('cooperar', 1, contribMons, ahoraMs);
            }

            for (let i = 0; i < m.cristalesDrop; i++) {
                const a = this.rng() * Math.PI * 2;
                const r = 16 + this.rng() * 34;
                const [cx, cy] = limitarAlMapa(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 16);
                const tipoCristal = m.tipo === 'prisma'
                    ? (i < 2 ? 2 : 1)
                    : (m.tipo === 'centinela' && i === 0 ? 3 : 1);
                this._crearCristal(cx, cy, tipoCristal, ahoraMs);
            }
        }
    }

    _danarJefe(danio, cuenta, j, ahoraMs, esHabilidad) {
        const jefe = this.jefe;
        if (!jefe || jefe.hp <= 0) return;
        jefe.hp -= danio;
        jefe.danioPorJugador.set(cuenta.id, (jefe.danioPorJugador.get(cuenta.id) || 0) + danio);
        jefe.golpesPorJugador.set(cuenta.id, (jefe.golpesPorJugador.get(cuenta.id) || 0) + 1);
        if (j && j.ipClave) jefe.ipPorJugador.set(cuenta.id, j.ipClave);
        if (j.combo > 0) j.ultimoKillMs = ahoraMs;
        this._progresoDiario(cuenta, j, 'jefeGolpes', 1, ahoraMs);
        this._revisarDesbloqueoDirecto(cuenta, j);
        const evHj = { tipo: 'h', x: Math.round(jefe.x), y: Math.round(jefe.y - jefe.radio), d: danio, pid: j.id };
        if (esHabilidad) evHj.crit = 1;
        this._registrarEvento(evHj);

        if (jefe.hp <= 0) {
            const bx = jefe.x;
            const by = jefe.y;
            const dorado = jefe.dorado;
            const maxHp = jefe.maxHp;
            const danioMap = jefe.danioPorJugador;
            const golpesMap = jefe.golpesPorJugador;
            const ipMap = jefe.ipPorJugador;
            const evento = this.eventoSemanalActual(ahoraMs);
            const multIntervalo = evento.jefeIntervaloMult || 1;
            const multRecomp = evento.jefeRecompensaMult || 1;

            this.jefe = null;
            this.jefeAviso10sEnviado = false;
            this.proximoJefeMs = ahoraMs + Math.round(JEFE_INTERVALO_MS * multIntervalo);
            this.proximoDestelloMs = ahoraMs + 32000;

            // Recoger participantes con aporte real y contar héroes únicos (anti-multiboxing por IP)
            const minimoDanio = Math.min(40, Math.max(25, Math.round(maxHp * 0.015)));
            const participantesValidos = [];
            const ipsContribuyentes = new Set();
            let contribuyentesUnicos = 0;
            for (const [pid, danioTotal] of danioMap.entries()) {
                const golpes = golpesMap.get(pid) || 0;
                if (danioTotal < minimoDanio && golpes < 2) continue;
                const cPart = this.almacen.obtenerPorId(pid);
                if (!cPart) continue;
                const jPart = this.jugadores.get(pid) || null;
                participantesValidos.push({ cPart, jPart });
                if (registrarIpUnica(ipsContribuyentes, (jPart && jPart.ipClave) || (ipMap ? ipMap.get(pid) : null))) {
                    contribuyentesUnicos++;
                }
            }

            // Lluvia de cristales alrededor del jefe (escala con el equipo para que jugar juntos siempre rinda más)
            const totalCristalesJefe = Math.min(30, JEFE_CONFIG.cristalesDrop + Math.max(0, Math.min(3, contribuyentesUnicos - 1)) * 4);
            for (let i = 0; i < totalCristalesJefe; i++) {
                const a = (i * Math.PI * 2) / totalCristalesJefe + this.rng() * 0.25;
                const r = 35 + this.rng() * 95;
                const [cx, cy] = limitarAlMapa(bx + Math.cos(a) * r, by + Math.sin(a) * r, 16);
                this._crearCristal(cx, cy, 2, ahoraMs);
            }

            const multEquipoJefe = contribuyentesUnicos >= 4 ? 1.35 : contribuyentesUnicos === 3 ? 1.25 : contribuyentesUnicos === 2 ? 1.15 : 1;
            const xpBase = Math.round((JEFE_CONFIG.xpRecompensa + (dorado ? JEFE_CONFIG.xpDoradoExtra : 0)) * multRecomp * multEquipoJefe);
            const chispasBase = Math.round((JEFE_CONFIG.chispasRecompensa + (dorado ? JEFE_CONFIG.chispasDoradoExtra : 0)) * multRecomp * multEquipoJefe);
            const sufijoEq = contribuyentesUnicos >= 2 ? ` en equipo (×${contribuyentesUnicos})` : '';

            for (const { cPart, jPart } of participantesValidos) {
                const ganado = this._otorgarRecompensa(cPart, jPart, xpBase, chispasBase, ahoraMs, { esJuego: false });
                cPart.stats.jefes += 1;
                let desbloqueoNuevo = false;
                if (dorado) {
                    cPart.stats.jefesDorados += 1;
                    if (!cPart.desbloqueados.sombrero.includes('corona_directo')) {
                        cPart.desbloqueados.sombrero.push('corona_directo');
                        desbloqueoNuevo = true;
                    }
                    if (!cPart.desbloqueados.aura.includes('halo_dorado')) {
                        cPart.desbloqueados.aura.push('halo_dorado');
                        desbloqueoNuevo = true;
                    }
                    if (desbloqueoNuevo && jPart) {
                        this._avisar(jPart, '¡Desbloqueaste Corona del Directo y Halo Dorado!');
                    }
                }
                if (jPart) {
                    this._avisar(
                        jPart,
                        dorado
                            ? `¡Coloso Dorado vencido${sufijoEq}! +${ganado.xp} XP · +${ganado.chispas} ✨`
                            : `¡Coloso Umbral derrotado${sufijoEq}! +${ganado.xp} XP · +${ganado.chispas} ✨`
                    );
                    const evJw = {
                        tipo: 'jwin',
                        x: Math.round(bx),
                        y: Math.round(by),
                        pid: jPart.id,
                        xp: ganado.xp,
                        ch: ganado.chispas,
                    };
                    if (dorado) evJw.dorado = 1;
                    if (desbloqueoNuevo) evJw.corona = 1;
                    if (contribuyentesUnicos >= 2) evJw.eq = contribuyentesUnicos;
                    this._registrarEvento(evJw);
                    jPart.perfilUrgente = true;
                }
                this._revisarLogros(cPart, jPart, ahoraMs);
            }
            const evJko = { tipo: 'jko', x: Math.round(bx), y: Math.round(by) };
            if (dorado) evJko.dorado = 1;
            this._registrarEvento(evJko);

            if (contribuyentesUnicos >= 2) {
                const activosJefe = participantesValidos.map((p) => p.jPart).filter(Boolean);
                this._avanzarMetaEquipo('cooperar', 2, activosJefe, ahoraMs);
                this._avanzarMetaEquipo('monstruos', 2, activosJefe, ahoraMs);
            }
        }
    }

    _contarHeroesJefe(ahoraMs) {
        if (!this.jefe) return 0;
        const ips = new Set();
        let total = 0;
        const r2 = 360 * 360;
        for (const j of this.jugadores.values()) {
            if (j.pausado || j.inactivo || j.muertoHasta > ahoraMs) continue;
            const aporto = (this.jefe.danioPorJugador.get(j.id) || 0) > 0;
            if (!aporto && distancia2(j.x, j.y, this.jefe.x, this.jefe.y) > r2) continue;
            if (registrarIpUnica(ips, j.ipClave)) total++;
        }
        return total;
    }

    _otorgarRecompensa(cuenta, j, xpBase, chispasBase, ahoraMs, opciones = {}) {
        const mult = this.enVivo ? 2 : 1;
        let xpGanado = Math.max(0, Math.round(xpBase * mult));
        let chispasGanadas = Math.max(0, Math.round(chispasBase));

        if (opciones.esJuego && j && xpGanado > 0) {
            const limiteXp = MAX_XP_JUEGO_POR_MINUTO * mult;
            xpGanado = this._consumirTopeJuego(j, 'xpMinuto', xpGanado, limiteXp, ahoraMs);
            if (xpGanado === 0) chispasGanadas = 0;
        }

        this._sincronizarDia(cuenta, j, ahoraMs, true);
        cuenta.xp += xpGanado;
        cuenta.xpTotal += xpGanado;
        cuenta.chispas += chispasGanadas;
        this._sumarXpSemanal(cuenta, xpGanado, ahoraMs);

        this._aplicarSubidasDeNivel(cuenta, j, ahoraMs);

        if (xpGanado > 0) {
            this._progresoDiario(cuenta, j, 'xp', xpGanado, ahoraMs, true);
        }
        if (j) j.perfilSucio = true;
        this.almacen.marcarSucio();
        return { xp: xpGanado, chispas: chispasGanadas };
    }

    _aplicarSubidasDeNivel(cuenta, j, ahoraMs = this.ultimoAhoraMs) {
        let subidas = 0;
        while (cuenta.nivel < MAX_NIVEL && subidas < 100) {
            const req = xpParaSiguienteNivel(cuenta.nivel);
            if (!Number.isFinite(cuenta.xp) || cuenta.xp < req) break;
            cuenta.xp -= req;
            cuenta.nivel += 1;
            subidas += 1;
            const bono = recompensaNivelChispas(cuenta.nivel);
            cuenta.chispas += bono;

            const nuevosAspectos = sincronizarDesbloqueosProgreso(cuenta, false);
            const nombresNuevos = nuevosAspectos.map((a) => a.nombre);

            if (j) {
                if (j.muertoHasta <= ahoraMs) {
                    j.hp = j.maxHp;
                }
                j.versionMeta++;
                j.perfilUrgente = true;
                if (cuenta.nivel === NIVEL_ESTILO && !cuenta.estilo) {
                    this._avisar(j, `¡Nivel ${NIVEL_ESTILO}! Elige tu estilo de juego en Mejoras`);
                } else {
                    const sufijo = nombresNuevos.length ? ` · Nuevo: ${nombresNuevos.join(', ')}` : '';
                    this._avisar(j, `¡Nivel ${cuenta.nivel}! +${bono} ✨${sufijo}`);
                }
                const evLv = { tipo: 'lv', x: Math.round(j.x), y: Math.round(j.y), pid: j.id, lv: cuenta.nivel, bono };
                if (nombresNuevos.length) evLv.nuevos = nombresNuevos;
                this._registrarEvento(evLv);
            }
        }
    }

    _progresoDiario(cuenta, j, campo, cantidad, ahoraMs, evitarBucleXp = false) {
        const hoy = claveDiaBolivia(ahoraMs);
        this._sincronizarDia(cuenta, j, ahoraMs);
        cuenta.diario.progreso[campo] = (cuenta.diario.progreso[campo] || 0) + cantidad;

        const misiones = misionesDelDia(hoy);
        let huboMision = false;
        for (const m of misiones) {
            if (m.campo !== campo) continue;
            if (cuenta.diario.reclamadas.includes(m.id)) continue;
            if ((cuenta.diario.progreso[campo] || 0) >= m.meta) {
                cuenta.diario.reclamadas.push(m.id);
                huboMision = true;
                if (j) {
                    this._avisar(j, `¡Misión: ${m.titulo}! +${m.chispas} ✨`);
                    this._registrarEvento({ tipo: 'ms', x: Math.round(j.x), y: Math.round(j.y), pid: j.id });
                }
                this._sumarBonoInterno(cuenta, j, m.xp, m.chispas, ahoraMs, evitarBucleXp);
            }
        }
        if (huboMision) {
            if (j) j.perfilUrgente = true;
            this._revisarLogros(cuenta, j, ahoraMs);
        }

        // Cofre Diario: premio grande al completar las 3 misiones del dia
        if (!cuenta.diario.cofreReclamado && misiones.every((m) => cuenta.diario.reclamadas.includes(m.id))) {
            cuenta.diario.cofreReclamado = true;
            cuenta.stats.cofresDiarios = (cuenta.stats.cofresDiarios || 0) + 1;
            if (j) {
                j.perfilUrgente = true;
                this._avisar(j, `¡Cofre Diario! +${COFRE_DIARIO.chispas} ✨ y +${COFRE_DIARIO.xp} XP`);
                this._registrarEvento({ tipo: 'cf', x: Math.round(j.x), y: Math.round(j.y), pid: j.id });
            }
            this._sumarBonoInterno(cuenta, j, COFRE_DIARIO.xp, COFRE_DIARIO.chispas, ahoraMs, true);
            this._revisarLogros(cuenta, j, ahoraMs);
        }

        if (j) j.perfilSucio = true;
        this.almacen.marcarSucio();
    }

    _sumarBonoInterno(cuenta, j, xp, chispas, ahoraMs, evitarBucleXp) {
        if (!evitarBucleXp) {
            this._otorgarRecompensa(cuenta, j, xp, chispas, ahoraMs, { esJuego: false });
            return;
        }
        cuenta.chispas += chispas;
        cuenta.xp += xp;
        cuenta.xpTotal += xp;
        this._sumarXpSemanal(cuenta, xp, ahoraMs);
        this._aplicarSubidasDeNivel(cuenta, j, ahoraMs);
    }

    _revisarDesbloqueoDirecto(cuenta, j) {
        if (!this.enVivo) return;
        if (!cuenta.desbloqueados.color.includes('oro_vivo')) {
            cuenta.desbloqueados.color.push('oro_vivo');
            if (j) {
                this._avisar(j, '¡Desbloqueado: color Oro en Vivo!');
                j.perfilSucio = true;
                j.perfilUrgente = true;
            }
            this.almacen.marcarSucio();
        }
    }

    _revisarLogros(cuenta, j, ahoraMs) {
        let desbloqueo = true;
        let pasadas = 0;
        while (desbloqueo && pasadas < 4) {
            desbloqueo = false;
            pasadas++;
            for (const logro of LOGROS) {
                if (cuenta.logros.includes(logro.id)) continue;
                let actual = 0;
                if (logro.campo === 'nivel') actual = cuenta.nivel;
                else if (logro.campo === 'mejorRacha') actual = cuenta.racha.mejor;
                else if (logro.campo === 'tieneEstilo') actual = cuenta.estilo ? 1 : 0;
                else if (logro.campo === 'zonasExploradas') actual = (cuenta.stats.zonasVistas || []).length;
                else actual = cuenta.stats[logro.campo] || 0;

                if (actual >= logro.meta) {
                    desbloqueo = true;
                    cuenta.logros.push(logro.id);
                    this._sumarBonoInterno(cuenta, j, logro.xp, logro.chispas, ahoraMs, true);
                    if (j) {
                        this._avisar(j, `¡Logro: ${logro.titulo}! +${logro.chispas} ✨`);
                        this._registrarEvento({ tipo: 'ms', x: Math.round(j.x), y: Math.round(j.y), pid: j.id });
                        j.perfilSucio = true;
                        j.perfilUrgente = true;
                    }
                    this.almacen.marcarSucio();
                }
            }
        }
    }

    _enemigoMasCercano(x, y, rangoMax) {
        let mejor = null;
        let mejorPuntaje = Infinity;

        for (const m of this.monstruos.values()) {
            const dist = Math.hypot(x - m.x, y - m.y);
            if (dist <= rangoMax + m.radio) {
                // Distancia al borde real (evita que un monstruo chico robe foco al Jefe) + prioridad suave al Prisma Travieso
                const borde = Math.max(0, dist - m.radio) - (m.tipo === 'prisma' ? 35 : 0);
                if (borde < mejorPuntaje) {
                    mejorPuntaje = borde;
                    mejor = { esJefe: false, entidad: m };
                }
            }
        }

        if (this.jefe) {
            const dist = Math.hypot(x - this.jefe.x, y - this.jefe.y);
            if (dist <= rangoMax + this.jefe.radio) {
                const borde = Math.max(0, dist - this.jefe.radio);
                if (borde < mejorPuntaje) {
                    mejor = { esJefe: true, entidad: this.jefe };
                }
            }
        }

        return mejor;
    }

    _jugadorMasCercano(x, y, rangoMax, ahoraMs) {
        let mejor = null;
        let mejorD2 = rangoMax * rangoMax;
        for (const j of this.jugadores.values()) {
            if (j.muertoHasta > ahoraMs || this._estaProtegidoPausa(j, ahoraMs)) continue;
            const d2 = distancia2(x, y, j.x, j.y);
            if (d2 < mejorD2) {
                mejorD2 = d2;
                mejor = j;
            }
        }
        return mejor;
    }

    _crearMonstruo(tipo, x, y, ahoraMs) {
        if (this.monstruos.size >= MAX_MONSTRUOS_MUNDO) return null;
        const def = Object.prototype.hasOwnProperty.call(MONSTRUOS, tipo) ? MONSTRUOS[tipo] : MONSTRUOS.brumita;
        const m = {
            id: this.sigIdMonstruo++,
            tipo: def.tipo,
            x,
            y,
            hp: def.hp,
            maxHp: def.hp,
            radio: def.radio,
            velocidad: def.velocidad,
            danio: def.danio,
            xp: def.xp,
            chispas: def.chispas,
            rangoAgro: def.rangoAgro,
            cadenciaDisparoMs: def.cadenciaDisparoMs || 0,
            cristalesDrop: def.cristalesDrop,
            sigGolpeMs: ahoraMs + 600,
            sigDisparoMs: ahoraMs + 1100 + this.rng() * 1100,
            sigPatrullaMs: ahoraMs,
            cargandoHasta: 0,
            embestidaHasta: 0,
            cdEspecialHasta: ahoraMs + 1600 + this.rng() * 1400,
            espDirX: 1,
            espDirY: 0,
            patX: 0,
            patY: 0,
            danioPorJugador: null,
        };
        this.monstruos.set(m.id, m);
        return m;
    }

    _sembrarBienvenidaCerca(entidad, ahoraMs) {
        let cristalesCerca = 0;
        for (const c of this.cristales.values()) {
            if (distancia2(entidad.x, entidad.y, c.x, c.y) <= 230 * 230) cristalesCerca++;
        }
        const faltanC = Math.max(0, 4 - cristalesCerca);
        const angBase = this.rng() * Math.PI * 2;
        for (let i = 0; i < faltanC; i++) {
            if (this.cristales.size >= MAX_CRISTALES_MUNDO) break;
            const a = angBase + (i * Math.PI * 2) / Math.max(1, faltanC);
            const r = 105 + this.rng() * 75;
            const [cx, cy] = limitarAlMapa(entidad.x + Math.cos(a) * r, entidad.y + Math.sin(a) * r, 24);
            this._crearCristal(cx, cy, i === 0 ? 1 : 0, ahoraMs);
        }

        let monstruosCerca = 0;
        for (const m of this.monstruos.values()) {
            if (distancia2(entidad.x, entidad.y, m.x, m.y) <= 340 * 340) monstruosCerca++;
        }
        const faltanM = Math.max(0, 2 - monstruosCerca);
        for (let i = 0; i < faltanM; i++) {
            if (this.monstruos.size >= MAX_MONSTRUOS_MUNDO) break;
            const a = angBase + Math.PI / 3 + i * Math.PI;
            const r = 240 + this.rng() * 70;
            const [mx, my] = limitarAlMapa(entidad.x + Math.cos(a) * r, entidad.y + Math.sin(a) * r, 32);
            this._crearMonstruo(i === 0 ? 'brumita' : 'espino', mx, my, ahoraMs);
        }
    }

    _elegirMonstruoPorZona(zona, roll, prismasActivos, maxPrismas) {
        const [umbrales, respaldo] = TABLA_MONSTRUOS_ZONA[zona.id] || TABLA_MONSTRUOS_ZONA.plaza;
        for (let i = 0; i < umbrales.length; i++) {
            if (roll < umbrales[i][0]) return umbrales[i][1];
        }
        return prismasActivos < maxPrismas ? 'prisma' : respaldo;
    }

    _poblarEntorno(ahoraMs) {
        const nJug = Math.max(1, this.jugadores.size);
        const evento = this.eventoSemanalActual(ahoraMs);
        const metaCristales = Math.min(84, 36 + nJug * 2);
        const metaMonstruos = Math.min(44, 22 + Math.floor(nJug * 0.7));
        const probRicoBase = evento.probCristalRico || 0.22;
        const maxPrismas = evento.maxPrismas || 2;

        while (this.cristales.size < metaCristales && this.cristales.size < MAX_CRISTALES_MUNDO) {
            const a = this.rng() * Math.PI * 2;
            const r = Math.sqrt(this.rng()) * (MAPA_RADIO - 80);
            const cx = Math.cos(a) * r;
            const cy = Math.sin(a) * r;
            const zona = zonaEnPosicion(cx, cy);
            const probRico = zona.cristalesRicos ? Math.min(0.55, probRicoBase + 0.16) : probRicoBase;
            const rollC = this.rng();
            const tipo = zona.cristalesRicos && rollC < 0.10 ? 3 : rollC < probRico ? 1 : 0;
            this._crearCristal(cx, cy, tipo, ahoraMs);
        }

        let prismasActivos = 0;
        for (const m of this.monstruos.values()) {
            if (m.tipo === 'prisma') prismasActivos++;
        }

        while (this.monstruos.size < metaMonstruos && this.monstruos.size < MAX_MONSTRUOS_MUNDO) {
            const a = this.rng() * Math.PI * 2;
            const r = 190 + this.rng() * (MAPA_RADIO - 270);
            const mx = Math.cos(a) * r;
            const my = Math.sin(a) * r;
            const zona = zonaEnPosicion(mx, my);
            const tipo = this._elegirMonstruoPorZona(zona, this.rng(), prismasActivos, maxPrismas);
            if (tipo === 'prisma') prismasActivos++;
            this._crearMonstruo(tipo, mx, my, ahoraMs);
        }
    }

    _crearCristal(x, y, tipo, ahoraMs) {
        if (this.cristales.size >= MAX_CRISTALES_MUNDO) return null;
        const xp = tipo === 2 ? 20 : tipo === 1 ? 11 : tipo === 3 ? 8 : 6;
        const chispas = tipo === 2 ? 5 : tipo === 1 ? 3 : tipo === 3 ? 2 : 1;
        const c = {
            id: this.sigIdCristal++,
            tipo,
            x,
            y,
            xp,
            chispas,
            expiraMs: ahoraMs + 90000,
        };
        this.cristales.set(c.id, c);
        return c;
    }

    _registrarEvento(ev) {
        if (!ev) return;
        const limite = EVENTOS_CRITICOS.has(ev.tipo) ? MAX_EVENTOS_TOTALES : MAX_EVENTOS_NORMALES;
        if (this.eventos.length < limite) {
            this.eventos.push(ev);
        }
    }

    limpiarEventos() {
        this.eventos.length = 0;
    }

    // --- Generacion de instantanea compacta filtrada por cercania (AOI) con delta de cristales ---
    generarPaquetePara(cuentaId, ahoraMs = Date.now(), opciones = null) {
        const yo = this.jugadores.get(cuentaId);
        if (!yo) return null;

        const respetarPausa = Boolean(opciones && opciones.respetarPausa);
        const coalescerPerfil = Boolean(opciones && opciones.coalescerPerfil);

        const resolverPerfilSucio = () => {
            if (!yo.perfilSucio) return false;
            if (!coalescerPerfil || yo.perfilUrgente || enfriamientoListo(yo.ultimoPerfilMs, INTERVALO_PERFIL_COALESCIDO_MS, ahoraMs)) {
                yo.perfilSucio = false;
                yo.perfilUrgente = false;
                yo.ultimoPerfilMs = ahoraMs;
                return true;
            }
            return false;
        };

        // En pausa (pestaña oculta, fuera de vista o tutorial), ahorra ~99% de datos enviando solo un latido ligero.
        if (respetarPausa && yo.pausado) {
            const avisos = yo.avisos.length ? yo.avisos.splice(0, yo.avisos.length) : null;
            const perfilSucio = resolverPerfilSucio();
            const cambioEstadoSala = yo.ultimoOnPausa !== this.jugadores.size || yo.ultimoEnVivoPausa !== this.enVivo;
            const tocaLatido = cambioEstadoSala || enfriamientoListo(yo.ultimoEnvioPausaMs, INTERVALO_PAUSA_SNAPSHOT_MS, ahoraMs);
            if (!tocaLatido && !avisos && !perfilSucio) {
                return null;
            }
            yo.ultimoEnvioPausaMs = ahoraMs;
            yo.ultimoOnPausa = this.jugadores.size;
            yo.ultimoEnVivoPausa = this.enVivo;
            const biPausa = this.jefe ? 0 : Math.max(0, Math.ceil((this.proximoJefeMs - ahoraMs) / 1000));
            const paquete = { t: 'w', on: this.jugadores.size, p: 1 };
            if (this.enVivo) paquete.lv = 1;
            if (biPausa > 0) paquete.bi = biPausa;
            return { paquete, avisos, perfilSucio };
        }

        const aoi2 = AOI_RADIO * AOI_RADIO;
        const metasNuevas = [];

        const candidatosP = [];
        const mp = [];
        for (const otro of this.jugadores.values()) {
            if (otro.id === yo.id) continue;
            const d2 = distancia2(yo.x, yo.y, otro.x, otro.y);
            if (d2 > aoi2) {
                if (mp.length < 12 && !otro.pausado && !otro.inactivo && otro.muertoHasta <= ahoraMs) {
                    mp.push([Math.round(otro.x / 10), Math.round(otro.y / 10)]);
                }
                continue;
            }
            candidatosP.push({ otro, d2 });
        }
        if (candidatosP.length > MAX_JUGADORES_PAQUETE) {
            candidatosP.sort((a, b) => a.d2 - b.d2);
            candidatosP.length = MAX_JUGADORES_PAQUETE;
        }

        if (yo.conocidos.size > 240) {
            yo.conocidos.clear();
        }

        const ps = [];
        for (const { otro } of candidatosP) {
            const cOtro = this.almacen.obtenerPorId(otro.id);
            if (!cOtro) continue;

            if (yo.conocidos.get(otro.id) !== otro.versionMeta) {
                yo.conocidos.set(otro.id, otro.versionMeta);
                const metaOtro = [
                    otro.id,
                    cOtro.apodo,
                    cOtro.nivel,
                    COLORES_IDX.get(cOtro.equipado.color) || 0,
                    SOMBREROS_IDX.get(cOtro.equipado.sombrero) || 0,
                    AURAS_IDX.get(cOtro.equipado.aura) || 0,
                    MASCOTAS_IDX.get(cOtro.equipado.mascota) || 0,
                ];
                const estIdx = cOtro.estilo ? (ESTILOS_IDX[cOtro.estilo] || 0) : 0;
                if (estIdx) metaOtro.push(estIdx);
                metasNuevas.push(metaOtro);
            }

            const flags = (otro.muertoHasta > ahoraMs ? 1 : 0) | (ahoraMs < otro.impulsoHasta ? 2 : 0) | (otro.pausado ? 4 : 0);
            const rx = Math.round(otro.x);
            const ry = Math.round(otro.y);
            const rhp = otro.hp > 0 ? Math.max(1, Math.round(otro.hp)) : 0;
            if (flags !== 0) ps.push([otro.id, rx, ry, rhp, otro.maxHp, flags]);
            else if (rhp < otro.maxHp) ps.push([otro.id, rx, ry, rhp, otro.maxHp]);
            else ps.push([otro.id, rx, ry]);
        }

        const ms = [];
        for (const m of this.monstruos.values()) {
            if (distancia2(yo.x, yo.y, m.x, m.y) > aoi2) continue;
            const mFlags = (m.cargandoHasta > ahoraMs ? 1 : 0) | ((m.embestidaHasta > ahoraMs || m.tipo === 'prisma') ? 2 : 0);
            const mTipo = MONSTRUO_TIPO_IDX[m.tipo] || 0;
            const rx = Math.round(m.x);
            const ry = Math.round(m.y);
            const rhp = Math.round(m.hp);
            if (mFlags !== 0) ms.push([m.id, mTipo, rx, ry, rhp, m.maxHp, mFlags]);
            else if (rhp < m.maxHp) ms.push([m.id, mTipo, rx, ry, rhp, m.maxHp]);
            else ms.push([m.id, mTipo, rx, ry]);
        }

        const candidatosC = [];
        for (const c of this.cristales.values()) {
            const d2 = distancia2(yo.x, yo.y, c.x, c.y);
            if (d2 > aoi2) continue;
            candidatosC.push({ c, d2 });
        }
        if (candidatosC.length > MAX_CRISTALES_PAQUETE) {
            candidatosC.sort((a, b) => a.d2 - b.d2);
            candidatosC.length = MAX_CRISTALES_PAQUETE;
        }
        const visIdsC = new Set();
        const ca = [];
        for (let i = 0; i < candidatosC.length; i++) {
            const c = candidatosC[i].c;
            visIdsC.add(c.id);
            if (!yo.cristalesConocidos.has(c.id)) {
                yo.cristalesConocidos.add(c.id);
                ca.push([c.id, c.tipo, Math.round(c.x), Math.round(c.y)]);
            }
        }
        const cr = [];
        for (const cid of yo.cristalesConocidos) {
            if (!visIdsC.has(cid)) {
                yo.cristalesConocidos.delete(cid);
                cr.push(cid);
            }
        }

        const prs = [];
        for (const p of this.proyectiles) {
            if (distancia2(yo.x, yo.y, p.x, p.y) > aoi2) continue;
            if (p.dorado) prs.push([p.id, Math.round(p.x), Math.round(p.y), 1]);
            else prs.push([p.id, Math.round(p.x), Math.round(p.y)]);
        }

        const evsPrioritarios = [];
        const evsNormales = [];
        for (const ev of this.eventos) {
            const esPropio = ev.pid === yo.id || ev.pid2 === yo.id || ev.de === yo.id;
            if ((ev.tipo === 'jwin' || ev.tipo === 'mwin' || ev.tipo === 'rc' || ev.tipo === 'dzin' || ev.tipo === 'dzcoop' || ev.tipo === 'esq' || ev.tipo === 'hlb') && ev.pid !== yo.id) {
                continue;
            }
            const esJefeEv = ev.tipo === 'jko' || ev.tipo === 't' || ev.tipo === 'tl' || ev.tipo === 'jn' || ev.tipo === 'dz';
            if (esJefeEv || esPropio || ev.tipo === 'lv') {
                if (esJefeEv || esPropio || distancia2(yo.x, yo.y, ev.x, ev.y) <= aoi2) {
                    evsPrioritarios.push(ev);
                }
            } else if (distancia2(yo.x, yo.y, ev.x, ev.y) <= aoi2) {
                evsNormales.push(ev);
            }
        }
        const evs = evsPrioritarios.slice(0, MAX_EVENTOS_PAQUETE);
        if (evs.length < MAX_EVENTOS_PAQUETE) {
            evs.push(...evsNormales.slice(0, MAX_EVENTOS_PAQUETE - evs.length));
        }

        let jefeInfo = null;
        if (this.jefe) {
            jefeInfo = [
                this.jefe.id,
                this.jefe.dorado ? 1 : 0,
                Math.round(this.jefe.x),
                Math.round(this.jefe.y),
                Math.round(this.jefe.hp),
                this.jefe.maxHp,
                (this.jefe.avisoOndaHasta > ahoraMs ? 1 : 0)
                    | (this.jefe.fase >= 2 ? 2 : 0)
                    | (this.jefe.embestidaHasta > ahoraMs ? 4 : 0),
            ];
            const heroesJefe = this._contarHeroesJefe(ahoraMs);
            if (heroesJefe >= 2) jefeInfo.push(heroesJefe);
        }

        const yoFlags = (yo.muertoHasta > ahoraMs ? 1 : 0)
            | (ahoraMs < yo.impulsoHasta ? 2 : 0)
            | (ahoraMs < yo.inmuneHasta ? 8 : 0)
            | (yo.inactivo ? 16 : 0);
        const cd1 = Math.max(0, Math.ceil((yo.cdImpulsoHasta - ahoraMs) / 100));
        const cd2 = Math.max(0, Math.ceil((yo.cdNovaHasta - ahoraMs) / 100));
        const bi = this.jefe ? 0 : Math.max(0, Math.ceil((this.proximoJefeMs - ahoraMs) / 1000));

        const yoHp = yo.hp > 0 ? Math.max(1, Math.round(yo.hp)) : 0;
        const paquete = {
            t: 'w',
            on: this.jugadores.size,
            me: [Math.round(yo.x), Math.round(yo.y), yoHp, yo.maxHp, cd1, cd2, yoFlags, yo.combo, yo.aliadosCerca, yo.zonaIdx],
        };
        if (this.enVivo) paquete.lv = 1;
        if (bi > 0) paquete.bi = bi;
        if (ps.length) paquete.ps = ps;
        if (mp.length) paquete.mp = mp;
        if (ms.length) paquete.ms = ms;
        if (ca.length) paquete.ca = ca;
        if (cr.length) paquete.cr = cr;
        if (prs.length) paquete.prs = prs;
        if (jefeInfo) paquete.j = jefeInfo;
        if (metasNuevas.length) paquete.pm = metasNuevas;
        if (evs.length) paquete.ev = evs;
        if (this.destello) {
            const dzArr = [
                this.destello.zona.idx,
                Math.round(this.destello.x),
                Math.round(this.destello.y),
                Math.max(1, Math.ceil((this.destello.expiraMs - ahoraMs) / 1000)),
            ];
            if (this.destello.dentroUnicos >= 2) dzArr.push(this.destello.dentroUnicos);
            paquete.dz = dzArr;
        }
        if (this.metaEquipo) {
            const mEq = this.metaEquipo;
            const contrib = this._contarContribuyentesMeta(mEq, false);
            const miAp = (mEq.aportes.get(yo.id) && mEq.aportes.get(yo.id).n) || 0;
            const claveMt = `${mEq.def.idx}:${mEq.actual}:${mEq.meta}:${contrib}:${miAp}`;
            if (yo.ultimaMetaClave !== claveMt) {
                yo.ultimaMetaClave = claveMt;
                paquete.mt = [mEq.def.idx, mEq.actual, mEq.meta, contrib, miAp];
                paquete.mtt = Math.max(1, Math.ceil((mEq.expiraMs - ahoraMs) / 1000));
            }
        } else if (yo.ultimaMetaClave) {
            yo.ultimaMetaClave = '';
            paquete.mt = 0;
        }

        const avisos = yo.avisos.length ? yo.avisos.splice(0, yo.avisos.length) : null;
        const perfilSucio = resolverPerfilSucio();

        return { paquete, avisos, perfilSucio };
    }
}

module.exports = {
    MundoJuego,
    limitarAlMapa,
};
