FROM php:8.2-apache

# Node.js (Valle Chispa y bot de Discord) y GD para volver a dibujar los fanarts
RUN apt-get update \
 && apt-get install -y --no-install-recommends nodejs npm libpng-dev libjpeg62-turbo-dev libwebp-dev \
 && docker-php-ext-configure gd --with-jpeg --with-webp \
 && docker-php-ext-install -j2 gd exif \
 && printf 'upload_max_filesize=8M\npost_max_size=9M\nmemory_limit=256M\n' > /usr/local/etc/php/conf.d/zz-subidas.ini \
 && rm -rf /var/lib/apt/lists/*

# Seguridad, cabeceras HTTP y proxy WebSocket (/ws -> 127.0.0.1:3001)
RUN a2enmod headers proxy proxy_http proxy_wstunnel \
 && echo "expose_php = Off" > /usr/local/etc/php/conf.d/zz-seguridad.ini \
 && { \
      echo 'ServerTokens Prod'; \
      echo 'ServerSignature Off'; \
      echo 'TraceEnable Off'; \
      echo '<Directory /var/www/html>'; \
      echo '    Options -Indexes'; \
      echo '</Directory>'; \
      echo '<Directory /var/www/html/vistas>'; \
      echo '    Require all denied'; \
      echo '</Directory>'; \
      echo 'Header always set Strict-Transport-Security "max-age=31536000"'; \
      echo 'Header always set X-Content-Type-Options "nosniff"'; \
      echo 'Header always set X-Frame-Options "SAMEORIGIN"'; \
      echo 'Header always set Referrer-Policy "strict-origin-when-cross-origin"'; \
      echo 'Header always set Permissions-Policy "camera=(), microphone=(), geolocation=()"'; \
      echo "Header always set Content-Security-Policy \"frame-ancestors 'self'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests\""; \
      echo 'Header always unset X-Powered-By'; \
      echo 'ProxyRequests Off'; \
      echo 'ProxyPreserveHost On'; \
      echo 'ProxyPass "/ws" "ws://127.0.0.1:3001/ws" timeout=300'; \
      echo 'ProxyPassReverse "/ws" "ws://127.0.0.1:3001/ws"'; \
      echo '<Location "/ws">'; \
      echo '    RequestHeader set X-Iudex-Peer "expr=%{REMOTE_ADDR}"'; \
      echo '</Location>'; \
    } > /etc/apache2/conf-available/seguridad.conf \
 && a2enconf seguridad

# Servidor del juego FUERA de la carpeta publica
WORKDIR /srv/juego
COPY servidor-juego/package.json /srv/juego/
RUN npm install --omit=dev --no-audit --no-fund
COPY servidor-juego/ /srv/juego/
RUN chown -R www-data:www-data /srv/juego

# Bot de Discord y tareas, tambien fuera de la carpeta publica
WORKDIR /srv/bot-discord
COPY bot-discord/package.json /srv/bot-discord/
RUN npm install --omit=dev --no-audit --no-fund
COPY bot-discord/ /srv/bot-discord/
COPY tareas/ /srv/tareas/

# Archivos publicos de la web
WORKDIR /var/www/html
COPY index.php /var/www/html/
COPY api/ /var/www/html/api/
COPY vistas/ /var/www/html/vistas/
COPY css/ /var/www/html/css/
COPY js/ /var/www/html/js/
COPY images/ /var/www/html/images/
RUN chown -R www-data:www-data /var/www/html

# Volumen persistente compartido por Studio (studio.json) y Valle Chispa (juego.json)
RUN install -d -o www-data -g www-data -m 750 /var/lib/iudex

COPY docker/arranque.sh /usr/local/bin/arranque.sh
RUN chmod 755 /usr/local/bin/arranque.sh

EXPOSE 80
STOPSIGNAL SIGTERM
CMD ["/usr/local/bin/arranque.sh"]
