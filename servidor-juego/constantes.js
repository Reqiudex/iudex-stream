'use strict';

/*
 * ============================================================================
 * CONSTANTES Y BALANCE ECONOMICO DE VALLE CHISPA (SERVIDOR AUTORITATIVO)
 * ============================================================================
 *
 * 1) CURVA DE EXPERIENCIA (XP):
 *    Formula: xpParaSiguienteNivel(n) = round(85 + (n - 1) * 52 + (n - 1)^1.5 * 18)
 *
 *    Ritmo esperado de un jugador activo fuera de directo (1x):
 *      - Cristales (~6/min x 8 XP prom.)              ≈  48 XP/min
 *      - Monstruos (~5/min x 28 XP prom.)             ≈ 140 XP/min
 *      - Jefe Gigante cada 2.5m (180 XP + lluvia)     ≈ 100 XP/min
 *      - Bono equipo cercano (+10% a +25%)            ≈ +35 XP/min
 *      Total activo ≈ 220-320 XP/min (+ ~345 XP diarios por 3 misiones + Cofre Diario).
 *
 *    Hitos de nivel (XP requerido / XP acumulado / tiempo estimado):
 *      - Nv 1 -> 2:    85 XP  (acum.     85)  ~25-35 s  (gancho inmediato en minuto 1)
 *      - Nv 2 -> 3:   155 XP  (acum.    240)  ~1.5 min
 *      - Nv 3 -> 4:   240 XP  (acum.    480)  ~2.8 min
 *      - Nv 4 -> 5:   335 XP  (acum.    815)  ~4-5 min  (desbloquea Estilo de Juego en sesion 1!)
 *      - Nv 5 -> 6:   437 XP  (acum.  1,252)  ~6 min
 *      - Nv 9 -> 10:  908 XP  (acum.  4,150)  ~20-25 min (2-3 sesiones diarias)
 *      - Nv 11 -> 12: 1,174 XP (acum. 6,363)  ~35-45 min (4-5 dias casuales)
 *      - Nv 14 -> 15: 1,605 XP (acum. 10,800) ~1 semana activa
 *      - Nv 19 -> 20: 2,512 XP (acum. 21,300) meta veterana
 *    Durante directo de Iudex (XP x2) los hitos avanzan al doble de velocidad.
 *
 * 2) ECONOMIA DE CHISPAS (INGRESOS vs SUMIDEROS):
 *    Ingresos (jugador casual, sesiones de 10 min/dia):
 *      - Empujon inicial:                     20 chispas
 *      - Juego activo (10 min):
 *          Cristales (~60 x 1.7 prom.)      ≈ 102 chispas
 *          Monstruos (~42 x 6.2 prom.)      ≈ 260 chispas
 *          Combos (x5/x10)                  ≈  18 chispas
 *          Jefes (~3 x 45 chispas)          ≈ 135 chispas
 *          Subtotal juego activo / 10 min   ≈ 515 chispas (~51/min)
 *      - 3 Misiones diarias + Cofre Diario:   ~165 chispas/dia
 *      - Escalera de racha (7 dias):          15+25+35+45+55+65+100 = 340 chispas/semana
 *      - Subidas de nivel (1 -> 15):          15 + min(nv, 25)*2 => ~410 chispas
 *      - Logros (13 permanentes):             ~1,005 chispas en total
 *      - Eventos semanales / zonas:           +10% a +25% situacional
 *      => Sesion 1 (10 min): ~850-950 chispas (primera mejora en <60s, primera mascota/aspecto en ~2-3m).
 *      => Semana 1 (7 dias x 10 min): ~6,100-6,500 chispas totales.
 *
 *    Sumideros totales:
 *      - 5 Mejoras (Nv 1..5):
 *          Fuerza    25+55+110+195+315 =   700
 *          Vitalidad 25+55+110+195+315 =   700
 *          Agilidad  30+70+135+230+365 =   830
 *          Iman      20+45+90+160+265  =   580
 *          Recarga   35+80+155+260+400 =   930
 *          Total mejoras               = 3,740 chispas (~55% del gasto total)
 *      - Aspectos y mascotas por chispas:
 *          Colores (4)  60+140+190+250 =   640
 *          Sombreros(5) 45+110+150+180+220 = 705
 *          Auras (4)    80+140+170+290 =   680
 *          Mascotas (4) 90+180+240+280 =   790
 *          Total cosmeticos/mascotas   = 2,815 chispas
 *      - Cambio de estilo (Nv 5+):            40 chispas (primera eleccion GRATIS)
 *      => Gran total para completar toda la tienda: 6,555 chispas (~8 dias casuales de 10 min).
 */

const MAPA_RADIO = 1150;
const TICK_MS = 50; // 20 ticks/s
const SNAPSHOT_CADA = 2; // 10 envios/s
const AOI_RADIO = 760;

const MAX_JUGADORES_SALA = 120;
const MAX_CONEXIONES_IP = 16;
const MAX_PAYLOAD_BYTES = 2048;
const MAX_PROYECTILES = 160;
const MAX_CRISTALES_MUNDO = 120;
const MAX_MONSTRUOS_MUNDO = 60;

