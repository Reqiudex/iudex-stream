<?php
declare(strict_types=1);
$enlaces = enlaces_contacto();
?>
    <div class="separador-seccion" aria-hidden="true">
        <span class="separador-linea"></span>
        <svg class="separador-chispa" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.1 6.9L21 12l-6.9 3.1L12 22l-2.1-6.9L3 12l6.9-3.1L12 2z"/></svg>
        <span class="separador-linea"></span>
    </div>

    <!-- Fila de cierre: 2 columnas en escritorio (Apoyar + Contacto) -->
    <div class="fila-cierre">
        <!-- Seccion Apoyar -->
        <section id="apoyar" class="seccion tarjeta-seccion tarjeta-apoyar revelable" aria-labelledby="titulo-apoyar">
            <div class="seccion-cabecera">
                <span class="seccion-icono" aria-hidden="true">
                    <svg class="ic"><use href="#ic-corazon"/></svg>
                </span>
                <div>
                    <span class="seccion-ceja">Apoyo voluntario</span>
                    <h2 id="titulo-apoyar">Apoyar el canal</h2>
                </div>
            </div>

            <p class="apoyar-descripcion">
                Ver los directos, jugar en Valle Chispa y compartir con la comunidad ya ayuda muchísimo. Si además quieres apoyar de forma voluntaria con una donación por QR, puedes escanearlo o ampliarlo aquí.
            </p>

            <div class="apoyar-qr-panel">
                <button type="button" class="apoyar-qr-miniatura" data-abrir-donacion aria-label="Ampliar código QR de donaciones">
                    <img src="images/QR.jpeg" alt="Vista previa del QR de donaciones" width="96" height="96" loading="lazy" decoding="async">
                    <span class="qr-lupa" aria-hidden="true">Ampliar</span>
                </button>

                <div class="apoyar-qr-acciones">
                    <div class="apoyar-qr-meta">
                        <strong>Donación directa por QR</strong>
                        <span>100% voluntario · Bolivia</span>
                    </div>
                    <div class="apoyar-botones">
                        <button type="button" class="btn btn-primario" id="btnAbrirDonacion" data-abrir-donacion>
                            <svg class="ic" aria-hidden="true"><use href="#ic-qr"/></svg>
                            <span>Ver QR de apoyo</span>
                        </button>
                        <button type="button" class="btn btn-secundario btn-compacto" data-compartir="pagina">
                            <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-compartir"/></svg>
                            <span>Compartir web</span>
                        </button>
                    </div>
                </div>
            </div>
        </section>

        <!-- Seccion Contacto y Colaboraciones -->
        <section id="contacto" class="seccion tarjeta-seccion revelable" aria-labelledby="titulo-contacto">
            <div class="seccion-cabecera">
                <span class="seccion-icono seccion-icono-turquesa" aria-hidden="true">
                    <svg class="ic"><use href="#ic-mensaje"/></svg>
                </span>
                <div>
                    <span class="seccion-ceja">Contacto directo</span>
                    <h2 id="titulo-contacto">Colaboraciones y contacto</h2>
                    <p class="seccion-desc">¿Propuestas de directo, sugerencias o desarrollo web? Escríbeme por WhatsApp.</p>
                </div>
            </div>

            <div class="contacto-rejilla">
                <div class="contacto-grupo">
                    <h3>Colaboraciones</h3>
                    <div class="contacto-botones">
                        <?php foreach ($enlaces['colaboraciones'] as $c): ?>
                        <a href="<?= e($c['url']) ?>" class="btn-contacto" target="_blank" rel="noopener noreferrer">
                            <span class="contacto-icono-medalla" aria-hidden="true">
                                <svg class="ic ic-peq"><use href="#<?= e($c['icono']) ?>"/></svg>
                            </span>
                            <span class="contacto-texto">
                                <strong><?= e($c['etiqueta']) ?></strong>
                                <small><?= e($c['desc']) ?></small>
                            </span>
                            <svg class="ic ic-peq ic-flecha" aria-hidden="true"><use href="#ic-externo"/></svg>
                        </a>
                        <?php endforeach; ?>
                    </div>
                </div>

                <div class="contacto-grupo">
                    <h3>Contacto</h3>
                    <div class="contacto-botones">
                        <?php foreach ($enlaces['contacto'] as $c): ?>
                        <a href="<?= e($c['url']) ?>" class="btn-contacto" target="_blank" rel="noopener noreferrer">
                            <span class="contacto-icono-medalla contacto-icono-turquesa" aria-hidden="true">
                                <svg class="ic ic-peq"><use href="#<?= e($c['icono']) ?>"/></svg>
                            </span>
                            <span class="contacto-texto">
                                <strong><?= e($c['etiqueta']) ?></strong>
                                <small><?= e($c['desc']) ?></small>
                            </span>
                            <svg class="ic ic-peq ic-flecha" aria-hidden="true"><use href="#ic-externo"/></svg>
                        </a>
                        <?php endforeach; ?>
                    </div>
                </div>
            </div>
        </section>
    </div>
