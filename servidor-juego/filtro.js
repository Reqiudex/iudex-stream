'use strict';

// Filtro de apodos seguro para menores y contra suplantacion de Iudex / moderadores
// (cubre variantes con numeros, simbolos, homografos I/l y letras repetidas sin bloquear
// nombres ni palabras normales en espanol).

const MIN_APODO = 3;
const MAX_APODO = 16;

// Mapa principal de sustituciones leetspeak/simbolos
const MAPA_LEET_A = {
    '0': 'o',
    '1': 'i',
    '2': 'z',
    '3': 'e',
    '4': 'a',
    '5': 's',
    '6': 'g',
    '7': 't',
    '8': 'b',
    '9': 'g',
    '@': 'a',
    '$': 's',
    '!': 'i',
    '|': 'i',
    '+': 't',
    '€': 'e',
    '£': 'l',
    '¥': 'y',
    '¢': 'c',
};

// Variantes alternativas frecuentes (ej. 1->l en "cu1o", 6->b, 9->q)
const MAPA_LEET_B = {
    ...MAPA_LEET_A,
    '1': 'l',
    '6': 'b',
    '9': 'q',
};

// Terminos prohibidos como subcadenas sobre texto normalizado sin separadores.
// Cada raiz se compila preservando repeticiones minimas (ej. "perra" exige rr y no bloquea "pera",
// "xxx" exige 3+ x y no bloquea "Iudex_Fan", "www" exige 3+ w y no bloquea "Walter" ni "Watafak").
const RAICES_PROHIBIDAS = [
    // Groserias y vulgaridades en espanol / region
    'puto', 'puta', 'putit', 'puton', 'putazo', 'putamadre', 'hijodeput',
    'mierda', 'mrda', 'verga', 'pija', 'pene', 'vagina', 'concha',
    'chucha', 'cojudo', 'cojuda', 'boludo', 'pelotud', 'huevon', 'weon', 'webon',
    'cabron', 'pendej', 'culero', 'culera', 'culiao', 'culiada', 'cagar', 'cagada',
    'cagon', 'joder', 'jodid', 'chinga', 'chingon', 'pinche', 'gonorrea', 'malparid',
    'maricon', 'marica', 'trolo', 'zorra', 'perra', 'bastard', 'imbecil',
    'idiota', 'estupid', 'tarado', 'retrasad', 'subnormal', 'ojete', 'ortiva',
    'carajo', 'chupame', 'mamaguev', 'mamahuevo', 'mamon', 'pajero', 'pajera',
    'follad', 'follar', 'cogid', 'coger', 'coito', 'esperma', 'semen', 'tetas',
    'teton', 'nalga', 'orgasmo', 'porno', 'pornhub', 'pornstar', 'xxx', 'hentai',
    'pedofil', 'loli', 'shotacon', 'violad', 'violar', 'abuso', 'incest',
    'suicid', 'matate', 'matarse', 'cortate', 'nazi', 'hitler', 'holocaust',
    'racist', 'negrodemierd', 'nigga', 'nigger', 'faggot', 'bitch', 'fuck',
    'shit', 'dick', 'cock', 'pussy', 'whore', 'slut', 'cunt', 'asshole',
    'boobs', 'dildo', 'cumshot', 'blowjob', 'nsfw',
    // Contacto / enlaces / proteccion de menores
    'whatsapp', 'whatsap', 'wasap', 'telegram', 'onlyfans', 'snapchat', 'instagram',
    'insta', 'tiktok', 'discord', 'http', 'https', 'www', 'dotcom',
    'telefono', 'celular', 'minumero', 'tunumero', 'llamame', 'escribeme', 'mandafoto',
    'mandapack', 'nudes', 'desnud', 'encuerad', 'caliente', 'sexting', 'sexo',
    // Suplantacion de Iudex, staff, administracion o moderacion
    'admin', 'administrador', 'moderador', 'moderator', 'reqiudex', 'iudexoficial',
    'soporte', 'support', 'staff', 'verificado', 'verified', 'oficial', 'official',
    'sistema', 'system', 'creador', 'developer', 'desarrollador', 'webmaster',
    'fundador', 'founder', 'propietario', 'supervisor', 'coadmin', 'subadmin',
    'supermod', 'smod', 'jmod', 'gmoficial',
];