// Anti-AFK y topes anti-bot por minuto (inalcanzables por un jugador normal, frenan macros/bots)
const AFK_INACTIVO_MS = 45000;
const AFK_DESCONEXION_MS = 300000;
const PAUSA_DESCONEXION_MS = 600000;
const MAX_NIVEL = 9999;
const MAX_XP_JUEGO_POR_MINUTO = 600; // x2 en directo = 1200/min (excluye jefes/misiones/logros/cofre)
const MAX_CRISTALES_POR_MINUTO = 45;
const MAX_KILLS_POR_MINUTO = 28;
const COOLDOWN_SEMBRADO_MS = 300000; // 5 min entre siembras de bienvenida por cuenta

// Estadisticas base del jugador
const JUGADOR_RADIO = 20;
const HP_BASE = 100;
const VELOCIDAD_BASE = 185; // px/s
const ATAQUE_DANIO_BASE = 18;
const ATAQUE_RANGO = 215;
const ATAQUE_CADENCIA_MS = 580;
const IMAN_BASE = 46;
const RESPAWN_MS = 3000;
const INMUNIDAD_RESPAWN_MS = 2200;
const EMOTE_ENFRIAMIENTO_MS = 2400;
const COMBO_VENTANA_MS = 7500;

// Bono cooperativo por jugar cerca de otros jugadores activos
const RADIO_BONO_EQUIPO = 190;
const BONO_EQUIPO_NIVELES = [
    { aliados: 0, xpMult: 1.0, danioMult: 1.0, etiqueta: '' },
    { aliados: 1, xpMult: 1.10, danioMult: 1.05, etiqueta: 'Equipo +10% XP' },
    { aliados: 2, xpMult: 1.18, danioMult: 1.10, etiqueta: 'Equipo +18% XP' },
    { aliados: 3, xpMult: 1.25, danioMult: 1.15, etiqueta: 'Equipo +25% XP' },
];

// Eleccion de estilo de juego al nivel 5
const NIVEL_ESTILO = 5;
const COSTO_CAMBIO_ESTILO = 40;
const COOLDOWN_CAMBIO_ESTILO_MS = 15000;

// Recompensas de sinergia cooperativa, esquive perfecto, rescate y cristal vital
const CURACION_ALIADO_XP = 8;
const CURACION_ALIADO_CHISPAS = 2;
const RESCATE_XP = 14;
const RESCATE_CHISPAS = 4;
const RESCATE_HP_FRAC = 0.55;
const COOLDOWN_RESCATE_MS = 20000;
const COOLDOWN_RESCATADO_MS = 25000;
const ESQUIVE_XP = 8;
const ESQUIVE_CHISPAS = 2;
const ESQUIVE_REDUCCION_CD_MS = 1200;
const RADIO_SALUDO_EQUIPO = 280;
const VENTANA_SALUDO_EQUIPO_MS = 6000;
const COOLDOWN_SALUDO_EQUIPO_MS = 25000;
const SALUDO_EQUIPO_XP = 6;
const SALUDO_EQUIPO_CHISPAS = 2;
const SALUDO_EQUIPO_CURA = 10;
const CRISTAL_VITAL_CURA = 22;
const CRISTAL_VITAL_CURA_ALIADO = 12;
const CRISTAL_VITAL_RADIO_ALIADO = 150;
const DESTELLO_COOP_XP = 5;
const DESTELLO_COOP_CHISPAS = 2;

// Metas en equipo compartidas por toda la sala (rotan solas, con anti-multiboxing y anti-leeching)
const META_EQUIPO_PRIMER_APARICION_MS = 12000;
const META_EQUIPO_PAUSA_MS = 18000;
const META_EQUIPO_DURACION_MS = 120000;
const META_EQUIPO_COOLDOWN_PREMIO_MS = 20000;
const META_EQUIPO_XP = 40;
const META_EQUIPO_CHISPAS = 18;
const META_EQUIPO_CURA = 18;
const METAS_EQUIPO = [
    { id: 'cristales', idx: 0, titulo: 'Cosecha en equipo', desc: 'Recojan cristales entre todos', base: 14, porJugador: 6, max: 48, minAporte: 2 },
    { id: 'monstruos', idx: 1, titulo: 'Defensa del valle', desc: 'Derroten monstruos en equipo', base: 6, porJugador: 3, max: 24, minAporte: 1 },
    { id: 'habilidades', idx: 2, titulo: 'Tormenta chispa', desc: 'Usen Impulso u Onda entre todos', base: 6, porJugador: 3, max: 24, minAporte: 1 },
    { id: 'cooperar', idx: 3, titulo: 'Espíritu unido', desc: 'Curen aliados, saluden o luchen juntos', base: 3, porJugador: 2, max: 14, minAporte: 1, soloConEquipo: true },
];

const ESTILOS = {
    cazador: {
        id: 'cazador',
        nombre: 'Cazador Chispa',
        rol: 'Ofensivo',
        desc: '+18% de daño en ataques y habilidades · +35 de alcance',
        color: '#ff8419',
        danioMult: 1.18,
        rangoExtra: 35,
    },
    guardian: {
        id: 'guardian',
        nombre: 'Guardián del Valle',
        rol: 'Soporte',
        desc: '+35 de vida máxima · -15% daño recibido · Onda cura 50% más y recarga 10% más rápido',
        color: '#34d399',
        hpExtra: 35,
        reduccionDanio: 0.15,
        curacionMult: 1.5,
        radioCuracionExtra: 40,
        cdNovaMult: 0.90,
    },
    explorador: {
        id: 'explorador',
        nombre: 'Explorador Veloz',
        rol: 'Movilidad',
        desc: '+12% velocidad · -15% espera de Impulso · +28 imán · +15% chispas en cristales',
        color: '#38bdf8',
        velMult: 1.12,
        cdImpulsoMult: 0.85,
        imanExtra: 28,
        chispasCristalMult: 1.15,
    },
};