</main>

<footer class="pie-sitio">
    <div class="marco pie-interior">
        <div class="pie-superior">
            <div class="pie-marca">
                <span class="pie-logo-caja">
                    <img src="images/CherryTechSinFondo.png" alt="CherryTech" width="46" height="46" loading="lazy" decoding="async" class="pie-logo">
                </span>
                <div>
                    <strong>Iudex · CherryTech</strong>
                    <p>Hecho con código propio y servidor web en casa para toda la comunidad.</p>
                </div>
            </div>

            <nav class="pie-enlaces" aria-label="Accesos rápidos del pie">
                <a href="#inicio">Inicio</a>
                <a href="#horario">Horario</a>
                <a href="#juego">Valle Chispa</a>
                <a href="#comunidad">Comunidad</a>
                <a href="#galeria">Galería</a>
                <a href="#apoyar">Apoyar</a>
                <a href="#contacto">Contacto</a>
            </nav>

            <div class="pie-utilidades">
                <button type="button" class="btn btn-secundario btn-compacto" data-compartir="pagina">
                    <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-compartir"/></svg>
                    <span>Compartir</span>
                </button>
                <a href="#inicio" class="btn btn-sutil btn-compacto" data-volver-arriba>
                    <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-arriba"/></svg>
                    <span>Arriba</span>
                </a>
            </div>
        </div>

        <div class="pie-inferior">
            <p class="pie-legal">© <?= date('Y') ?> Iudex · iudexweb.cerice360.com</p>
            <p class="pie-ubicacion">Bolivia · GMT-4 · Atajos: Alt+T tema · Alt+D donar</p>
        </div>
    </div>
</footer>

<!-- Modal accesible de Donacion QR -->
<div class="modal-donacion" id="donationModal" role="dialog" aria-modal="true" aria-labelledby="tituloDonar" hidden>
    <div class="modal-donacion-caja">
        <button type="button" class="modal-cerrar" id="btnCerrarDonacion" aria-label="Cerrar ventana de donación">
            <svg class="ic" aria-hidden="true"><use href="#ic-cerrar"/></svg>
        </button>
        <span class="chip chip-acento modal-chip">Apoyo voluntario</span>
        <h2 id="tituloDonar">Donaciones por QR</h2>
        <p class="modal-donacion-sub">¡Gracias por apoyar el contenido y la comunidad!</p>
        <div class="qr-marco">
            <img src="images/QR.jpeg" alt="QR de Donaciones" width="280" height="280" class="qr-imagen" loading="lazy" decoding="async">
        </div>
        <p class="modal-donacion-nota">Escanea este código QR desde tu app bancaria.</p>
    </div>
</div>

<!-- Boton flotante Volver arriba -->
<button
    type="button"
    class="btn-volver-arriba"
    id="btnVolverArriba"
    aria-label="Volver arriba"
    title="Volver arriba"
    hidden
>
    <svg class="ic" aria-hidden="true"><use href="#ic-arriba"/></svg>
</button>

<!-- Toast accesible para avisos de copia y compartir -->
<div class="toast-aviso" id="toastAviso" role="status" aria-live="polite" aria-atomic="true" hidden></div>

<!-- Barra de navegacion inferior para celular -->
<nav class="barra-inferior" id="barraInferior" aria-label="Navegación móvil">
    <a href="#inicio" class="nav-movil-item" data-seccion="inicio">
        <svg class="ic" aria-hidden="true"><use href="#ic-inicio"/></svg>
        <span>Inicio</span>
    </a>
    <a href="#horario" class="nav-movil-item" data-seccion="horario">
        <svg class="ic" aria-hidden="true"><use href="#ic-calendario"/></svg>
        <span>Horario</span>
    </a>
    <a href="#juego" class="nav-movil-item nav-movil-juego" data-seccion="juego">
        <svg class="ic" aria-hidden="true"><use href="#ic-mando"/></svg>
        <span>Juego</span>
    </a>
    <a href="#comunidad" class="nav-movil-item" data-seccion="comunidad">
        <svg class="ic" aria-hidden="true"><use href="#ic-trofeo"/></svg>
        <span>Comunidad</span>
    </a>
    <a href="#apoyar" class="nav-movil-item" data-seccion="apoyar">
        <svg class="ic" aria-hidden="true"><use href="#ic-corazon"/></svg>
        <span>Apoyar</span>
    </a>
</nav>