/**
 * Compila una raiz en expresion regular exigiendo al menos las repeticiones propias de la raiz
 * (por ejemplo 'perra' -> /p+e+r{2,}a+/, 'xxx' -> /x{3,}/, 'puta' -> /p+u+t+a+/).
 * Asi detecta alargamientos ('puuutaaa', 'peeerrraaa') sin colapsar 'xxx' a 'x' ni 'perra' a 'pera'.
 */
function compilarRaiz(raiz) {
    let patron = '';
    let i = 0;
    while (i < raiz.length) {
        const ch = raiz[i];
        let cuenta = 1;
        while (i + cuenta < raiz.length && raiz[i + cuenta] === ch) {
            cuenta++;
        }
        patron += cuenta === 1 ? `${ch}+` : `${ch}{${cuenta},}`;
        i += cuenta;
    }
    return new RegExp(patron);
}

const REGEX_RAICES = RAICES_PROHIBIDAS.map(compilarRaiz);

// Palabras cortas o que colisionan entre palabras normales en espanol (ej. "PorNada", "RojoTornado",
// "Modelo", "Moderno", "HD_Pro", "VR_Gamer"): se bloquean como palabra exacta, CamelCase, texto completo
// o letras fragmentadas con separadores (ej. "c_u_l_o", "h_d_p", "m_o_d", "ModCarlos", "mod123").
const PALABRAS_EXACTAS = new Set([
    'culo', 'ano', 'sex', 'cum', 'fap', 'kys', 'ass', 'fuk', 'fck', 'ptm', 'ctm',
    'csm', 'qliao', 'wbn', 'pndj', 'vrga', 'pne', 'teta', 'tits', 'pack', 'dm',
    'pito', 'pedo', 'rape', 'hdp', 'vrg', 'wsp', 'porn', 'milf', 'joto', 'shota',
    // Roles de moderacion / administracion
    'mod', 'mods', 'adm', 'admn', 'gm', 'dev', 'devs', 'owner', 'helper', 'dueno', 'sys', 'root',
]);

// Calificadores legitimos de fan/comunidad cuando el apodo menciona a Iudex (ej. "Iudex_Fan", "TeamIudex")
const CALIFICADORES_FAN_IUDEX = [
    'fan', 'fans', 'team', 'club', 'amigo', 'amiga', 'lover', 'chispa',
    'seguidor', 'apoyo', 'crew', 'squad', 'army', 'mini', 'jr',
];

// Palabras que junto a "iudex" indican intento de suplantacion
const TERMINOS_SUPLANTACION_IUDEX = [
    'real', 'soy', 'el', 'la', 'tv', 'live', 'vivo', 'stream', 'streamer',
    'yt', 'ttv', 'web', 'bo', 'bolivia', 'original', 'true', 'verdadero',
    'unico', 'cuenta', 'canal', 'jefe', 'boss', 'req',
];

const REGEX_SUPLANTACION_IUDEX = TERMINOS_SUPLANTACION_IUDEX
    .filter((t) => t.length >= 3)
    .map(compilarRaiz);

// Excepciones seguras en espanol que contienen alguna raiz inocentemente.
// Se reemplazan por espacio (nunca por cadena vacia) antes de comprobar raices.
const EXCEPCIONES_SEGURAS = [
    'comput', 'disput', 'reput', 'imput', 'diput', 'amput', 'esput',
    'penelope',
    'recog', 'acog', 'escog', 'encog',
    'pijama',
    'maricarmen',
    'vergara',
    'deportiv',
    'astrolo', 'control', 'petrol', 'electrol',
    'instant', 'instal', 'instancia',
    'lollipop',
    'badminton',
    'cocktail', 'peacock',
    'ashita', 'yoshit',
    'josemend', 'clasement', 'pasemen',
];