// 5 zonas distintas del valle con identidad visual y bonificacion jugable
const RADIO_PLAZA = 260;
const ZONAS = {
    plaza: {
        id: 'plaza',
        idx: 0,
        nombre: 'Plaza Central',
        efecto: '+60% regeneración · Arena del Jefe',
        color: '#ff8419',
        centro: [0, 0],
        regenMult: 1.6,
    },
    bosque: {
        id: 'bosque',
        idx: 1,
        nombre: 'Bosque Brisa',
        efecto: '+10% velocidad · +20% chispas en cristales',
        color: '#2dd4c5',
        centro: [-500, -470],
        velMult: 1.10,
        chispasCristalMult: 1.20,
    },
    forja: {
        id: 'forja',
        idx: 2,
        nombre: 'Forja Chispa',
        efecto: '+12% daño · +15% XP en monstruos',
        color: '#fb923c',
        centro: [500, -470],
        danioMult: 1.12,
        xpMonstruoMult: 1.15,
    },
    cima: {
        id: 'cima',
        idx: 3,
        nombre: 'Cima Estelar',
        efecto: '-15% recarga · Más Prismas Traviesos',
        color: '#a78bfa',
        centro: [-500, 470],
        cdMult: 0.85,
    },
    lago: {
        id: 'lago',
        idx: 4,
        nombre: 'Lago Cuarzo',
        efecto: '+25% imán y curación · Cristales ricos',
        color: '#38bdf8',
        centro: [500, 470],
        imanMult: 1.25,
        curacionMult: 1.25,
        cristalesRicos: true,
    },
};

// Mini-evento cooperativo entre jefes: ilumina una zona exterior con gemas doradas y Prisma
const DESTELLO_PRIMER_APARICION_MS = 65000;
const DESTELLO_INTERVALO_MS = 52000;
const DESTELLO_DURACION_MS = 26000;
const DESTELLO_PULSO_MS = 5000;
const DESTELLO_RADIO = 160;
const DESTELLO_LLEGADA_XP = 15;
const DESTELLO_LLEGADA_CHISPAS = 6;

const ZONAS_LISTA = [ZONAS.plaza, ZONAS.bosque, ZONAS.forja, ZONAS.cima, ZONAS.lago];

function zonaEnPosicion(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return ZONAS.plaza;
    if (x * x + y * y <= RADIO_PLAZA * RADIO_PLAZA) return ZONAS.plaza;
    if (x < 0 && y < 0) return ZONAS.bosque;
    if (x >= 0 && y < 0) return ZONAS.forja;
    if (x < 0 && y >= 0) return ZONAS.cima;
    return ZONAS.lago;
}

// Eventos semanales rotativos (cambian automaticamente cada lunes 00:00 hora de Bolivia)
const EVENTOS_SEMANALES = [
    {
        id: 'fiebre_cristales',
        nombre: 'Lluvia Cristalina',
        desc: '+30% chispas en cristales y más gemas medianas en el valle',
        etiquetaCorta: 'Lluvia Cristalina (+30% ✨)',
        chispasCristalMult: 1.30,
        probCristalRico: 0.36,
    },
    {
        id: 'caza_prismas',
        nombre: 'Caza de Prismas',
        desc: 'Hasta 4 Prismas Traviesos activos y +25% XP y chispas al atraparlos',
        etiquetaCorta: 'Caza de Prismas (+25% premio)',
        maxPrismas: 4,
        prismaMult: 1.25,
    },
    {
        id: 'energia_total',
        nombre: 'Sobrecarga Chispa',
        desc: '-20% espera de habilidades y +20% daño en Impulso y Onda',
        etiquetaCorta: 'Sobrecarga (-20% recarga)',
        cdMult: 0.80,
        danioHabMult: 1.20,
    },
    {
        id: 'colosos_unidos',
        nombre: 'Cazacolosos',
        desc: 'El Jefe Gigante aparece 25% más rápido y da +35% XP y chispas',
        etiquetaCorta: 'Cazacolosos (+35% jefe)',
        jefeIntervaloMult: 0.75,
        jefeRecompensaMult: 1.35,
    },
];

function eventoSemanalParaSemana(claveSemana) {
    const m = /^(\d{4})-W(\d{2})$/.exec(String(claveSemana || ''));
    if (!m) return EVENTOS_SEMANALES[0];
    const anio = Number(m[1]);
    const sem = Number(m[2]);
    const idx = Math.abs(anio * 53 + sem) % EVENTOS_SEMANALES.length;
    return EVENTOS_SEMANALES[idx];
}

// Habilidades
const HABILIDADES = {
    impulso: {
        id: 'impulso',
        nombre: 'Impulso',
        enfriamientoMs: 4500,
        duracionMs: 340,
        multiplicadorVelocidad: 2.55,
        inmunidadMs: 400,
        multiplicadorDanio: 1.55,
        radioImpacto: 56,
    },
    nova: {
        id: 'nova',
        nombre: 'Onda Chispa',
        enfriamientoMs: 9000,
        radio: 195,
        multiplicadorDanio: 2.35,
        curacionAliado: 24,
        curacionPropia: 12,
        radioCuracion: 220,
    },
};

