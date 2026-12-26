/* Envío del formulario de fanarts sin salir de la página. */
(() => {
    const formulario = document.getElementById('subir-fanart');
    if (!formulario || !window.fetch) return;
    const estado = formulario.querySelector('.fanart-estado');
    const boton = formulario.querySelector('button[type="submit"]');
    formulario.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const archivo = formulario.elements.archivo.files[0];
        if (archivo && archivo.size > 8 * 1024 * 1024) {
            estado.textContent = 'La imagen debe pesar menos de 8 MB.';
            return;
        }
        boton.disabled = true;
        estado.textContent = 'Enviando…';
        try {
            const r = await fetch(formulario.getAttribute('action'), { method: 'POST', body: new FormData(formulario) });
            const d = await r.json().catch(() => ({}));
            estado.textContent = d.mensaje || d.error || 'No se pudo enviar. Prueba de nuevo.';
            if (r.ok) formulario.reset();
        } catch {
            estado.textContent = 'Sin conexión. Prueba de nuevo.';
        }
        boton.disabled = false;
    });
})();
