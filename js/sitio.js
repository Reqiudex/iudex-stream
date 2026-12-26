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

    // --- Toast y anunciador accesible para lectores de pantalla ---
    const toastEl = document.getElementById('toastAviso');
    const anunciadorSr = document.getElementById('anunciadorSr');
    let toastTimer = null;
    let anunciadorTimer = null;
    let anunciadorSeq = 0;

    function anunciarSr(mensaje) {
        if (!anunciadorSr || !mensaje) return;
        const miSeq = ++anunciadorSeq;
        anunciadorSr.textContent = '';
        if (anunciadorTimer) clearTimeout(anunciadorTimer);
        anunciadorTimer = setTimeout(() => {
            if (miSeq !== anunciadorSeq) return;
            anunciadorTimer = null;
            anunciadorSr.textContent = mensaje;
        }, 30);
    }

    function mostrarToast(mensaje) {
        if (!mensaje) return;
        anunciarSr(mensaje);
        if (!toastEl) return;
        toastEl.textContent = mensaje;
        toastEl.hidden = false;
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toastTimer = null;
            toastEl.hidden = true;
        }, 2800);
    }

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
            btnTema.setAttribute('aria-label', 'Tema claro');
            btnTema.setAttribute('title', esClaro ? 'Cambiar a tema oscuro (Alt+T)' : 'Cambiar a tema claro (Alt+T)');
        }
        if (guardar) {
            try {
                localStorage.setItem('iudex_tema', esClaro ? 'light' : 'dark');
            } catch {
                // Navegador sin almacenamiento disponible.
            }
            anunciarSr(esClaro ? 'Tema claro activado.' : 'Tema oscuro activado.');
        }
    }

    aplicarTema(raiz.getAttribute('data-theme') || 'dark', false);
    if (btnTema) {
        btnTema.addEventListener('click', () => {
            const actual = raiz.getAttribute('data-theme');
            aplicarTema(actual === 'light' ? 'dark' : 'light', true);
        });
    }

    // --- Compartir pagina y directo (Web Share API con copia compatible con iOS/TikTok WebView) ---
    async function copiarTexto(texto) {
        if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(texto);
                return true;
            } catch {
                // Intenta respaldo clasico abajo.
            }
        }
        let aux = null;
        try {
            aux = document.createElement('textarea');
            aux.value = texto;
            aux.setAttribute('readonly', '');
            aux.style.position = 'fixed';
            aux.style.top = '0';
            aux.style.left = '0';
            aux.style.width = '1px';
            aux.style.height = '1px';
            aux.style.opacity = '0';
            aux.style.fontSize = '16px';
            aux.style.pointerEvents = 'none';
            document.body.append(aux);
            try {
                if (typeof aux.focus === 'function') aux.focus({ preventScroll: true });
            } catch {
                aux.focus();
            }
            aux.select();
            if (typeof aux.setSelectionRange === 'function') {
                aux.setSelectionRange(0, aux.value.length);
            }
            return Boolean(document.execCommand('copy'));
        } catch {
            return false;
        } finally {
            if (aux && typeof aux.remove === 'function') aux.remove();
        }
    }

    window.iudexCopiarTexto = copiarTexto;
    window.iudexMostrarToast = mostrarToast;
    window.iudexAnunciarSr = anunciarSr;

    function obtenerTemaActual() {
        const el = document.getElementById('temaEnVivo') || document.getElementById('heroTemaHoy');
        return (el && el.textContent ? el.textContent.trim() : '') || 'Directo con la comunidad';
    }

    let compartiendo = false;
    async function compartir(tipo, disparador) {
        if (compartiendo) return;
        compartiendo = true;
        try {
            const esDirecto = tipo === 'directo';
            const urlPagina = window.location.protocol.startsWith('http')
                ? window.location.href.split('#')[0]
                : 'https://iudexweb.cerice360.com';

            const carga = esDirecto
                ? {
                    title: '¡Iudex está EN VIVO en TikTok!',
                    text: `Iudex está en directo ahora (${obtenerTemaActual()}). ¡Únete al directo!`,
                    url: URL_DIRECTO,
                }
                : {
                    title: 'Iudex Web Oficial (@reqiudex)',
                    text: 'Agenda de directos, Valle Chispa y redes oficiales de Iudex.',
                    url: urlPagina,
                };

            if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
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
        } finally {
            compartiendo = false;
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

    let ultimoDiaBo = '';

    function resaltarDiaBolivia(boDate) {
        const claveDia = `${boDate.getUTCFullYear()}-${boDate.getUTCMonth()}-${boDate.getUTCDate()}`;
        if (claveDia === ultimoDiaBo) return;
        ultimoDiaBo = claveDia;

        const diaJs = boDate.getUTCDay(); // 0=domingo .. 6=sabado
        const indiceHoy = diaJs === 0 ? 6 : diaJs - 1; // lunes=0 .. domingo=6

        if (fechaBoliviaEl) {
            const nombreDia = DIAS_ES[diaJs] || '';
            const diaCap = nombreDia ? nombreDia.charAt(0).toUpperCase() + nombreDia.slice(1) : '';
            const numDia = boDate.getUTCDate();
            const nombreMes = MESES_ES[boDate.getUTCMonth()] || '';
            fechaBoliviaEl.textContent = `${diaCap}, ${numDia} de ${nombreMes}`;
        }

        const filas = document.querySelectorAll('#scheduleBody tr');
        filas.forEach((fila, i) => {
            const esHoy = i === indiceHoy;
            fila.classList.toggle('hoy', esHoy);
            if (esHoy && typeof fila.setAttribute === 'function') fila.setAttribute('aria-current', 'true');
            else if (!esHoy && typeof fila.removeAttribute === 'function') fila.removeAttribute('aria-current');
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
        if (cabinaAccionesLive) cabinaAccionesLive.hidden = !enVivo;
        if (puntoEstadoHero) puntoEstadoHero.classList.toggle('es-vivo', enVivo);
        if (puntoEstadoReloj) puntoEstadoReloj.classList.toggle('es-vivo', enVivo);
    }

    const cacheReloj = Object.create(null);

    function fijarTextoReloj(el, clave, valor) {
        if (!el || cacheReloj[clave] === valor) return;
        cacheReloj[clave] = valor;
        el.textContent = valor;
    }

    function actualizarReloj() {
        const bo = new Date(Date.now() + OFFSET_BOLIVIA_MS);
        const h = bo.getUTCHours();
        const m = bo.getUTCMinutes();
        const s = bo.getUTCSeconds();

        fijarTextoReloj(relojEl, 'hora', `${pad2(h)}:${pad2(m)}:${pad2(s)}`);
        resaltarDiaBolivia(bo);

        if (enVivo) {
            fijarTextoReloj(textoEstadoHero, 'tHero', 'En directo ahora en TikTok');
            fijarTextoReloj(subEstadoHero, 'sHero', 'Confirmado por Studio · XP ×2 activo');
            fijarTextoReloj(textoEstadoReloj, 'tReloj', 'EN VIVO ahora');
            fijarTextoReloj(contadorEl, 'cont', 'En directo');
            if (progresoAgendaEl && cacheReloj.pct !== '100%') {
                cacheReloj.pct = '100%';
                progresoAgendaEl.style.width = '100%';
            }
            fijarTextoReloj(notaDirectoEl, 'nota', 'Iudex está transmitiendo en este momento.');
            return;
        }

        // Fuera de directo: solo cuenta atras estricta al proximo horario de la agenda (21:00 BO).
        const segHoy = h * 3600 + m * 60 + s;
        const faltaHoy = segHoy < HORA_AGENDA_SEG;
        const restantes = faltaHoy ? HORA_AGENDA_SEG - segHoy : (86400 - segHoy) + HORA_AGENDA_SEG;
        const cadena = formatearCuentaAtras(restantes);
        const cuando = faltaHoy ? 'hoy a las 21:00' : 'mañana a las 21:00';
        const cuandoCorto = faltaHoy ? 'hoy' : 'mañana';
        const avancePct = `${Math.max(4, Math.min(99, Math.round(((86400 - restantes) / 86400) * 100)))}%`;

        fijarTextoReloj(textoEstadoHero, 'tHero', 'Fuera de directo');
        fijarTextoReloj(subEstadoHero, 'sHero', `Agenda ${cuandoCorto}: faltan ${cadena}`);
        fijarTextoReloj(textoEstadoReloj, 'tReloj', 'Fuera de directo');
        fijarTextoReloj(contadorEl, 'cont', cadena);
        if (progresoAgendaEl && cacheReloj.pct !== avancePct) {
            cacheReloj.pct = avancePct;
            progresoAgendaEl.style.width = avancePct;
        }
        fijarTextoReloj(notaDirectoEl, 'nota', `Cuenta atrás para el próximo horario de la agenda (${cuando}, hora de Bolivia).`);
    }

    window.addEventListener('iudex:studio', (ev) => {
        const detalle = ev.detail || {};
        const nuevoEstado = Boolean(detalle.enVivo === true);
        const conectado = Boolean(detalle.conectado === true);
        if (nuevoEstado !== enVivo) {
            enVivo = nuevoEstado;
            pintarEstadoLive();
            actualizarReloj();
            if (enVivo) anunciarSr('Iudex está en directo ahora en TikTok.');
        }
        pintarEstadoStudio(conectado);
    });

    pintarEstadoLive();
    pintarEstadoStudio(enVivo);
    actualizarReloj();
    setInterval(() => {
        if (!document.hidden) actualizarReloj();
    }, 1000);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) actualizarReloj();
    });
    window.addEventListener('pageshow', () => {
        actualizarReloj();
        pedirCalculoScroll();
    });

    // --- Modal accesible de Donaciones (con foco atrapado y fondo aislado) ---
    const modal = document.getElementById('donationModal');
    const btnCerrarDonacion = document.getElementById('btnCerrarDonacion');
    let focoAnterior = null;
    const estadoFondoModal = new Map();

    function enfocablesEnModal() {
        if (!modal) return [];
        return [...modal.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')]
            .filter((el) => !el.disabled && !el.hidden);
    }

    function fijarScrollModal(abierto) {
        if (raiz && raiz.classList) raiz.classList.toggle('modal-abierto', abierto);
        if (document.body && document.body.classList) document.body.classList.toggle('modal-abierto', abierto);
    }

    function aislarFondoModal(aislar) {
        if (!document || typeof document.querySelectorAll !== 'function') return;
        if (aislar) {
            if (estadoFondoModal.size > 0) return;
            const fondo = document.querySelectorAll('header.barra-superior, main#contenido, footer.pie-sitio, nav#barraInferior, #btnVolverArriba, #btnSorpresa');
            fondo.forEach((el) => {
                if (!el) return;
                estadoFondoModal.set(el, {
                    ariaHidden: typeof el.getAttribute === 'function' ? el.getAttribute('aria-hidden') : null,
                    inert: Boolean(el.inert),
                });
                if (typeof el.setAttribute === 'function') el.setAttribute('aria-hidden', 'true');
                try { el.inert = true; } catch { /* ignore */ }
            });
            return;
        }
        estadoFondoModal.forEach((prev, el) => {
            if (prev.ariaHidden === null || prev.ariaHidden === undefined) {
                if (typeof el.removeAttribute === 'function') el.removeAttribute('aria-hidden');
            } else if (typeof el.setAttribute === 'function') {
                el.setAttribute('aria-hidden', prev.ariaHidden);
            }
            try { el.inert = prev.inert; } catch { /* ignore */ }
        });
        estadoFondoModal.clear();
    }

    function abrirDonacion(origen) {
        if (!modal) return;
        focoAnterior = origen || document.activeElement;
        modal.hidden = false;
        fijarScrollModal(true);
        aislarFondoModal(true);
        if (btnCerrarDonacion) btnCerrarDonacion.focus();
    }

    function cerrarDonacion() {
        if (!modal || modal.hidden) return;
        modal.hidden = true;
        fijarScrollModal(false);
        aislarFondoModal(false);
        const devolver = focoAnterior;
        focoAnterior = null;
        if (devolver && devolver.isConnected !== false && typeof devolver.focus === 'function') {
            devolver.focus();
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
                if (!items.includes(document.activeElement)) {
                    e.preventDefault();
                    (e.shiftKey ? ultimo : primero).focus();
                } else if (e.shiftKey && document.activeElement === primero) {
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
            if (modal && !modal.hidden) {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
                cerrarDonacion();
            }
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
            const juegoEnFs = Boolean(
                (document.body && document.body.classList && document.body.classList.contains('juego-expandido'))
                || document.fullscreenElement
                || document.webkitFullscreenElement
            );
            if (juegoEnFs) return;
            e.preventDefault();
            if (modal && modal.hidden) abrirDonacion();
            else cerrarDonacion();
        }
    });

    // --- Seccion activa, progreso de lectura y boton Volver arriba ---
    const enlacesEscritorio = [...document.querySelectorAll('.nav-escritorio a')];
    const enlacesMovil = [...document.querySelectorAll('.nav-movil-item')];
    const secciones = [...document.querySelectorAll('main section.seccion[id]')];
    const barraSuperior = document.querySelector('.barra-superior');
    const barraProgreso = document.getElementById('progresoLectura');
    const btnVolverArriba = document.getElementById('btnVolverArriba');

    let activaActual = 'inicio';
    let destinoFijado = '';
    let fijadoHasta = 0;

    function marcarEnlacesActivos(enlaces, objetivoId) {
        enlaces.forEach((a) => {
            const destino = (a.getAttribute('href') || '').replace('#', '');
            const esActiva = destino === objetivoId;
            a.classList.toggle('activo', esActiva);
            if (esActiva) a.setAttribute('aria-current', 'location');
            else a.removeAttribute('aria-current');
        });
    }

    function marcarActiva(id) {
        if (!id) return;
        activaActual = id;
        marcarEnlacesActivos(enlacesEscritorio, id);
        const idMovil = id === 'contacto' ? 'apoyar' : id === 'galeria' ? 'comunidad' : id;
        marcarEnlacesActivos(enlacesMovil, idMovil);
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

    let ultimoConScroll = null;
    let ultimoRatioScroll = '';
    let ultimoVolverOculto = null;

    function calcularEstadoScroll() {
        if (document.body && document.body.classList && document.body.classList.contains('juego-expandido')) {
            return;
        }
        // Fase 1: todas las lecturas de geometría juntas para evitar reflows forzados.
        const y = window.scrollY || window.pageYOffset || 0;
        const altoVentana = window.innerHeight || 0;
        const altoDoc = document.documentElement.scrollHeight || 0;
        const maxScroll = Math.max(1, altoDoc - altoVentana);
        const conScroll = y > 16;
        const ratio = Math.max(0, Math.min(1, y / maxScroll)).toFixed(4);
        const ocultarVolver = y < 420;

        let candidata = '';
        if (destinoFijado && Date.now() < fijadoHasta) {
            candidata = '';
        } else {
            destinoFijado = '';
            if (secciones.length) {
                if (y + altoVentana >= altoDoc - 28) {
                    const ultima = secciones[secciones.length - 1];
                    if (ultima) candidata = ultima.id;
                } else {
                    const corte = Math.max(116, Math.min(260, altoVentana * 0.28));
                    candidata = secciones[0].id;
                    for (const sec of secciones) {
                        if (sec.hidden) continue;
                        if (sec.getBoundingClientRect().top <= corte) {
                            candidata = sec.id;
                        }
                    }
                }
            }
        }

        // Fase 2: escrituras mínimas al DOM solo cuando cambia el estado.
        if (barraSuperior && conScroll !== ultimoConScroll) {
            ultimoConScroll = conScroll;
            barraSuperior.classList.toggle('con-scroll', conScroll);
        }

        if (barraProgreso && ratio !== ultimoRatioScroll) {
            ultimoRatioScroll = ratio;
            barraProgreso.style.transform = `scaleX(${ratio})`;
        }

        if (btnVolverArriba && ocultarVolver !== ultimoVolverOculto) {
            ultimoVolverOculto = ocultarVolver;
            btnVolverArriba.hidden = ocultarVolver;
        }

        if (candidata && candidata !== activaActual) {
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

    let timerOrientacionScroll = null;
    window.addEventListener('scroll', pedirCalculoScroll, { passive: true });
    window.addEventListener('resize', pedirCalculoScroll, { passive: true });
    window.addEventListener('orientationchange', () => {
        if (timerOrientacionScroll) clearTimeout(timerOrientacionScroll);
        timerOrientacionScroll = setTimeout(() => {
            timerOrientacionScroll = null;
            pedirCalculoScroll();
        }, 150);
    }, { passive: true });
    marcarActiva('inicio');
    calcularEstadoScroll();

    function volverAlInicio() {
        window.scrollTo({
            top: 0,
            behavior: prefiereMenosMovimiento() ? 'auto' : 'smooth',
        });
        const principal = document.getElementById('contenido');
        if (principal && typeof principal.focus === 'function') {
            try {
                principal.focus({ preventScroll: true });
            } catch {
                principal.focus();
            }
        }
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
    window.iudexRevelado = true;
    const revelables = [...document.querySelectorAll('.revelable')];
    if (revelables.length) {
        if (prefiereMenosMovimiento() || !('IntersectionObserver' in window)) {
            revelables.forEach((el) => el.classList.add('es-visible'));
        } else {
            let pendientesRevelar = 0;
            let obsRevelar = null;
            obsRevelar = new IntersectionObserver(
                (entradas, observer) => {
                    const obs = observer || obsRevelar;
                    entradas.forEach((en) => {
                        if (en.isIntersecting && en.target && !en.target.classList.contains('es-visible')) {
                            en.target.classList.add('es-visible');
                            if (obs && typeof obs.unobserve === 'function') obs.unobserve(en.target);
                            pendientesRevelar--;
                            if (pendientesRevelar <= 0 && obs && typeof obs.disconnect === 'function') {
                                obs.disconnect();
                            }
                        }
                    });
                },
                { threshold: 0.01, rootMargin: '0px 0px -16px 0px' }
            );
            revelables.forEach((el) => {
                const rect = el.getBoundingClientRect();
                if (rect.top < window.innerHeight * 0.95) {
                    el.classList.add('es-visible');
                } else {
                    pendientesRevelar++;
                    obsRevelar.observe(el);
                }
            });
            if (pendientesRevelar === 0) obsRevelar.disconnect();
        }
    }

    // Botón Sorpresa: salta de sitio cada 15 s sin tapar la cabecera, la barra de abajo ni el juego.
    const btnSorpresa = document.getElementById('btnSorpresa');
    if (btnSorpresa) {
        const juego = document.getElementById('juego');
        let juegoALaVista = false;
        let listo = false;
        const mostrar = () => {
            btnSorpresa.hidden = !listo || juegoALaVista || Boolean(document.fullscreenElement);
        };
        const mover = () => {
            const margen = 12;
            const arriba = 80;
            const abajo = 90;
            const maxX = Math.max(0, window.innerWidth - btnSorpresa.offsetWidth - margen * 2);
            const maxY = Math.max(0, window.innerHeight - btnSorpresa.offsetHeight - arriba - abajo);
            const ocupados = Array.from(document.querySelectorAll('.btn'), (b) => b.getBoundingClientRect());
            let x = margen;
            let y = arriba;
            // Varios intentos para no caer encima de un botón de la página.
            for (let intento = 0; intento < 15; intento++) {
                x = margen + Math.random() * maxX;
                y = arriba + Math.random() * maxY;
                const tapa = ocupados.some((r) => x < r.right && x + btnSorpresa.offsetWidth > r.left
                    && y - 10 < r.bottom && y + btnSorpresa.offsetHeight > r.top);
                if (!tapa) break;
            }
            btnSorpresa.style.left = Math.round(x) + 'px';
            btnSorpresa.style.top = Math.round(y) + 'px';
        };
        setTimeout(() => { listo = true; mostrar(); mover(); }, 3000);
        setInterval(() => { if (!document.hidden && !btnSorpresa.hidden) mover(); }, 15000);
        if (juego && 'IntersectionObserver' in window) {
            new IntersectionObserver(([entrada]) => {
                juegoALaVista = entrada.isIntersecting;
                mostrar();
            }, { rootMargin: '-25% 0px -25% 0px' }).observe(juego);
        }
        document.addEventListener('fullscreenchange', mostrar);
        btnSorpresa.addEventListener('click', () => {
            window.open('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ&start_radio=1', '_blank', 'noopener');
        });
    }
})();