// Mejoras pequenas y con tope (nivel 0 a 5, total equilibrado = 3,740 chispas)
const MEJORAS = {
    fuerza: {
        id: 'fuerza',
        nombre: 'Fuerza',
        desc: '+6% de daño por nivel',
        maxNivel: 5,
        costos: [25, 55, 110, 195, 315],
        porNivel: 0.06,
    },
    vitalidad: {
        id: 'vitalidad',
        nombre: 'Vitalidad',
        desc: '+14 de vida máxima por nivel',
        maxNivel: 5,
        costos: [25, 55, 110, 195, 315],
        porNivel: 14,
    },
    agilidad: {
        id: 'agilidad',
        nombre: 'Agilidad',
        desc: '+3% de velocidad por nivel',
        maxNivel: 5,
        costos: [30, 70, 135, 230, 365],
        porNivel: 0.03,
    },
    iman: {
        id: 'iman',
        nombre: 'Imán',
        desc: '+12 de alcance para cristales',
        maxNivel: 5,
        costos: [20, 45, 90, 160, 265],
        porNivel: 12,
    },
    recarga: {
        id: 'recarga',
        nombre: 'Recarga',
        desc: '-4% espera de habilidades',
        maxNivel: 5,
        costos: [35, 80, 155, 260, 400],
        porNivel: 0.04,
    },
};

// Catalogo de aspectos desbloqueables (orden compartido exactamente con js/juego/arte.js)
const ASPECTOS = {
    color: [
        { id: 'turquesa', nombre: 'Turquesa Chispa', hex: '#2dd4c5', hex2: '#0f766e', req: { tipo: 'gratis' } },
        { id: 'naranja', nombre: 'Naranja Iudex', hex: '#ff8419', hex2: '#c2410c', req: { tipo: 'gratis' } },
        { id: 'coral', nombre: 'Coral Vivo', hex: '#fb7185', hex2: '#be123c', req: { tipo: 'chispas', valor: 60 } },
        { id: 'menta', nombre: 'Menta Andina', hex: '#34d399', hex2: '#047857', req: { tipo: 'nivel', valor: 3 } },
        { id: 'amatista', nombre: 'Amatista', hex: '#a78bfa', hex2: '#6d28d9', req: { tipo: 'chispas', valor: 140 } },
        { id: 'cielo', nombre: 'Cielo Altiplano', hex: '#38bdf8', hex2: '#0369a1', req: { tipo: 'nivel', valor: 6 } },
        { id: 'obsidiana', nombre: 'Obsidiana Neón', hex: '#334155', hex2: '#ff8419', req: { tipo: 'nivel', valor: 10 } },
        { id: 'oro_vivo', nombre: 'Oro en Vivo', hex: '#fbbf24', hex2: '#b45309', req: { tipo: 'directo', texto: 'Juega mientras Iudex está en vivo' } },
        { id: 'rubi', nombre: 'Rubí Andino', hex: '#f43f5e', hex2: '#9f1239', req: { tipo: 'chispas', valor: 190 } },
        { id: 'aurora', nombre: 'Aurora Polar', hex: '#22d3ee', hex2: '#7c3aed', req: { tipo: 'nivel', valor: 8 } },
        { id: 'esmeralda', nombre: 'Jade Vivo', hex: '#10b981', hex2: '#065f46', req: { tipo: 'chispas', valor: 250 } },
        { id: 'galaxia', nombre: 'Noche Estelar', hex: '#6366f1', hex2: '#1e1b4b', req: { tipo: 'nivel', valor: 14 } },
    ],
    sombrero: [
        { id: 'ninguno', nombre: 'Sin sombrero', req: { tipo: 'gratis' } },
        { id: 'hoja', nombre: 'Brote Verde', req: { tipo: 'chispas', valor: 45 } },
        { id: 'antena', nombre: 'Antena Estelar', req: { tipo: 'nivel', valor: 2 } },
        { id: 'chullo', nombre: 'Gorro Andino', req: { tipo: 'chispas', valor: 110 } },
        { id: 'boina', nombre: 'Boina Artista', req: { tipo: 'nivel', valor: 5 } },
        { id: 'casco', nombre: 'Casco Espacial', req: { tipo: 'chispas', valor: 220 } },
        { id: 'corona_directo', nombre: 'Corona del Directo', req: { tipo: 'directo_jefe', texto: 'Vence al Coloso Dorado en directo' } },
        { id: 'bandana', nombre: 'Pañuelo Chispa', req: { tipo: 'racha', valor: 3, texto: 'Alcanza 3 días de racha' } },
        { id: 'auriculares', nombre: 'Audífonos Gamer', req: { tipo: 'chispas', valor: 150 } },
        { id: 'mago', nombre: 'Sombrero Místico', req: { tipo: 'nivel', valor: 7 } },
        { id: 'flor', nombre: 'Flor de Kantuta', req: { tipo: 'chispas', valor: 180 } },
        { id: 'visera', nombre: 'Visera Neón', req: { tipo: 'nivel', valor: 11 } },
    ],
    aura: [
        { id: 'ninguna', nombre: 'Sin aura', req: { tipo: 'gratis' } },
        { id: 'brisa', nombre: 'Brisa Turquesa', req: { tipo: 'chispas', valor: 80 } },
        { id: 'chispas', nombre: 'Chispas Naranja', req: { tipo: 'nivel', valor: 4 } },
        { id: 'estelar', nombre: 'Anillo Estelar', req: { tipo: 'chispas', valor: 170 } },
        { id: 'prisma', nombre: 'Pulso Prisma', req: { tipo: 'nivel', valor: 8 } },
        { id: 'halo_dorado', nombre: 'Halo Dorado', req: { tipo: 'directo_jefe', texto: 'Vence al Coloso Dorado en directo' } },
        { id: 'solar', nombre: 'Aura Solar', req: { tipo: 'racha', valor: 7, texto: 'Alcanza 7 días de racha' } },
        { id: 'petalos', nombre: 'Brisa de Pétalos', req: { tipo: 'chispas', valor: 140 } },
        { id: 'relampago', nombre: 'Arco Eléctrico', req: { tipo: 'nivel', valor: 10 } },
        { id: 'constelacion', nombre: 'Órbita Cósmica', req: { tipo: 'chispas', valor: 290 } },
    ],
    // Cada mascota aporta un pequeno efecto pasivo equilibrado (sin romper el balance)
    mascota: [
        { id: 'ninguna', nombre: 'Sin mascota', efectoTexto: 'Sin efecto pasivo', efecto: {}, req: { tipo: 'gratis' } },
        { id: 'polilla', nombre: 'Luciernaguita', efectoTexto: '+16 de imán para cristales', efecto: { imanExtra: 16 }, req: { tipo: 'chispas', valor: 90 } },
        { id: 'cubo', nombre: 'Cubo Píxel', efectoTexto: '+5% de daño en ataques', efecto: { danioMult: 1.05 }, req: { tipo: 'nivel', valor: 4 } },
        { id: 'estrella', nombre: 'Estrellita', efectoTexto: '+6% de XP en cristales y monstruos', efecto: { xpMult: 1.06 }, req: { tipo: 'chispas', valor: 180 } },
        { id: 'gota', nombre: 'Gota de Cuarzo', efectoTexto: '+1.2 vida/s de regeneración', efecto: { regenExtra: 1.2 }, req: { tipo: 'nivel', valor: 7 } },
        { id: 'fenix', nombre: 'Chispa Fénix', efectoTexto: '+15 vida máxima y +5% chispas en cristales', efecto: { hpExtra: 15, chispasCristalMult: 1.05 }, req: { tipo: 'nivel', valor: 12 } },
        { id: 'cometa', nombre: 'Mini Cometa', efectoTexto: '+5% velocidad de movimiento', efecto: { velMult: 1.05 }, req: { tipo: 'chispas', valor: 240 } },
        { id: 'buhito', nombre: 'Buhito Andino', efectoTexto: '-6% espera de habilidades', efecto: { cdMult: 0.94 }, req: { tipo: 'chispas', valor: 280 } },
    ],
};

