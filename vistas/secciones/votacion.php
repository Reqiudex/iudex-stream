<?php
declare(strict_types=1);

$galleta = (string) ($_COOKIE['voto'] ?? '');
$votos = votos_publico(null, preg_match('/^[0-9a-f]{32}$/D', $galleta) ? "web:$galleta" : null);
$fecha = fn (int $t): string => (new DateTimeImmutable("@$t"))->setTimezone(new DateTimeZone('America/La_Paz'))->format('d/m \a \l\a\s H:i');
$maximo = max(1, $votos['opciones'][0]['votos'] ?? 1);
?>
<section id="votacion" class="seccion tarjeta-seccion revelable" aria-labelledby="titulo-votacion">
    <div class="seccion-cabecera">
        <div class="seccion-cabecera-top">
            <span class="seccion-icono seccion-icono-turquesa" aria-hidden="true">
                <svg class="ic"><use href="#ic-mando"/></svg>
            </span>
            <div class="seccion-titulos">
                <span class="seccion-ceja">Miércoles a elección del público</span>
                <h2 id="titulo-votacion">¿Qué jugamos?</h2>
            </div>
        </div>
        <p class="seccion-desc">
            <?= $votos['abierta'] ? 'La votación cierra el ' . e($fecha($votos['cierre'])) . '.' : 'La votación cerró; la siguiente empieza a medianoche.' ?>
            Los votos de la web y de Discord se suman.
            <?php if ($votos['modo'] === 'mios'): ?>Esta semana se elige entre los juegos de la casa.<?php endif; ?>
        </p>
    </div>

    <?php if ($votos['proximo']): ?>
    <p class="voto-proximo">🏆 El <?= e($fecha($votos['proximo']['stream'])) ?> se juega <strong><?= e($votos['proximo']['juego']['nombre']) ?></strong></p>
    <?php endif; ?>

    <ol class="voto-lista" id="votoLista" data-abierta="<?= $votos['abierta'] ? '1' : '0' ?>">
        <?php foreach ($votos['opciones'] as $o): ?>
        <li class="<?= $o['id'] === $votos['tu_voto'] ? 'es-mio' : '' ?>" style="--parte: <?= (int) round(100 * $o['votos'] / $maximo) ?>%">
            <span class="voto-nombre"><?= e($o['nombre']) ?></span>
            <span class="voto-cuenta"><?= (int) $o['votos'] ?> <?= $o['votos'] === 1 ? 'voto' : 'votos' ?></span>
            <?php if ($votos['abierta']): ?><button type="button" class="btn btn-secundario btn-compacto" data-id="<?= e($o['id']) ?>" aria-label="Votar por <?= e($o['nombre']) ?>">Votar</button><?php endif; ?>
        </li>
        <?php endforeach; ?>
    </ol>
    <?php if (!$votos['opciones']): ?><p class="voto-vacio" id="votoVacio">Todavía no hay votos. ¡Propón el primero!</p><?php endif; ?>

    <?php if ($votos['abierta']): ?>
    <form class="voto-form" id="votoForm" hidden>
        <label for="votoJuego">¿Otro juego? Escribe y elígelo de la lista</label>
        <input id="votoJuego" type="text" role="combobox" aria-expanded="false" aria-controls="votoSugerencias" aria-autocomplete="list" autocomplete="off" maxlength="60">
        <ul class="voto-sugerencias" id="votoSugerencias" role="listbox" hidden></ul>
        <button type="submit" class="btn btn-primario btn-compacto" disabled>Votar</button>
    </form>
    <?php endif; ?>
    <p class="voto-estado" id="votoEstado" role="status"></p>
    <?php if ($votos['retirados']): ?>
    <p class="voto-retirados">No disponibles por ahora: <?= e(implode(', ', $votos['retirados'])) ?>.</p>
    <?php endif; ?>
</section>
