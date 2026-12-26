// Arte original dibujado en Canvas 2D para Valle Chispa (criaturas, monstruos, jefes y 5 zonas del valle).
// Todas las primitivas geometricas validan radios positivos y numeros finitos para evitar fallos en runtime.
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

    function dibujarFondoMundo(ctx, camX, camY, ancho, alto, radioMapa, t, enVivo, escala = 1) {
        const esc = Number.isFinite(escala) && escala > 0.1 ? escala : 1;
        const radMapa = Math.max(100, Number(radioMapa) || 1150);
        const tiempo = Number.isFinite(t) ? t : 0;

        // Vacio exterior del valle
        ctx.fillStyle = enVivo ? '#120f1c' : '#090d1a';
        ctx.fillRect(0, 0, ancho, alto);

        ctx.save();
        ctx.translate(ancho / 2, alto / 2);
        ctx.scale(esc, esc);
        ctx.translate(-camX, -camY);

        // Isla circular principal
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, radMapa);
        ctx.fillStyle = enVivo ? '#181529' : '#11182c';
        ctx.fill();

        // Recorte interior para zonas, cuadricula y Plaza Central
        ctx.save();
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, radMapa - 2);
        ctx.clip();

        // 4 cuadrantes de biomas distintos del valle
        const cuadrantes = [
            { x: -radMapa, y: -radMapa, w: radMapa, h: radMapa, col: 'rgba(45, 212, 197, 0.055)' }, // Bosque Brisa (NO)
            { x: 0, y: -radMapa, w: radMapa, h: radMapa, col: 'rgba(255, 132, 25, 0.06)' },         // Forja Chispa (NE)
            { x: -radMapa, y: 0, w: radMapa, h: radMapa, col: 'rgba(167, 139, 250, 0.06)' },        // Cima Estelar (SO)
            { x: 0, y: 0, w: radMapa, h: radMapa, col: 'rgba(56, 189, 248, 0.06)' },                // Lago Cuarzo (SE)
        ];
        for (const q of cuadrantes) {
            ctx.fillStyle = q.col;
            ctx.fillRect(q.x, q.y, q.w, q.h);
        }

        // Lineas divisorias sutiles entre las 4 zonas exteriores
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
        ctx.lineWidth = 2;
        ctx.setLineDash([14, 12]);
        ctx.beginPath();
        ctx.moveTo(-radMapa, 0);
        ctx.lineTo(-260, 0);
        ctx.moveTo(260, 0);
        ctx.lineTo(radMapa, 0);
        ctx.moveTo(0, -radMapa);
        ctx.lineTo(0, -260);
        ctx.moveTo(0, 260);
        ctx.lineTo(0, radMapa);
        ctx.stroke();
        ctx.setLineDash([]);

        // Emblemas y hitos visuales en el suelo de cada zona
        // 1) Bosque Brisa (NO): anillos organicos turquesa/menta
        ctx.strokeStyle = 'rgba(45, 212, 197, 0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        arcSeguro(ctx, -500, -470, 175);
        ctx.stroke();
        ctx.fillStyle = 'rgba(52, 211, 153, 0.09)';
        ctx.beginPath();
        arcSeguro(ctx, -500, -470, 115);
        ctx.fill();

        // 2) Forja Chispa (NE): hexagono calido de forja
        ctx.save();
        ctx.translate(500, -470);
        ctx.fillStyle = 'rgba(255, 132, 25, 0.09)';
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3 + Math.PI / 6;
            const px = Math.cos(a) * 145;
            const py = Math.sin(a) * 145;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // 3) Cima Estelar (SO): constelacion y anillo violeta
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.24)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        arcSeguro(ctx, -500, 470, 160);
        ctx.stroke();
        const estrellas = [[-560, 420], [-495, 455], [-435, 430], [-470, 515], [-545, 510]];
        ctx.beginPath();
        for (let i = 0; i < estrellas.length; i++) {
            const [sx, sy] = estrellas[i];
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.fillStyle = 'rgba(221, 214, 254, 0.35)';
        for (const [sx, sy] of estrellas) {
            ctx.beginPath();
            arcSeguro(ctx, sx, sy, 4);
            ctx.fill();
        }

        // 4) Lago Cuarzo (SE): ondas concentricas de agua cristalina
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.beginPath();
        arcSeguro(ctx, 500, 470, 165);
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
        ctx.lineWidth = 1.8;
        for (let k = 0; k < 2; k++) {
            const rOnda = 78 + k * 52 + Math.sin(tiempo * 1.6 + k) * 5;
            ctx.beginPath();
            arcSeguro(ctx, 500, 470, Math.max(20, rOnda));
            ctx.stroke();
        }

        // Rotulos discretos en el suelo para orientarse al instante
        ctx.font = '800 15px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(45, 212, 197, 0.32)';
        ctx.fillText('BOSQUE BRISA · +VEL / +✨', -500, -465);
        ctx.fillStyle = 'rgba(251, 146, 60, 0.34)';
        ctx.fillText('FORJA CHISPA · +DAÑO / +XP', 500, -465);
        ctx.fillStyle = 'rgba(196, 181, 253, 0.34)';
        ctx.fillText('CIMA ESTELAR · -RECARGA', -500, 475);
        ctx.fillStyle = 'rgba(125, 211, 252, 0.34)';
        ctx.fillText('LAGO CUARZO · +IMÁN / +CURA', 500, 475);

        // Cuadricula sutil recortada al area visible segun zoom de camara
        const paso = 96;
        const halfW = ancho / (2 * esc) + paso;
        const halfH = alto / (2 * esc) + paso;
        const minX = Math.max(-radMapa, Math.floor((camX - halfW) / paso) * paso);
        const maxX = Math.min(radMapa, camX + halfW);
        const minY = Math.max(-radMapa, Math.floor((camY - halfH) / paso) * paso);
        const maxY = Math.min(radMapa, camY + halfH);

        ctx.strokeStyle = enVivo ? 'rgba(251, 191, 36, 0.065)' : 'rgba(255, 255, 255, 0.04)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let gx = minX; gx <= maxX; gx += paso) {
            ctx.moveTo(gx, minY);
            ctx.lineTo(gx, maxY);
        }
        for (let gy = minY; gy <= maxY; gy += paso) {
            ctx.moveTo(minX, gy);
            ctx.lineTo(maxX, gy);
        }
        ctx.stroke();

        // Plaza Central (radio 260, arena del Jefe Gigante + regeneracion rapida)
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, 260);
        ctx.fillStyle = enVivo ? 'rgba(251, 191, 36, 0.085)' : 'rgba(255, 132, 25, 0.06)';
        ctx.fill();
        ctx.strokeStyle = enVivo ? 'rgba(251, 191, 36, 0.4)' : 'rgba(45, 212, 197, 0.28)';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Estrella geometrica del centro
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4 + tiempo * 0.08;
            const r = i % 2 === 0 ? 58 : 26;
            const px = Math.cos(a) * r;
            const py = Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = enVivo ? 'rgba(251, 191, 36, 0.3)' : 'rgba(255, 132, 25, 0.24)';
        ctx.stroke();

        ctx.font = '800 12px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = enVivo ? 'rgba(253, 224, 71, 0.34)' : 'rgba(255, 255, 255, 0.24)';
        ctx.fillText('PLAZA CENTRAL', 0, 238);

        // Señales discretas en el borde de la Plaza hacia las 4 zonas exteriores
        ctx.font = '800 11px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = 'rgba(45, 212, 197, 0.56)';
        ctx.fillText('↖ BOSQUE', -172, -168);
        ctx.fillStyle = 'rgba(251, 146, 60, 0.58)';
        ctx.fillText('FORJA ↗', 172, -168);
        ctx.fillStyle = 'rgba(196, 181, 253, 0.58)';
        ctx.fillText('↙ CIMA', -172, 178);
        ctx.fillStyle = 'rgba(125, 211, 252, 0.58)';
        ctx.fillText('LAGO ↘', 172, 178);

        ctx.restore();

        // Borde brillante de la isla
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, radMapa);
        ctx.strokeStyle = enVivo ? '#fbbf24' : '#2dd4c5';
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.restore();
    }

    function dibujarCristal(ctx, x, y, tipo, t) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const flota = Math.sin(t * 3.4 + x * 0.05 + y * 0.05) * 3;
        const r = tipo === 2 ? 13 : tipo === 1 ? 10 : 8;
        const col = tipo === 2 ? '#fde047' : tipo === 1 ? '#ff9f43' : '#2dd4c5';
        const borde = tipo === 2 ? '#fffbeb' : tipo === 1 ? '#ffedd5' : '#ccfbf1';

        ctx.save();
        ctx.translate(x, y + flota);

        ctx.beginPath();
        arcSeguro(ctx, 0, 0, r * 1.65);
        ctx.fillStyle = tipo === 2 ? 'rgba(253, 224, 71, 0.22)' : tipo === 1 ? 'rgba(255, 159, 67, 0.2)' : 'rgba(45, 212, 197, 0.2)';
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, -r * 1.25);
        ctx.lineTo(r * 0.85, 0);
        ctx.lineTo(0, r * 1.25);
        ctx.lineTo(-r * 0.85, 0);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = borde;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, -r * 0.65);
        ctx.lineTo(r * 0.35, -r * 0.1);
        ctx.lineTo(0, r * 0.25);
        ctx.lineTo(-r * 0.35, -r * 0.1);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fill();

        ctx.restore();
    }

    function dibujarAura(ctx, auraId, t) {
        if (!auraId || auraId === 'ninguna') return;
        ctx.save();
        if (auraId === 'brisa') {
            ctx.strokeStyle = 'rgba(45, 212, 197, 0.55)';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([10, 7]);
            ctx.rotate(t * 1.6);
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 29);
            ctx.stroke();
        } else if (auraId === 'chispas') {
            for (let i = 0; i < 4; i++) {
                const a = t * 2.5 + (i * Math.PI) / 2;
                ctx.fillStyle = i % 2 === 0 ? '#ff8419' : '#fde047';
                ctx.beginPath();
                arcSeguro(ctx, Math.cos(a) * 30, Math.sin(a) * 30, 3.6);
                ctx.fill();
            }
        } else if (auraId === 'estelar') {
            ctx.strokeStyle = 'rgba(167, 139, 250, 0.65)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 29 + Math.sin(t * 4) * 2);
            ctx.stroke();
            for (let i = 0; i < 3; i++) {
                const a = -t * 1.9 + (i * Math.PI * 2) / 3;
                ctx.fillStyle = '#ddd6fe';
                ctx.beginPath();
                arcSeguro(ctx, Math.cos(a) * 31, Math.sin(a) * 31, 3);
                ctx.fill();
            }
        } else if (auraId === 'prisma') {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 27);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(251, 113, 133, 0.55)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 32 + Math.sin(t * 3) * 1.5);
            ctx.stroke();
        } else if (auraId === 'halo_dorado') {
            ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 34);
            ctx.fill();
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 30);
            ctx.stroke();
            for (let i = 0; i < 6; i++) {
                const a = t * 1.8 + (i * Math.PI) / 3;
                ctx.fillStyle = '#fef08a';
                ctx.beginPath();
                arcSeguro(ctx, Math.cos(a) * 34, Math.sin(a) * 34, 2.8);
                ctx.fill();
            }
        } else if (auraId === 'solar') {
            ctx.fillStyle = 'rgba(255, 132, 25, 0.16)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 34);
            ctx.fill();
            ctx.rotate(t * 1.3);
            ctx.strokeStyle = '#fb923c';
            ctx.lineWidth = 2.2;
            for (let i = 0; i < 8; i++) {
                const a = (i * Math.PI) / 4;
                ctx.beginPath();
                ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
                ctx.lineTo(Math.cos(a) * 36, Math.sin(a) * 36);
                ctx.stroke();
            }
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 2;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 28);
            ctx.stroke();
        } else if (auraId === 'petalos') {
            for (let i = 0; i < 5; i++) {
                const a = t * 1.5 + (i * Math.PI * 2) / 5;
                ctx.save();
                ctx.translate(Math.cos(a) * 31, Math.sin(a) * 31);
                ctx.rotate(a + 0.6);
                ctx.fillStyle = i % 2 === 0 ? '#fda4af' : '#fef08a';
                ctx.beginPath();
                ellipseSeguro(ctx, 0, 0, 5, 2.6);
                ctx.fill();
                ctx.restore();
            }
        } else if (auraId === 'relampago') {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let i = 0; i <= 12; i++) {
                const a = t * 4 + (i * Math.PI * 2) / 12;
                const rad = i % 2 === 0 ? 33 : 26;
                const px = Math.cos(a) * rad;
                const py = Math.sin(a) * rad;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
        } else if (auraId === 'constelacion') {
            ctx.strokeStyle = 'rgba(129, 140, 248, 0.55)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 0, 34, 18, t * 0.7);
            ctx.stroke();
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 0, 34, 18, -t * 0.7 + Math.PI / 3);
            ctx.stroke();
            for (let i = 0; i < 4; i++) {
                const a = t * 2 + (i * Math.PI) / 2;
                ctx.fillStyle = '#e0e7ff';
                ctx.beginPath();
                arcSeguro(ctx, Math.cos(a) * 32, Math.sin(a) * 20, 2.5);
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
            ctx.strokeStyle = '#15803d';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(0, 2);
            ctx.quadraticCurveTo(2, -7, 0, -11);
            ctx.stroke();
            ctx.fillStyle = '#4ade80';
            ctx.beginPath();
            ellipseSeguro(ctx, 6, -10, 7, 4, -0.4);
            ctx.fill();
        } else if (sombreroId === 'antena') {
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, 1);
            ctx.lineTo(0, -12);
            ctx.stroke();
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            arcSeguro(ctx, 0, -13, 4.5);
            ctx.fill();
        } else if (sombreroId === 'chullo') {
            ctx.fillStyle = '#e11d48';
            ctx.beginPath();
            arcSeguro(ctx, 0, 3, 16, Math.PI, 0);
            ctx.fill();
            ctx.fillStyle = '#2dd4c5';
            ctx.fillRect(-15, -3, 30, 4);
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(-15, 1, 30, 3);
            ctx.fillStyle = '#e11d48';
            rectRedondeado(ctx, -17, 2, 5, 11, 2);
            ctx.fill();
            rectRedondeado(ctx, 12, 2, 5, 11, 2);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            arcSeguro(ctx, 0, -14, 4);
            ctx.fill();
        } else if (sombreroId === 'boina') {
            ctx.fillStyle = '#8b5cf6';
            ctx.beginPath();
            ellipseSeguro(ctx, -2, -2, 16, 7, -0.18);
            ctx.fill();
            ctx.fillStyle = '#4c1d95';
            ctx.fillRect(-1, -10, 3, 4);
        } else if (sombreroId === 'casco') {
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 2.5;
            ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 16, 23, Math.PI * 1.08, Math.PI * 1.92);
            ctx.fill();
            ctx.stroke();
        } else if (sombreroId === 'corona_directo') {
            ctx.fillStyle = '#fbbf24';
            ctx.strokeStyle = '#92400e';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(-12, 2);
            ctx.lineTo(-14, -10);
            ctx.lineTo(-5, -4);
            ctx.lineTo(0, -14);
            ctx.lineTo(5, -4);
            ctx.lineTo(14, -10);
            ctx.lineTo(12, 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#2dd4c5';
            ctx.beginPath();
            arcSeguro(ctx, 0, -3, 2.8);
            ctx.fill();
        } else if (sombreroId === 'bandana') {
            const onda = Math.sin(t * 7) * 2.5;
            ctx.fillStyle = '#ff8419';
            rectRedondeado(ctx, -18, 6, 36, 7, 3);
            ctx.fill();
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            arcSeguro(ctx, 0, 9.5, 2.4);
            ctx.fill();
            ctx.strokeStyle = '#ff8419';
            ctx.lineWidth = 3.2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(16, 9);
            ctx.quadraticCurveTo(23, 7 + onda, 27, 13 + onda);
            ctx.moveTo(16, 11);
            ctx.quadraticCurveTo(22, 14 - onda * 0.6, 25, 19 - onda * 0.5);
            ctx.stroke();
        } else if (sombreroId === 'auriculares') {
            // Diadema y copas gamer
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 4;
            ctx.beginPath();
            arcSeguro(ctx, 0, 17, 21, Math.PI * 1.12, Math.PI * 1.88);
            ctx.stroke();
            ctx.fillStyle = '#2dd4c5';
            rectRedondeado(ctx, -23, 12, 6, 12, 3);
            ctx.fill();
            rectRedondeado(ctx, 17, 12, 6, 12, 3);
            ctx.fill();
            ctx.strokeStyle = '#ff8419';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(-22, 14, 4, 8);
            ctx.strokeRect(18, 14, 4, 8);
        } else if (sombreroId === 'mago') {
            ctx.fillStyle = '#4c1d95';
            ctx.strokeStyle = '#a78bfa';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 2, 18, 5);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-12, 1);
            ctx.lineTo(2, -18);
            ctx.lineTo(12, 1);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            arcSeguro(ctx, 1, -6, 2.6);
            ctx.fill();
        } else if (sombreroId === 'flor') {
            // Flor tricolor andina (Kantuta)
            ctx.translate(8, -2);
            const cols = ['#ef4444', '#fbbf24', '#22c55e', '#ef4444', '#fbbf24'];
            for (let i = 0; i < 5; i++) {
                const a = (i * Math.PI * 2) / 5 + t * 0.4;
                ctx.fillStyle = cols[i];
                ctx.beginPath();
                arcSeguro(ctx, Math.cos(a) * 5.5, Math.sin(a) * 5.5, 4);
                ctx.fill();
            }
            ctx.fillStyle = '#fef9c3';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 3);
            ctx.fill();
        } else if (sombreroId === 'visera') {
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 1.8;
            rectRedondeado(ctx, -16, 11, 32, 9, 4);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = 'rgba(34, 211, 238, 0.45)';
            rectRedondeado(ctx, -13, 13, 26, 5, 2);
            ctx.fill();
        }
        ctx.restore();
    }

    function dibujarMascota(ctx, mascotaId, t) {
        if (!mascotaId || mascotaId === 'ninguna') return;
        const a = t * 2.1;
        const mx = Math.cos(a) * 33;
        const my = Math.sin(a) * 24 - 6 + Math.sin(t * 5) * 3;
        ctx.save();
        ctx.translate(mx, my);

        if (mascotaId === 'polilla') {
            ctx.fillStyle = 'rgba(253, 224, 71, 0.32)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 9);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 4.5);
            ctx.fill();
        } else if (mascotaId === 'cubo') {
            ctx.rotate(t * 2.2);
            ctx.fillStyle = '#2dd4c5';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;
            ctx.fillRect(-5, -5, 10, 10);
            ctx.strokeRect(-5, -5, 10, 10);
        } else if (mascotaId === 'estrella') {
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            for (let i = 0; i < 10; i++) {
                const ang = (i * Math.PI) / 5 - Math.PI / 2;
                const rad = i % 2 === 0 ? 7 : 3;
                if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
                else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
            }
            ctx.closePath();
            ctx.fill();
        } else if (mascotaId === 'gota') {
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.moveTo(0, -8);
            ctx.quadraticCurveTo(7, 2, 0, 7);
            ctx.quadraticCurveTo(-7, 2, 0, -8);
            ctx.fill();
        } else if (mascotaId === 'fenix') {
            ctx.fillStyle = '#ff8419';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 6);
            ctx.fill();
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(-8, -2);
            ctx.lineTo(-3, -6);
            ctx.lineTo(0, 0);
            ctx.lineTo(3, -6);
            ctx.lineTo(8, -2);
            ctx.lineTo(0, 3);
            ctx.closePath();
            ctx.fill();
        } else if (mascotaId === 'cometa') {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(-10, 5);
            ctx.stroke();
            ctx.fillStyle = '#e0f2fe';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 5.2);
            ctx.fill();
        } else if (mascotaId === 'buhito') {
            ctx.fillStyle = '#a78bfa';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 6.5);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            arcSeguro(ctx, -2.5, -1, 2);
            arcSeguro(ctx, 2.5, -1, 2);
            ctx.fill();
            ctx.fillStyle = '#1e1b4b';
            ctx.beginPath();
            arcSeguro(ctx, -2.5, -1, 0.9);
            arcSeguro(ctx, 2.5, -1, 0.9);
            ctx.fill();
        }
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
        const escala = Number.isFinite(opts.escala) && opts.escala > 0 ? opts.escala : 1;
        const rebote = muerto ? 0 : Math.sin(t * 5.5 + (opts.id || 0)) * 2.2;

        ctx.save();
        ctx.translate(x, y);
        if (escala !== 1) ctx.scale(escala, escala);

        // Anillo cooperativo cuando juegas cerca de otros
        if (opts.esYo && opts.aliadosCerca > 0 && !muerto) {
            ctx.save();
            ctx.strokeStyle = 'rgba(45, 212, 197, 0.55)';
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 5]);
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 17, 27 + Math.sin(t * 5) * 1.5, 11.5);
            ctx.stroke();
            ctx.restore();
        }

        // Anillo sutil bajo el jugador local
        if (opts.esYo && !muerto) {
            ctx.strokeStyle = 'rgba(255, 132, 25, 0.55)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ellipseSeguro(ctx, 0, 17, 22, 9);
            ctx.stroke();
        }

        // Sombra en el suelo
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.beginPath();
        ellipseSeguro(ctx, 0, 17, 17, 7);
        ctx.fill();

        if (impulso) {
            ctx.fillStyle = 'rgba(255, 132, 25, 0.3)';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 29);
            ctx.fill();
        }

        ctx.save();
        ctx.translate(0, rebote);
        if (muerto) ctx.globalAlpha = 0.48;
        else if (inmune && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.72;

        dibujarAura(ctx, auraId, t);

        // Orejitas / chispitas superiores originales del Chispin
        ctx.fillStyle = pal.hex2;
        ctx.beginPath();
        ellipseSeguro(ctx, -11, -13, 6, 8, -0.45);
        ellipseSeguro(ctx, 11, -13, 6, 8, 0.45);
        ctx.fill();

        // Cuerpo redondeado
        ctx.fillStyle = pal.hex;
        ctx.strokeStyle = pal.hex2;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, 19);
        ctx.fill();
        ctx.stroke();

        // Brillo superior
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ellipseSeguro(ctx, -6, -8, 6, 3.5, -0.4);
        ctx.fill();

        // Ojos expresivos
        if (muerto) {
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.2;
            for (const ox of [-6, 6]) {
                ctx.beginPath();
                ctx.moveTo(ox - 3, -3);
                ctx.lineTo(ox + 3, 3);
                ctx.moveTo(ox + 3, -3);
                ctx.lineTo(ox - 3, 3);
                ctx.stroke();
            }
        } else {
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ellipseSeguro(ctx, -6, -1, 3.2, 4.1);
            ellipseSeguro(ctx, 6, -1, 3.2, 4.1);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            arcSeguro(ctx, -7, -2.5, 1.3);
            arcSeguro(ctx, 5, -2.5, 1.3);
            ctx.fill();

            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            arcSeguro(ctx, 0, 3.5, 3.6, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();
        }

        dibujarSombrero(ctx, sombreroId, t);
        dibujarMascota(ctx, mascotaId, t);
        ctx.restore();

        // Etiqueta de nombre y barra de vida
        if (opts.apodo) {
            const apodoLimpio = textoSeguroCanvas(opts.apodo, 16);
            ctx.font = '700 11px system-ui, -apple-system, sans-serif';
            ctx.textAlign = 'center';
            const texto = opts.nivel ? `${apodoLimpio} · ${opts.nivel}` : apodoLimpio;
            const anchoTxt = ctx.measureText(texto).width + 10;
            ctx.fillStyle = opts.esYo ? 'rgba(255, 132, 25, 0.92)' : 'rgba(11, 14, 23, 0.74)';
            rectRedondeado(ctx, -anchoTxt / 2, 24, anchoTxt, 16, 6);
            ctx.fill();
            ctx.fillStyle = opts.esYo ? '#140b03' : '#f4f6fb';
            ctx.fillText(texto, 0, 35);
        }

        if (opts.hp !== undefined && opts.mhp && opts.hp < opts.mhp && !muerto) {
            const pct = Math.max(0, Math.min(1, opts.hp / opts.mhp));
            ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
            ctx.fillRect(-18, -32, 36, 5);
            ctx.fillStyle = pct > 0.35 ? '#34d399' : '#fb7185';
            ctx.fillRect(-18, -32, 36 * pct, 5);
        }

        if (opts.emoteTexto) {
            const emLimpio = textoSeguroCanvas(opts.emoteTexto, 24);
            ctx.font = '700 12px system-ui, -apple-system, sans-serif';
            ctx.textAlign = 'center';
            const w = ctx.measureText(emLimpio).width + 16;
            ctx.fillStyle = '#ffffff';
            rectRedondeado(ctx, -w / 2, -56, w, 22, 10);
            ctx.fill();
            ctx.fillStyle = '#141824';
            ctx.fillText(emLimpio, 0, -41);
        }

        ctx.restore();
    }

    function dibujarMonstruo(ctx, x, y, tipoIdx, hp, mhp, flags, t) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const cargando = Boolean(flags & 1);
        const activo = Boolean(flags & 2);

        ctx.save();
        ctx.translate(x, y);
        const bob = Math.sin(t * (cargando ? 14 : 4.5) + x * 0.03) * (cargando ? 3 : 2);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.beginPath();
        ellipseSeguro(ctx, 0, 18, tipoIdx === 3 ? 24 : 17, 6.5);
        ctx.fill();

        ctx.save();
        ctx.translate(0, bob);

        if (tipoIdx === 0) {
            ctx.fillStyle = '#6d28d9';
            ctx.strokeStyle = '#c4b5fd';
            ctx.lineWidth = 2;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 17);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            arcSeguro(ctx, -5, -2, 3);
            arcSeguro(ctx, 5, -2, 3);
            ctx.fill();
        } else if (tipoIdx === 1) {
            ctx.save();
            ctx.rotate(t * (cargando ? 11 : activo ? 9 : 1.5));
            ctx.fillStyle = cargando ? '#f97316' : '#be123c';
            for (let i = 0; i < 8; i++) {
                ctx.rotate(Math.PI / 4);
                ctx.beginPath();
                ctx.moveTo(16, -4);
                ctx.lineTo(cargando ? 28 : 25, 0);
                ctx.lineTo(16, 4);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
            ctx.fillStyle = cargando ? '#fb923c' : '#e11d48';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 18);
            ctx.fill();
            ctx.fillStyle = '#fff1f2';
            ctx.fillRect(-7, -3, 5, 4);
            ctx.fillRect(2, -3, 5, 4);
        } else if (tipoIdx === 2) {
            ctx.save();
            ctx.rotate(-t * 2.4);
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 3;
            ctx.setLineDash([9, 6]);
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 20);
            ctx.stroke();
            ctx.restore();
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = '#2dd4c5';
            ctx.lineWidth = 2;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 14);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#fb7185';
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 5.5);
            ctx.fill();
        } else if (tipoIdx === 3) {
            ctx.fillStyle = cargando ? '#7c2d12' : '#334155';
            ctx.strokeStyle = cargando ? '#fde047' : '#ff8419';
            ctx.lineWidth = cargando ? 3.5 : 2.6;
            rectRedondeado(ctx, -24, -22, 48, 44, 12);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = cargando ? '#fef08a' : '#ff8419';
            ctx.fillRect(-12, -6, 9, 6);
            ctx.fillRect(3, -6, 9, 6);
        } else {
            const brillo = 0.22 + Math.sin(t * 9) * 0.08;
            ctx.fillStyle = `rgba(253, 224, 71, ${brillo.toFixed(2)})`;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 25);
            ctx.fill();

            const aleteo = Math.sin(t * 18) * 5;
            ctx.fillStyle = '#67e8f9';
            ctx.beginPath();
            ellipseSeguro(ctx, -14, -4 + aleteo * 0.4, 8, 4.5, -0.5);
            ellipseSeguro(ctx, 14, -4 - aleteo * 0.4, 8, 4.5, 0.5);
            ctx.fill();

            ctx.fillStyle = '#fbbf24';
            ctx.strokeStyle = '#fef9c3';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(0, -17);
            ctx.lineTo(13, 0);
            ctx.lineTo(0, 16);
            ctx.lineTo(-13, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#140b03';
            ctx.beginPath();
            arcSeguro(ctx, -4, -1, 2.2);
            arcSeguro(ctx, 4, -1, 2.2);
            ctx.fill();
        }
        ctx.restore();

        if (hp < mhp && mhp > 0) {
            const pct = Math.max(0, Math.min(1, hp / mhp));
            const w = tipoIdx === 3 ? 46 : 34;
            const oy = tipoIdx === 3 ? -32 : -26;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
            ctx.fillRect(-w / 2, oy, w, 5);
            ctx.fillStyle = tipoIdx === 4 ? '#fde047' : '#fb7185';
            ctx.fillRect(-w / 2, oy, w * pct, 5);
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

        ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
        ctx.beginPath();
        ellipseSeguro(ctx, 0, 54, 58, 18);
        ctx.fill();

        const pulso = 1 + Math.sin(t * (cargando ? 13 : furia ? 6 : 3)) * (cargando ? 0.065 : 0.03);
        ctx.scale(pulso, pulso);

        if (furia || embiste) {
            ctx.strokeStyle = dorado ? 'rgba(253, 224, 71, 0.72)' : 'rgba(251, 113, 133, 0.75)';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            arcSeguro(ctx, 0, 0, 82 + Math.sin(t * 9) * 4);
            ctx.stroke();
        }

        ctx.fillStyle = dorado ? 'rgba(251, 191, 36, 0.2)' : 'rgba(239, 68, 68, 0.18)';
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, 78);
        ctx.fill();

        const numFrag = furia ? 6 : 4;
        for (let i = 0; i < numFrag; i++) {
            const a = t * (furia ? 2.1 : 1.4) + (i * Math.PI * 2) / numFrag;
            const fx = Math.cos(a) * 68;
            const fy = Math.sin(a) * 68;
            ctx.fillStyle = dorado ? '#fde047' : furia ? '#fb7185' : '#a78bfa';
            ctx.beginPath();
            arcSeguro(ctx, fx, fy, 10);
            ctx.fill();
        }

        ctx.fillStyle = dorado ? '#b45309' : furia ? '#4c1d95' : '#312e81';
        ctx.strokeStyle = cargando ? '#ffffff' : dorado ? '#fde047' : '#fb7185';
        ctx.lineWidth = cargando ? 5 : 4;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4 + Math.PI / 8;
            const r = 56;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (dorado) {
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(-26, -42);
            ctx.lineTo(-32, -68);
            ctx.lineTo(-10, -52);
            ctx.lineTo(0, -76);
            ctx.lineTo(10, -52);
            ctx.lineTo(32, -68);
            ctx.lineTo(26, -42);
            ctx.closePath();
            ctx.fill();
        }

        ctx.fillStyle = cargando ? '#ffffff' : dorado ? '#2dd4c5' : '#fb7185';
        ctx.beginPath();
        arcSeguro(ctx, 0, 6, cargando ? 18 : 15);
        ctx.fill();

        ctx.fillStyle = dorado ? '#fef08a' : '#ffffff';
        ctx.beginPath();
        ellipseSeguro(ctx, -19, -14, 9, 6, furia ? 0.25 : -0.2);
        ellipseSeguro(ctx, 19, -14, 9, 6, furia ? -0.25 : 0.2);
        ctx.fill();

        ctx.restore();
    }

    function dibujarDestelloZona(ctx, x, y, colorHex, segRestantes, t) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const tiempo = Number.isFinite(t) ? t : 0;
        const col = typeof colorHex === 'string' && /^#[0-9a-f]{3,8}$/i.test(colorHex) ? colorHex : '#fde047';
        const pulso = Math.sin(tiempo * 4) * 6;
        const rExt = Math.max(40, 152 + pulso);

        ctx.save();
        ctx.translate(x, y);

        // Halo dorado de la zona iluminada
        ctx.fillStyle = 'rgba(253, 224, 71, 0.08)';
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, rExt);
        ctx.fill();

        ctx.strokeStyle = col;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        arcSeguro(ctx, 0, 0, rExt);
        ctx.stroke();
        ctx.setLineDash([]);

        // Baliza central giratoria (estrella de 4 puntas)
        ctx.save();
        ctx.rotate(tiempo * 1.1);
        ctx.fillStyle = 'rgba(253, 224, 71, 0.32)';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const r = i % 2 === 0 ? 28 : 11;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Etiqueta compacta con tiempo restante
        const seg = Math.max(0, Math.floor(Number(segRestantes) || 0));
        const etiqueta = seg > 0 ? `DESTELLO · ${seg}s` : 'DESTELLO';
        ctx.font = '800 11px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        const w = ctx.measureText(etiqueta).width + 14;
        ctx.fillStyle = 'rgba(11, 14, 23, 0.84)';
        rectRedondeado(ctx, -w / 2, 34, w, 18, 7);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.fillText(etiqueta, 0, 46);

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
        const pulso = 1 + Math.sin(t * 7) * 0.08;

        ctx.save();
        ctx.translate(ix, iy);

        ctx.save();
        ctx.rotate(ang);
        ctx.scale(pulso, pulso);
        ctx.fillStyle = colFlecha;
        ctx.strokeStyle = '#0b0e17';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(-8, -9);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-8, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        const etiqueta = `${prefijo} ${distM}m`;
        ctx.font = '800 10px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        const w = ctx.measureText(etiqueta).width + 10;
        const offY = iy > alto - 104 ? -22 : 16;
        ctx.fillStyle = 'rgba(11, 14, 23, 0.88)';
        rectRedondeado(ctx, -w / 2, offY - 9, w, 16, 6);
        ctx.fill();
        ctx.strokeStyle = colFlecha;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = colTexto;
        ctx.fillText(etiqueta, 0, offY + 2);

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
        const col = typeof colorHex === 'string' && /^#[0-9a-f]{3,8}$/i.test(colorHex) ? colorHex : '#fde047';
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

    function dibujarMinimapa(ctx, ancho, alto, radioMapa, yo, remotos, monstruos, jefe, enVivo, hudAbajo = 72, t = 0, destello = null) {
        const radMapa = Math.max(100, Number(radioMapa) || 1150);
        const r = ancho < 420 ? 25 : ancho < 640 ? 32 : 39;
        const cx = ancho - r - 8;
        const cy = Math.max(46, hudAbajo) + r + 2;
        if (cy + r > alto - 76) return;
        const esc = (r - 3) / radMapa;

        ctx.save();
        ctx.beginPath();
        arcSeguro(ctx, cx, cy, r);
        ctx.fillStyle = 'rgba(11, 14, 23, 0.78)';
        ctx.fill();

        // Tinte muy sutil de los 4 biomas dentro del minimapa
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(45, 212, 197, 0.12)';
        ctx.fillRect(cx - r, cy - r, r, r);
        ctx.fillStyle = 'rgba(255, 132, 25, 0.12)';
        ctx.fillRect(cx, cy - r, r, r);
        ctx.fillStyle = 'rgba(167, 139, 250, 0.12)';
        ctx.fillRect(cx - r, cy, r, r);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.fillRect(cx, cy, r, r);
        ctx.restore();

        ctx.beginPath();
        arcSeguro(ctx, cx, cy, r);
        ctx.strokeStyle = enVivo ? 'rgba(251, 191, 36, 0.72)' : 'rgba(45, 212, 197, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Anillo sutil de la Plaza Central
        ctx.beginPath();
        arcSeguro(ctx, cx, cy, Math.max(2, 260 * esc));
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 1;
        ctx.stroke();

        if (monstruos) {
            for (const m of monstruos.values()) {
                if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) continue;
                ctx.fillStyle = m.tipo === 4 ? '#fde047' : 'rgba(244, 114, 182, 0.6)';
                ctx.beginPath();
                arcSeguro(ctx, cx + m.x * esc, cy + m.y * esc, m.tipo === 4 ? 2.4 : 1.4);
                ctx.fill();
            }
        }

        if (remotos) {
            ctx.fillStyle = '#2dd4c5';
            for (const p of remotos.values()) {
                if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
                ctx.beginPath();
                arcSeguro(ctx, cx + p.x * esc, cy + p.y * esc, 2.1);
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
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            arcSeguro(ctx, cx + yo.x * esc, cy + yo.y * esc, 2.9);
            ctx.fill();
            ctx.stroke();
        }
        ctx.restore();
    }

    function dibujarJoystick(ctx, joy) {
        if (!joy || !joy.activo) return;
        ctx.save();
        ctx.beginPath();
        arcSeguro(ctx, joy.origenX, joy.origenY, joy.radio);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(45, 212, 197, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        arcSeguro(ctx, joy.puntaX, joy.puntaY, 22);
        ctx.fillStyle = 'rgba(45, 212, 197, 0.74)';
        ctx.fill();
        ctx.restore();
    }

    function dibujarPreviewChispin(canvas, equipado, t = 0) {
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        dibujarChispin(
            ctx,
            canvas.width / 2,
            canvas.height / 2 + 8,
            {
                id: 1,
                colorIdx: indiceColor(equipado.color || 'turquesa'),
                sombreroIdx: indiceDe(SOMBREROS, equipado.sombrero || 'ninguno'),
                auraIdx: indiceDe(AURAS, equipado.aura || 'ninguna'),
                mascotaIdx: indiceDe(MASCOTAS, equipado.mascota || 'ninguna'),
                flags: 0,
                escala: 1.15,
            },
            t
        );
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
        dibujarFondoMundo,
        dibujarDestelloZona,
        dibujarCristal,
        dibujarChispin,
        dibujarMonstruo,
        dibujarJefe,
        dibujarIndicadorJefe,
        dibujarIndicadorDestello,
        dibujarMinimapa,
        dibujarJoystick,
        dibujarPreviewChispin,
    };
})();