// Escalera de recompensas de racha diaria (7 dias, hora de Bolivia)
const RACHA_RECOMPENSAS = [
    { dia: 1, chispas: 15, xp: 0, etiqueta: '+15 ✨' },
    { dia: 2, chispas: 25, xp: 25, etiqueta: '+25 ✨ · +25 XP' },
    { dia: 3, chispas: 35, xp: 50, aspecto: { cat: 'sombrero', id: 'bandana', nombre: 'Pañuelo Chispa' }, etiqueta: '+35 ✨ · Pañuelo' },
    { dia: 4, chispas: 45, xp: 65, etiqueta: '+45 ✨ · +65 XP' },
    { dia: 5, chispas: 55, xp: 85, etiqueta: '+55 ✨ · +85 XP' },
    { dia: 6, chispas: 65, xp: 110, etiqueta: '+65 ✨ · +110 XP' },
    { dia: 7, chispas: 100, xp: 150, aspecto: { cat: 'aura', id: 'solar', nombre: 'Aura Solar' }, etiqueta: '+100 ✨ · Aura Solar' },
];

// Bono automatico al completar las 3 misiones diarias del dia
const COFRE_DIARIO = {
    chispas: 60,
    xp: 120,
};

// Emotes y frases fijas seguras (sin chat libre)
const EMOTES = [
    { id: 'hola', texto: '¡Hola!' },
    { id: 'jefe', texto: '¡A por el jefe!' },
    { id: 'equipo', texto: '¡Buen equipo!' },
    { id: 'gg', texto: '¡GG!' },
    { id: 'cuidado', texto: '¡Cuidado!' },
    { id: 'gracias', texto: '¡Gracias!' },
    { id: 'iudex', texto: '¡Vamos Iudex!' },
    { id: 'jaja', texto: '¡Jaja!' },
];

const EMOTES_MAP = new Map(EMOTES.map((e) => [e.id, e]));

