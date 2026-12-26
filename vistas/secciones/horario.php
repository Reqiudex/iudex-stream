<?php
declare(strict_types=1);
/** @var array $agenda @var int $hoyIndice @var bool $enVivo */
?>
<section id="horario" class="seccion tarjeta-seccion revelable" aria-labelledby="titulo-horario">
    <div class="seccion-cabecera">
        <div class="seccion-cabecera-top">
            <span class="seccion-icono" aria-hidden="true">
                <svg class="ic"><use href="#ic-calendario"/></svg>
            </span>
            <div class="seccion-titulos">
                <span class="seccion-ceja">Agenda semanal</span>
                <h2 id="titulo-horario">Horario y reloj de Bolivia</h2>
            </div>
        </div>
        <p class="seccion-desc">Directos programados a las 21:00 (GMT-4). El aviso de EN VIVO solo aparece cuando Iudex Studio confirma que empezó.</p>
    </div>

    <div class="horario-rejilla">
        <!-- Reloj de Bolivia + cuenta atrás real a la agenda -->
        <div class="reloj-panel">
            <div class="reloj-encabezado">
                <span class="reloj-titulo">
                    <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-reloj"/></svg>
                    <span>Hora en Bolivia</span>
                </span>
                <span class="reloj-gmt">GMT-4</span>
            </div>
            <div class="reloj-hora" id="currentTime" aria-live="off">--:--:--</div>
            <p class="reloj-fecha" id="fechaBolivia">Hora oficial de Bolivia</p>

            <div class="directo-caja" id="streamInfoBox">
                <div class="directo-estado" id="streamStatus">
                    <span class="estado-punto<?= $enVivo ? ' es-vivo' : '' ?>" id="puntoEstadoReloj" aria-hidden="true"></span>
                    <span id="textoEstadoReloj"><?= $enVivo ? 'EN VIVO ahora' : 'Próximo directo de la agenda (21:00)' ?></span>
                </div>
                <div class="directo-contador" id="countdown">--:--:--</div>
                <div class="directo-progreso" aria-hidden="true">
                    <span class="directo-progreso-barra" id="progresoAgenda"></span>
                </div>
                <p class="directo-nota" id="notaDirecto">Cuenta atrás al próximo horario de la agenda.</p>
                <div class="directo-acciones" id="directoAcciones" <?= $enVivo ? '' : 'hidden' ?>>
                    <a
                        href="https://www.tiktok.com/@reqiudex/live"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="btn btn-vivo-inline"
                        id="btnDirectoReloj"
                    >
                        <svg class="ic" aria-hidden="true"><use href="#ic-vivo"/></svg>
                        <span>Entrar al directo<span class="sr-only"> (abre en nueva pestaña)</span></span>
                    </a>
                    <button
                        type="button"
                        class="btn btn-secundario btn-compacto"
                        id="btnCompartirDirectoReloj"
                        data-compartir="directo"
                    >
                        <svg class="ic ic-peq" aria-hidden="true"><use href="#ic-compartir"/></svg>
                        <span>Compartir directo</span>
                    </button>
                </div>
            </div>
        </div>

        <!-- Tabla semanal: 7 días de agenda -->
        <div class="tabla-envoltorio">
            <table class="tabla-agenda">
                <caption class="sr-only">Agenda semanal de directos de Iudex a las 21:00, hora de Bolivia</caption>
                <thead>
                    <tr>
                        <th scope="col">Día</th>
                        <th scope="col">Tema del directo</th>
                    </tr>
                </thead>
                <tbody id="scheduleBody">
                    <?php foreach ($agenda as $i => $d): ?>
                    <tr class="<?= $i === $hoyIndice ? 'hoy' : '' ?>" data-dia="<?= $i ?>"<?= $i === $hoyIndice ? ' aria-current="true"' : '' ?>>
                        <td><span class="dia-celda"><span><?= e($d['dia']) ?></span><span class="insignia-hoy"><span class="sr-only">, </span>Hoy</span></span></td>
                        <td><span class="tema-celda"><svg class="ic ic-tema" aria-hidden="true"><use href="#<?= e(icono_agenda_dia($i)) ?>"/></svg><span class="tema-nombre"><?= e($d['tema']) ?></span><span class="tema-hora"><span class="sr-only">, a las </span><?= e($d['hora']) ?></span></span></td>
                    </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        </div>
    </div>
</section>
