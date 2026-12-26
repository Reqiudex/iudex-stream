/* Votación del juego: autocompletado (no se escribe nombre libre) y voto sin salir de la página. */
(() => {
    const lista = document.getElementById('votoLista');
    if (!lista || !window.fetch) return;
    const estado = document.getElementById('votoEstado');
    const formulario = document.getElementById('votoForm');

    // Solo se redibuja tras votar: una lista que se mueve sola haría tocar el juego equivocado.
    const pintar = (d) => {
        const maximo = Math.max(1, d.opciones[0]?.votos || 1);
        lista.replaceChildren(...d.opciones.map((o) => {
            const fila = document.createElement('li');
            if (o.id === d.tu_voto) fila.className = 'es-mio';
            fila.style.setProperty('--parte', `${Math.round((100 * o.votos) / maximo)}%`);
            const nombre = Object.assign(document.createElement('span'), { className: 'voto-nombre', textContent: o.nombre });
            const cuenta = Object.assign(document.createElement('span'), { className: 'voto-cuenta', textContent: `${o.votos} ${o.votos === 1 ? 'voto' : 'votos'}` });
            const boton = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-secundario btn-compacto', textContent: 'Votar' });
            boton.dataset.id = o.id;
            boton.setAttribute('aria-label', `Votar por ${o.nombre}`);
            fila.append(nombre, cuenta, boton);
            return fila;
        }));
        document.getElementById('votoVacio')?.remove();
    };

    async function votar(id) {
        estado.textContent = 'Enviando…';
        try {
            const datos = new FormData();
            datos.set('juego', id);
            const r = await fetch('api/votos.php', { method: 'POST', body: datos });
            const d = await r.json().catch(() => ({}));
            estado.textContent = d.mensaje || d.error || 'No se pudo votar. Prueba de nuevo.';
            if (r.ok) pintar(d);
        } catch {
            estado.textContent = 'Sin conexión. Prueba de nuevo.';
        }
    }

    lista.addEventListener('click', (ev) => {
        const boton = ev.target.closest('button[data-id]');
        if (boton) votar(boton.dataset.id);
    });

    if (!formulario) return;
    formulario.hidden = false;
    const entrada = document.getElementById('votoJuego');
    const caja = document.getElementById('votoSugerencias');
    const enviar = formulario.querySelector('button[type="submit"]');
    let juegos = [];
    let marcado = -1;
    let elegido = null;
    let espera;
    let pedido = 0;

    const cerrar = () => {
        caja.hidden = true;
        entrada.setAttribute('aria-expanded', 'false');
        entrada.removeAttribute('aria-activedescendant');
        marcado = -1;
    };
    const elegir = (juego) => {
        elegido = juego;
        entrada.value = juego.nombre;
        enviar.disabled = false;
        cerrar();
    };
    const marcar = (i) => {
        marcado = (i + juegos.length) % juegos.length;
        [...caja.children].forEach((li, n) => li.setAttribute('aria-selected', n === marcado ? 'true' : 'false'));
        entrada.setAttribute('aria-activedescendant', `voto-op-${marcado}`);
        caja.children[marcado].scrollIntoView({ block: 'nearest' });
    };

    async function buscar() {
        const q = entrada.value.trim();
        const mio = ++pedido;
        if (q.length < 2) return cerrar();
        try {
            const d = await (await fetch(`api/juegos.php?q=${encodeURIComponent(q)}`)).json();
            if (mio !== pedido) return undefined;
            juegos = d.juegos || [];
            estado.textContent = juegos.length ? '' : (d.listo ? 'No encontré ese juego. Prueba con otra parte del nombre.' : 'La lista de juegos se está preparando. Vuelve en unos minutos.');
            if (!juegos.length) return cerrar();
            caja.replaceChildren(...juegos.map((j, i) => {
                const li = Object.assign(document.createElement('li'), { id: `voto-op-${i}`, textContent: j.nombre });
                li.setAttribute('role', 'option');
                li.addEventListener('mousedown', (ev) => { ev.preventDefault(); elegir(j); });
                return li;
            }));
            caja.hidden = false;
            entrada.setAttribute('aria-expanded', 'true');
            marcado = -1;
        } catch {
            cerrar();
        }
        return undefined;
    }

    entrada.addEventListener('input', () => {
        elegido = null;
        enviar.disabled = true;
        clearTimeout(espera);
        espera = setTimeout(buscar, 220);
    });
    entrada.addEventListener('keydown', (ev) => {
        if (caja.hidden) return;
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
            ev.preventDefault();
            marcar(marcado + (ev.key === 'ArrowDown' ? 1 : -1));
        } else if (ev.key === 'Enter' && marcado >= 0) {
            ev.preventDefault();
            elegir(juegos[marcado]);
        } else if (ev.key === 'Escape') {
            cerrar();
        }
    });
    entrada.addEventListener('blur', cerrar);
    formulario.addEventListener('submit', (ev) => {
        ev.preventDefault();
        if (!elegido) return;
        votar(elegido.id);
        elegido = null;
        entrada.value = '';
        enviar.disabled = true;
    });
})();