// Logros permanentes
const LOGROS = [
    { id: 'primer_cristal', titulo: 'Primer Destello', desc: 'Recoge tu primer cristal', campo: 'cristales', meta: 1, xp: 25, chispas: 15 },
    { id: 'cazador_novato', titulo: 'Defensor del Valle', desc: 'Derrota 15 monstruos', campo: 'monstruos', meta: 15, xp: 60, chispas: 35 },
    { id: 'cazador_pro', titulo: 'Guardián Chispa', desc: 'Derrota 100 monstruos', campo: 'monstruos', meta: 100, xp: 180, chispas: 90 },
    { id: 'caza_prisma', titulo: 'Cazador de Prismas', desc: 'Atrapa 3 Prismas Traviesos', campo: 'prismas', meta: 3, xp: 110, chispas: 65 },
    { id: 'recolector', titulo: 'Imán de Prismas', desc: 'Recoge 200 cristales', campo: 'cristales', meta: 200, xp: 140, chispas: 70 },
    { id: 'vencedor_jefe', titulo: 'Cazacolosos', desc: 'Ayuda a derrotar a un Jefe Gigante', campo: 'jefes', meta: 1, xp: 120, chispas: 60 },
    { id: 'heroe_directo', titulo: 'Héroe del Directo', desc: 'Derrota al Coloso Dorado mientras Iudex está en vivo', campo: 'jefesDorados', meta: 1, xp: 250, chispas: 120 },
    { id: 'companero', titulo: 'Buen Compañero', desc: 'Cura a aliados 10 veces con Onda Chispa', campo: 'curaciones', meta: 10, xp: 90, chispas: 50 },
    { id: 'estilo_propio', titulo: 'Estilo Propio', desc: 'Elige tu estilo de juego al nivel 5', campo: 'tieneEstilo', meta: 1, xp: 80, chispas: 45 },
    { id: 'espiritu_equipo', titulo: 'Espíritu de Equipo', desc: 'Derrota 25 monstruos luchando cerca de aliados', campo: 'killsEquipo', meta: 25, xp: 120, chispas: 65 },
    { id: 'racha_3', titulo: 'Constante', desc: 'Alcanza una racha de 3 días seguidos', campo: 'mejorRacha', meta: 3, xp: 100, chispas: 55 },
    { id: 'racha_7', titulo: 'Leyenda Diaria', desc: 'Alcanza una racha de 7 días seguidos', campo: 'mejorRacha', meta: 7, xp: 260, chispas: 130 },
    { id: 'nivel_10', titulo: 'Chispín Veterano', desc: 'Alcanza el nivel 10', campo: 'nivel', meta: 10, xp: 200, chispas: 100 },
    { id: 'viajero_valle', titulo: 'Viajero del Valle', desc: 'Explora las 5 zonas del mapa', campo: 'zonasExploradas', meta: 5, xp: 100, chispas: 55 },
    { id: 'combo_10', titulo: 'Imparable', desc: 'Alcanza un combo ×10', campo: 'mejorCombo', meta: 10, xp: 130, chispas: 70 },
    { id: 'caza_destello', titulo: 'Buscador de Destellos', desc: 'Participa en 3 Destellos de Zona', campo: 'destellos', meta: 3, xp: 120, chispas: 65 },
    { id: 'cazacolosos_pro', titulo: 'Maestro Cazacolosos', desc: 'Derrota 5 Jefes Gigantes', campo: 'jefes', meta: 5, xp: 220, chispas: 110 },
    { id: 'cofre_3', titulo: 'Fiel al Valle', desc: 'Abre 3 Cofres Diarios', campo: 'cofresDiarios', meta: 3, xp: 200, chispas: 100 },
    { id: 'esquive_pro', titulo: 'Reflejos Chispa', desc: 'Logra 10 esquives perfectos con Impulso', campo: 'esquives', meta: 10, xp: 130, chispas: 70 },
    { id: 'saludo_equipo', titulo: 'Alma Social', desc: 'Haz 5 saludos en equipo con emotes', campo: 'saludosEquipo', meta: 5, xp: 100, chispas: 55 },
    { id: 'meta_equipo', titulo: 'Fuerza Unida', desc: 'Completa 3 Metas en Equipo con la sala', campo: 'metasEquipo', meta: 3, xp: 130, chispas: 70 },
    { id: 'nivel_15', titulo: 'Leyenda del Valle', desc: 'Alcanza el nivel 15', campo: 'nivel', meta: 15, xp: 320, chispas: 160 },
];

// Plantillas de misiones diarias (3 distintas cada dia segun hora de Bolivia)
const MISIONES_PLANTILLAS = [
    { id: 'cristales', titulo: 'Recoge cristales', campo: 'cristales', meta: 20, xp: 75, chispas: 35 },
    { id: 'monstruos', titulo: 'Derrota monstruos', campo: 'monstruos', meta: 12, xp: 85, chispas: 40 },
    { id: 'habilidades', titulo: 'Usa habilidades', campo: 'habilidades', meta: 10, xp: 60, chispas: 30 },
    { id: 'jefe_danio', titulo: 'Golpea al Jefe Gigante', campo: 'jefeGolpes', meta: 8, xp: 110, chispas: 55 },
    { id: 'xp_dia', titulo: 'Gana experiencia', campo: 'xp', meta: 180, xp: 80, chispas: 40 },
    { id: 'emotes', titulo: 'Saluda con emotes', campo: 'emotes', meta: 3, xp: 45, chispas: 25 },
    { id: 'zonas', titulo: 'Explora zonas del valle', campo: 'zonas', meta: 3, xp: 75, chispas: 35 },
    { id: 'combos', titulo: 'Logra combos ×3', campo: 'combo3', meta: 2, xp: 85, chispas: 40 },
    { id: 'cristales_esp', titulo: 'Recoge gemas especiales', campo: 'cristalesEspeciales', meta: 6, xp: 90, chispas: 45 },
    { id: 'destello_dia', titulo: 'Participa en Destellos de Zona', campo: 'destellos', meta: 2, xp: 100, chispas: 45 },
    { id: 'esquives', titulo: 'Esquiva ataques con Impulso', campo: 'esquives', meta: 2, xp: 85, chispas: 40 },
];

