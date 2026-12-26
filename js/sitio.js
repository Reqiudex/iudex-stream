// Comportamiento general del sitio: tema claro/oscuro, reloj de Bolivia, estado EN VIVO real,
// compartir (Web Share + copia), modal accesible con foco atrapado, scroll-spy y volver arriba.
(() => {
    'use strict';

    const OFFSET_BOLIVIA_MS = -4 * 60 * 60 * 1000;
    const HORA_AGENDA_SEG = 21 * 3600;
    const URL_DIRECTO = 'https://www.tiktok.com/@reqiudex/live';
    const DIAS_ES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const MESES_ES = [
        'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
        'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
    ];

    const prefiereMenosMovimiento = () => Boolean(
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    let enVivo = document.body.dataset.enVivo === '1';

    // --- Tema claro / oscuro ---
    const raiz = document.documentElement;
    const btnTema = document.getElementById('themeToggle');
    const metaTheme = document.getElementById('metaThemeColor');

    function aplicarTema(tema, guardar) {
        const esClaro = tema === 'light';
        raiz.setAttribute('data-theme', esClaro ? 'light' : 'dark');
        if (metaTheme) {
            metaTheme.setAttribute('content', esClaro ? '#f6f1e7' : '#080c16');
        }
        if (btnTema) {
            btnTema.setAttribute('aria-pressed', String(esClaro));
            btnTema.setAttribute('aria-label', esClaro ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro');
        }
        if (guardar) {
            try {
                localStorage.setItem('iudex_tema', esClaro ? 'light' : 'dark');
            } catch {
                // Navegador sin almacenamiento disponible.
            }
        }
    }

    aplicarTema(raiz.getAttribute('data-theme') || 'dark', false);
    if (btnTema) {
        btnTema.addEventListener('click', () => {
            const actual = raiz.getAttribute('data-theme');
            aplicarTema(actual === 'light' ? 'dark' : 'light', true);
        });
    }

    // --- Toast accesible ---
    const toastEl = document.getElementById('toastAviso');
    let toastTimer = null;

    function mostrarToast(mensaje) {
        if (!toastEl || !mensaje) return;
        toastEl.textContent = mensaje;
        toastEl.hidden = false;
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toastTimer = null;
            toastEl.hidden = true;
        }, 2800);
    }

    // --- Compartir pagina y directo (Web Share API con copia como respaldo) ---
    async function copiarTexto(texto) {
        if (navigator.clipboard && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(texto);
                return true;
            } catch {
                // Intenta respaldo clasico abajo.
            }
        }
        try {
            const aux = document.createElement('textarea');
            aux.value = texto;
            aux.setAttribute('readonly', '');
            aux.style.position = 'fixed';
            aux.style.top = '-9999px';
            aux.style.opacity = '0';
            document.body.append(aux);
            aux.select();
            const ok = document.execCommand('copy');
            aux.remove();
            return ok;
        } catch {
            return false;
        }
    }

    function obtenerTemaActual() {
        const el = document.getElementById('temaEnVivo') || document.getElementById('heroTemaHoy');
        return (el && el.textContent ? el.textContent.trim() : '') || 'Directo con la comunidad';
    }

    async function compartir(tipo, disparador) {
        const esDirecto = tipo === 'directo';
        const urlPagina = window.location.protocol.startsWith('http')
            ? window.location.href.split('#')[0]
            : 'https://iudexweb.cerice360.com';

        const carga = esDirecto
            ? {
                title: '¡Iudex está EN VIVO en TikTok!',
                text: `Iudex está en directo ahora (${obtenerTemaActual()}). ¡Únete al stream!`,
                url: URL_DIRECTO,
            }
            : {
                title: 'Iudex Web Oficial (@reqiudex)',
                text: 'Agenda de directos, Valle Chispa y redes oficiales de Iudex.',
                url: urlPagina,
            };

        if (typeof navigator.share === 'function') {
            try {
                await navigator.share(carga);
                mostrarToast(esDirecto ? '¡Directo compartido!' : '¡Página compartida!');
                return;
            } catch (err) {
                if (err && err.name === 'AbortError') return;
                // Si el navegador rechaza share, cae a copia al portapapeles.
            }
        }

        const copiado = await copiarTexto(carga.url);
        if (copiado) {
            mostrarToast(esDirecto ? 'Enlace del directo copiado al portapapeles' : 'Enlace de la página copiado al portapapeles');
            if (disparador) {
                disparador.classList.add('confirmado');
                setTimeout(() => disparador.classList.remove('confirmado'), 1600);
            }
        } else {
            mostrarToast(carga.url);
        }
    }

    document.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-compartir]') : null;
        if (!btn) return;
        compartir(btn.getAttribute('data-compartir') || 'pagina', btn);
    });

    // --- Reloj de Bolivia (GMT-4) y estado EN VIVO autoritativo (solo Studio) ---
    const avisoEnVivo = document.getElementById('avisoEnVivo');
    const pildoraVivoHeader = document.getElementById('pildoraVivoHeader');
    const juegoBonoVivo = document.getElementById('juegoBonoVivo');
    const temaEnVivo = document.getElementById('temaEnVivo');
    const heroDiaHoy = document.getElementById('heroDiaHoy');
    const heroTemaHoy = document.getElementById('heroTemaHoy');
    const cabinaAccionesLive = document.getElementById('cabinaAccionesLive');

    const puntoEstadoHero = document.getElementById('puntoEstadoHero');
    const textoEstadoHero = document.getElementById('textoEstadoHero');
    const subEstadoHero = document.getElementById('subEstadoHero');

    const relojEl = document.getElementById('currentTime');
    const fechaBoliviaEl = document.getElementById('fechaBolivia');
    const puntoEstadoReloj = document.getElementById('puntoEstadoReloj');
    const textoEstadoReloj = document.getElementById('textoEstadoReloj');
    const contadorEl = document.getElementById('countdown');
    const progresoAgendaEl = document.getElementById('progresoAgenda');
    const notaDirectoEl = document.getElementById('notaDirecto');
    const directoAcciones = document.getElementById('directoAcciones');
    const btnDirectoReloj = document.getElementById('btnDirectoReloj');
    const btnCompartirDirectoReloj = document.getElementById('btnCompartirDirectoReloj');

    const studioSyncChip = document.getElementById('studioSyncChip');
    const studioSyncTexto = document.getElementById('studioSyncTexto');

    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function formatearCuentaAtras(totalSeg) {
        const s = Math.max(0, Math.floor(totalSeg));
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const seg = s % 60;
        return `${pad2(h)}:${pad2(m)}:${pad2(seg)}`;
    }

    function resaltarDiaBolivia(boDate) {
        const diaJs = boDate.getUTCDay(); // 0=domingo .. 6=sabado
        const indiceHoy = diaJs === 0 ? 6 : diaJs - 1; // lunes=0 .. domingo=6

        if (fechaBoliviaEl) {
            const nombreDia = DIAS_ES[diaJs] || '';
            const numDia = boDate.getUTCDate();
            const nombreMes = MESES_ES[boDate.getUTCMonth()] || '';
            fechaBoliviaEl.textContent = `${nombreDia} ${numDia} de ${nombreMes}`;
        }

        const filas = document.querySelectorAll('#scheduleBody tr');
        filas.forEach((fila, i) => {
            const esHoy = i === indiceHoy;
            fila.classList.toggle('hoy', esHoy);
            if (esHoy) {
                const nombreTema = fila.querySelector('.tema-nombre');
                const nombreDia = fila.querySelector('.dia-celda > span:first-child');
                if (nombreTema && nombreTema.textContent) {
                    const t = nombreTema.textContent.trim();
                    if (temaEnVivo) temaEnVivo.textContent = t;
                    if (heroTemaHoy) heroTemaHoy.textContent = t;
                }
                if (nombreDia && nombreDia.textContent && heroDiaHoy) {
                    heroDiaHoy.textContent = nombreDia.textContent.trim();
                }
            }
        });
    }

    function pintarEstadoStudio(conectado) {
        if (!studioSyncChip || !studioSyncTexto) return;
        studioSyncChip.classList.toggle('es-vivo', enVivo);
        studioSyncChip.classList.toggle('es-conectado', !enVivo && conectado);
        if (enVivo) {
            studioSyncTexto.textContent = 'En directo ahora';
        } else if (conectado) {
            studioSyncTexto.textContent = 'Studio conectado';
        } else {
            studioSyncTexto.textContent = 'Listo para el próximo directo';
        }
    }

    function pintarEstadoLive() {
        document.body.dataset.enVivo = enVivo ? '1' : '0';
        if (avisoEnVivo) avisoEnVivo.hidden = !enVivo;
        if (pildoraVivoHeader) pildoraVivoHeader.hidden = !enVivo;
        if (juegoBonoVivo) juegoBonoVivo.hidden = !enVivo;
        if (directoAcciones) directoAcciones.hidden = !enVivo;
        if (btnDirectoReloj) btnDirectoReloj.hidden = !enVivo;
        if (btnCompartirDirectoReloj) btnCompartirDirectoReloj.hidden = !enVivo;
        if (cabinaAccionesLive) cabinaAccionesLive.hidden = !enVivo;
        if (puntoEstadoHero) puntoEstadoHero.classList.toggle('es-vivo', enVivo);
        if (puntoEstadoReloj) puntoEstadoReloj.classList.toggle('es-vivo', enVivo);
    }

    function actualizarReloj() {
        const bo = new Date(Date.now() + OFFSET_BOLIVIA_MS);
        const h = bo.getUTCHours();
        const m = bo.getUTCMinutes();
        const s = bo.getUTCSeconds();

        if (relojEl) {
            relojEl.textContent = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
        }
        resaltarDiaBolivia(bo);

        if (enVivo) {
            if (textoEstadoHero) textoEstadoHero.textContent = 'EN VIVO ahora en TikTok';
            if (subEstadoHero) subEstadoHero.textContent = 'Confirmado por Iudex Studio · XP ×2 en Valle Chispa';
            if (textoEstadoReloj) textoEstadoReloj.textContent = 'EN VIVO ahora';
            if (contadorEl) contadorEl.textContent = 'En directo';
            if (progresoAgendaEl) progresoAgendaEl.style.width = '100%';
            if (notaDirectoEl) notaDirectoEl.textContent = 'Iudex está transmitiendo en este momento.';
            return;
        }

        // Fuera de directo: solo cuenta atras estricta al proximo horario de la agenda (21:00 BO).
        const segHoy = h * 3600 + m * 60 + s;
        const faltaHoy = segHoy < HORA_AGENDA_SEG;
        const restantes = faltaHoy ? HORA_AGENDA_SEG - segHoy : (86400 - segHoy) + HORA_AGENDA_SEG;
        const cadena = formatearCuentaAtras(restantes);
        const cuando = faltaHoy ? 'hoy a las 21:00' : 'mañana a las 21:00';
        const avancePct = Math.max(4, Math.min(99, Math.round(((86400 - restantes) / 86400) * 100)));

        if (textoEstadoHero) textoEstadoHero.textContent = `Próximo directo programado (${cuando} BO)`;
        if (subEstadoHero) subEstadoHero.textContent = `Faltan ${cadena} · Solo la agenda, aún fuera de directo`;
        if (textoEstadoReloj) textoEstadoReloj.textContent = 'Fuera de directo';
        if (contadorEl) contadorEl.textContent = cadena;
        if (progresoAgendaEl) progresoAgendaEl.style.width = `${avancePct}%`;
        if (notaDirectoEl) notaDirectoEl.textContent = `Cuenta atrás para el próximo horario de la agenda (${cuando}, hora de Bolivia).`;
    }

    window.addEventListener('iudex:studio', (ev) => {
        const detalle = ev.detail || {};
        const nuevoEstado = Boolean(detalle.enVivo === true);
        const conectado = Boolean(detalle.conectado === true);
        if (nuevoEstado !== enVivo) {
            enVivo = nuevoEstado;
            pintarEstadoLive();
            actualizarReloj();
        }
        pintarEstadoStudio(conectado);
    });

    pintarEstadoLive();
    pintarEstadoStudio(enVivo);
    actualizarReloj();
    setInterval(actualizarReloj, 1000);

    // --- Modal accesible de Donaciones (con foco atrapado) ---
    const modal = document.getElementById('donationModal');
    const btnCerrarDonacion = document.getElementById('btnCerrarDonacion');
    let focoAnterior = null;

    function enfocablesEnModal() {
        if (!modal) return [];
        return [...modal.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')]
            .filter((el) => !el.disabled && !el.hidden);
    }

    function abrirDonacion(origen) {
        if (!modal) return;
        focoAnterior = origen || document.activeElement;
        modal.hidden = false;
        if (btnCerrarDonacion) btnCerrarDonacion.focus();
    }

    function cerrarDonacion() {
        if (!modal || modal.hidden) return;
        modal.hidden = true;
        if (focoAnterior && typeof focoAnterior.focus === 'function') {
            focoAnterior.focus();
        }
    }

    document.querySelectorAll('[data-abrir-donacion]').forEach((btn) => {
        btn.addEventListener('click', () => abrirDonacion(btn));
    });
    if (btnCerrarDonacion) btnCerrarDonacion.addEventListener('click', cerrarDonacion);
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) cerrarDonacion();
        });
    }

    // Atajos de teclado y trampa de foco del modal (ignorados al escribir en inputs)
    document.addEventListener('keydown', (e) => {
        if (modal && !modal.hidden && e.key === 'Tab') {
            const items = enfocablesEnModal();
            if (items.length) {
                const primero = items[0];
                const ultimo = items[items.length - 1];
                if (e.shiftKey && document.activeElement === primero) {
                    e.preventDefault();
                    ultimo.focus();
                } else if (!e.shiftKey && document.activeElement === ultimo) {
                    e.preventDefault();
                    primero.focus();
                }
            }
            return;
        }
        if (e.key === 'Escape') {
            cerrarDonacion();
            return;
        }
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) {
            return;
        }
        if (e.altKey && (e.key === 't' || e.key === 'T')) {
            e.preventDefault();
            if (btnTema) btnTema.click();
        } else if (e.altKey && (e.key === 'd' || e.key === 'D')) {
            e.preventDefault();
            if (modal && modal.hidden) abrirDonacion();
            else cerrarDonacion();
        }
    });

    // --- Seccion activa, progreso de lectura y boton Volver arriba ---
    const enlacesEscritorio = [...document.querySelectorAll('.nav-escritorio a')];
    const enlacesMovil = [...document.querySelectorAll('.nav-movil-item')];
    const secciones = [...document.querySelectorAll('main section.seccion[id]')];
    const barraProgreso = document.getElementById('progresoLectura');
    const btnVolverArriba = document.getElementById('btnVolverArriba');

    let activaActual = 'inicio';
    let destinoFijado = '';
    let fijadoHasta = 0;

    function marcarActiva(id) {
        if (!id) return;
        activaActual = id;

        enlacesEscritorio.forEach((a) => {
            const destino = (a.getAttribute('href') || '').replace('#', '');
            const esActiva = destino === id;
            a.classList.toggle('activo', esActiva);
            if (esActiva) a.setAttribute('aria-current', 'location');
            else a.removeAttribute('aria-current');
        });

        const idMovil = id === 'contacto' ? 'apoyar' : id === 'galeria' ? 'comunidad' : id;
        enlacesMovil.forEach((a) => {
            const destino = (a.getAttribute('href') || '').replace('#', '');
            const esActiva = destino === idMovil;
            a.classList.toggle('activo', esActiva);
            if (esActiva) a.setAttribute('aria-current', 'location');
            else a.removeAttribute('aria-current');
        });
    }

    [...enlacesEscritorio, ...enlacesMovil].forEach((a) => {
        a.addEventListener('click', () => {
            const destino = (a.getAttribute('href') || '').replace('#', '');
            if (destino) {
                destinoFijado = destino;
                fijadoHasta = Date.now() + 900;
                marcarActiva(destino);
            }
        });
    });

    function calcularEstadoScroll() {
        const y = window.scrollY || window.pageYOffset || 0;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

        if (barraProgreso) {
            const ratio = Math.max(0, Math.min(1, y / maxScroll));
            barraProgreso.style.transform = `scaleX(${ratio.toFixed(4)})`;
        }

        if (btnVolverArriba) {
            btnVolverArriba.hidden = y < 420;
        }

        if (destinoFijado && Date.now() < fijadoHasta) {
            return;
        }
        destinoFijado = '';

        if (!secciones.length) return;

        // Si llegamos al final del documento, marca la ultima seccion visible.
        if (y + window.innerHeight >= document.documentElement.scrollHeight - 28) {
            const ultima = secciones[secciones.length - 1];
            if (ultima && ultima.id !== activaActual) marcarActiva(ultima.id);
            return;
        }

        const corte = Math.max(116, Math.min(260, window.innerHeight * 0.28));
        let candidata = secciones[0].id;
        for (const sec of secciones) {
            if (sec.hidden) continue;
            const top = sec.getBoundingClientRect().top;
            if (top <= corte) {
                candidata = sec.id;
            }
        }
        if (candidata !== activaActual) {
            marcarActiva(candidata);
        }
    }

    let rafScroll = 0;
    function pedirCalculoScroll() {
        if (rafScroll) return;
        rafScroll = requestAnimationFrame(() => {
            rafScroll = 0;
            calcularEstadoScroll();
        });
    }

    window.addEventListener('scroll', pedirCalculoScroll, { passive: true });
    window.addEventListener('resize', pedirCalculoScroll, { passive: true });
    marcarActiva('inicio');
    calcularEstadoScroll();

    function volverAlInicio() {
        window.scrollTo({
            top: 0,
            behavior: prefiereMenosMovimiento() ? 'auto' : 'smooth',
        });
    }

    if (btnVolverArriba) {
        btnVolverArriba.addEventListener('click', volverAlInicio);
    }

    document.querySelectorAll('[data-volver-arriba]').forEach((el) => {
        el.addEventListener('click', (e) => {
            e.preventDefault();
            volverAlInicio();
        });
    });

    // --- Revelado progresivo de secciones ---
    const revelables = [...document.querySelectorAll('.revelable')];
    if (revelables.length) {
        if (prefiereMenosMovimiento() || !('IntersectionObserver' in window)) {
            revelables.forEach((el) => el.classList.add('es-visible'));
        } else {
            window.iudexRevelado = true;
            const obsRevelar = new IntersectionObserver(
                (entradas, observer) => {
                    entradas.forEach((en) => {
                        if (en.isIntersecting) {
                            en.target.classList.add('es-visible');
                            observer.unobserve(en.target);
                        }
                    });
                },
                { threshold: 0.06, rootMargin: '0px 0px -24px 0px' }
            );
            revelables.forEach((el) => {
                const rect = el.getBoundingClientRect();
                if (rect.top < window.innerHeight * 0.95) {
                    el.classList.add('es-visible');
                } else {
                    obsRevelar.observe(el);
                }
            });
        }
    }
})();
