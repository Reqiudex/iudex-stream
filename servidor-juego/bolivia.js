'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parsearJsonSeguro } = require('./seguridad');

// Bolivia es UTC-4 todo el ano (sin horario de verano).
const OFFSET_BOLIVIA_MS = -4 * 60 * 60 * 1000;
const VIGENCIA_STUDIO_S = 180;
// studio.json puede traer rankings completos (80 puestos) y hasta 60 regalos (~300 KiB, ~900 claves).
const MAX_BYTES_STUDIO = 327680;
const MAX_CLAVES_STUDIO = 2048;

function fechaEnBolivia(ahoraMs = Date.now()) {
    return new Date(ahoraMs + OFFSET_BOLIVIA_MS);
}

function formatearFechaUtc(d) {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dia = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${dia}`;
}

/** Devuelve YYYY-MM-DD según la hora de Bolivia. */
function claveDiaBolivia(ahoraMs = Date.now()) {
    return formatearFechaUtc(fechaEnBolivia(ahoraMs));
}

/** Devuelve el día anterior a un YYYY-MM-DD dado. */
function diaAnterior(claveDia) {
    const partes = String(claveDia).split('-').map(Number);
    if (partes.length !== 3 || partes.some((n) => !Number.isFinite(n))) return '';
    return formatearFechaUtc(new Date(Date.UTC(partes[0], partes[1] - 1, partes[2] - 1)));
}

/** Devuelve clave semanal ISO (lunes a domingo) segun hora de Bolivia: YYYY-Www. */
function claveSemanaBolivia(ahoraMs = Date.now()) {
    const d = fechaEnBolivia(ahoraMs);
    const fecha = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const diaSemana = fecha.getUTCDay() || 7; // lunes=1 .. domingo=7
    fecha.setUTCDate(fecha.getUTCDate() + 4 - diaSemana);
    const inicioAnio = new Date(Date.UTC(fecha.getUTCFullYear(), 0, 1));
    const semana = Math.ceil((((fecha - inicioAnio) / 86400000) + 1) / 7);
    return `${fecha.getUTCFullYear()}-W${String(semana).padStart(2, '0')}`;
}

function rutaDatos(carpeta) {
    return carpeta || process.env.IUDEX_DATOS || '/var/lib/iudex';
}

function rutaArchivoStudio(carpeta) {
    return path.join(rutaDatos(carpeta), 'studio.json');
}

/**
 * Lee la ultima foto que mando Iudex Studio respetando su vigencia (180s),
 * igual que api/comun.php, con limite de tamano y parseo seguro.
 */
function leerEstadoStudio(rutaArchivo, ahoraMs = Date.now(), vigenciaS = VIGENCIA_STUDIO_S) {
    const destino = rutaArchivo || rutaArchivoStudio();
    try {
        const stat = fs.statSync(destino);
        if (!stat.isFile() || stat.size > MAX_BYTES_STUDIO) {
            return { conectado: false, enVivo: false };
        }
        const crudo = fs.readFileSync(destino, 'utf8');
        const res = parsearJsonSeguro(crudo, {
            maxBytes: MAX_BYTES_STUDIO,
            maxProfundidad: 8,
            maxClaves: MAX_CLAVES_STUDIO,
        });
        if (!res.ok) {
            return { conectado: false, enVivo: false };
        }
        const v = res.valor;
        const recibido = (typeof v.recibido === 'number' && Number.isFinite(v.recibido))
            ? Math.floor(v.recibido)
            : 0;
        const ahoraSeg = Math.floor(ahoraMs / 1000);
        const edad = ahoraSeg - recibido;
        const conectado = recibido > 0 && edad >= -60 && edad < vigenciaS;
        return {
            conectado,
            enVivo: conectado && v.en_vivo === true,
        };
    } catch {
        return { conectado: false, enVivo: false };
    }
}

module.exports = {
    OFFSET_BOLIVIA_MS,
    VIGENCIA_STUDIO_S,
    claveDiaBolivia,
    diaAnterior,
    claveSemanaBolivia,
    rutaDatos,
    rutaArchivoStudio,
    leerEstadoStudio,
};