// 5 tipos de monstruos originales con comportamientos distintos
const MONSTRUOS = {
    brumita: {
        tipo: 'brumita',
        nombre: 'Brumita',
        radio: 18,
        hp: 40,
        velocidad: 96,
        danio: 10,
        xp: 16,
        chispas: 3,
        rangoAgro: 290,
        cristalesDrop: 1,
        serpentea: true,
    },
    espino: {
        tipo: 'espino',
        nombre: 'Espino',
        radio: 23,
        hp: 78,
        velocidad: 72,
        danio: 15,
        xp: 28,
        chispas: 6,
        rangoAgro: 300,
        cristalesDrop: 2,
        embiste: true,
        cargaMs: 650,
        embestidaMs: 420,
        velocidadEmbestida: 270,
        cdEspecialMs: 3600,
    },
    vortice: {
        tipo: 'vortice',
        nombre: 'Vórtice',
        radio: 21,
        hp: 66,
        velocidad: 82,
        danio: 13,
        xp: 32,
        chispas: 7,
        rangoAgro: 350,
        dispara: true,
        cadenciaDisparoMs: 2200,
        cristalesDrop: 2,
    },
    centinela: {
        tipo: 'centinela',
        nombre: 'Centinela',
        radio: 30,
        hp: 170,
        velocidad: 58,
        danio: 20,
        xp: 60,
        chispas: 14,
        rangoAgro: 320,
        cristalesDrop: 3,
        golpeArea: true,
        radioGolpe: 95,
        avisoGolpeMs: 950,
        danioGolpe: 24,
        cdEspecialMs: 4400,
    },
    prisma: {
        tipo: 'prisma',
        nombre: 'Prisma Travieso',
        radio: 18,
        hp: 64,
        velocidad: 132,
        danio: 0,
        xp: 48,
        chispas: 18,
        rangoAgro: 260,
        cristalesDrop: 5,
        huye: true,
    },
};

// Jefe gigante
const JEFE_INTERVALO_MS = 150000; // cada 2m30s
const JEFE_PRIMER_APARICION_MS = 45000; // primer jefe tras adaptarse al movimiento y habilidades
const JEFE_CONFIG = {
    radio: 64,
    hpBase: 550,
    hpPorJugador: 420,
    avisoPrevioSeg: 10,
    velocidad: 64,
    danioContacto: 22,
    danioOnda: 28,
    radioOnda: 245,
    avisoOndaMs: 1200,
    radioMeteoro: 74,
    avisoMeteoroMs: 1200,
    danioMeteoro: 25,
    avisoEmbestidaMs: 1050,
    duracionEmbestidaMs: 680,
    velocidadEmbestida: 350,
    danioEmbestida: 27,
    anchoEmbestida: 78,
    cicloAtaqueMs: 4100,
    xpRecompensa: 180,
    chispasRecompensa: 45,
    xpDoradoExtra: 80,
    chispasDoradoExtra: 35,
    cristalesDrop: 18,
};

function xpParaSiguienteNivel(nivel) {
    const n = Math.max(1, Math.floor(nivel));
    return Math.round(85 + (n - 1) * 52 + Math.pow(n - 1, 1.5) * 18);
}

function recompensaNivelChispas(nivel) {
    return 15 + Math.min(Math.max(1, Math.floor(nivel)), 25) * 2;
}

function recompensaRacha(dia) {
    const idx = Math.max(0, Math.min(RACHA_RECOMPENSAS.length - 1, Math.floor(Number(dia) || 1) - 1));
    return RACHA_RECOMPENSAS[idx];
}

/** Devuelve el premio de racha de mañana sin prometer aspectos ya desbloqueados. */
function siguienteRachaCuenta(cuenta) {
    const actual = Number(cuenta && cuenta.racha && cuenta.racha.actual) || 1;
    const base = recompensaRacha(Math.min(7, actual + 1));
    if (base.aspecto && cuenta && cuenta.desbloqueados) {
        const lista = cuenta.desbloqueados[base.aspecto.cat];
        if (Array.isArray(lista) && lista.includes(base.aspecto.id)) {
            const etiqueta = base.xp > 0 ? `+${base.chispas} ✨ · +${base.xp} XP` : `+${base.chispas} ✨`;
            return { dia: base.dia, chispas: base.chispas, xp: base.xp, etiqueta };
        }
    }
    return base;
}

/** Construye el aviso compacto de racha diaria compartido por bienvenida y cambio de día. */
function formatearAvisoRacha(cuenta, cambio) {
    const manana = siguienteRachaCuenta(cuenta);
    const partes = [`¡Racha ${cuenta.racha.actual}d! +${cambio.bonoRacha} ✨`];
    if (cambio.bonoRachaXp) partes.push(`+${cambio.bonoRachaXp} XP`);
    if (cambio.aspectoRacha) partes.push(cambio.aspectoRacha);
    partes.push(`Mañana: ${manana.etiqueta}`);
    return partes.join(' · ');
}

function aspectoPorId(categoria, id) {
    if (typeof categoria !== 'string' || !Object.prototype.hasOwnProperty.call(ASPECTOS, categoria)) {
        return null;
    }
    const lista = ASPECTOS[categoria];
    if (!Array.isArray(lista)) return null;
    return lista.find((a) => a.id === id) || null;
}

/**
 * Sincroniza los aspectos que corresponden al nivel (y opcionalmente a la racha)
 * para que aparezcan desbloqueados al instante sin obligar a adivinar qué es gratis.
 */
