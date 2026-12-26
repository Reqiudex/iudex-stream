// Arte original dibujado en Canvas 2D para Valle Chispa (criaturas, monstruos, jefes y 5 zonas del valle).
// Todas las primitivas geométricas validan radios positivos y números finitos, sin shadowBlur para mantener 60 FPS en móvil.
(() => {
    'use strict';

    // El orden de COLORES, SOMBREROS, AURAS y MASCOTAS debe coincidir exactamente con servidor-juego/constantes.js
    const COLORES = [
        { id: 'turquesa', hex: '#2dd4c5', hex2: '#0f766e', brillo: '#99f6e4' },
        { id: 'naranja', hex: '#ff8419', hex2: '#c2410c', brillo: '#fed7aa' },
        { id: 'coral', hex: '#fb7185', hex2: '#be123c', brillo: '#fecdd3' },
        { id: 'menta', hex: '#34d399', hex2: '#047857', brillo: '#a7f3d0' },
        { id: 'amatista', hex: '#a78bfa', hex2: '#6d28d9', brillo: '#ddd6fe' },
        { id: 'cielo', hex: '#38bdf8', hex2: '#0369a1', brillo: '#bae6fd' },
        { id: 'obsidiana', hex: '#334155', hex2: '#ff8419', brillo: '#94a3b8' },
        { id: 'oro_vivo', hex: '#fbbf24', hex2: '#b45309', brillo: '#fef08a' },
        { id: 'rubi', hex: '#f43f5e', hex2: '#9f1239', brillo: '#fda4af' },
        { id: 'aurora', hex: '#22d3ee', hex2: '#7c3aed', brillo: '#a5f3fc' },
        { id: 'esmeralda', hex: '#10b981', hex2: '#065f46', brillo: '#6ee7b7' },
        { id: 'galaxia', hex: '#6366f1', hex2: '#1e1b4b', brillo: '#c7d2fe' },
    ];

    const SOMBREROS = [
        'ninguno', 'hoja', 'antena', 'chullo', 'boina', 'casco', 'corona_directo', 'bandana',
        'auriculares', 'mago', 'flor', 'visera',
    ];
    const AURAS = [
        'ninguna', 'brisa', 'chispas', 'estelar', 'prisma', 'halo_dorado', 'solar',
        'petalos', 'relampago', 'constelacion',
    ];
    const MASCOTAS = [
        'ninguna', 'polilla', 'cubo', 'estrella', 'gota', 'fenix',
        'cometa', 'buhito',
    ];

    // Decoración determinista de las 4 zonas exteriores (filtrada por vista de cámara para 60 FPS)
    const ARBOLES_BOSQUE = [
        [-760, -340, 26], [-690, -640, 31], [-360, -720, 28], [-255, -420, 22],
        [-565, -245, 23], [-830, -550, 25], [-415, -295, 20], [-610, -780, 24],
    ];
    const ROCAS_FORJA = [
        [310, -365, 20], [725, -355, 25], [690, -650, 27], [385, -725, 23],
        [840, -515, 22], [535, -250, 19], [610, -790, 21],
    ];
    const PILARES_CIMA = [
        [-750, 355, 22], [-690, 660, 26], [-355, 725, 24], [-265, 420, 20],
        [-540, 265, 20], [-830, 520, 23], [-600, 785, 21],
    ];
    const DETALLES_LAGO = [
        [340, 375, 0], [670, 350, 1], [695, 615, 0], [370, 665, 1],
        [590, 290, 0], [805, 495, 1], [470, 745, 0],
    ];
    const ESTRELLAS_CIMA = [
        [-575, 415, 4.8], [-500, 448, 5.5], [-430, 422, 4.4],
        [-462, 515, 5.0], [-548, 518, 4.6], [-505, 388, 3.8],
    ];
    const CAMINOS_ZONAS = [
        { dx: -0.707, dy: -0.707, col: 'rgba(45, 212, 197, 0.24)' },
        { dx: 0.707, dy: -0.707, col: 'rgba(251, 146, 60, 0.24)' },
        { dx: -0.707, dy: 0.707, col: 'rgba(167, 139, 250, 0.24)' },
        { dx: 0.707, dy: 0.707, col: 'rgba(56, 189, 248, 0.24)' },
    ];
    const ESTRELLAS_VACIO = [
        [-1320, -680, 2.2], [-1260, 140, 1.8], [-1190, 760, 2.4], [-720, -1240, 2.0],
        [180, -1290, 2.5], [840, -1120, 1.9], [1290, -520, 2.3], [1280, 240, 2.1],
        [1140, 860, 2.4], [460, 1270, 1.8], [-290, 1290, 2.2], [-960, 1080, 2.0],
    ];
    const FOCOS_BIOMA = [
        [-500, -470, 'rgba(45, 212, 197, 0.14)', 'rgba(45, 212, 197, 0)'],
        [500, -470, 'rgba(255, 132, 25, 0.14)', 'rgba(255, 132, 25, 0)'],
        [-500, 470, 'rgba(167, 139, 250, 0.15)', 'rgba(167, 139, 250, 0)'],
        [500, 470, 'rgba(56, 189, 248, 0.15)', 'rgba(56, 189, 248, 0)'],
    ];
    const DASH_VACIO = [];
    const DASH_14_14 = [14, 14];
    const DASH_14_10 = [14, 10];
    const DASH_14_8 = [14, 8];
    const DASH_12_10 = [12, 10];
    const DASH_12_8 = [12, 8];
    const DASH_10_10 = [10, 10];
    const DASH_9_6 = [9, 6];
    const DASH_8_12 = [8, 12];
    const DASH_7_5 = [7, 5];
    const DASH_6_12 = [6, 12];

    // Cachés ligeras ligadas a cada contexto Canvas 2D (evitan recrear gradientes y medir texto a 60 FPS)
    const cacheGradPorCtx = typeof WeakMap === 'function' ? new WeakMap() : null;
    const cacheTextoPorCtx = typeof WeakMap === 'function' ? new WeakMap() : null;
    const cacheTerreno = { canvas: null, ctx: null, tam: 1024, radMapa: 0, enVivo: null };
    const cacheMinimapa = { canvas: null, ctx: null, r: 0, enVivo: null, radMapa: 0, tam: 0 };

    function mapaDeCtx(weak, ctx) {
        if (!weak || !ctx || typeof ctx !== 'object' || typeof Map !== 'function') return null;
        let m = weak.get(ctx);
        if (!m) {
            m = new Map();
            weak.set(ctx, m);
        }
        return m;
    }

    function guardarEnCache(mapa, clave, valor, limite) {
        if (!mapa) return;
        if (mapa.size >= limite) {
            const primero = mapa.keys().next().value;
            if (primero !== undefined) mapa.delete(primero);
        }
        mapa.set(clave, valor);
    }

    function medirTexto(ctx, fuente, texto) {
        ctx.font = fuente;
        const mapa = mapaDeCtx(cacheTextoPorCtx, ctx);
        const clave = `${fuente}|${texto}`;
        if (mapa && mapa.has(clave)) return mapa.get(clave);
        const w = typeof ctx.measureText === 'function' ? ctx.measureText(texto).width : String(texto).length * 7;
        guardarEnCache(mapa, clave, w, 256);
        return w;
    }

    function gradRadialCache(ctx, clave, x0, y0, r0, x1, y1, r1, paradas, respaldo) {
        const mapa = mapaDeCtx(cacheGradPorCtx, ctx);
        if (mapa && mapa.has(clave)) return mapa.get(clave);
        const g = gradRadialSeguro(ctx, x0, y0, r0, x1, y1, r1, paradas, respaldo);
        if (g !== respaldo) guardarEnCache(mapa, clave, g, 128);
        return g;
    }

    function gradLinealCache(ctx, clave, x0, y0, x1, y1, paradas, respaldo) {
        const mapa = mapaDeCtx(cacheGradPorCtx, ctx);
        if (mapa && mapa.has(clave)) return mapa.get(clave);
        const g = gradLinealSeguro(ctx, x0, y0, x1, y1, paradas, respaldo);
        if (g !== respaldo) guardarEnCache(mapa, clave, g, 128);
        return g;
    }

    function colorSeguro(hex, respaldo = '#fde047') {
        return typeof hex === 'string' && /^#[0-9a-f]{3,8}$/i.test(hex) ? hex : respaldo;
    }

    function textoSeguroCanvas(valor, maxLen = 28) {
        return String(valor || '')
            .replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, '')
            .slice(0, maxLen);
    }

    function indiceDe(lista, id) {
        const i = lista.indexOf(id);
        return i >= 0 ? i : 0;
    }

    function indiceColor(id) {
        const i = COLORES.findIndex((c) => c.id === id);
        return i >= 0 ? i : 0;
    }

    function arcSeguro(ctx, x, y, r, ini = 0, fin = Math.PI * 2, anti = false) {
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(r) || r <= 0) {
            return false;
        }
        ctx.arc(x, y, r, ini, fin, anti);
        return true;
    }

    function ellipseSeguro(ctx, x, y, rx, ry, rot = 0, ini = 0, fin = Math.PI * 2) {
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(rx) || !Number.isFinite(ry) || rx <= 0 || ry <= 0) {
            return false;
        }
        ctx.ellipse(x, y, rx, ry, rot, ini, fin);
        return true;
    }

    // Compatible con WebViews antiguos de Android donde ctx.roundRect no existe
    function rectRedondeado(ctx, x, y, w, h, r) {
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) return;
        const aw = Math.max(0, w);
        const ah = Math.max(0, h);
        const rad = Math.max(0, Math.min(Number(r) || 0, aw / 2, ah / 2));
        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.lineTo(x + aw - rad, y);
        ctx.quadraticCurveTo(x + aw, y, x + aw, y + rad);
        ctx.lineTo(x + aw, y + ah - rad);
        ctx.quadraticCurveTo(x + aw, y + ah, x + aw - rad, y + ah);
        ctx.lineTo(x + rad, y + ah);
        ctx.quadraticCurveTo(x, y + ah, x, y + ah - rad);
        ctx.lineTo(x, y + rad);
        ctx.quadraticCurveTo(x, y, x + rad, y);
        ctx.closePath();
    }

    function gradRadialSeguro(ctx, x0, y0, r0, x1, y1, r1, paradas, respaldo) {
        if (
            typeof ctx.createRadialGradient !== 'function'
            || !Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(r0)
            || !Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(r1)
            || r0 < 0 || r1 <= 0
        ) {
            return respaldo;
        }
        try {
            const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
            for (const [pos, col] of paradas) g.addColorStop(pos, col);
            return g;
        } catch {
            return respaldo;
        }
    }

    function gradLinealSeguro(ctx, x0, y0, x1, y1, paradas, respaldo) {
        if (
            typeof ctx.createLinearGradient !== 'function'
            || !Number.isFinite(x0) || !Number.isFinite(y0)
            || !Number.isFinite(x1) || !Number.isFinite(y1)
        ) {
            return respaldo;
        }
        try {
            const g = ctx.createLinearGradient(x0, y0, x1, y1);
            for (const [pos, col] of paradas) g.addColorStop(pos, col);
            return g;
        } catch {
            return respaldo;
        }
    }

    function dibujarEstrella(ctx, x, y, puntas, rExt, rInt, rot = 0) {
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(rExt) || !Number.isFinite(rInt) || rExt <= 0 || rInt <= 0) {
            return false;
        }
        const n = Math.max(3, Math.floor(puntas) || 4);
        ctx.beginPath();
        for (let i = 0; i < n * 2; i++) {
            const a = rot + (i * Math.PI) / n - Math.PI / 2;
            const r = i % 2 === 0 ? rExt : rInt;
            const px = x + Math.cos(a) * r;
            const py = y + Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        return true;
    }

    function trazarPoligono(ctx, lados, r, rot = 0) {
        ctx.beginPath();
        for (let i = 0; i < lados; i++) {
            const a = (i * Math.PI * 2) / lados + rot;
            const px = Math.cos(a) * r;
            const py = Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
    }

    function dibujarPastillaTexto(ctx, cx, rectY, texto, fuente, padX, alto, radio, fondo, borde, colTexto, textDy, bordeW = 1) {
        ctx.textAlign = 'center';
        const w = medirTexto(ctx, fuente, texto) + padX;
        ctx.fillStyle = fondo;
        rectRedondeado(ctx, cx - w / 2, rectY, w, alto, radio);
        ctx.fill();
        ctx.strokeStyle = borde;
        ctx.lineWidth = bordeW;
        ctx.stroke();
        ctx.fillStyle = colTexto;
        ctx.fillText(texto, cx, rectY + textDy);
    }

    function dibujarSenalPlaza(ctx, x, y, texto, bordeCol, textoCol) {
        dibujarPastillaTexto(
            ctx, x, y - 10, texto,
            '800 10.5px system-ui, -apple-system, sans-serif',
            14, 17, 8, 'rgba(9, 13, 24, 0.56)', bordeCol, textoCol, 12, 1
        );
    }

    function dibujarArbolBosque(ctx, x, y, r, t) {
        const vaiven = Math.sin(t * 1.4 + x * 0.02) * 1.4;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
        ctx.beginPath();
        ellipseSeguro(ctx, x + 2, y + r * 0.55, r * 0.95, r * 0.42);
        ctx.fill();

        ctx.fillStyle = '#0c4a46';
        ctx.beginPath();
        arcSeguro(ctx, x, y, r);
        ctx.fill();

        ctx.fillStyle = '#157f73';
        ctx.beginPath();
        arcSeguro(ctx, x - r * 0.16 + vaiven * 0.4, y - r * 0.14, r * 0.78);
        ctx.fill();

        ctx.fillStyle = '#2dd4c5';
        ctx.beginPath();
        arcSeguro(ctx, x - r * 0.24 + vaiven, y - r * 0.28, r * 0.46);
        ctx.fill();

        ctx.fillStyle = 'rgba(167, 243, 208, 0.7)';
        ctx.beginPath();
        arcSeguro(ctx, x - r * 0.34 + vaiven, y - r * 0.38, r * 0.16);
        ctx.fill();
    }

    function dibujarRocaForja(ctx, x, y, r, t) {
        const pulso = 0.55 + Math.sin(t * 3 + x * 0.05) * 0.25;
        ctx.fillStyle = 'rgba(255, 132, 25, 0.12)';
        ctx.beginPath();
        arcSeguro(ctx, x, y, r * 1.35);
        ctx.fill();

        ctx.fillStyle = '#261c24';
        ctx.strokeStyle = '#523430';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x - r * 0.8, y + r * 0.3);
        ctx.lineTo(x - r * 0.45, y - r * 0.72);
        ctx.lineTo(x + r * 0.38, y - r * 0.6);
        ctx.lineTo(x + r * 0.85, y + r * 0.2);
        ctx.lineTo(x + r * 0.25, y + r * 0.72);
        ctx.lineTo(x - r * 0.52, y + r * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 159, 67, ${pulso.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - r * 0.26, y - r * 0.36);
        ctx.lineTo(x + r * 0.04, y + r * 0.04);
        ctx.lineTo(x + r * 0.34, y - r * 0.12);
        ctx.moveTo(x + r * 0.04, y + r * 0.04);
        ctx.lineTo(x - r * 0.1, y + r * 0.38);
        ctx.stroke();
    }

    function dibujarPilarCima(ctx, x, y, r, t) {
        const brillo = 0.22 + Math.sin(t * 2.8 + y * 0.03) * 0.08;
        ctx.fillStyle = `rgba(167, 139, 250, ${brillo.toFixed(2)})`;
        ctx.beginPath();
        ellipseSeguro(ctx, x, y + r * 0.32, r * 1.1, r * 0.55);
        ctx.fill();

        ctx.fillStyle = '#4c1d95';
        ctx.strokeStyle = '#c4b5fd';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y - r * 1.15);
        ctx.lineTo(x + r * 0.56, y - r * 0.12);
        ctx.lineTo(x + r * 0.36, y + r * 0.55);
        ctx.lineTo(x - r * 0.36, y + r * 0.55);
        ctx.lineTo(x - r * 0.56, y - r * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(221, 214, 254, 0.42)';
        ctx.beginPath();
        ctx.moveTo(x, y - r * 1.05);
        ctx.lineTo(x - r * 0.42, y - r * 0.12);
        ctx.lineTo(x - r * 0.08, y + r * 0.42);
        ctx.closePath();
        ctx.fill();
    }

    function dibujarDetalleLago(ctx, x, y, esCuarzo, t) {
        if (esCuarzo) {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
            ctx.beginPath();
            ellipseSeguro(ctx, x, y + 6, 22, 11);
            ctx.fill();

            ctx.fillStyle = '#0284c7';
            ctx.strokeStyle = '#bae6fd';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(x - 10, y + 8);
            ctx.lineTo(x - 4, y - 14);
            ctx.lineTo(x + 4, y + 8);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.moveTo(x + 1, y + 9);
            ctx.lineTo(x + 10, y - 9);
            ctx.lineTo(x + 14, y + 9);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else {
            const rot = Math.sin(t * 1.1 + x * 0.02) * 0.14;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rot);
            ctx.fillStyle = 'rgba(16, 185, 129, 0.35)';
            ctx.strokeStyle = 'rgba(110, 231, 183, 0.48)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            arcSeguro(ctx, 0, 0, 15, 0.35, Math.PI * 1.9);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#fbcfe8';
            ctx.beginPath();
            arcSeguro(ctx, -3, -2, 3.6);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            arcSeguro(ctx, -3, -2, 1.5);
            ctx.fill();
            ctx.restore();
        }
    }

    function dibujarTerrenoEstatico(c, radMapa, enVivo) {
        // Halo atmosférico suave alrededor de la isla flotante
        c.beginPath();
        arcSeguro(c, 0, 0, radMapa + 26);
        c.fillStyle = enVivo ? 'rgba(251, 191, 36, 0.09)' : 'rgba(45, 212, 197, 0.08)';
        c.fill();

        // Isla circular principal con sutil gradiente radial
        c.beginPath();
        arcSeguro(c, 0, 0, radMapa);
        c.fillStyle = gradRadialCache(
            c,
            `bg:isl:${enVivo ? 1 : 0}:${radMapa}`,
            0, 0, 80,
            0, 0, radMapa,
            enVivo
                ? [[0, '#211936'], [0.65, '#171329'], [1, '#110d1f']]
                : [[0, '#16203a'], [0.65, '#10182d'], [1, '#0b1122']],
            enVivo ? '#181529' : '#11182c'
        );
        c.fill();

        // Recorte interior para biomas, senderos, hitos estáticos y Plaza Central
        c.save();
        c.beginPath();
        arcSeguro(c, 0, 0, radMapa - 2);
        c.clip();

        // Tinte base sutil por cuadrante
        c.fillStyle = 'rgba(45, 212, 197, 0.045)';
        c.fillRect(-radMapa, -radMapa, radMapa, radMapa);
        c.fillStyle = 'rgba(255, 132, 25, 0.05)';
        c.fillRect(0, -radMapa, radMapa, radMapa);
        c.fillStyle = 'rgba(167, 139, 250, 0.05)';
        c.fillRect(-radMapa, 0, radMapa, radMapa);
        c.fillStyle = 'rgba(56, 189, 248, 0.05)';
        c.fillRect(0, 0, radMapa, radMapa);

        // Resplandor orgánico en el corazón de cada bioma
        for (let i = 0; i < FOCOS_BIOMA.length; i++) {
            const [fx, fy, c0, c1] = FOCOS_BIOMA[i];
            c.fillStyle = gradRadialCache(c, `bg:bio:${i}`, fx, fy, 20, fx, fy, 410, [[0, c0], [1, c1]], c0);
            c.beginPath();
            arcSeguro(c, fx, fy, 410);
            c.fill();
        }

        // Líneas divisorias discretas entre zonas
        c.strokeStyle = 'rgba(255, 255, 255, 0.065)';
        c.lineWidth = 1.8;
        c.setLineDash(DASH_14_14);
        c.beginPath();
        c.moveTo(-radMapa, 0);
        c.lineTo(-268, 0);
        c.moveTo(268, 0);
        c.lineTo(radMapa, 0);
        c.moveTo(0, -radMapa);
        c.lineTo(0, -268);
        c.moveTo(0, 268);
        c.lineTo(0, radMapa);
        c.stroke();
        c.setLineDash(DASH_VACIO);

        // Senderos de losas luminosas que guían desde la Plaza hacia cada zona exterior
        for (const cam of CAMINOS_ZONAS) {
            const angCam = Math.atan2(cam.dy, cam.dx);
            c.fillStyle = cam.col;
            for (let k = 0; k < 5; k++) {
                const dist = 296 + k * 56;
                c.beginPath();
                ellipseSeguro(c, cam.dx * dist, cam.dy * dist, 14 - k * 0.8, 9 - k * 0.5, angCam);
                c.fill();
            }
        }

        // 1) Bosque Brisa (NO): anillos y emblema de hoja
        c.strokeStyle = 'rgba(45, 212, 197, 0.25)';
        c.lineWidth = 2;
        c.beginPath();
        arcSeguro(c, -500, -470, 185);
        c.stroke();
        c.fillStyle = 'rgba(52, 211, 153, 0.09)';
        c.beginPath();
        arcSeguro(c, -500, -470, 122);
        c.fill();
        c.strokeStyle = 'rgba(153, 246, 228, 0.2)';
        c.lineWidth = 1.5;
        c.setLineDash(DASH_10_10);
        c.beginPath();
        arcSeguro(c, -500, -470, 148);
        c.stroke();
        c.setLineDash(DASH_VACIO);
        c.save();
        c.translate(-500, -508);
        c.fillStyle = 'rgba(52, 211, 153, 0.22)';
        c.beginPath();
        ellipseSeguro(c, -9, 0, 12, 6, -0.55);
        ellipseSeguro(c, 9, 0, 12, 6, 0.55);
        c.fill();
        c.restore();

        // 2) Forja Chispa (NE): hexágonos del santuario
        c.save();
        c.translate(500, -470);
        c.fillStyle = 'rgba(255, 132, 25, 0.09)';
        c.strokeStyle = 'rgba(251, 146, 60, 0.28)';
        c.lineWidth = 2.2;
        trazarPoligono(c, 6, 165, Math.PI / 6);
        c.fill();
        c.stroke();
        c.strokeStyle = 'rgba(253, 224, 71, 0.2)';
        c.lineWidth = 1.5;
        trazarPoligono(c, 6, 102, 0);
        c.stroke();
        c.restore();

        // 3) Cima Estelar (SO): círculo exterior y líneas de constelación
        c.strokeStyle = 'rgba(167, 139, 250, 0.26)';
        c.lineWidth = 2;
        c.beginPath();
        arcSeguro(c, -500, 470, 174);
        c.stroke();
        c.strokeStyle = 'rgba(196, 181, 253, 0.34)';
        c.lineWidth = 1.6;
        c.beginPath();
        for (let i = 0; i < ESTRELLAS_CIMA.length; i++) {
            const [sx, sy] = ESTRELLAS_CIMA[i];
            if (i === 0) c.moveTo(sx, sy);
            else c.lineTo(sx, sy);
        }
        c.stroke();

        // 4) Lago Cuarzo (SE): laguna cristalina base
        c.fillStyle = 'rgba(14, 165, 233, 0.08)';
        c.beginPath();
        ellipseSeguro(c, 500, 470, 186, 166, -0.15);
        c.fill();
        c.fillStyle = 'rgba(56, 189, 248, 0.09)';
        c.beginPath();
        arcSeguro(c, 500, 470, 126);
        c.fill();

        // Plaza Central (radio 260): fondo y anillos ceremoniales estáticos
        c.beginPath();
        arcSeguro(c, 0, 0, 260);
        c.fillStyle = gradRadialCache(
            c,
            `bg:plaza:${enVivo ? 1 : 0}`,
            0, 0, 20,
            0, 0, 260,
            enVivo
                ? [[0, 'rgba(251, 191, 36, 0.16)'], [0.7, 'rgba(251, 191, 36, 0.08)'], [1, 'rgba(251, 191, 36, 0.03)']]
                : [[0, 'rgba(255, 132, 25, 0.12)'], [0.7, 'rgba(45, 212, 197, 0.06)'], [1, 'rgba(45, 212, 197, 0.02)']],
            enVivo ? 'rgba(251, 191, 36, 0.09)' : 'rgba(255, 132, 25, 0.06)'
        );
        c.fill();
        c.strokeStyle = enVivo ? 'rgba(251, 191, 36, 0.45)' : 'rgba(45, 212, 197, 0.34)';
        c.lineWidth = 2.6;
        c.stroke();
        c.beginPath();
        arcSeguro(c, 0, 0, 244);
        c.strokeStyle = enVivo ? 'rgba(254, 240, 138, 0.18)' : 'rgba(255, 255, 255, 0.09)';
        c.lineWidth = 1.2;
        c.setLineDash(DASH_12_10);
        c.stroke();
        c.setLineDash(DASH_VACIO);
        c.beginPath();
        arcSeguro(c, 0, 0, 118);
        c.strokeStyle = enVivo ? 'rgba(251, 191, 36, 0.22)' : 'rgba(255, 132, 25, 0.16)';
        c.lineWidth = 1.5;
        c.stroke();

        c.restore();

        // Borde tallado brillante de la isla
        c.beginPath();
        arcSeguro(c, 0, 0, radMapa);
        c.strokeStyle = enVivo ? '#fbbf24' : '#2dd4c5';
        c.lineWidth = 5;
        c.stroke();
        c.beginPath();
        arcSeguro(c, 0, 0, radMapa - 8);
        c.strokeStyle = enVivo ? 'rgba(254, 240, 138, 0.25)' : 'rgba(153, 246, 228, 0.2)';
        c.lineWidth = 1.5;
        c.stroke();
    }

    function obtenerCacheTerreno(radMapa, enVivo) {
        if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
        if (!cacheTerreno.canvas) {
            const c = document.createElement('canvas');
            if (!c || typeof c.getContext !== 'function') return null;
            c.width = cacheTerreno.tam;
            c.height = cacheTerreno.tam;
            const g = c.getContext('2d');
            if (!g) return null;
            cacheTerreno.canvas = c;
            cacheTerreno.ctx = g;
        }
        const tam = cacheTerreno.tam;
        const purgado = cacheTerreno.canvas.width !== tam || cacheTerreno.canvas.height !== tam;
        if (purgado) {
            cacheTerreno.canvas.width = tam;
            cacheTerreno.canvas.height = tam;
        }
        if (purgado || cacheTerreno.radMapa !== radMapa || cacheTerreno.enVivo !== enVivo) {
            const g = cacheTerreno.ctx;
            const ext = radMapa + 32;
            const esc = tam / (ext * 2);
            if (typeof g.setTransform === 'function') g.setTransform(1, 0, 0, 1, 0, 0);
            g.clearRect(0, 0, tam, tam);
            g.save();
            g.translate(tam / 2, tam / 2);
            g.scale(esc, esc);
            dibujarTerrenoEstatico(g, radMapa, enVivo);
            g.restore();
            cacheTerreno.radMapa = radMapa;
            cacheTerreno.enVivo = enVivo;
        }
        return cacheTerreno;
    }

    function dibujarFondoMundo(ctx, camX, camY, ancho, alto, radioMapa, t, enVivo, escala = 1) {
        const esc = Number.isFinite(escala) && escala > 0.1 ? escala : 1;
        const radMapa = Math.max(100, Number(radioMapa) || 1150);
        const tiempo = Number.isFinite(t) ? t : 0;

        const halfW = ancho / (2 * esc) + 120;
        const halfH = alto / (2 * esc) + 120;
        const visMinX = camX - halfW;
        const visMaxX = camX + halfW;
        const visMinY = camY - halfH;
        const visMaxY = camY + halfH;
        const enVista = (px, py, pad = 90) =>
            px + pad >= visMinX && px - pad <= visMaxX && py + pad >= visMinY && py - pad <= visMaxY;

        // Vacío cósmico exterior del valle
        ctx.fillStyle = enVivo ? '#130e1e' : '#080c18';
        ctx.fillRect(0, 0, ancho, alto);

        ctx.save();
        ctx.translate(ancho / 2, alto / 2);
        ctx.scale(esc, esc);
        ctx.translate(-camX, -camY);

        // Estrellas suaves fuera de la isla
        for (const [sx, sy, sr] of ESTRELLAS_VACIO) {
            if (!enVista(sx, sy, 20)) continue;
            const a = 0.32 + Math.sin(tiempo * 2.2 + sx * 0.01) * 0.22;
            ctx.fillStyle = enVivo ? `rgba(254, 240, 138, ${a.toFixed(2)})` : `rgba(186, 230, 253, ${a.toFixed(2)})`;
            ctx.beginPath();
            arcSeguro(ctx, sx, sy, sr);
            ctx.fill();
        }

        // Terreno estático desde textura en caché (1 blit en lugar de 6 gradientes + clip circular por cuadro)
        const ext = radMapa + 32;
        const cache = typeof ctx.drawImage === 'function' ? obtenerCacheTerreno(radMapa, Boolean(enVivo)) : null;
        if (cache && cache.canvas) {
            ctx.drawImage(cache.canvas, -ext, -ext, ext * 2, ext * 2);
        } else {
            dibujarTerrenoEstatico(ctx, radMapa, Boolean(enVivo));
        }

        // Cuadrícula sutil recortada geométricamente a la isla circular (sin ctx.clip por cuadro)
        const paso = 96;
        const rGrid = radMapa - 4;
        const rGrid2 = rGrid * rGrid;
        const minX = Math.max(-rGrid, Math.floor((camX - halfW) / paso) * paso);
        const maxX = Math.min(rGrid, camX + halfW);
        const minY = Math.max(-rGrid, Math.floor((camY - halfH) / paso) * paso);
        const maxY = Math.min(rGrid, camY + halfH);

        ctx.strokeStyle = enVivo ? 'rgba(251, 191, 36, 0.05)' : 'rgba(255, 255, 255, 0.032)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let gx = minX; gx <= maxX; gx += paso) {
            const rem = rGrid2 - gx * gx;
            if (rem <= 0) continue;
            const limY = Math.sqrt(rem);
            const y0 = Math.max(minY, -limY);
            const y1 = Math.min(maxY, limY);
            if (y0 < y1) {
                ctx.moveTo(gx, y0);
                ctx.lineTo(gx, y1);
            }
        }
        for (let gy = minY; gy <= maxY; gy += paso) {
            const rem = rGrid2 - gy * gy;
            if (rem <= 0) continue;
            const limX = Math.sqrt(rem);
            const x0 = Math.max(minX, -limX);
            const x1 = Math.min(maxX, limX);
            if (x0 < x1) {
                ctx.moveTo(x0, gy);
                ctx.lineTo(x1, gy);
            }
        }
        ctx.stroke();

        // 1) Bosque Brisa (NO): arboleda con vaivén y luciérnagas
        if (enVista(-500, -470, 440)) {
            for (const [ax, ay, ar] of ARBOLES_BOSQUE) {
                if (enVista(ax, ay, ar + 14)) dibujarArbolBosque(ctx, ax, ay, ar, tiempo);
            }
            ctx.fillStyle = 'rgba(254, 240, 138, 0.52)';
            for (let i = 0; i < 4; i++) {
                const a = tiempo * 0.55 + i * 1.57;
                const fx = -500 + Math.cos(a) * (92 + (i % 2) * 34);
                const fy = -470 + Math.sin(a * 1.3) * 86;
                ctx.beginPath();
                arcSeguro(ctx, fx, fy, 2.4);
                ctx.fill();
            }
        }

        // 2) Forja Chispa (NE): chispa giratoria y rocas volcánicas
        if (enVista(500, -470, 440)) {
            ctx.fillStyle = 'rgba(255, 132, 25, 0.22)';
            dibujarEstrella(ctx, 500, -504, 4, 18, 7, tiempo * 0.25);
            ctx.fill();
            for (const [rx, ry, rr] of ROCAS_FORJA) {
                if (enVista(rx, ry, rr + 14)) dibujarRocaForja(ctx, rx, ry, rr, tiempo);
            }
        }

        // 3) Cima Estelar (SO): anillo giratorio, estrellas titilantes y obeliscos
        if (enVista(-500, 470, 440)) {
            ctx.save();
            ctx.translate(-500, 470);
            ctx.rotate(tiempo * 0.08);
            ctx.strokeStyle = 'rgba(221, 214, 254, 0.2)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash(DASH_8_12);
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 132);
            ctx.stroke();
            ctx.setLineDash(DASH_VACIO);
            ctx.restore();

            ctx.fillStyle = 'rgba(237, 233, 254, 0.62)';
            for (let i = 0; i < ESTRELLAS_CIMA.length; i++) {
                const [sx, sy, sr] = ESTRELLAS_CIMA[i];
                const titila = sr + Math.sin(tiempo * 3.2 + i * 1.4) * 1.1;
                dibujarEstrella(ctx, sx, sy, 4, Math.max(2, titila * 1.4), Math.max(1, titila * 0.55), 0);
                ctx.fill();
            }

            for (const [px, py, pr] of PILARES_CIMA) {
                if (enVista(px, py, pr + 16)) dibujarPilarCima(ctx, px, py, pr, tiempo);
            }
        }

        // 4) Lago Cuarzo (SE): ondas animadas, brillos, nenúfares y cuarzos
        if (enVista(500, 470, 440)) {
            ctx.strokeStyle = 'rgba(125, 211, 252, 0.25)';
            ctx.lineWidth = 1.8;
            for (let k = 0; k < 3; k++) {
                const rOnda = 58 + k * 48 + Math.sin(tiempo * 1.6 + k * 1.3) * 5;
                ctx.beginPath();
                arcSeguro(ctx, 500, 470, Math.max(18, rOnda));
                ctx.stroke();
            }

            ctx.strokeStyle = 'rgba(224, 242, 254, 0.22)';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            const destX = Math.sin(tiempo * 1.2) * 8;
            ctx.beginPath();
            ctx.moveTo(455 + destX, 435);
            ctx.lineTo(486 + destX, 435);
            ctx.moveTo(518 - destX, 502);
            ctx.lineTo(548 - destX, 502);
            ctx.stroke();

            for (const [lx, ly, tipoL] of DETALLES_LAGO) {
                if (enVista(lx, ly, 30)) dibujarDetalleLago(ctx, lx, ly, tipoL === 1, tiempo);
            }
        }

        // Rótulos nítidos en el suelo para orientarse al instante
        ctx.font = '800 14px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        if (enVista(-500, -465, 180)) {
            ctx.fillStyle = 'rgba(94, 234, 212, 0.42)';
            ctx.fillText('BOSQUE BRISA · +VEL / +✨', -500, -458);
        }
        if (enVista(500, -465, 180)) {
            ctx.fillStyle = 'rgba(253, 186, 116, 0.44)';
            ctx.fillText('FORJA CHISPA · +DAÑO / +XP', 500, -458);
        }
        if (enVista(-500, 475, 180)) {
            ctx.fillStyle = 'rgba(221, 214, 254, 0.44)';
            ctx.fillText('CIMA ESTELAR · -RECARGA', -500, 480);
        }
        if (enVista(500, 475, 180)) {
            ctx.fillStyle = 'rgba(186, 230, 253, 0.44)';
            ctx.fillText('LAGO CUARZO · +IMÁN / +CURA', 500, 480);
        }

        // Plaza Central: estrella giratoria, núcleo pulsante y señales nítidas
        if (enVista(0, 0, 290)) {
            dibujarEstrella(ctx, 0, 0, 8, 62, 26, tiempo * 0.07);
            ctx.fillStyle = enVivo ? 'rgba(251, 191, 36, 0.12)' : 'rgba(255, 132, 25, 0.09)';
            ctx.fill();
            ctx.strokeStyle = enVivo ? 'rgba(253, 224, 71, 0.42)' : 'rgba(255, 132, 25, 0.32)';
            ctx.lineWidth = 1.8;
            ctx.stroke();

            ctx.fillStyle = enVivo ? 'rgba(254, 240, 138, 0.42)' : 'rgba(45, 212, 197, 0.36)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 12 + Math.sin(tiempo * 2.5) * 1.5);
            ctx.fill();

            ctx.font = '800 12px system-ui, -apple-system, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = enVivo ? 'rgba(253, 224, 71, 0.46)' : 'rgba(255, 255, 255, 0.3)';
            ctx.fillText('PLAZA CENTRAL', 0, 232);

            dibujarSenalPlaza(ctx, -172, -168, '↖ BOSQUE', 'rgba(45, 212, 197, 0.45)', '#5eead4');
            dibujarSenalPlaza(ctx, 172, -168, 'FORJA ↗', 'rgba(251, 146, 60, 0.45)', '#fdba74');
            dibujarSenalPlaza(ctx, -172, 178, '↙ CIMA', 'rgba(167, 139, 250, 0.45)', '#ddd6fe');
            dibujarSenalPlaza(ctx, 172, 178, 'LAGO ↘', 'rgba(56, 189, 248, 0.45)', '#bae6fd');
        }

        ctx.restore();
    }

    function dibujarCristal(ctx, x, y, tipo, t) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const fase = t * 3.4 + x * 0.05 + y * 0.05;
        const flota = Math.sin(fase) * 3.2;
        const esVital = tipo === 3;
        const r = tipo === 2 ? 13.5 : esVital ? 12 : tipo === 1 ? 10.5 : 8.5;
        const col = tipo === 2 ? '#fbbf24' : esVital ? '#34d399' : tipo === 1 ? '#ff8419' : '#2dd4c5';
        const colOsc = tipo === 2 ? '#b45309' : esVital ? '#047857' : tipo === 1 ? '#c2410c' : '#0f766e';
        const colLuz = tipo === 2 ? '#fef9c3' : esVital ? '#d1fae5' : tipo === 1 ? '#ffedd5' : '#ccfbf1';
        const halo = tipo === 2 ? 'rgba(253, 224, 71, 0.26)' : esVital ? 'rgba(52, 211, 153, 0.28)' : tipo === 1 ? 'rgba(255, 159, 67, 0.22)' : 'rgba(45, 212, 197, 0.22)';

        ctx.save();
        ctx.translate(x, y);

        // Sombra suave en el suelo que respira con la flotación
        const sombraEsc = 1 - flota * 0.03;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.beginPath();
        ellipseSeguro(ctx, 0, r + 5, r * 0.72 * sombraEsc, r * 0.3 * sombraEsc);
        ctx.fill();

        ctx.translate(0, flota);

        // Halo pulsante
        ctx.fillStyle = halo;
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, r * (1.58 + Math.sin(fase * 1.4) * 0.14));
        ctx.fill();

        // Faceta base del cristal
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.28);
        ctx.lineTo(r * 0.88, -r * 0.12);
        ctx.lineTo(0, r * 1.25);
        ctx.lineTo(-r * 0.88, -r * 0.12);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();

        // Faceta derecha sombreada para volumen 3D
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.28);
        ctx.lineTo(r * 0.88, -r * 0.12);
        ctx.lineTo(0, r * 1.25);
        ctx.lineTo(r * 0.14, 0);
        ctx.closePath();
        ctx.fillStyle = colOsc;
        ctx.fill();

        // Faceta superior izquierda luminosa
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.22);
        ctx.lineTo(-r * 0.82, -r * 0.12);
        ctx.lineTo(0, r * 0.18);
        ctx.closePath();
        ctx.fillStyle = colLuz;
        ctx.fill();

        // Contorno limpio
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.28);
        ctx.lineTo(r * 0.88, -r * 0.12);
        ctx.lineTo(0, r * 1.25);
        ctx.lineTo(-r * 0.88, -r * 0.12);
        ctx.closePath();
        ctx.strokeStyle = colLuz;
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // Cruz / destello curativo en Cristal Vital o brillo estelar en gemas naranjas/doradas
        if (esVital) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-1.6, -5.2, 3.2, 10.4);
            ctx.fillRect(-5.2, -1.6, 10.4, 3.2);
            const angV = t * 2.5 + x * 0.04;
            ctx.fillStyle = '#a7f3d0';
            dibujarEstrella(ctx, Math.cos(angV) * (r * 1.15), Math.sin(angV) * (r * 0.85) - 2, 4, 3.6, 1.2, t * 1.8);
            ctx.fill();
        } else if (tipo >= 1) {
            const angBr = t * 2.2 + x * 0.04;
            const bx = tipo === 2 ? Math.cos(angBr) * (r * 1.15) : -r * 0.4;
            const by = tipo === 2 ? Math.sin(angBr) * (r * 0.9) - 2 : -r * 0.72;
            ctx.fillStyle = '#ffffff';
            dibujarEstrella(ctx, bx, by, 4, tipo === 2 ? 4.6 : 3.2, 1.1, t * 1.6);
            ctx.fill();
        }

        ctx.restore();
    }

    function dibujarAura(ctx, auraId, t) {
        if (!auraId || auraId === 'ninguna') return;
        ctx.save();
        if (auraId === 'brisa') {
            ctx.save();
            ctx.rotate(t * 1.5);
            ctx.strokeStyle = 'rgba(45, 212, 197, 0.58)';
            ctx.lineWidth = 2.4;
            ctx.setLineDash(DASH_12_8);
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 29);
            ctx.stroke();
            ctx.rotate(-t * 2.7);
            ctx.strokeStyle = 'rgba(153, 246, 228, 0.45)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash(DASH_6_12);
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 33);
            ctx.stroke();
            ctx.restore();
        } else if (auraId === 'chispas') {
            ctx.strokeStyle = 'rgba(255, 132, 25, 0.34)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 29);
            ctx.stroke();
            for (let i = 0; i < 5; i++) {
                const a = t * 2.4 + (i * Math.PI * 2) / 5;
                const sx = Math.cos(a) * 30;
                const sy = Math.sin(a) * 30;
                ctx.fillStyle = i % 2 === 0 ? '#ff8419' : '#fde047';
                dibujarEstrella(ctx, sx, sy, 4, 4.8, 2.0, a);
                ctx.fill();
            }
        } else if (auraId === 'estelar') {
            ctx.strokeStyle = 'rgba(167, 139, 250, 0.65)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 29 + Math.sin(t * 4) * 1.8);
            ctx.stroke();
            for (let i = 0; i < 4; i++) {
                const a = -t * 1.8 + (i * Math.PI) / 2;
                ctx.fillStyle = i % 2 === 0 ? '#ede9fe' : '#c4b5fd';
                dibujarEstrella(ctx, Math.cos(a) * 32, Math.sin(a) * 32, 4, 5, 1.8, t * 2);
                ctx.fill();
            }
        } else if (auraId === 'prisma') {
            const cols = ['rgba(56, 189, 248, 0.72)', 'rgba(251, 113, 133, 0.68)', 'rgba(253, 224, 71, 0.68)'];
            for (let i = 0; i < 3; i++) {
                const ini = t * 1.8 + (i * Math.PI * 2) / 3;
                ctx.strokeStyle = cols[i];
                ctx.lineWidth = 2.6;
                ctx.beginPath();
                arcSeguro(ctx, 0, 0, 28 + (i % 2) * 3, ini, ini + 1.45);
                ctx.stroke();
            }
        } else if (auraId === 'halo_dorado') {
            ctx.fillStyle = 'rgba(251, 191, 36, 0.15)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 35);
            ctx.fill();
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 30);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(254, 240, 138, 0.5)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 34);
            ctx.stroke();
            for (let i = 0; i < 6; i++) {
                const a = t * 1.6 + (i * Math.PI) / 3;
                ctx.fillStyle = '#fef9c3';
                dibujarEstrella(ctx, Math.cos(a) * 34, Math.sin(a) * 34, 4, 4.4, 1.5, a);
                ctx.fill();
            }
        } else if (auraId === 'solar') {
            ctx.fillStyle = 'rgba(255, 132, 25, 0.16)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 35);
            ctx.fill();
            ctx.save();
            ctx.rotate(t * 1.15);
            for (let i = 0; i < 12; i++) {
                const a = (i * Math.PI) / 6;
                const largo = i % 2 === 0 ? 37 : 32;
                ctx.strokeStyle = i % 2 === 0 ? '#fde047' : '#fb923c';
                ctx.lineWidth = i % 2 === 0 ? 2.4 : 1.7;
                ctx.beginPath();
                ctx.moveTo(Math.cos(a) * 25, Math.sin(a) * 25);
                ctx.lineTo(Math.cos(a) * largo, Math.sin(a) * largo);
                ctx.stroke();
            }
            ctx.restore();
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 2;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 27);
            ctx.stroke();
        } else if (auraId === 'petalos') {
            for (let i = 0; i < 6; i++) {
                const a = t * 1.45 + (i * Math.PI) / 3;
                const rad = 30 + Math.sin(t * 3 + i) * 2.5;
                ctx.save();
                ctx.translate(Math.cos(a) * rad, Math.sin(a) * rad);
                ctx.rotate(a + 0.8 + Math.sin(t * 4 + i) * 0.25);
                ctx.fillStyle = i % 3 === 0 ? '#fda4af' : i % 3 === 1 ? '#fbcfe8' : '#fef08a';
                ctx.beginPath();
                ellipseSeguro(ctx, 0, 0, 5.4, 2.7);
                ctx.fill();
                ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
                ctx.beginPath();
                ellipseSeguro(ctx, -1, -0.5, 2.2, 0.9);
                ctx.fill();
                ctx.restore();
            }
        } else if (auraId === 'relampago') {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            for (let i = 0; i <= 12; i++) {
                const a = t * 4.5 + (i * Math.PI * 2) / 12;
                const rad = i % 2 === 0 ? 34 : 26;
                const px = Math.cos(a) * rad;
                const py = Math.sin(a) * rad;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
            ctx.strokeStyle = '#e0f2fe';
            ctx.lineWidth = 1.6;
            ctx.stroke();
        } else if (auraId === 'constelacion') {
            ctx.strokeStyle = 'rgba(129, 140, 248, 0.6)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 0, 35, 17, t * 0.65);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(196, 181, 253, 0.48)';
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 0, 35, 17, -t * 0.65 + Math.PI / 3);
            ctx.stroke();
            for (let i = 0; i < 4; i++) {
                const a = t * 1.9 + (i * Math.PI) / 2;
                ctx.fillStyle = '#e0e7ff';
                dibujarEstrella(ctx, Math.cos(a) * 33, Math.sin(a) * 19, 4, 4, 1.4, a);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    function dibujarSombrero(ctx, sombreroId, t = 0) {
        if (!sombreroId || sombreroId === 'ninguno') return;
        ctx.save();
        ctx.translate(0, -18);

        if (sombreroId === 'hoja') {
            const vaiven = Math.sin(t * 4) * 0.1;
            ctx.rotate(vaiven);
            ctx.strokeStyle = '#15803d';
            ctx.lineWidth = 2.6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(0, 3);
            ctx.quadraticCurveTo(2, -6, 0, -11);
            ctx.stroke();
            // Hoja trasera
            ctx.fillStyle = '#16a34a';
            ctx.beginPath();
            ellipseSeguro(ctx, -6, -9, 6.2, 3.6, 0.45);
            ctx.fill();
            // Hoja delantera con nervadura y gota
            ctx.fillStyle = '#4ade80';
            ctx.beginPath();
            ellipseSeguro(ctx, 6.5, -10, 7.6, 4.2, -0.4);
            ctx.fill();
            ctx.strokeStyle = '#bbf7d0';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(2, -8);
            ctx.lineTo(11, -11.5);
            ctx.stroke();
        } else if (sombreroId === 'antena') {
            const incl = Math.sin(t * 5) * 1.6;
            ctx.fillStyle = '#64748b';
            rectRedondeado(ctx, -5, -1, 10, 4, 2);
            ctx.fill();
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(0, -1);
            ctx.quadraticCurveTo(incl * 0.5, -8, incl, -13);
            ctx.stroke();
            ctx.fillStyle = 'rgba(253, 224, 71, 0.34)';
            ctx.beginPath();
            arcSeguro(ctx, incl, -14, 7.5 + Math.sin(t * 6) * 1);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            dibujarEstrella(ctx, incl, -14, 4, 5.5, 2.5, t * 1.4);
            ctx.fill();
        } else if (sombreroId === 'chullo') {
            // Gorro Andino tradicional con tejido multicolor y borlas
            ctx.fillStyle = '#be123c';
            ctx.beginPath();
            arcSeguro(ctx, 0, 3, 16.8, Math.PI, 0);
            ctx.closePath();
            ctx.fill();

            // Franja tejida andina turquesa + rombos dorados
            ctx.fillStyle = '#0f766e';
            ctx.fillRect(-16, -4, 32, 5.5);
            ctx.fillStyle = '#2dd4c5';
            for (let i = -12; i <= 12; i += 6) {
                ctx.beginPath();
                ctx.moveTo(i, -3.5);
                ctx.lineTo(i + 2.5, -1.2);
                ctx.lineTo(i, 1);
                ctx.lineTo(i - 2.5, -1.2);
                ctx.closePath();
                ctx.fill();
            }
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(-16, 1, 32, 2.8);

            // Orejeras laterales con pompones
            ctx.fillStyle = '#e11d48';
            rectRedondeado(ctx, -18, 2, 5.5, 11.5, 2.6);
            ctx.fill();
            rectRedondeado(ctx, 12.5, 2, 5.5, 11.5, 2.6);
            ctx.fill();
            ctx.fillStyle = '#2dd4c5';
            ctx.beginPath();
            arcSeguro(ctx, -15.2, 14.5, 2.6);
            arcSeguro(ctx, 15.2, 14.5, 2.6);
            ctx.fill();

            // Pompón superior
            const bobP = Math.sin(t * 6) * 0.8;
            ctx.fillStyle = '#fef08a';
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            arcSeguro(ctx, 0, -14.5 + bobP, 4.4);
            ctx.fill();
            ctx.stroke();
        } else if (sombreroId === 'boina') {
            ctx.fillStyle = '#6d28d9';
            ctx.beginPath();
            ellipseSeguro(ctx, -1, 1, 15, 4.5, -0.1);
            ctx.fill();
            ctx.fillStyle = '#8b5cf6';
            ctx.beginPath();
            ellipseSeguro(ctx, -2, -3, 17, 7.5, -0.18);
            ctx.fill();
            ctx.fillStyle = 'rgba(221, 214, 254, 0.35)';
            ctx.beginPath();
            ellipseSeguro(ctx, -6, -6, 7, 2.8, -0.22);
            ctx.fill();
            ctx.fillStyle = '#4c1d95';
            rectRedondeado(ctx, -1.5, -12, 3, 4.5, 1.5);
            ctx.fill();
            // Insignia estelar dorada
            ctx.fillStyle = '#fde047';
            dibujarEstrella(ctx, 8, -2, 4, 3.6, 1.4, 0);
            ctx.fill();
        } else if (sombreroId === 'casco') {
            // Casco espacial burbuja con reflejo brillante
            ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            arcSeguro(ctx, 0, 17, 23.5, Math.PI * 1.05, Math.PI * 1.95);
            ctx.fill();
            ctx.stroke();
            // Reflejo curvo del cristal
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
            ctx.lineWidth = 2.2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            arcSeguro(ctx, 0, 17, 19.5, Math.PI * 1.18, Math.PI * 1.42);
            ctx.stroke();
            // Lucecitas laterales
            ctx.fillStyle = '#2dd4c5';
            ctx.beginPath();
            arcSeguro(ctx, -22, 13, 2.4);
            arcSeguro(ctx, 22, 13, 2.4);
            ctx.fill();
        } else if (sombreroId === 'corona_directo') {
            // Corona dorada real con terciopelo y gemas
            ctx.fillStyle = '#991b1b';
            ctx.beginPath();
            arcSeguro(ctx, 0, 1, 10, Math.PI, 0);
            ctx.fill();
            ctx.fillStyle = gradLinealCache(ctx, 's:corona', -14, -14, 14, 3, [[0, '#fef08a'], [0.5, '#fbbf24'], [1, '#d97706']], '#fbbf24');
            ctx.strokeStyle = '#92400e';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(-13, 2.5);
            ctx.lineTo(-15, -10.5);
            ctx.lineTo(-5.5, -4);
            ctx.lineTo(0, -15.5);
            ctx.lineTo(5.5, -4);
            ctx.lineTo(15, -10.5);
            ctx.lineTo(13, 2.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Gemas
            ctx.fillStyle = '#2dd4c5';
            ctx.beginPath();
            arcSeguro(ctx, 0, -3.5, 3);
            ctx.fill();
            ctx.fillStyle = '#fb7185';
            ctx.beginPath();
            arcSeguro(ctx, -7.5, -2.5, 2);
            arcSeguro(ctx, 7.5, -2.5, 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            arcSeguro(ctx, -0.8, -4.4, 1);
            ctx.fill();
        } else if (sombreroId === 'bandana') {
            const onda = Math.sin(t * 7.5) * 2.8;
            ctx.strokeStyle = '#ea580c';
            ctx.lineWidth = 3.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(15, 9);
            ctx.quadraticCurveTo(23, 6 + onda, 28, 12 + onda);
            ctx.moveTo(15, 11.5);
            ctx.quadraticCurveTo(22, 14 - onda * 0.6, 26, 20 - onda * 0.5);
            ctx.stroke();

            ctx.fillStyle = '#ff8419';
            ctx.strokeStyle = '#9a3412';
            ctx.lineWidth = 1.2;
            rectRedondeado(ctx, -18.5, 6, 37, 7.2, 3.2);
            ctx.fill();
            ctx.stroke();
            // Placa frontal metálica con chispa
            ctx.fillStyle = '#cbd5e1';
            rectRedondeado(ctx, -6.5, 6.8, 13, 5.6, 2);
            ctx.fill();
            ctx.fillStyle = '#ff8419';
            dibujarEstrella(ctx, 0, 9.6, 4, 2.6, 1.1, 0);
            ctx.fill();
        } else if (sombreroId === 'auriculares') {
            // Diadema acolchada, copas RGB y micrófono gamer
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 4.6;
            ctx.beginPath();
            arcSeguro(ctx, 0, 17, 21.5, Math.PI * 1.1, Math.PI * 1.9);
            ctx.stroke();
            ctx.strokeStyle = '#2dd4c5';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            arcSeguro(ctx, 0, 17, 21.5, Math.PI * 1.28, Math.PI * 1.72);
            ctx.stroke();

            ctx.fillStyle = '#0f172a';
            rectRedondeado(ctx, -24, 11, 7, 13, 3.2);
            ctx.fill();
            rectRedondeado(ctx, 17, 11, 7, 13, 3.2);
            ctx.fill();
            ctx.fillStyle = '#2dd4c5';
            rectRedondeado(ctx, -22.8, 13, 4.4, 9, 2);
            ctx.fill();
            rectRedondeado(ctx, 18.4, 13, 4.4, 9, 2);
            ctx.fill();
            ctx.fillStyle = '#ff8419';
            ctx.beginPath();
            arcSeguro(ctx, -20.6, 17.5, 1.4);
            arcSeguro(ctx, 20.6, 17.5, 1.4);
            ctx.fill();
            // Micrófono discreto
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(-20, 22);
            ctx.quadraticCurveTo(-17, 26, -10, 25);
            ctx.stroke();
        } else if (sombreroId === 'mago') {
            ctx.fillStyle = '#3b0764';
            ctx.strokeStyle = '#c4b5fd';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 2.5, 19.5, 5.5);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = gradLinealCache(ctx, 's:mago', -10, -20, 12, 2, [[0, '#7c3aed'], [1, '#3b0764']], '#4c1d95');
            ctx.beginPath();
            ctx.moveTo(-12.5, 1.5);
            ctx.quadraticCurveTo(-6, -12, 4, -20);
            ctx.quadraticCurveTo(8, -11, 12.5, 1.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Banda dorada y estrella brillante
            ctx.fillStyle = '#fbbf24';
            rectRedondeado(ctx, -11.5, -2.5, 23, 3.4, 1.4);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            dibujarEstrella(ctx, 0.5, -8.5, 4, 4.2, 1.6, t * 0.6);
            ctx.fill();
        } else if (sombreroId === 'flor') {
            // Flor tricolor boliviana (Kantuta) con hojas verdes
            ctx.translate(9, -1);
            ctx.fillStyle = '#15803d';
            ctx.beginPath();
            ellipseSeguro(ctx, -6, 4, 6, 2.6, 0.5);
            ellipseSeguro(ctx, 5, 5, 5.5, 2.4, -0.4);
            ctx.fill();
            const cols = ['#ef4444', '#fbbf24', '#22c55e', '#ef4444', '#fbbf24', '#22c55e'];
            for (let i = 0; i < 6; i++) {
                const a = (i * Math.PI * 2) / 6 + t * 0.35;
                ctx.fillStyle = cols[i];
                ctx.beginPath();
                ellipseSeguro(ctx, Math.cos(a) * 5.6, Math.sin(a) * 5.6, 4.6, 3.1, a);
                ctx.fill();
            }
            ctx.fillStyle = '#fef9c3';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 3.4);
            ctx.fill();
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 1.4);
            ctx.fill();
        } else if (sombreroId === 'visera') {
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 1.8;
            rectRedondeado(ctx, -17, 10.5, 34, 9.5, 4.5);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = gradLinealCache(ctx, 's:visera', -14, 12, 14, 18, [[0, 'rgba(34, 211, 238, 0.72)'], [0.5, 'rgba(167, 139, 250, 0.65)'], [1, 'rgba(45, 212, 197, 0.72)']], 'rgba(34, 211, 238, 0.5)');
            rectRedondeado(ctx, -14, 12.5, 28, 5.5, 2.4);
            ctx.fill();
            // Brillo diagonal animado
            const barrido = ((t * 18) % 24) - 12;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
            ctx.beginPath();
            ctx.moveTo(barrido - 2, 12.5);
            ctx.lineTo(barrido + 2, 12.5);
            ctx.lineTo(barrido - 1, 18);
            ctx.lineTo(barrido - 5, 18);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }

    function dibujarMascotaForma(ctx, mascotaId, t) {
        if (mascotaId === 'polilla') {
            const ala = Math.sin(t * 16) * 0.45;
            ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 10.5);
            ctx.fill();
            ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
            ctx.beginPath();
            ellipseSeguro(ctx, -5.5, -2, 5.2, 3, -0.5 + ala);
            ellipseSeguro(ctx, 5.5, -2, 5.2, 3, 0.5 - ala);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0.5, 4.6);
            ctx.fill();
            ctx.fillStyle = '#1e293b';
            ctx.beginPath();
            arcSeguro(ctx, -1.6, 0, 0.9);
            arcSeguro(ctx, 1.6, 0, 0.9);
            ctx.fill();
        } else if (mascotaId === 'cubo') {
            ctx.rotate(Math.sin(t * 2.5) * 0.24);
            ctx.fillStyle = '#0f766e';
            rectRedondeado(ctx, -6.5, -5.5, 13, 13, 3);
            ctx.fill();
            ctx.fillStyle = '#2dd4c5';
            ctx.strokeStyle = '#ccfbf1';
            ctx.lineWidth = 1.4;
            rectRedondeado(ctx, -6, -6.5, 12, 12, 2.8);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#06211f';
            ctx.fillRect(-3.4, -2, 2.2, 2.8);
            ctx.fillRect(1.2, -2, 2.2, 2.8);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-3, -1.6, 0.9, 0.9);
            ctx.fillRect(1.6, -1.6, 0.9, 0.9);
        } else if (mascotaId === 'estrella') {
            ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 10.5);
            ctx.fill();
            ctx.fillStyle = '#fbbf24';
            ctx.strokeStyle = '#fef9c3';
            ctx.lineWidth = 1.2;
            dibujarEstrella(ctx, 0, 0, 5, 8.6, 4.3, Math.sin(t * 2.4) * 0.2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#140b03';
            ctx.beginPath();
            arcSeguro(ctx, -2.1, -0.4, 1);
            arcSeguro(ctx, 2.1, -0.4, 1);
            ctx.fill();
            ctx.fillStyle = 'rgba(251, 113, 133, 0.65)';
            ctx.beginPath();
            arcSeguro(ctx, -3.5, 1.3, 1);
            arcSeguro(ctx, 3.5, 1.3, 1);
            ctx.fill();
        } else if (mascotaId === 'gota') {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 1, 9.5);
            ctx.fill();
            ctx.fillStyle = '#38bdf8';
            ctx.strokeStyle = '#e0f2fe';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(0, -9);
            ctx.quadraticCurveTo(8, 1.5, 0, 7.5);
            ctx.quadraticCurveTo(-8, 1.5, 0, -9);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
            ctx.beginPath();
            ellipseSeguro(ctx, -2.2, -1.2, 1.5, 3, -0.3);
            ctx.fill();
            ctx.fillStyle = '#0c4a6e';
            ctx.beginPath();
            arcSeguro(ctx, -1.8, 1.8, 1);
            arcSeguro(ctx, 1.8, 1.8, 1);
            ctx.fill();
        } else if (mascotaId === 'fenix') {
            const aleteo = Math.sin(t * 14) * 2.4;
            ctx.fillStyle = 'rgba(255, 132, 25, 0.26)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 11);
            ctx.fill();
            // Alas ardientes
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(-10, -2 + aleteo);
            ctx.lineTo(-3, -7);
            ctx.lineTo(0, 0);
            ctx.lineTo(3, -7);
            ctx.lineTo(10, -2 + aleteo);
            ctx.lineTo(0, 5);
            ctx.closePath();
            ctx.fill();
            // Cuerpo y cresta
            ctx.fillStyle = '#ff8419';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0.5, 5.6);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.moveTo(-2, -4.5);
            ctx.lineTo(0, -9.5);
            ctx.lineTo(2, -4.5);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#140b03';
            ctx.beginPath();
            arcSeguro(ctx, -1.8, 0, 1);
            arcSeguro(ctx, 1.8, 0, 1);
            ctx.fill();
        } else if (mascotaId === 'cometa') {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(-6, 2, -12, 6);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = '#7dd3fc';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 6);
            ctx.fill();
            ctx.fillStyle = '#f0f9ff';
            ctx.beginPath();
            arcSeguro(ctx, -1, -1, 3.6);
            ctx.fill();
            ctx.fillStyle = '#0c4a6e';
            ctx.beginPath();
            arcSeguro(ctx, -1.5, 0.4, 0.9);
            arcSeguro(ctx, 1.8, 0.4, 0.9);
            ctx.fill();
        } else if (mascotaId === 'buhito') {
            const ala = Math.sin(t * 10) * 1.4;
            // Orejitas de búho
            ctx.fillStyle = '#6d28d9';
            ctx.beginPath();
            ctx.moveTo(-6, -4);
            ctx.lineTo(-7.5, -9.5);
            ctx.lineTo(-2, -6);
            ctx.moveTo(6, -4);
            ctx.lineTo(7.5, -9.5);
            ctx.lineTo(2, -6);
            ctx.fill();
            // Alitas laterales
            ctx.fillStyle = '#7c3aed';
            ctx.beginPath();
            ellipseSeguro(ctx, -7, 1 + ala * 0.4, 2.6, 4.4, 0.3);
            ellipseSeguro(ctx, 7, 1 + ala * 0.4, 2.6, 4.4, -0.3);
            ctx.fill();
            // Cuerpo redondo y pancita crema
            ctx.fillStyle = '#a78bfa';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 7);
            ctx.fill();
            ctx.fillStyle = '#ede9fe';
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 3.2, 4.2, 3.2);
            ctx.fill();
            // Ojazos dorados y piquito naranja
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            arcSeguro(ctx, -2.8, -1.2, 2.4);
            arcSeguro(ctx, 2.8, -1.2, 2.4);
            ctx.fill();
            ctx.fillStyle = '#1e1b4b';
            ctx.beginPath();
            arcSeguro(ctx, -2.8, -1.2, 1.1);
            arcSeguro(ctx, 2.8, -1.2, 1.1);
            ctx.fill();
            ctx.fillStyle = '#ff8419';
            ctx.beginPath();
            ctx.moveTo(-1.4, 0.8);
            ctx.lineTo(1.4, 0.8);
            ctx.lineTo(0, 3);
            ctx.closePath();
            ctx.fill();
        }
    }

    function dibujarMascota(ctx, mascotaId, t) {
        if (!mascotaId || mascotaId === 'ninguna') return;
        const a = t * 2.0;
        const mx = Math.cos(a) * 34;
        const my = Math.sin(a) * 24 - 6 + Math.sin(t * 5) * 3;
        ctx.save();
        ctx.translate(mx, my);
        dibujarMascotaForma(ctx, mascotaId, t);
        ctx.restore();
    }

    function dibujarChispin(ctx, x, y, opts, t) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const pal = COLORES[opts.colorIdx] || COLORES[0];
        const sombreroId = SOMBREROS[opts.sombreroIdx] || 'ninguno';
        const auraId = AURAS[opts.auraIdx] || 'ninguna';
        const mascotaId = MASCOTAS[opts.mascotaIdx] || 'ninguna';
        const muerto = Boolean(opts.flags & 1);
        const impulso = Boolean(opts.flags & 2);
        const inmune = Boolean(opts.flags & 8);
        const afk = Boolean(opts.flags & 16);
        const escala = Number.isFinite(opts.escala) && opts.escala > 0 ? opts.escala : 1;
        const mov = Number.isFinite(opts.mov) ? Math.max(0, Math.min(1, opts.mov)) : 0;
        const dirX = Number.isFinite(opts.dirX) ? Math.max(-1, Math.min(1, opts.dirX)) : 0;
        const dirY = Number.isFinite(opts.dirY) ? Math.max(-1, Math.min(1, opts.dirY)) : 0;
        const idNum = Number(opts.id) || 0;
        const pasoFase = t * (mov > 0.15 ? 11 : 4.8) + idNum;
        const rebote = muerto ? 0 : Math.sin(pasoFase) * (mov > 0.15 ? 3.2 : 1.9);
        const pocaVida = opts.hp !== undefined && opts.mhp && opts.hp / opts.mhp < 0.35 && !muerto;

        ctx.save();
        ctx.translate(x, y);
        if (escala !== 1) ctx.scale(escala, escala);

        // Anillo cooperativo cuando juegas cerca de otros
        if (opts.esYo && opts.aliadosCerca > 0 && !muerto) {
            ctx.save();
            ctx.strokeStyle = 'rgba(45, 212, 197, 0.62)';
            ctx.lineWidth = 2.2;
            ctx.setLineDash(DASH_7_5);
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 17, 28 + Math.sin(t * 5) * 1.6, 12);
            ctx.stroke();
            ctx.restore();
        }

        // Anillo luminoso bajo el jugador local (con destello extra si está en racha ×3+)
        if (opts.esYo && !muerto) {
            const colAnillo = opts.estilo === 'guardian'
                ? 'rgba(52, 211, 153, 0.65)'
                : opts.estilo === 'explorador'
                    ? 'rgba(56, 189, 248, 0.65)'
                    : 'rgba(255, 132, 25, 0.62)';
            ctx.strokeStyle = colAnillo;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 17, 22, 9.2);
            ctx.stroke();

            if (opts.combo >= 3) {
                ctx.strokeStyle = opts.combo >= 5 ? 'rgba(253, 224, 71, 0.84)' : 'rgba(255, 159, 67, 0.68)';
                ctx.lineWidth = opts.combo >= 5 ? 2.4 : 1.8;
                ctx.beginPath();
                ellipseSeguro(ctx, 0, 17, 25 + Math.sin(t * 9) * 1.5, 10.6);
                ctx.stroke();
                if (opts.combo >= 5) {
                    ctx.fillStyle = '#fef08a';
                    for (let k = 0; k < 2; k++) {
                        const aC = t * 4.2 + k * Math.PI;
                        dibujarEstrella(ctx, Math.cos(aC) * 26, Math.sin(aC) * 14 - 2, 4, 4.4, 1.6, aC);
                        ctx.fill();
                    }
                }
            }
        }

        // Sombra en el suelo (se contrae suavemente al saltar)
        const sEsc = muerto ? 0.85 : 1 - rebote * 0.025;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.beginPath();
        ellipseSeguro(ctx, 0, 17.5, 17.5 * sEsc, 7.2 * sEsc);
        ctx.fill();

        // Estela de impulso direccional
        if (impulso) {
            const angImp = Math.atan2(dirY || 0, dirX || 1);
            ctx.save();
            ctx.rotate(angImp);
            ctx.fillStyle = 'rgba(255, 132, 25, 0.24)';
            ctx.beginPath();
            ellipseSeguro(ctx, -12, 0, 26, 17);
            ctx.fill();
            ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-26, -8);
            ctx.lineTo(-38, -11);
            ctx.moveTo(-28, 0);
            ctx.lineTo(-42, 0);
            ctx.moveTo(-26, 8);
            ctx.lineTo(-38, 11);
            ctx.stroke();
            ctx.restore();
        }

        ctx.save();
        ctx.translate(0, rebote);
        if (muerto) ctx.globalAlpha = 0.48;
        else if (inmune && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.72;

        dibujarAura(ctx, auraId, t);

        // Patitas flotantes animadas al caminar
        if (!muerto && !impulso) {
            const pasoIzq = mov > 0.12 ? Math.sin(pasoFase) * 3.2 : 0;
            const pasoDer = mov > 0.12 ? -Math.sin(pasoFase) * 3.2 : 0;
            ctx.fillStyle = pal.hex2;
            ctx.beginPath();
            ellipseSeguro(ctx, -7.5, 16.5 + pasoIzq, 4.4, 3.1);
            ellipseSeguro(ctx, 7.5, 16.5 + pasoDer, 4.4, 3.1);
            ctx.fill();
        }

        // Squash & stretch sutil que da vida y elasticidad al Chispín
        const estira = impulso ? 0.1 : Math.sin(pasoFase) * (mov > 0.15 ? 0.055 : 0.025);
        ctx.save();
        ctx.scale(1 + estira, 1 - estira * 0.85);

        // Orejitas / chispitas superiores con interior luminoso
        ctx.fillStyle = pal.hex2;
        ctx.beginPath();
        ellipseSeguro(ctx, -11.5, -13.5, 6.2, 8.6, -0.46);
        ellipseSeguro(ctx, 11.5, -13.5, 6.2, 8.6, 0.46);
        ctx.fill();
        ctx.fillStyle = pal.brillo;
        ctx.beginPath();
        ellipseSeguro(ctx, -11, -13.2, 2.6, 4.4, -0.46);
        ellipseSeguro(ctx, 11, -13.2, 2.6, 4.4, 0.46);
        ctx.fill();

        // Cuerpo redondeado con sombreado 3D suave (gradiente cacheado por paleta)
        ctx.fillStyle = gradRadialCache(
            ctx,
            `ch:${pal.id}`,
            -6, -7, 3,
            0, 0, 21,
            [[0, pal.brillo], [0.42, pal.hex], [1, pal.hex2]],
            pal.hex
        );
        ctx.strokeStyle = '#0c1324';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, 19.2);
        ctx.fill();
        ctx.stroke();

        // Aro interno sutil del color oscuro y pancita suave
        ctx.strokeStyle = pal.hex2;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, 17.6);
        ctx.stroke();

        // Brillo superior estilo caramelo
        ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.beginPath();
        ellipseSeguro(ctx, -6.5, -9, 6.5, 3.6, -0.42);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.beginPath();
        arcSeguro(ctx, -11.2, -5.8, 1.5);
        ctx.fill();

        // Rostro con mirada direccional, rubor y parpadeo natural
        const miraX = dirX * 2.6;
        const miraY = dirY * 1.6;
        const parpadea = !muerto && !impulso && !afk && ((t + idNum * 1.37) % 4.1 > 3.95);

        if (muerto) {
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.2;
            ctx.lineCap = 'round';
            for (const ox of [-6, 6]) {
                ctx.beginPath();
                ctx.moveTo(ox - 3, -3);
                ctx.lineTo(ox + 3, 3);
                ctx.moveTo(ox + 3, -3);
                ctx.lineTo(ox - 3, 3);
                ctx.stroke();
            }
        } else if (afk) {
            // Expresión dormilona con Zzz flotante
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            arcSeguro(ctx, -6, 0, 3.2, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();
            ctx.beginPath();
            arcSeguro(ctx, 6, 0, 3.2, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();
            ctx.beginPath();
            arcSeguro(ctx, 0, 6.2, 1.8);
            ctx.fillStyle = '#0f172a';
            ctx.fill();
        } else {
            // Mejillas rosadas tiernas
            ctx.fillStyle = 'rgba(255, 130, 165, 0.36)';
            ctx.beginPath();
            ellipseSeguro(ctx, -10.5 + miraX * 0.7, 3.4 + miraY * 0.6, 3.4, 2);
            ellipseSeguro(ctx, 10.5 + miraX * 0.7, 3.4 + miraY * 0.6, 3.4, 2);
            ctx.fill();

            if (parpadea) {
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 2.1;
                ctx.lineCap = 'round';
                ctx.beginPath();
                arcSeguro(ctx, -6 + miraX, 0 + miraY, 3.3, Math.PI * 1.15, Math.PI * 1.85);
                ctx.stroke();
                ctx.beginPath();
                arcSeguro(ctx, 6 + miraX, 0 + miraY, 3.3, Math.PI * 1.15, Math.PI * 1.85);
                ctx.stroke();
            } else {
                // Ojos grandes y brillantes
                ctx.fillStyle = '#0f172a';
                ctx.beginPath();
                ellipseSeguro(ctx, -6 + miraX, -1 + miraY, 3.3, 4.3);
                ellipseSeguro(ctx, 6 + miraX, -1 + miraY, 3.3, 4.3);
                ctx.fill();

                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                arcSeguro(ctx, -7.1 + miraX, -2.7 + miraY, 1.45);
                arcSeguro(ctx, 4.9 + miraX, -2.7 + miraY, 1.45);
                ctx.fill();

                ctx.fillStyle = opts.combo >= 3 ? '#fef08a' : 'rgba(255, 255, 255, 0.7)';
                ctx.beginPath();
                arcSeguro(ctx, -4.9 + miraX, 1.1 + miraY, 0.85);
                arcSeguro(ctx, 7.1 + miraX, 1.1 + miraY, 0.85);
                ctx.fill();
            }

            // Cejas expresivas en impulso o poca vida
            if (impulso) {
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 2;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(-9.5 + miraX, -6.5 + miraY);
                ctx.lineTo(-3 + miraX, -4.5 + miraY);
                ctx.moveTo(9.5 + miraX, -6.5 + miraY);
                ctx.lineTo(3 + miraX, -4.5 + miraY);
                ctx.stroke();
                // Boca entusiasmada
                ctx.fillStyle = '#0f172a';
                ctx.beginPath();
                arcSeguro(ctx, miraX, 4.2 + miraY, 3.2, 0, Math.PI);
                ctx.fill();
            } else if (pocaVida) {
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 1.7;
                ctx.beginPath();
                arcSeguro(ctx, miraX, 7.2 + miraY, 3, Math.PI * 1.2, Math.PI * 1.8);
                ctx.stroke();
                // Gotita de sudor
                ctx.fillStyle = '#7dd3fc';
                ctx.beginPath();
                ctx.moveTo(13, -8);
                ctx.quadraticCurveTo(15.6, -4.5, 13, -3.2);
                ctx.quadraticCurveTo(10.4, -4.5, 13, -8);
                ctx.fill();
            } else {
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 1.8;
                ctx.lineCap = 'round';
                ctx.beginPath();
                arcSeguro(ctx, miraX, 3.6 + miraY, 3.5, 0.16 * Math.PI, 0.84 * Math.PI);
                ctx.stroke();
            }
        }

        ctx.restore(); // fin squash & stretch

        dibujarSombrero(ctx, sombreroId, t);
        dibujarMascota(ctx, mascotaId, t);

        // Zzz flotantes en modo descanso
        if (afk && !muerto) {
            const sube = (t * 14) % 14;
            ctx.font = '800 10px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
            ctx.fillText('z', 14, -14 - sube * 0.5);
            ctx.fillText('Z', 20, -21 - sube * 0.7);
        }

        ctx.restore();

        // Etiqueta de nombre con borde sutil
        if (opts.apodo) {
            const apodoLimpio = textoSeguroCanvas(opts.apodo, 16);
            const texto = opts.nivel ? `${apodoLimpio} · ${opts.nivel}` : apodoLimpio;
            dibujarPastillaTexto(
                ctx, 0, 24, texto,
                '700 11px system-ui, -apple-system, sans-serif',
                12, 16.5, 7,
                opts.esYo ? 'rgba(255, 132, 25, 0.94)' : 'rgba(11, 14, 23, 0.78)',
                opts.esYo ? 'rgba(254, 240, 138, 0.65)' : 'rgba(255, 255, 255, 0.16)',
                opts.esYo ? '#140b03' : '#f4f6fb',
                11.5, 1
            );
        }

        // Cuenta atrás clara sobre el Chispín cuando está reapareciendo
        if (muerto && opts.koSeg > 0) {
            dibujarPastillaTexto(
                ctx, 0, -46, `Reaparece en ${opts.koSeg}s`,
                '800 10.5px system-ui, -apple-system, sans-serif',
                14, 18, 8, 'rgba(11, 14, 23, 0.9)', '#fb7185', '#ffe4e6', 12.5, 1.2
            );
        }

        // Barra de vida redondeada
        if (opts.hp !== undefined && opts.mhp && opts.hp < opts.mhp && !muerto) {
            const pct = Math.max(0, Math.min(1, opts.hp / opts.mhp));
            ctx.fillStyle = 'rgba(8, 12, 22, 0.74)';
            rectRedondeado(ctx, -19, -34, 38, 6, 3);
            ctx.fill();
            if (pct > 0) {
                ctx.fillStyle = pct > 0.35 ? '#34d399' : '#fb7185';
                rectRedondeado(ctx, -18, -33, Math.max(3, 36 * pct), 4, 2);
                ctx.fill();
            }
        }

        // Burbuja de emote estilo cómic con colita
        if (opts.emoteTexto) {
            const emLimpio = textoSeguroCanvas(opts.emoteTexto, 24);
            ctx.textAlign = 'center';
            const w = medirTexto(ctx, '800 12px system-ui, -apple-system, sans-serif', emLimpio) + 18;
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#2dd4c5';
            ctx.lineWidth = 1.6;
            rectRedondeado(ctx, -w / 2, -59, w, 23, 11);
            ctx.fill();
            ctx.stroke();
            // Colita de diálogo
            ctx.beginPath();
            ctx.moveTo(-4, -36.5);
            ctx.lineTo(0, -31.5);
            ctx.lineTo(4, -36.5);
            ctx.closePath();
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.fillStyle = '#0f172a';
            ctx.fillText(emLimpio, 0, -43.5);
        }

        ctx.restore();
    }

    function dibujarMonstruo(ctx, x, y, tipoIdx, hp, mhp, flags, t) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const cargando = Boolean(flags & 1);
        const activo = Boolean(flags & 2);

        ctx.save();
        ctx.translate(x, y);
        const bob = Math.sin(t * (cargando ? 15 : 4.6) + x * 0.03) * (cargando ? 3.2 : 2.2);

        // Sombra suave en el suelo
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.beginPath();
        ellipseSeguro(ctx, 0, tipoIdx === 3 ? 22 : 18.5, tipoIdx === 3 ? 25 : 17.5, 6.8);
        ctx.fill();

        ctx.save();
        ctx.translate(0, bob);

        if (tipoIdx === 0) {
            // BRUMITA: espíritu travieso de bruma violeta con falda ondulada y cuernitos
            const onda = Math.sin(t * 7 + x * 0.05) * 2;
            ctx.fillStyle = 'rgba(139, 92, 246, 0.2)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 22);
            ctx.fill();

            ctx.fillStyle = gradRadialCache(ctx, 'm:0', -4, -6, 3, 0, 0, 19, [[0, '#a78bfa'], [0.55, '#6d28d9'], [1, '#3b0764']], '#6d28d9');
            ctx.strokeStyle = '#ddd6fe';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            arcSeguro(ctx, 0, -2, 16.5, Math.PI, 0);
            ctx.lineTo(16.5, 12);
            ctx.quadraticCurveTo(10, 17 + onda, 5.5, 11.5);
            ctx.quadraticCurveTo(0, 17.5 - onda, -5.5, 11.5);
            ctx.quadraticCurveTo(-11, 17 + onda, -16.5, 12);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Ojos dorados pícaros y colmillito
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ellipseSeguro(ctx, -5.5, -2.5, 3.2, 3.8, -0.2);
            ellipseSeguro(ctx, 5.5, -2.5, 3.2, 3.8, 0.2);
            ctx.fill();
            ctx.fillStyle = '#3b0764';
            ctx.beginPath();
            arcSeguro(ctx, -5, -2, 1.3);
            arcSeguro(ctx, 5, -2, 1.3);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(-3.5, 4);
            ctx.lineTo(-1.5, 7.2);
            ctx.lineTo(0.5, 4);
            ctx.closePath();
            ctx.fill();
        } else if (tipoIdx === 1) {
            // ESPINO: erizo acorazado giratorio que arde al cargar embestida
            if (cargando) {
                ctx.fillStyle = 'rgba(251, 146, 60, 0.28)';
                ctx.beginPath();
                arcSeguro(ctx, 0, 0, 30 + Math.sin(t * 20) * 2.5);
                ctx.fill();
            }
            ctx.save();
            ctx.rotate(t * (cargando ? 12 : activo ? 9.5 : 1.7));
            for (let i = 0; i < 8; i++) {
                ctx.rotate(Math.PI / 4);
                const largo = i % 2 === 0 ? (cargando ? 29 : 25.5) : 21;
                ctx.fillStyle = cargando ? '#fb923c' : i % 2 === 0 ? '#9f1239' : '#e11d48';
                ctx.beginPath();
                ctx.moveTo(15, -4.5);
                ctx.lineTo(largo, 0);
                ctx.lineTo(15, 4.5);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();

            ctx.fillStyle = gradRadialCache(
                ctx, cargando ? 'm:1c' : 'm:1', -5, -5, 3, 0, 0, 19,
                cargando ? [[0, '#fde047'], [0.55, '#f97316'], [1, '#9a3412']] : [[0, '#fb7185'], [0.55, '#e11d48'], [1, '#881337']],
                cargando ? '#fb923c' : '#e11d48'
            );
            ctx.strokeStyle = '#1f0812';
            ctx.lineWidth = 2;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 17.5);
            ctx.fill();
            ctx.stroke();

            // Ojos furiosos con ceño
            ctx.fillStyle = '#fff1f2';
            ctx.beginPath();
            ctx.moveTo(-9, -4);
            ctx.lineTo(-2, -1.5);
            ctx.lineTo(-2, 2.5);
            ctx.lineTo(-9, 2.5);
            ctx.closePath();
            ctx.moveTo(9, -4);
            ctx.lineTo(2, -1.5);
            ctx.lineTo(2, 2.5);
            ctx.lineTo(9, 2.5);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            arcSeguro(ctx, -4.5, 0.4, 1.3);
            arcSeguro(ctx, 4.5, 0.4, 1.3);
            ctx.fill();
        } else if (tipoIdx === 2) {
            // VÓRTICE: orbe arcano con doble anillo rúnico y ojo luminoso
            ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 24);
            ctx.fill();

            ctx.save();
            ctx.rotate(-t * 2.5);
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2.8;
            ctx.setLineDash(DASH_9_6);
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 21);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.rotate(t * 1.9);
            ctx.strokeStyle = 'rgba(45, 212, 197, 0.6)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            for (let i = 0; i < 4; i++) {
                const a = (i * Math.PI) / 2;
                ctx.moveTo(Math.cos(a) * 15, Math.sin(a) * 15);
                ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
            }
            ctx.stroke();
            ctx.restore();

            ctx.fillStyle = gradRadialCache(ctx, 'm:2', -3, -4, 2, 0, 0, 15, [[0, '#1e293b'], [1, '#090d1a']], '#0f172a');
            ctx.strokeStyle = '#2dd4c5';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 14.5);
            ctx.fill();
            ctx.stroke();

            // Ojo arcano pulsante
            const pulsoOjo = 5.4 + Math.sin(t * 6) * 0.8;
            ctx.fillStyle = '#fb7185';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, pulsoOjo);
            ctx.fill();
            ctx.fillStyle = '#fff1f2';
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 0, 1.8, pulsoOjo * 0.72);
            ctx.fill();
        } else if (tipoIdx === 3) {
            // CENTINELA: gólem acorazado con hombreras y grietas incandescentes
            if (cargando) {
                ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
                ctx.beginPath();
                arcSeguro(ctx, 0, 0, 35 + Math.sin(t * 18) * 3);
                ctx.fill();
            }
            // Hombreras pesadas
            ctx.fillStyle = cargando ? '#9a3412' : '#1e293b';
            ctx.strokeStyle = cargando ? '#fde047' : '#ff8419';
            ctx.lineWidth = 2;
            rectRedondeado(ctx, -30, -14, 10, 22, 5);
            ctx.fill();
            ctx.stroke();
            rectRedondeado(ctx, 20, -14, 10, 22, 5);
            ctx.fill();
            ctx.stroke();

            // Cuerpo acorazado
            ctx.fillStyle = gradLinealCache(
                ctx, cargando ? 'm:3c' : 'm:3', 0, -22, 0, 22,
                cargando ? [[0, '#9a3412'], [1, '#431407']] : [[0, '#475569'], [1, '#1e293b']],
                cargando ? '#7c2d12' : '#334155'
            );
            ctx.strokeStyle = cargando ? '#fef08a' : '#ff8419';
            ctx.lineWidth = cargando ? 3.2 : 2.4;
            rectRedondeado(ctx, -23, -22, 46, 44, 12);
            ctx.fill();
            ctx.stroke();

            // Visor oscuro y ojos ardientes
            ctx.fillStyle = '#0f172a';
            rectRedondeado(ctx, -16, -10, 32, 12, 4);
            ctx.fill();
            ctx.fillStyle = cargando ? '#fef08a' : '#ff8419';
            rectRedondeado(ctx, -12, -7, 9, 6, 2);
            ctx.fill();
            rectRedondeado(ctx, 3, -7, 9, 6, 2);
            ctx.fill();

            // Runa energética en el pecho
            ctx.fillStyle = cargando ? '#fde047' : 'rgba(255, 132, 25, 0.72)';
            dibujarEstrella(ctx, 0, 10, 4, 6.5, 2.8, 0);
            ctx.fill();
        } else {
            // PRISMA TRAVIESO: gema alada brillante con aura de tesoro
            const brillo = 0.24 + Math.sin(t * 9) * 0.09;
            ctx.fillStyle = `rgba(253, 224, 71, ${brillo.toFixed(2)})`;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 27);
            ctx.fill();

            // Alas cristalinas dobles aleteando rápido
            const aleteo = Math.sin(t * 18) * 5.2;
            ctx.fillStyle = 'rgba(103, 232, 249, 0.88)';
            ctx.strokeStyle = '#e0f2fe';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ellipseSeguro(ctx, -15, -5 + aleteo * 0.45, 9, 4.8, -0.52);
            ellipseSeguro(ctx, 15, -5 - aleteo * 0.45, 9, 4.8, 0.52);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = 'rgba(196, 181, 253, 0.8)';
            ctx.beginPath();
            ellipseSeguro(ctx, -12, 3 - aleteo * 0.3, 6, 3.2, 0.4);
            ellipseSeguro(ctx, 12, 3 + aleteo * 0.3, 6, 3.2, -0.4);
            ctx.fill();

            // Cuerpo gema facetado
            ctx.fillStyle = gradLinealCache(ctx, 'm:4', -12, -16, 12, 16, [[0, '#fef08a'], [0.5, '#fbbf24'], [1, '#d97706']], '#fbbf24');
            ctx.strokeStyle = '#fef9c3';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -18);
            ctx.lineTo(13.5, -1);
            ctx.lineTo(0, 17);
            ctx.lineTo(-13.5, -1);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Faceta de luz izquierda
            ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.beginPath();
            ctx.moveTo(0, -17);
            ctx.lineTo(-12.2, -1);
            ctx.lineTo(0, 3);
            ctx.closePath();
            ctx.fill();

            // Carita pícara
            ctx.fillStyle = '#140b03';
            ctx.beginPath();
            arcSeguro(ctx, -4.2, -1.5, 2.2);
            arcSeguro(ctx, 4.2, -1.5, 2.2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            arcSeguro(ctx, -4.8, -2.3, 0.8);
            arcSeguro(ctx, 3.6, -2.3, 0.8);
            ctx.fill();
            ctx.strokeStyle = '#140b03';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            arcSeguro(ctx, 0, 2, 3, 0.1 * Math.PI, 0.9 * Math.PI);
            ctx.stroke();

            // Chispita orbitando
            const angP = t * 4.2;
            ctx.fillStyle = '#ffffff';
            dibujarEstrella(ctx, Math.cos(angP) * 20, Math.sin(angP) * 16, 4, 4, 1.3, angP);
            ctx.fill();
        }
        ctx.restore();

        // Barra de vida redondeada sobre el monstruo herido
        if (hp < mhp && mhp > 0) {
            const pct = Math.max(0, Math.min(1, hp / mhp));
            const w = tipoIdx === 3 ? 46 : 36;
            const oy = tipoIdx === 3 ? -34 : -28;
            ctx.fillStyle = 'rgba(8, 12, 22, 0.72)';
            rectRedondeado(ctx, -w / 2, oy, w, 5.5, 2.8);
            ctx.fill();
            ctx.fillStyle = tipoIdx === 4 ? '#fde047' : '#fb7185';
            rectRedondeado(ctx, -w / 2 + 1, oy + 1, Math.max(2, (w - 2) * pct), 3.5, 1.8);
            ctx.fill();
        }
        ctx.restore();
    }

    function dibujarJefe(ctx, x, y, dorado, hp, mhp, flags, t) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const cargando = Boolean(flags & 1);
        const furia = Boolean(flags & 2);
        const embiste = Boolean(flags & 4);

        ctx.save();
        ctx.translate(x, y);

        // Sombra imponente + anillo rúnico en el suelo
        ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
        ctx.beginPath();
        ellipseSeguro(ctx, 0, 56, 62, 20);
        ctx.fill();

        ctx.save();
        ctx.rotate(t * (furia ? 0.9 : 0.45));
        ctx.strokeStyle = dorado ? 'rgba(253, 224, 71, 0.36)' : furia ? 'rgba(251, 113, 133, 0.46)' : 'rgba(167, 139, 250, 0.34)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash(DASH_14_10);
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, 82);
        ctx.stroke();
        ctx.restore();

        const pulso = 1 + Math.sin(t * (cargando ? 14 : furia ? 6.5 : 3.2)) * (cargando ? 0.068 : 0.032);
        ctx.scale(pulso, pulso);

        // Onda de furia / embestida
        if (furia || embiste) {
            ctx.strokeStyle = dorado ? 'rgba(253, 224, 71, 0.78)' : 'rgba(251, 113, 133, 0.8)';
            ctx.lineWidth = 3.6;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 86 + Math.sin(t * 10) * 4);
            ctx.stroke();
        }

        // Halo de presencia
        ctx.fillStyle = dorado ? 'rgba(251, 191, 36, 0.22)' : furia ? 'rgba(244, 63, 94, 0.22)' : 'rgba(139, 92, 246, 0.2)';
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, 78);
        ctx.fill();

        // Monolitos cristalinos orbitando al Coloso
        const numFrag = furia ? 6 : 4;
        for (let i = 0; i < numFrag; i++) {
            const a = t * (furia ? 2.15 : 1.35) + (i * Math.PI * 2) / numFrag;
            const fx = Math.cos(a) * 70;
            const fy = Math.sin(a) * 70;
            ctx.strokeStyle = dorado ? 'rgba(253, 224, 71, 0.28)' : 'rgba(251, 113, 133, 0.28)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 48, Math.sin(a) * 48);
            ctx.lineTo(fx, fy);
            ctx.stroke();

            ctx.save();
            ctx.translate(fx, fy);
            ctx.rotate(a + Math.PI / 2);
            ctx.fillStyle = dorado ? '#fde047' : furia ? '#fb7185' : '#a78bfa';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(0, -12);
            ctx.lineTo(8, 0);
            ctx.lineTo(0, 12);
            ctx.lineTo(-8, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }

        // Hombreras flotantes del Coloso
        const bobHom = Math.sin(t * 4) * 3;
        ctx.fillStyle = dorado ? '#92400e' : '#1e1b4b';
        ctx.strokeStyle = dorado ? '#fde047' : '#fb7185';
        ctx.lineWidth = 2.6;
        for (const lado of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(lado * 48, -26 + bobHom);
            ctx.lineTo(lado * 68, -12 + bobHom);
            ctx.lineTo(lado * 60, 18 + bobHom);
            ctx.lineTo(lado * 46, 12 + bobHom);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }

        // Caparazón octogonal esculpido con sombreado
        ctx.fillStyle = gradRadialCache(
            ctx, dorado ? 'j:d' : furia ? 'j:f' : 'j:n', -14, -18, 10, 0, 0, 62,
            dorado
                ? [[0, '#f59e0b'], [0.6, '#b45309'], [1, '#78350f']]
                : furia
                    ? [[0, '#7e22ce'], [0.6, '#4c1d95'], [1, '#1e1b4b']]
                    : [[0, '#4338ca'], [0.6, '#312e81'], [1, '#1e1b4b']],
            dorado ? '#b45309' : furia ? '#4c1d95' : '#312e81'
        );
        ctx.strokeStyle = cargando ? '#ffffff' : dorado ? '#fde047' : '#fb7185';
        ctx.lineWidth = cargando ? 5.2 : 4;
        trazarPoligono(ctx, 8, 56, Math.PI / 8);
        ctx.fill();
        ctx.stroke();

        // Borde biselado interior y grietas de energía (más intensas en furia)
        ctx.strokeStyle = dorado ? 'rgba(254, 240, 138, 0.42)' : furia ? 'rgba(251, 113, 133, 0.58)' : 'rgba(167, 139, 250, 0.34)';
        ctx.lineWidth = furia ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.moveTo(-36, -24);
        ctx.lineTo(-14, -2);
        ctx.moveTo(36, -24);
        ctx.lineTo(14, -2);
        ctx.moveTo(-32, 34);
        ctx.lineTo(-12, 16);
        ctx.moveTo(32, 34);
        ctx.lineTo(12, 16);
        ctx.stroke();

        // Corona imperial del Coloso Dorado (o cuernos de energía del Coloso Umbral)
        if (dorado) {
            ctx.fillStyle = gradLinealCache(ctx, 'j:cd', -30, -78, 30, -40, [[0, '#fef9c3'], [0.5, '#fbbf24'], [1, '#b45309']], '#fde047');
            ctx.strokeStyle = '#92400e';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(-28, -42);
            ctx.lineTo(-34, -70);
            ctx.lineTo(-11, -54);
            ctx.lineTo(0, -80);
            ctx.lineTo(11, -54);
            ctx.lineTo(34, -70);
            ctx.lineTo(28, -42);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#2dd4c5';
            ctx.beginPath();
            arcSeguro(ctx, 0, -52, 5);
            ctx.fill();
            ctx.fillStyle = '#fb7185';
            ctx.beginPath();
            arcSeguro(ctx, -16, -50, 3.4);
            arcSeguro(ctx, 16, -50, 3.4);
            ctx.fill();
        } else {
            ctx.fillStyle = furia ? '#fb7185' : '#a78bfa';
            ctx.beginPath();
            ctx.moveTo(-26, -44);
            ctx.lineTo(-38, -68);
            ctx.lineTo(-12, -50);
            ctx.closePath();
            ctx.moveTo(26, -44);
            ctx.lineTo(38, -68);
            ctx.lineTo(12, -50);
            ctx.closePath();
            ctx.fill();
        }

        // Núcleo energético giratorio
        const rNuc = cargando ? 19 : 15.5;
        ctx.fillStyle = cargando ? '#ffffff' : dorado ? '#2dd4c5' : '#fb7185';
        ctx.beginPath();
        arcSeguro(ctx, 0, 10, rNuc);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        dibujarEstrella(ctx, 0, 10, 4, rNuc * 0.85, rNuc * 0.34, t * (cargando ? 5 : 1.6));
        ctx.fill();

        // Ojos imponentes con placas de ceño
        ctx.fillStyle = dorado ? '#fef08a' : '#ffffff';
        ctx.beginPath();
        ellipseSeguro(ctx, -20, -14, 10.5, 6.2, furia ? 0.3 : -0.15);
        ellipseSeguro(ctx, 20, -14, 10.5, 6.2, furia ? -0.3 : 0.15);
        ctx.fill();
        ctx.fillStyle = dorado ? '#0f766e' : '#be123c';
        ctx.beginPath();
        arcSeguro(ctx, -19, -13.5, 3.2);
        arcSeguro(ctx, 19, -13.5, 3.2);
        ctx.fill();

        ctx.restore();
    }

    function dibujarProyectil(ctx, x, y, vx, vy, dorado, t = 0) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const mag = Math.hypot(vx || 0, vy || 0);
        const col = dorado ? '#fde047' : '#fb7185';
        const halo = dorado ? 'rgba(253, 224, 71, 0.32)' : 'rgba(251, 113, 133, 0.32)';

        ctx.save();
        ctx.translate(x, y);

        if (mag > 0.4) {
            const ang = Math.atan2(vy, vx);
            ctx.save();
            ctx.rotate(ang);
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.moveTo(4, -5);
            ctx.lineTo(-18, 0);
            ctx.lineTo(4, 5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }

        ctx.fillStyle = halo;
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, 11.5 + Math.sin(t * 14) * 1.2);
        ctx.fill();

        ctx.fillStyle = col;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, 7.2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        arcSeguro(ctx, -1.6, -1.6, 2.4);
        ctx.fill();

        ctx.restore();
    }

    function dibujarDestelloZona(ctx, x, y, colorHex, segRestantes, t) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const tiempo = Number.isFinite(t) ? t : 0;
        const col = colorSeguro(colorHex);
        const pulso = Math.sin(tiempo * 4) * 6;
        const rExt = Math.max(40, 154 + pulso);

        ctx.save();
        ctx.translate(x, y);

        // Halo dorado radial de la zona iluminada (gradiente cacheado escalado suavemente)
        ctx.fillStyle = gradRadialCache(
            ctx, 'dz:halo', 0, 0, 14, 0, 0, 160,
            [[0, 'rgba(253, 224, 71, 0.22)'], [0.6, 'rgba(253, 224, 71, 0.08)'], [1, 'rgba(253, 224, 71, 0.01)']],
            'rgba(253, 224, 71, 0.09)'
        );
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, rExt);
        ctx.fill();

        // Doble anillo giratorio
        ctx.save();
        ctx.rotate(tiempo * 0.45);
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.8;
        ctx.setLineDash(DASH_14_8);
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, rExt);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate(-tiempo * 0.7);
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash(DASH_6_12);
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, Math.max(20, rExt - 22));
        ctx.stroke();
        ctx.restore();

        // Baliza central giratoria (estrella radiante + núcleo)
        ctx.save();
        ctx.rotate(tiempo * 1.15);
        ctx.fillStyle = 'rgba(253, 224, 71, 0.36)';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        dibujarEstrella(ctx, 0, 0, 4, 30, 11, 0);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        dibujarEstrella(ctx, 0, 0, 4, 14, 5, Math.PI / 4);
        ctx.fill();
        ctx.restore();

        // Motitas doradas orbitando la baliza
        for (let i = 0; i < 4; i++) {
            const a = tiempo * 1.8 + (i * Math.PI) / 2;
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            arcSeguro(ctx, Math.cos(a) * 44, Math.sin(a) * 44, 2.8);
            ctx.fill();
        }

        // Etiqueta compacta con tiempo restante
        const seg = Math.max(0, Math.floor(Number(segRestantes) || 0));
        const etiqueta = seg > 0 ? `DESTELLO · ${seg}s` : 'DESTELLO';
        dibujarPastillaTexto(
            ctx, 0, 36, etiqueta,
            '800 11px system-ui, -apple-system, sans-serif',
            16, 19, 8, 'rgba(11, 14, 23, 0.88)', '#fde047', '#fef08a', 13, 1.3
        );

        ctx.restore();
    }

    function dibujarIndicadorObjetivo(ctx, ancho, alto, camX, camY, ox, oy, colFlecha, colTexto, prefijo, escala = 1, hudAbajo = 72, t = 0) {
        if (!Number.isFinite(ox) || !Number.isFinite(oy)) return;
        const esc = Number.isFinite(escala) && escala > 0.1 ? escala : 1;
        const sx = ancho / 2 + (ox - camX) * esc;
        const sy = alto / 2 + (oy - camY) * esc;

        const topSeg = Math.max(52, hudAbajo + 12);
        const botSeg = Math.max(topSeg + 36, alto - 78);
        if (sx > 34 && sx < ancho - 34 && sy > topSeg && sy < botSeg) return;

        const cx = ancho / 2;
        const cy = (topSeg + botSeg) / 2;
        const ang = Math.atan2(sy - cy, sx - cx);
        const halfX = Math.max(24, ancho / 2 - 40);
        const halfY = Math.max(24, (botSeg - topSeg) / 2 - 20);

        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const tx = Math.abs(dx) > 0.0001 ? halfX / Math.abs(dx) : Infinity;
        const ty = Math.abs(dy) > 0.0001 ? halfY / Math.abs(dy) : Infinity;
        const paso = Math.min(tx, ty);

        const ix = Math.max(40, Math.min(ancho - 40, cx + dx * paso));
        const iy = Math.max(topSeg + 16, Math.min(botSeg - 14, cy + dy * paso));
        const distM = Math.max(1, Math.round(Math.hypot(ox - camX, oy - camY) / 14));
        const pulso = 1 + Math.sin(t * 7) * 0.09;

        ctx.save();
        ctx.translate(ix, iy);

        ctx.save();
        ctx.rotate(ang);
        ctx.scale(pulso, pulso);
        ctx.fillStyle = colFlecha;
        ctx.strokeStyle = '#0b0e17';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-8, -10);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-8, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Destello interior de la flecha
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-2, -4);
        ctx.lineTo(0, 0);
        ctx.lineTo(-2, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const etiqueta = `${prefijo} ${distM}m`;
        const fuenteEtq = '800 10px system-ui, -apple-system, sans-serif';
        const w = medirTexto(ctx, fuenteEtq, etiqueta) + 10;
        const offY = iy > alto - 104 ? -22 : 16;
        // Mantener la etiqueta completa dentro del canvas incluso en pantallas de 390 px
        const centroMin = w / 2 + 6;
        const centroMax = Math.max(centroMin, ancho - w / 2 - 6);
        const bx = Math.max(centroMin, Math.min(centroMax, ix)) - ix;
        dibujarPastillaTexto(ctx, bx, offY - 9, etiqueta, fuenteEtq, 10, 16.5, 7, 'rgba(11, 14, 23, 0.9)', colFlecha, colTexto, 11.5, 1.3);

        ctx.restore();
    }

    function dibujarIndicadorJefe(ctx, ancho, alto, camX, camY, jx, jy, dorado, escala = 1, hudAbajo = 72, t = 0) {
        dibujarIndicadorObjetivo(
            ctx,
            ancho,
            alto,
            camX,
            camY,
            jx,
            jy,
            dorado ? '#fbbf24' : '#fb7185',
            dorado ? '#fef08a' : '#ffe4e6',
            dorado ? 'DORADO' : 'JEFE',
            escala,
            hudAbajo,
            t
        );
    }

    function dibujarIndicadorDestello(ctx, ancho, alto, camX, camY, dx, dy, colorHex, escala = 1, hudAbajo = 72, t = 0) {
        const col = colorSeguro(colorHex);
        dibujarIndicadorObjetivo(
            ctx,
            ancho,
            alto,
            camX,
            camY,
            dx,
            dy,
            col,
            '#fef08a',
            'DESTELLO',
            escala,
            hudAbajo,
            t
        );
    }

    function dibujarBaseMinimapa(g, cx, cy, r, enVivo, radMapa) {
        const esc = (r - 3) / radMapa;
        // Primera llamada a arc: siempre el círculo principal del minimapa (radio exacto)
        g.beginPath();
        arcSeguro(g, cx, cy, r);
        g.fillStyle = 'rgba(9, 13, 24, 0.84)';
        g.fill();

        g.save();
        g.clip();
        g.fillStyle = 'rgba(45, 212, 197, 0.14)';
        g.fillRect(cx - r, cy - r, r, r);
        g.fillStyle = 'rgba(255, 132, 25, 0.14)';
        g.fillRect(cx, cy - r, r, r);
        g.fillStyle = 'rgba(167, 139, 250, 0.14)';
        g.fillRect(cx - r, cy, r, r);
        g.fillStyle = 'rgba(56, 189, 248, 0.14)';
        g.fillRect(cx, cy, r, r);
        if (typeof g.moveTo === 'function' && typeof g.lineTo === 'function') {
            g.strokeStyle = 'rgba(255, 255, 255, 0.1)';
            g.lineWidth = 0.8;
            g.beginPath();
            g.moveTo(cx - r, cy);
            g.lineTo(cx + r, cy);
            g.moveTo(cx, cy - r);
            g.lineTo(cx, cy + r);
            g.stroke();
        }
        g.restore();

        g.beginPath();
        arcSeguro(g, cx, cy, r);
        g.strokeStyle = enVivo ? 'rgba(251, 191, 36, 0.82)' : 'rgba(45, 212, 197, 0.68)';
        g.lineWidth = 1.8;
        g.stroke();

        g.beginPath();
        arcSeguro(g, cx, cy, Math.max(2, 260 * esc));
        g.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        g.lineWidth = 1;
        g.stroke();
    }

    function obtenerBaseMinimapa(r, enVivo, radMapa) {
        if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
        const tam = Math.ceil(r * 2 + 6);
        if (!cacheMinimapa.canvas) {
            const c = document.createElement('canvas');
            if (!c || typeof c.getContext !== 'function') return null;
            const g = c.getContext('2d');
            if (!g) return null;
            cacheMinimapa.canvas = c;
            cacheMinimapa.ctx = g;
        }
        const purgado = cacheMinimapa.canvas.width !== tam || cacheMinimapa.canvas.height !== tam;
        if (purgado || cacheMinimapa.r !== r || cacheMinimapa.enVivo !== enVivo || cacheMinimapa.radMapa !== radMapa) {
            cacheMinimapa.canvas.width = tam;
            cacheMinimapa.canvas.height = tam;
            cacheMinimapa.ctx.clearRect(0, 0, tam, tam);
            dibujarBaseMinimapa(cacheMinimapa.ctx, tam / 2, tam / 2, r, enVivo, radMapa);
            cacheMinimapa.r = r;
            cacheMinimapa.enVivo = enVivo;
            cacheMinimapa.radMapa = radMapa;
            cacheMinimapa.tam = tam;
        }
        return cacheMinimapa;
    }

    function dibujarMinimapa(ctx, ancho, alto, radioMapa, yo, remotos, monstruos, jefe, enVivo, hudAbajo = 72, t = 0, destello = null, margenDer = 0, lejanos = null) {
        const radMapa = Math.max(100, Number(radioMapa) || 1150);
        const ladoMenor = Math.min(ancho, alto);
        const r = ladoMenor < 340 || ancho < 420 ? 25 : ancho < 640 ? 32 : 39;
        const cx = ancho - r - 8 - Math.max(0, Number(margenDer) || 0);
        const cy = Math.max(46, hudAbajo) + r + 2;
        if (cy + r > alto - 76) return;
        const esc = (r - 3) / radMapa;

        ctx.save();
        const baseCache = typeof ctx.drawImage === 'function' ? obtenerBaseMinimapa(r, Boolean(enVivo), radMapa) : null;
        if (baseCache && baseCache.canvas) {
            ctx.drawImage(baseCache.canvas, cx - baseCache.tam / 2, cy - baseCache.tam / 2);
        } else {
            dibujarBaseMinimapa(ctx, cx, cy, r, Boolean(enVivo), radMapa);
        }

        if (monstruos) {
            for (const m of monstruos.values()) {
                if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) continue;
                ctx.fillStyle = m.tipo === 4 ? '#fde047' : 'rgba(244, 114, 182, 0.65)';
                ctx.beginPath();
                arcSeguro(ctx, cx + m.x * esc, cy + m.y * esc, m.tipo === 4 ? 2.5 : 1.4);
                ctx.fill();
            }
        }

        if (Array.isArray(lejanos) && lejanos.length > 0) {
            ctx.fillStyle = 'rgba(45, 212, 197, 0.72)';
            for (let i = 0; i < lejanos.length; i++) {
                const pt = lejanos[i];
                if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
                ctx.beginPath();
                arcSeguro(ctx, cx + pt[0] * esc, cy + pt[1] * esc, 2);
                ctx.fill();
            }
        }

        if (remotos) {
            ctx.fillStyle = '#2dd4c5';
            for (const p of remotos.values()) {
                if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
                ctx.beginPath();
                arcSeguro(ctx, cx + p.x * esc, cy + p.y * esc, 2.2);
                ctx.fill();
            }
        }

        if (destello && Number.isFinite(destello.x) && Number.isFinite(destello.y)) {
            const rD = 3.5 + Math.sin(t * 6) * 0.8;
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            arcSeguro(ctx, cx + destello.x * esc, cy + destello.y * esc, Math.max(2.2, rD + 1.5));
            ctx.stroke();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            arcSeguro(ctx, cx + destello.x * esc, cy + destello.y * esc, 2.2);
            ctx.fill();
        }

        if (jefe && Number.isFinite(jefe.x) && Number.isFinite(jefe.y)) {
            const rJ = 3.8 + Math.sin(t * 7) * 0.7;
            ctx.fillStyle = jefe.dorado ? '#fde047' : '#fb7185';
            ctx.beginPath();
            arcSeguro(ctx, cx + jefe.x * esc, cy + jefe.y * esc, Math.max(2.3, rJ));
            ctx.fill();
        }

        if (yo && Number.isFinite(yo.x) && Number.isFinite(yo.y)) {
            ctx.fillStyle = '#ff8419';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            arcSeguro(ctx, cx + yo.x * esc, cy + yo.y * esc, 3);
            ctx.fill();
            ctx.stroke();
        }
        ctx.restore();
    }

    function dibujarJoystick(ctx, joy) {
        if (!joy || !joy.activo) return;
        ctx.save();

        // Base translúcida del joystick con guías direccionales
        ctx.beginPath();
        arcSeguro(ctx, joy.origenX, joy.origenY, joy.radio);
        ctx.fillStyle = 'rgba(11, 16, 30, 0.34)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(45, 212, 197, 0.58)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = 'rgba(153, 246, 228, 0.42)';
        for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            ctx.beginPath();
            arcSeguro(ctx, joy.origenX + Math.cos(a) * (joy.radio - 8), joy.origenY + Math.sin(a) * (joy.radio - 8), 2.2);
            ctx.fill();
        }

        // Línea de tensión sutil entre centro y pulgar
        ctx.strokeStyle = 'rgba(45, 212, 197, 0.36)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(joy.origenX, joy.origenY);
        ctx.lineTo(joy.puntaX, joy.puntaY);
        ctx.stroke();

        // Botón del pulgar con volumen (gradiente cacheado en coordenadas locales)
        ctx.translate(joy.puntaX, joy.puntaY);
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, 22);
        ctx.fillStyle = gradRadialCache(
            ctx,
            'joy:thumb',
            -5, -5, 3,
            0, 0, 22,
            [[0, 'rgba(153, 246, 228, 0.92)'], [0.65, 'rgba(45, 212, 197, 0.8)'], [1, 'rgba(15, 118, 110, 0.82)']],
            'rgba(45, 212, 197, 0.78)'
        );
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.restore();
    }

    function dibujarPreviewChispin(canvas, equipado, t = 0) {
        if (!canvas || typeof canvas.getContext !== 'function') return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const w = canvas.width || 96;
        const h = canvas.height || 96;
        ctx.clearRect(0, 0, w, h);

        // Destello suave de escenario detrás del Chispín
        const cx = w / 2;
        const cy = h / 2 + 6;
        const rHalo = Math.min(w, h) * 0.48;
        ctx.fillStyle = gradRadialCache(
            ctx, `prev:${Math.round(cx)}:${Math.round(cy)}:${Math.round(rHalo)}`, cx, cy, 4, cx, cy, rHalo,
            [[0, 'rgba(45, 212, 197, 0.2)'], [0.65, 'rgba(255, 132, 25, 0.08)'], [1, 'rgba(15, 23, 42, 0)']],
            'rgba(45, 212, 197, 0.1)'
        );
        ctx.beginPath();
        arcSeguro(ctx, cx, cy, Math.min(w, h) * 0.46);
        ctx.fill();

        const escala = Math.min(w, h) / 88;
        dibujarChispin(
            ctx,
            cx,
            cy + 2,
            {
                id: 1,
                colorIdx: indiceColor(equipado.color || 'turquesa'),
                sombreroIdx: indiceDe(SOMBREROS, equipado.sombrero || 'ninguno'),
                auraIdx: indiceDe(AURAS, equipado.aura || 'ninguna'),
                mascotaIdx: indiceDe(MASCOTAS, equipado.mascota || 'ninguna'),
                flags: 0,
                escala: Math.max(0.85, Math.min(1.3, escala)),
            },
            t
        );
    }

    // Miniatura rápida para tarjetas de Aspectos (sombreros, auras y mascotas)
    function dibujarMiniAspecto(canvas, cat, id, t = 0.8) {
        if (!canvas || typeof canvas.getContext !== 'function') return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const w = canvas.width || 44;
        const h = canvas.height || 44;
        ctx.clearRect(0, 0, w, h);

        ctx.save();
        ctx.translate(w / 2, h / 2);

        if (id === 'ninguno' || id === 'ninguna') {
            ctx.strokeStyle = 'rgba(173, 185, 212, 0.55)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 11);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-7, 7);
            ctx.lineTo(7, -7);
            ctx.stroke();
            ctx.restore();
            return;
        }

        if (cat === 'sombrero') {
            ctx.scale(0.86, 0.86);
            ctx.translate(0, 14);
            // Silueta suave de referencia debajo del sombrero
            ctx.fillStyle = 'rgba(148, 163, 184, 0.24)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 15);
            ctx.fill();
            dibujarSombrero(ctx, id, t);
        } else if (cat === 'aura') {
            ctx.scale(0.54, 0.54);
            dibujarAura(ctx, id, t);
            ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 13);
            ctx.fill();
        } else if (cat === 'mascota') {
            ctx.scale(1.65, 1.65);
            dibujarMascotaForma(ctx, id, t);
        }

        ctx.restore();
    }

    window.ValleArte = {
        COLORES,
        SOMBREROS,
        AURAS,
        MASCOTAS,
        indiceColor,
        indiceDe,
        arcSeguro,
        ellipseSeguro,
        rectRedondeado,
        textoSeguroCanvas,
        dibujarEstrella,
        dibujarFondoMundo,
        dibujarDestelloZona,
        dibujarCristal,
        dibujarProyectil,
        dibujarChispin,
        dibujarMonstruo,
        dibujarJefe,
        dibujarIndicadorJefe,
        dibujarIndicadorDestello,
        dibujarMinimapa,
        dibujarJoystick,
        dibujarPreviewChispin,
        dibujarMiniAspecto,
    };
})();
