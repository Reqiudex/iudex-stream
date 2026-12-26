// Ranking, regalos y estado real del directo, con lo que manda Iudex Studio (api/studio.php).
(() => {
    'use strict';

    const PERIODOS = [
        ['hoy', 'Hoy'],
        ['semana', 'Semana'],
        ['mes', 'Mes'],
        ['total', 'Siempre'],
    ];

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const seccion = document.getElementById('comunidad');
    if (!seccion) return;

    let datos = null;
    let periodo = 'semana';
    let usuarioEligioPeriodo = false;

    // Los nombres los escribe el público: siempre textContent, nunca innerHTML.
    function nodo(etiqueta, clase, texto) {
        const n = document.createElement(etiqueta);
        if (clase) n.className = clase;
        if (texto !== undefined) n.textContent = texto;
        return n;
    }

    function iconoSvg(id, claseExtra = '') {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', `ic ic-peq ${claseExtra}`.trim());
        svg.setAttribute('aria-hidden', 'true');
        const use = document.createElementNS(SVG_NS, 'use');
        use.setAttribute('href', `#${id}`);
        svg.append(use);
        return svg;
    }

    function tonoInicial(texto) {
        let h = 0;
        for (const ch of String(texto || '')) {
            h = (h * 33 + ch.codePointAt(0)) >>> 0;
        }
        return `av-tono-${h % 5}`;
    }

    function imagen(url, clase, reemplazoTexto, iconoFallback, tamano, claveTono = '') {
        const vacio = () => {
            const tono = iconoFallback ? '' : ` ${tonoInicial(claveTono || reemplazoTexto)}`;
            const n = nodo('span', `${clase} sin-imagen${tono}`);
            n.setAttribute('aria-hidden', 'true');
            if (iconoFallback) {
                n.append(iconoSvg(iconoFallback));
            } else {
                n.textContent = reemplazoTexto || '?';
            }
            return n;
        };
        if (!url || !url.startsWith('https://')) return vacio();
        const img = nodo('img', clase);
        img.alt = '';
        img.width = tamano;
        img.height = tamano;
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => img.replaceWith(vacio()), { once: true });
        img.src = url;
        return img;
    }

    function filasDe(medida, clavePeriodo) {
        return (datos && datos.ranking && datos.ranking[medida] && Array.isArray(datos.ranking[medida][clavePeriodo]))
            ? datos.ranking[medida][clavePeriodo]
            : [];
    }

    function periodoTieneDatos(clavePeriodo) {
        return filasDe('likes', clavePeriodo).length > 0 || filasDe('diamantes', clavePeriodo).length > 0;
    }

    function primerPeriodoConDatos(medidaOpcional) {
        for (const [clave] of PERIODOS) {
            if (medidaOpcional) {
                if (filasDe(medidaOpcional, clave).length > 0) return clave;
            } else if (periodoTieneDatos(clave)) {
                return clave;
            }
        }
        return null;
    }

    function sincronizarBotonesPeriodo() {
        const botones = document.getElementById('periodos');
        if (!botones) return;
        [...botones.children].forEach((btn) => {
            btn.setAttribute('aria-pressed', String(btn.dataset.periodo === periodo));
        });
    }

    function nombrePeriodo(clave) {
        return (PERIODOS.find(([k]) => k === clave) || ['', clave])[1];
    }

    function seleccionarPeriodo(clave, porUsuario) {
        periodo = clave;
        if (porUsuario) usuarioEligioPeriodo = true;
        sincronizarBotonesPeriodo();
        if (datos) pintar();
        if (porUsuario && typeof window.iudexAnunciarSr === 'function') {
            window.iudexAnunciarSr(`Mostrando ranking de ${nombrePeriodo(clave)}.`);
        }
    }

    function pintarRanking(medida) {
        const lista = document.getElementById(`ranking-${medida}`);
        if (!lista) return;
        const filas = filasDe(medida, periodo);
        const idIcono = medida === 'likes' ? 'ic-corazon' : 'ic-diamante';
        const claseIcono = medida === 'likes' ? 'ic-corazon-acento' : 'ic-diamante-acento';

        if (!filas.length) {
            const li = nodo('li', 'puesto-vacio');
            const icCaja = nodo('span', 'puesto-vacio-icono');
            icCaja.setAttribute('aria-hidden', 'true');
            icCaja.append(iconoSvg(idIcono, claseIcono));

            const titulo = nodo('strong', '', 'Podio disponible');
            const desc = nodo(
                'span',
                '',
                medida === 'likes'
                    ? 'Aún no hay likes registrados en este periodo. ¡Puedes abrir el marcador en el directo!'
                    : 'Aún no hay regalos en este periodo. Cada apoyo aparece aquí al instante.'
            );
            li.append(icCaja, titulo, desc);

            const otro = primerPeriodoConDatos(medida);
            if (otro && otro !== periodo) {
                const btnOtro = nodo('button', 'btn btn-secundario btn-compacto puesto-vacio-btn', `Ver ranking de ${nombrePeriodo(otro)}`);
                btnOtro.type = 'button';
                btnOtro.addEventListener('click', () => {
                    seleccionarPeriodo(otro, true);
                    const contPeriodos = document.getElementById('periodos');
                    const btnDestino = contPeriodos && contPeriodos.children
                        ? [...contPeriodos.children].find((b) => b && b.dataset && b.dataset.periodo === otro)
                        : null;
                    if (btnDestino && typeof btnDestino.focus === 'function') btnDestino.focus();
                });
                li.append(btnOtro);
            }

            lista.replaceChildren(li);
            return;
        }

        lista.replaceChildren(...filas.map((x) => {
            const li = nodo('li', `puesto puesto-${x.puesto}`);
            const esPodio = x.puesto >= 1 && x.puesto <= 3;
            const num = nodo('span', esPodio ? 'puesto-numero puesto-medalla' : 'puesto-numero', `${x.puesto}`);
            if (esPodio) {
                num.setAttribute('aria-label', `Puesto ${x.puesto}`);
                num.title = `Puesto ${x.puesto}`;
            }
            const valor = nodo('span', 'puesto-valor');
            const numValor = Number(x.valor) || 0;
            valor.append(
                document.createTextNode(numValor.toLocaleString('es-BO')),
                nodo('span', 'sr-only', medida === 'likes' ? ' likes' : ' diamantes'),
                iconoSvg(idIcono, claseIcono)
            );
            const inicial = ([...(x.nombre || '?')][0] || '?').toUpperCase();
            li.append(
                num,
                imagen(x.avatar, 'puesto-foto', inicial, null, 36, x.nombre),
                nodo('span', 'puesto-nombre', x.nombre),
                valor
            );
            return li;
        }));
    }

    function pintarRegalos() {
        const caja = document.getElementById('regalos');
        const lista = document.getElementById('regalosLista');
        if (!caja || !lista) return;
        const regalos = Array.isArray(datos.regalos) ? datos.regalos : [];
        caja.hidden = !regalos.length;

        lista.replaceChildren(...regalos.map((x) => {
            const li = nodo('li', 'regalo');
            const texto = nodo('div', 'regalo-texto');
            texto.append(
                nodo('strong', '', x.cantidad > 1 ? `${x.regalo} ×${x.cantidad}` : x.regalo),
                nodo('span', '', x.que)
            );
            li.append(imagen(x.imagen, 'regalo-foto', '', 'ic-regalo', 42), texto);
            const numDiamantes = Number(x.diamantes) || 0;
            if (numDiamantes > 0) {
                const precio = nodo('span', 'regalo-precio');
                precio.append(
                    document.createTextNode(numDiamantes.toLocaleString('es-BO')),
                    nodo('span', 'sr-only', ' diamantes'),
                    iconoSvg('ic-diamante', 'ic-diamante-acento')
                );
                li.append(precio);
            }
            return li;
        }));
    }

    function pintar() {
        const hayRankings = Boolean(
            datos.ranking &&
            Object.values(datos.ranking).some((m) => m && Object.values(m).some((l) => Array.isArray(l) && l.length))
        );
        const hayRegalos = Array.isArray(datos.regalos) && datos.regalos.length > 0;

        if (hayRankings && !usuarioEligioPeriodo && !periodoTieneDatos(periodo)) {
            const sugerido = primerPeriodoConDatos(null);
            if (sugerido) {
                periodo = sugerido;
                sincronizarBotonesPeriodo();
            }
        }

        const rankingsBox = document.getElementById('rankings');
        const esperaBox = document.getElementById('comunidadEspera');
        if (rankingsBox) rankingsBox.hidden = !hayRankings;
        if (esperaBox) esperaBox.hidden = hayRankings || hayRegalos;

        if (hayRankings) {
            pintarRanking('likes');
            pintarRanking('diamantes');
        }
        pintarRegalos();
    }

    const botones = document.getElementById('periodos');
    if (botones) {
        PERIODOS.forEach(([clave, nombre]) => {
            const b = nodo('button', '', nombre);
            b.type = 'button';
            b.dataset.periodo = clave;
            b.setAttribute('aria-pressed', String(clave === periodo));
            b.addEventListener('click', () => seleccionarPeriodo(clave, true));
            botones.append(b);
        });
    }

    let primerIntentoHecho = false;
    let enCurso = false;
    let reqSeq = 0;
    let ultimoJson = '';
    let ultimoEtag = '';
    let controladorActivo = null;
    let refrescoPendiente = false;

    function abortarPeticionActiva() {
        if (controladorActivo) {
            try { controladorActivo.abort(); } catch { /* ignore */ }
            controladorActivo = null;
        }
    }

    function cancelarEnSegundoPlano() {
        abortarPeticionActiva();
        enCurso = false;
    }

    function refrescarCuandoVisible() {
        if (document.hidden) {
            refrescoPendiente = true;
        } else {
            traer(true);
        }
    }

    async function traer(forzar = false) {
        if (!forzar && document.hidden && primerIntentoHecho) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (enCurso && !forzar) return;
        abortarPeticionActiva();

        primerIntentoHecho = true;
        refrescoPendiente = false;
        enCurso = true;
        const miSeq = ++reqSeq;
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        controladorActivo = ctrl;
        const timerAbort = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;

        try {
            const opciones = { cache: 'no-store' };
            if (ctrl) opciones.signal = ctrl.signal;
            if (ultimoEtag) opciones.headers = { 'If-None-Match': ultimoEtag };
            const r = await fetch('api/studio.php', opciones);
            if (miSeq !== reqSeq) return;
            if (r.status === 304) return;
            if (!r.ok) return;
            const etag = r.headers && typeof r.headers.get === 'function' ? r.headers.get('etag') : '';
            const nuevos = await r.json();
            if (!nuevos || typeof nuevos !== 'object' || miSeq !== reqSeq) return;
            if (etag) ultimoEtag = etag;
            const enVivo = nuevos.en_vivo === true;
            window.iudexEnVivo = enVivo;
            window.dispatchEvent(new CustomEvent('iudex:studio', {
                detail: { enVivo, conectado: nuevos.conectado === true },
            }));
            const nuevoJson = JSON.stringify(nuevos);
            const cambio = nuevoJson !== ultimoJson;
            ultimoJson = nuevoJson;
            datos = nuevos;
            if (cambio) pintar();
        } catch {
            // Sin conexión o solicitud cancelada: se conserva lo último mostrado.
        } finally {
            if (timerAbort) clearTimeout(timerAbort);
            if (controladorActivo === ctrl) controladorActivo = null;
            if (miSeq === reqSeq) enCurso = false;
        }
    }

    traer(false);
    setInterval(() => traer(false), 20000);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            cancelarEnSegundoPlano();
        } else {
            const forzarAhora = refrescoPendiente;
            refrescoPendiente = false;
            traer(forzarAhora);
        }
    });
    window.addEventListener('online', refrescarCuandoVisible);
    window.addEventListener('pagehide', cancelarEnSegundoPlano);
    window.addEventListener('pageshow', (ev) => {
        if (ev && ev.persisted) refrescarCuandoVisible();
    });
})();