function sincronizarDesbloqueosProgreso(cuenta, incluirRacha = false) {
    const nuevos = [];
    if (!cuenta || !cuenta.desbloqueados) return nuevos;
    const nivel = Number(cuenta.nivel) || 1;
    const mejorRacha = Number(cuenta.racha && cuenta.racha.mejor) || 1;
    for (const [cat, lista] of Object.entries(ASPECTOS)) {
        const tiene = cuenta.desbloqueados[cat];
        if (!Array.isArray(tiene)) continue;
        for (const asp of lista) {
            if (tiene.includes(asp.id)) continue;
            const cumpleNivel = asp.req.tipo === 'nivel' && nivel >= asp.req.valor;
            const cumpleRacha = incluirRacha && asp.req.tipo === 'racha' && mejorRacha >= asp.req.valor;
            if (cumpleNivel || cumpleRacha) {
                tiene.push(asp.id);
                nuevos.push({ cat, id: asp.id, nombre: asp.nombre });
            }
        }
    }
    return nuevos;
}

/** Resumen autoritativo de atributos base (mejoras + estilo Nv.5 + mascota equipada). */
function atributosBaseCuenta(cuenta) {
    const mejoras = (cuenta && cuenta.mejoras) || {};
    const estilo = cuenta && typeof cuenta.estilo === 'string' && Object.prototype.hasOwnProperty.call(ESTILOS, cuenta.estilo)
        ? ESTILOS[cuenta.estilo]
        : null;
    const mascId = cuenta && cuenta.equipado ? cuenta.equipado.mascota : 'ninguna';
    const mascDef = ASPECTOS.mascota.find((m) => m.id === mascId);
    const masc = (mascDef && mascDef.efecto) || {};

    const maxHp = HP_BASE
        + (mejoras.vitalidad || 0) * MEJORAS.vitalidad.porNivel
        + (estilo ? (estilo.hpExtra || 0) : 0)
        + (masc.hpExtra || 0);
    const danio = Math.round(
        ATAQUE_DANIO_BASE
        * (1 + (mejoras.fuerza || 0) * MEJORAS.fuerza.porNivel)
        * (estilo ? (estilo.danioMult || 1) : 1)
        * (masc.danioMult || 1)
    );
    const velocidad = Math.round(
        VELOCIDAD_BASE
        * (1 + (mejoras.agilidad || 0) * MEJORAS.agilidad.porNivel)
        * (estilo ? (estilo.velMult || 1) : 1)
        * (masc.velMult || 1)
    );
    const iman = IMAN_BASE
        + (mejoras.iman || 0) * MEJORAS.iman.porNivel
        + (estilo ? (estilo.imanExtra || 0) : 0)
        + (masc.imanExtra || 0);
    const multRecarga = (1 - (mejoras.recarga || 0) * MEJORAS.recarga.porNivel) * (masc.cdMult || 1);
    const recargaPct = Math.max(0, Math.round((1 - multRecarga) * 100));

    return { danio, maxHp, velocidad, iman, recargaPct };
}

function catalogoPublico(eventoSemanal = null) {
    return {
        mapaRadio: MAPA_RADIO,
        radioPlaza: RADIO_PLAZA,
        habilidades: {
            impulso: { nombre: HABILIDADES.impulso.nombre, enfriamientoMs: HABILIDADES.impulso.enfriamientoMs },
            nova: { nombre: HABILIDADES.nova.nombre, enfriamientoMs: HABILIDADES.nova.enfriamientoMs },
        },
        mejoras: Object.values(MEJORAS),
        estilos: Object.values(ESTILOS).map(({ id, nombre, rol, desc, color }) => ({ id, nombre, rol, desc, color })),
        nivelEstilo: NIVEL_ESTILO,
        costoCambioEstilo: COSTO_CAMBIO_ESTILO,
        zonas: ZONAS_LISTA.map(({ id, idx, nombre, efecto, color }) => ({ id, idx, nombre, efecto, color })),
        bonoEquipo: BONO_EQUIPO_NIVELES,
        metasEquipo: METAS_EQUIPO.map(({ id, idx, titulo, desc, minAporte }) => ({
            id,
            idx,
            titulo,
            desc,
            minAporte,
            xp: META_EQUIPO_XP,
            chispas: META_EQUIPO_CHISPAS,
        })),
        eventoSemanal: eventoSemanal || EVENTOS_SEMANALES[0],
        aspectos: ASPECTOS,
        emotes: EMOTES,
        logros: LOGROS.map(({ id, titulo, desc, campo, meta, xp, chispas }) => ({ id, titulo, desc, campo, meta, xp, chispas })),
        rachaRecompensas: RACHA_RECOMPENSAS,
        cofreDiario: COFRE_DIARIO,
    };
}

module.exports = {
    MAPA_RADIO,
    RADIO_PLAZA,
    TICK_MS,
    SNAPSHOT_CADA,
    AOI_RADIO,
    MAX_JUGADORES_SALA,
    MAX_CONEXIONES_IP,
    MAX_PAYLOAD_BYTES,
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
    EVENTOS_SEMANALES,
    HABILIDADES,
    MEJORAS,
    ASPECTOS,
    RACHA_RECOMPENSAS,
    COFRE_DIARIO,
    EMOTES,
    EMOTES_MAP,
    LOGROS,
    MISIONES_PLANTILLAS,
    MONSTRUOS,
    JEFE_INTERVALO_MS,
    JEFE_PRIMER_APARICION_MS,
    JEFE_CONFIG,
    xpParaSiguienteNivel,
    recompensaNivelChispas,
    recompensaRacha,
    siguienteRachaCuenta,
    formatearAvisoRacha,
    aspectoPorId,
    sincronizarDesbloqueosProgreso,
    atributosBaseCuenta,
    zonaEnPosicion,
    eventoSemanalParaSemana,
    catalogoPublico,
};
