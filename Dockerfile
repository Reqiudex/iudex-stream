FROM php:8.2-apache

# Seguridad: ocultar versiones y enviar cabeceras de seguridad
RUN a2enmod headers \
 && echo "expose_php = Off" > /usr/local/etc/php/conf.d/zz-seguridad.ini \
 && { \
      echo 'ServerTokens Prod'; \
      echo 'ServerSignature Off'; \
      echo 'TraceEnable Off'; \
      echo '<Directory /var/www/html>'; \
      echo '    Options -Indexes'; \
      echo '</Directory>'; \
      echo 'Header always set Strict-Transport-Security "max-age=31536000"'; \
      echo 'Header always set X-Content-Type-Options "nosniff"'; \
      echo 'Header always set X-Frame-Options "SAMEORIGIN"'; \
      echo 'Header always set Referrer-Policy "strict-origin-when-cross-origin"'; \
      echo 'Header always set Permissions-Policy "camera=(), microphone=(), geolocation=()"'; \
      echo "Header always set Content-Security-Policy \"frame-ancestors 'self'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests\""; \
      echo 'Header always unset X-Powered-By'; \
    } > /etc/apache2/conf-available/seguridad.conf \
 && a2enconf seguridad

COPY . /var/www/html/
RUN rm -rf /var/www/html/Dockerfile /var/www/html/pruebas && chown -R www-data:www-data /var/www/html

# Lo que manda Iudex Studio (api/studio.php). Fuera de la carpeta pública; montar un volumen aquí
# para que el ranking no se pierda en cada despliegue.
RUN install -d -o www-data -g www-data -m 750 /var/lib/iudex
EXPOSE 80
