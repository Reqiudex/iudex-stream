#!/bin/sh
set -eu

# Asegurar permisos del volumen persistente (Studio + Valle Chispa)
mkdir -p /var/lib/iudex
chown -R www-data:www-data /var/lib/iudex
chmod 750 /var/lib/iudex

# Clave entre la web y el bot de Discord: nueva en cada arranque.
IUDEX_INTERNO="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
export IUDEX_INTERNO

# Bot de Discord (fanarts y votación), solo si está puesto su token.
BOT_PID=""
if [ -n "${DISCORD_BOT_TOKEN:-}" ]; then
    (while true; do runuser -u www-data -- node /srv/bot-discord/index.js || true; sleep 30; done) &
    BOT_PID=$!
fi

# Tareas: catálogo de juegos, aviso diario de la votación y limpieza.
(while true; do runuser -u www-data -- php /srv/tareas/tareas.php || true; sleep 300; done) &
TAREAS_PID=$!

# Supervisor ligero del servidor del juego: lo reinicia con retroceso suave si se cae
# y espera a que guarde juego.json de forma atomica antes de salir al detener el contenedor.
(
    DETENER=0
    HIJO=""
    ESPERA=2
    detener_hijo() {
        DETENER=1
        if [ -n "$HIJO" ]; then
            kill -TERM "$HIJO" 2>/dev/null || true
        fi
    }
    trap detener_hijo TERM INT

    while [ "$DETENER" -eq 0 ]; do
        INICIO=$(date +%s)
        runuser -u www-data -- node /srv/juego/index.js &
        HIJO=$!
        wait "$HIJO" 2>/dev/null || true
        if [ "$DETENER" -eq 1 ]; then
            wait "$HIJO" 2>/dev/null || true
            HIJO=""
            break
        fi
        HIJO=""
        AHORA=$(date +%s)
        if [ $((AHORA - INICIO)) -ge 30 ]; then
            ESPERA=2
        elif [ "$ESPERA" -lt 10 ]; then
            ESPERA=$((ESPERA + 2))
        fi
        echo "iudex-juego: el servidor del juego se detuvo, reiniciando en ${ESPERA}s..." >&2
        sleep "$ESPERA" &
        HIJO=$!
        wait "$HIJO" 2>/dev/null || true
        if [ "$DETENER" -eq 1 ]; then
            kill -TERM "$HIJO" 2>/dev/null || true
            wait "$HIJO" 2>/dev/null || true
            HIJO=""
            break
        fi
        HIJO=""
    done
) &
SUPERVISOR_PID=$!

APACHE_PID=""
apagar_todo() {
    SENAL=$1
    [ -n "$APACHE_PID" ] && kill "-$SENAL" "$APACHE_PID" 2>/dev/null || true
    kill -TERM "$SUPERVISOR_PID" $TAREAS_PID $BOT_PID 2>/dev/null || true
}
trap 'apagar_todo WINCH' WINCH
trap 'apagar_todo TERM' TERM INT

apache2-foreground &
APACHE_PID=$!
CODIGO=0
wait "$APACHE_PID" || CODIGO=$?

kill -TERM "$SUPERVISOR_PID" 2>/dev/null || true
wait "$SUPERVISOR_PID" 2>/dev/null || true
wait "$APACHE_PID" 2>/dev/null || true
exit "$CODIGO"
