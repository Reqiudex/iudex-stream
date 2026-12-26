// /votar (con autocompletado, sin nombres libres) y /votacion. Los votos van a la misma cuenta que la web.
export const COMANDOS = [
    {
        name: 'votar',
        description: 'Vota el juego del directo del miércoles',
        options: [{ type: 3, name: 'juego', description: 'Empieza a escribir y elige de la lista', required: true, autocomplete: true }],
    },
    { name: 'votacion', description: 'Cómo va la votación del juego' },
];
const EFIMERO = 64;

export async function sugerencias(texto, { web, traer = fetch }) {
    if (texto.trim().length < 2) return [];
    const r = await traer(`${web}/api/juegos.php?q=${encodeURIComponent(texto)}`);
    const d = await r.json();
    return (d.juegos || []).slice(0, 25).map((j) => ({ name: j.nombre.slice(0, 100), value: j.id }));
}

export async function votar(juego, persona, { web, secreto, traer = fetch }) {
    if (!/^(Q\d+|m[0-9a-f]+)$/.test(juego)) return 'Elige un juego de la lista que aparece al escribir.';
    const formulario = new FormData();
    formulario.set('juego', juego);
    formulario.set('quien', persona);
    const r = await traer(`${web}/api/votos.php`, { method: 'POST', headers: { 'X-Iudex-Interno': secreto }, body: formulario });
    const d = await r.json().catch(() => ({}));
    return d.mensaje || d.error || 'No se pudo votar. Prueba de nuevo.';
}

export async function tablero({ web, traer = fetch }) {
    const d = await (await traer(`${web}/api/votos.php`)).json();
    const puestos = d.opciones.slice(0, 5);
    let content = `🎮 **Juego del miércoles** ${d.abierta ? `(cierra <t:${d.cierre}:R>)` : '(cerrada)'}\n`;
    content += puestos.map((o, i) => `${i + 1}º **${o.nombre}** · ${o.votos}`).join('\n') || 'Todavía sin votos. Propón uno con /votar.';
    if (d.proximo) content += `\n\nPróximo directo: **${d.proximo.juego.nombre}**`;
    // Cada botón lleva su juego: tocar uno de un mensaje viejo no puede votar otro.
    const components = d.abierta && puestos.length
        ? [{ type: 1, components: puestos.map((o) => ({ type: 2, style: 2, label: o.nombre.slice(0, 80), custom_id: `votar:${o.id}` })) }]
        : [];
    return { content, components, allowedMentions: { parse: [] } };
}

export async function atender(interaccion, opciones) {
    if (interaccion.isAutocomplete()) {
        return interaccion.respond(await sugerencias(String(interaccion.options.getFocused()), opciones));
    }
    if (interaccion.isChatInputCommand() && interaccion.commandName === 'votacion') {
        return interaccion.reply(await tablero(opciones));
    }
    let juego = null;
    if (interaccion.isChatInputCommand() && interaccion.commandName === 'votar') juego = interaccion.options.getString('juego');
    if (interaccion.isButton() && interaccion.customId.startsWith('votar:')) juego = interaccion.customId.slice(6);
    if (juego === null) return undefined;
    return interaccion.reply({ content: await votar(juego, interaccion.user.id, opciones), flags: EFIMERO, allowedMentions: { parse: [] } });
}