function limpiarCaracteresControl(texto) {
    if (typeof texto !== 'string') return '';
    return texto
        .normalize('NFC')
        .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Sanea un apodo recuperado de almacenamiento para evitar HTML o caracteres corruptos. */
function sanearApodoAlmacenado(entrada) {
    const limpio = limpiarCaracteresControl(String(entrada || ''))
        .replace(/[^a-zA-Z0-9áéíóúüñÁÉÍÓÚÜÑ _-]+/gu, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_APODO);
    if (limpio.length < MIN_APODO || !/[a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]/u.test(limpio)) {
        return 'Chispa';
    }
    return limpio;
}

function convertirConMapa(textoBase, mapa) {
    let convertido = '';
    for (const ch of textoBase) {
        convertido += Object.prototype.hasOwnProperty.call(mapa, ch) ? mapa[ch] : ch;
    }
    return convertido;
}

function separarCamelCase(texto) {
    return texto.replace(/([a-záéíóúüñ])([A-ZÁÉÍÓÚÜÑ])/gu, '$1 $2');
}

function normalizarConMapa(texto, mapa) {
    // Separar CamelCase antes de pasar a minusculas para detectar "ModCarlos" o "SoyIudex"
    // sin afectar palabras normales como "Modelo" o "Moderno".
    const conCamel = separarCamelCase(texto);

    // Preservar "año"/"años" para que al quitar la tilde de la ñ no se confunda con "ano".
    const protegido = conCamel
        .toLowerCase()
        .replace(/(^|[^a-záéíóúüñ])años?(?=$|[^a-záéíóúüñ])/giu, '$1anho');

    const sinAcentos = protegido
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

    const convertido = convertirConMapa(sinAcentos, mapa);

    const tokensCrudos = sinAcentos
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    const palabras = convertido
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    const palabrasSinRep = palabras.map((p) => p.replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1'));

    // También revisamos palabras quitando dígitos al inicio o al final (ej. "hdp123", "cu1o99", "mod99", "99mod", "123culo")
    const palabrasSinColaNum = [];
    const agregarVariante = (sub) => {
        const conv = convertirConMapa(sub, mapa).replace(/[^a-z]/g, '');
        if (conv) {
            palabrasSinColaNum.push(conv);
            palabrasSinColaNum.push(conv.replace(/(.)\1+/g, '$1'));
        }
    };
    for (const tok of tokensCrudos) {
        const mFin = tok.match(/^([a-z0-9]{2,}?[a-z])\d+$/);
        if (mFin) agregarVariante(mFin[1]);
        const mIni = tok.match(/^\d+([a-z][a-z0-9]+)$/);
        if (mIni) agregarVariante(mIni[1]);
        const mAmbos = tok.match(/^\d+([a-z][a-z0-9]*?[a-z])\d+$/);
        if (mAmbos) agregarVariante(mAmbos[1]);
    }

    const pegado = convertido.replace(/[^a-z]+/g, '');
    const sinRep = pegado.replace(/(.)\1+/g, '$1');

    return { pegado, sinRep, palabras, palabrasSinRep, palabrasSinColaNum };
}

function contieneFragmentoExacto(palabras) {
    // Detecta secuencias de fragmentos cortos separados (ej. "soy c_u_l_o", "mi_p_o_r_n", "m_o_d", "h_d_p_xd")
    // sin juntar palabras normales largas como "Por_Nada" o "Rojo_Tornado".
    let i = 0;
    while (i < palabras.length) {
        if (palabras[i].length > 2) {
            i++;
            continue;
        }
        let j = i;
        while (j < palabras.length && palabras[j].length <= 2) {
            j++;
        }
        if (j - i >= 2) {
            for (let ini = i; ini < j; ini++) {
                let unido = '';
                for (let fin = ini; fin < j; fin++) {
                    unido += palabras[fin];
                    if (fin > ini) {
                        const limpio = unido.replace(/[^a-z]/g, '');
                        if (PALABRAS_EXACTAS.has(limpio) || PALABRAS_EXACTAS.has(limpio.replace(/(.)\1+/g, '$1'))) {
                            return true;
                        }
                    }
                }
            }
        }
        i = j;
    }
    return false;
}

/**
 * Impide hacerse pasar por Iudex (incluyendo "ludex", "1ud3x", "SoyIudex", "Iudex_BO", "IudexTV"),
 * pero permite apodos claramente de fan como "Iudex_Fan" o "TeamIudex".
 */
function pareceSuplantarIudex(pegado, palabrasSinRep, palabrasSinColaNum) {
    // Homógrafo común: 'l' minúscula parecida a 'I' mayúscula ("ludex" -> "iudex")
    const conHomografo = pegado.replace(/l/g, 'i');
    const sinRepHomo = conHomografo.replace(/(.)\1+/g, '$1');
    const mencionaIudex = /i+u+d+e+x+/.test(conHomografo) || sinRepHomo.includes('iudex');
    if (!mencionaIudex) return false;

    // Retirar solo la letra inicial de iudex/ludex y reemplazar por espacio para no comerse
    // la 'l'/'i' final de palabras pegadas ("realiudexfan", "miniiudex") ni unir prefijo y sufijo.
    const restoSinIudex = pegado.replace(/[il]u+d+e+x+/g, ' ');
    const tokens = new Set([...palabrasSinRep, ...palabrasSinColaNum]);

    // Si tiene algún término típico de suplantación junto a iudex, rechazar siempre
    for (const malo of TERMINOS_SUPLANTACION_IUDEX) {
        if (tokens.has(malo)) return true;
    }
    for (const regex of REGEX_SUPLANTACION_IUDEX) {
        if (regex.test(restoSinIudex)) return true;
    }

    // Permitir solo si incluye explícitamente un calificador de fan/comunidad
    for (const okFan of CALIFICADORES_FAN_IUDEX) {
        if (tokens.has(okFan) || restoSinIudex.includes(okFan)) {
            return false;
        }
    }
    return true;
}

function contieneProhibido(texto) {
    if (typeof texto !== 'string') return false;

    // Bloquear apariencia de URL, dominio o @usuario
    if (/@|https?:|\.(com|net|org|gg|me|bo|io|tv|xyz|ly|co)\b/i.test(texto)) {
        return true;
    }
    // Bloquear secuencias de 7 o mas digitos (posible numero telefonico)
    const soloDigitos = texto.replace(/\D+/g, '');
    if (soloDigitos.length >= 7) {
        return true;
    }
    // Bloquear "coño" conservando la ñ (sin afectar "icono", "conocer" o "economia")
    const conEnie = texto.toLowerCase().replace(/0/g, 'o').replace(/[^a-zñ]+/g, '');
    if (/c+o+ñ+o+/.test(conEnie)) {
        return true;
    }

    for (const mapa of [MAPA_LEET_A, MAPA_LEET_B]) {
        const { pegado, sinRep, palabras, palabrasSinRep, palabrasSinColaNum } = normalizarConMapa(texto, mapa);
        let limpioPegado = pegado;

        for (const exc of EXCEPCIONES_SEGURAS) {
            if (limpioPegado.includes(exc)) {
                limpioPegado = limpioPegado.split(exc).join(' ');
            }
        }

        if (PALABRAS_EXACTAS.has(pegado) || PALABRAS_EXACTAS.has(sinRep)) {
            return true;
        }

        for (const p of [...palabras, ...palabrasSinRep, ...palabrasSinColaNum]) {
            if (PALABRAS_EXACTAS.has(p)) return true;
        }

        if (contieneFragmentoExacto(palabras)) {
            return true;
        }

        if (pareceSuplantarIudex(pegado, palabrasSinRep, palabrasSinColaNum)) {
            return true;
        }

        for (const regex of REGEX_RAICES) {
            if (regex.test(limpioPegado)) {
                return true;
            }
        }
    }
    return false;
}

/**
 * Valida y limpia un apodo.
 * Devuelve { ok: true, apodo } o { ok: false, error }.
 */
function validarApodo(entrada) {
    const limpio = limpiarCaracteresControl(entrada);
    if (limpio.length < MIN_APODO) {
        return { ok: false, error: `El apodo debe tener al menos ${MIN_APODO} caracteres.` };
    }
    if (limpio.length > MAX_APODO) {
        return { ok: false, error: `El apodo puede tener como máximo ${MAX_APODO} caracteres.` };
    }
    if (!/^[a-zA-Z0-9áéíóúüñÁÉÍÓÚÜÑ _-]+$/u.test(limpio)) {
        return { ok: false, error: 'Usa solo letras, números, espacios o guiones.' };
    }
    if (!/[a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]/u.test(limpio)) {
        return { ok: false, error: 'El apodo necesita al menos una letra.' };
    }
    if (contieneProhibido(limpio)) {
        return { ok: false, error: 'Ese apodo no está permitido. Elige otro más amigable.' };
    }
    return { ok: true, apodo: limpio };
}

const PREFIJOS_APODO = [
    'Chispa', 'Brisa', 'Prisma', 'Sol', 'Estrella', 'Nube', 'Rayo', 'Cuarzo',
    'Menta', 'Luma', 'Eco', 'Aura', 'Viento', 'Píxel', 'Cometa', 'Destello',
];

function apodoAleatorio(rng = Math.random) {
    const base = PREFIJOS_APODO[Math.floor(rng() * PREFIJOS_APODO.length)];
    const num = 10 + Math.floor(rng() * 89);
    return `${base}${num}`;
}

module.exports = {
    MIN_APODO,
    MAX_APODO,
    limpiarCaracteresControl,
    sanearApodoAlmacenado,
    contieneProhibido,
    validarApodo,
    apodoAleatorio,
};
