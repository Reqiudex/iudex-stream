// Ranking, regalos y estado del directo, con lo que manda Iudex Studio (api/studio.php).
(() => {
    'use strict';
    const PERIODOS = [['hoy', 'Hoy'], ['semana', 'Semana'], ['mes', 'Mes'], ['total', 'Siempre']];
    const UNIDAD = { likes: '❤️', diamantes: '💎' };
    const seccion = document.getElementById('comunidad');
    if (!seccion) return;
    let datos = null;
    let periodo = 'semana';

    // Los nombres los escribe el público: siempre textContent, nunca innerHTML.
    function nodo(etiqueta, clase, texto) {
        const n = document.createElement(etiqueta);
        if (clase) n.className = clase;
        if (texto !== undefined) n.textContent = texto;
        return n;
    }

    function imagen(url, clase, reemplazo) {
        const vacio = () => {
            const n = nodo('span', `${clase} sin-imagen`, reemplazo);
            n.setAttribute('aria-hidden', 'true');
            return n;
        };
        if (!url || !url.startsWith('https://')) return vacio();
        const img = nodo('img', clase);
        img.alt = '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => img.replaceWith(vacio()), { once: true });
        img.src = url;
        return img;
    }

    function pintarRanking(medida) {
        const lista = document.getElementById(`ranking-${medida}`);
        const filas = (datos.ranking && datos.ranking[medida] && datos.ranking[medida][periodo]) || [];
        lista.replaceChildren(...filas.map((x) => {
            const li = nodo('li', `puesto puesto-${x.puesto}`);
            li.append(
                nodo('span', 'puesto-numero', ['🥇', '🥈', '🥉'][x.puesto - 1] || `${x.puesto}`),
                imagen(x.avatar, 'puesto-foto', [...x.nombre][0].toUpperCase()),
                nodo('span', 'puesto-nombre', x.nombre),
                nodo('span', 'puesto-valor', `${x.valor.toLocaleString('es-BO')} ${UNIDAD[medida]}`),
            );
            return li;
        }));
        if (!filas.length) lista.append(nodo('li', 'puesto-vacio', 'Todavía no hay nadie. ¡Puedes ser el primer puesto!'));
    }

    function pintarRegalos() {
        const caja = document.getElementById('regalos');
        caja.hidden = !datos.regalos.length;
        document.getElementById('regalosLista').replaceChildren(...datos.regalos.map((x) => {
            const li = nodo('li', 'regalo');
            const texto = nodo('div', 'regalo-texto');
            texto.append(
                nodo('strong', '', x.cantidad > 1 ? `${x.regalo} ×${x.cantidad}` : x.regalo),
                nodo('span', '', x.que),
            );
            li.append(imagen(x.imagen, 'regalo-foto', '🎁'), texto);
            if (x.diamantes) li.append(nodo('span', 'regalo-precio', `${x.diamantes.toLocaleString('es-BO')} 💎`));
            return li;
        }));
    }

    function pintar() {
        const hay = datos.ranking && Object.values(datos.ranking).some((m) => Object.values(m).some((l) => l.length));
        document.getElementById('rankings').hidden = !hay;
        seccion.hidden = !hay && !datos.regalos.length;
        if (hay) Object.keys(UNIDAD).forEach(pintarRanking);
        pintarRegalos();
    }

    const botones = document.getElementById('periodos');
    PERIODOS.forEach(([clave, nombre]) => {
        const b = nodo('button', '', nombre);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(clave === periodo));
        b.addEventListener('click', () => {
            periodo = clave;
            [...botones.children].forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            if (datos) pintar();
        });
        botones.append(b);
    });

    async function traer() {
        if (document.hidden && datos) return;
        try {
            const r = await fetch('api/studio.php');
            if (!r.ok) return;
            const nuevos = await r.json();
            // updateClock() lo usa para no adivinar el «en vivo» por la hora.
            window.iudexEnVivo = nuevos.en_vivo === true;
            const cambio = JSON.stringify(nuevos) !== JSON.stringify(datos);
            datos = nuevos;
            if (cambio) pintar();
        } catch {
            // Sin conexión: queda lo último que se vio.
        }
    }
    traer();
    setInterval(traer, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) traer(); });
})();
