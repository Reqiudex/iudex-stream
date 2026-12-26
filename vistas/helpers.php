<?php
declare(strict_types=1);

/** Escapa texto para imprimirlo de forma segura en HTML. */
function e(string $texto): string
{
    return htmlspecialchars($texto, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Agrega ?v=<mtime> a recursos locales para evitar cache obsoleta. */
function version_recurso(string $rutaRelativa): string
{
    $limpia = ltrim($rutaRelativa, '/');
    $completa = dirname(__DIR__) . '/' . $limpia;
    $v = @filemtime($completa);
    return $limpia . '?v=' . ($v !== false ? (string) $v : '1');
}

/** Enlaces oficiales de redes y plataformas de Iudex (conservados intactos). */
function redes_iudex(): array
{
    return [
        [
            'nombre' => 'TikTok',
            'detalle' => '@reqiudex',
            'url' => 'https://www.tiktok.com/@reqiudex',
            'icono' => 'ic-tiktok',
            'clase' => 'red-tiktok',
            'externo' => true,
        ],
        [
            'nombre' => 'Twitch',
            'detalle' => 'Directos',
            'url' => 'https://www.twitch.tv/reqiudex',
            'icono' => 'ic-twitch',
            'clase' => 'red-twitch',
            'externo' => true,
        ],
        [
            'nombre' => 'Kick',
            'detalle' => 'Streams',
            'url' => 'https://kick.com/reqiudex',
            'icono' => 'ic-kick',
            'clase' => 'red-kick',
            'externo' => true,
        ],
        [
            'nombre' => 'YouTube',
            'detalle' => 'Videos',
            'url' => 'https://www.youtube.com/channel/UC8AAKJc_2ZCkMQA9QwqXpig',
            'icono' => 'ic-youtube',
            'clase' => 'red-youtube',
            'externo' => true,
        ],
        [
            'nombre' => 'Discord',
            'detalle' => 'Servidor',
            'url' => 'https://discord.gg/xwCzNw7set',
            'icono' => 'ic-discord',
            'clase' => 'red-discord',
            'externo' => true,
        ],
        [
            'nombre' => 'WhatsApp',
            'detalle' => 'Comunidad',
            'url' => 'https://chat.whatsapp.com/CnbgpXwskoTD0s612dJrvs',
            'icono' => 'ic-whatsapp',
            'clase' => 'red-whatsapp',
            'externo' => true,
        ],
        [
            'nombre' => 'Twitter',
            'detalle' => '@ReqIudex',
            'url' => 'https://x.com/ReqIudex',
            'icono' => 'ic-x',
            'clase' => 'red-x',
            'externo' => true,
        ],
        [
            'nombre' => 'Grupo TikTok',
            'detalle' => 'Chat grupal',
            'url' => 'https://tiktok.me/group/ZMHsuGnSEGA48-SkpbY/',
            'icono' => 'ic-grupo',
            'clase' => 'red-grupo',
            'externo' => true,
        ],
        [
            'nombre' => 'Juegos Piraña',
            'detalle' => 'Valle Chispa',
            'url' => '#games',
            'icono' => 'ic-mando',
            'clase' => 'red-juego',
            'externo' => false,
        ],
    ];
}

/** Icono SVG por dia de la semana (lunes=0 .. domingo=6). */
function icono_agenda_dia(int $indice): string
{
    $mapa = [
        0 => 'ic-cubo',
        1 => 'ic-bloque',
        2 => 'ic-mando',
        3 => 'ic-codigo',
        4 => 'ic-espadas',
        5 => 'ic-grupo',
        6 => 'ic-chispa',
    ];
    return $mapa[$indice] ?? 'ic-calendario';
}

/** Enlaces de contacto y colaboraciones (numero y textos conservados). */
function enlaces_contacto(): array
{
    return [
        'colaboraciones' => [
            [
                'etiqueta' => 'Colaboraciones',
                'desc' => 'Propuestas de directos, torneos o eventos',
                'icono' => 'ic-maletin',
                'url' => 'https://wa.me/59178194737?text=Hola%20Iudex,%20me%20gustaría%20colaborar%20contigo...',
            ],
            [
                'etiqueta' => 'Sugerencias',
                'desc' => 'Ideas para los streams, la web o el juego',
                'icono' => 'ic-foco',
                'url' => 'https://wa.me/59178194737?text=Hola%20Iudex,%20tengo%20una%20sugerencia%20para%20ti...',
            ],
        ],
        'contacto' => [
            [
                'etiqueta' => 'Contacto Rápido',
                'desc' => 'Mensaje directo por WhatsApp',
                'icono' => 'ic-mensaje',
                'url' => 'https://wa.me/59178194737',
            ],
            [
                'etiqueta' => 'Desarrollador',
                'desc' => 'Sitios web y proyectos a medida',
                'icono' => 'ic-codigo',
                'url' => 'https://wa.me/59178194737?text=Buenas%20tardes,%20necesito%20un%20servicio%20de%20desarrollo%20web',
            ],
        ],
    ];
}

/** Categorias de la vitrina comunitaria (abierta a aportes por Discord y WhatsApp). */
function tarjetas_galeria(): array
{
    return [
        [
            'titulo' => 'Fanarts',
            'sub' => 'Dibujos de Iudex, Miku píxel y Valle Chispa',
            'etiqueta' => 'Vitrina abierta',
            'icono' => 'ic-paleta',
            'tono' => 'tono-naranja',
            'arte' => 'fanart',
            'url' => 'https://discord.gg/xwCzNw7set',
            'accion' => 'Enviar en Discord',
        ],
        [
            'titulo' => 'Saludos',
            'sub' => 'Mensajes y dedicatorias del chat para el muro',
            'etiqueta' => 'Muro activo',
            'icono' => 'ic-corazon',
            'tono' => 'tono-turquesa',
            'arte' => 'saludo',
            'url' => 'https://chat.whatsapp.com/CnbgpXwskoTD0s612dJrvs',
            'accion' => 'Dejar en WhatsApp',
        ],
        [
            'titulo' => 'Arte Píxel',
            'sub' => 'Sprites, avatares y escenas retro de la comunidad',
            'etiqueta' => '16×16 retro',
            'icono' => 'ic-chispa',
            'tono' => 'tono-amatista',
            'arte' => 'pixel',
            'url' => 'https://discord.gg/xwCzNw7set',
            'accion' => 'Subir en Discord',
        ],
        [
            'titulo' => 'Momentos',
            'sub' => 'Capturas épicas, sustos y risas del directo',
            'etiqueta' => 'Clips del vivo',
            'icono' => 'ic-camara',
            'tono' => 'tono-coral',
            'arte' => 'momento',
            'url' => 'https://discord.gg/xwCzNw7set',
            'accion' => 'Compartir clip',
        ],
        [
            'titulo' => 'Especiales',
            'sub' => 'Metas cumplidas, Coloso Dorado y eventos',
            'etiqueta' => 'Hitos del canal',
            'icono' => 'ic-estrella',
            'tono' => 'tono-dorado',
            'arte' => 'especial',
            'url' => 'https://chat.whatsapp.com/CnbgpXwskoTD0s612dJrvs',
            'accion' => 'Sumarte al grupo',
        ],
    ];
}
