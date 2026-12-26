// Qué imágenes de un mensaje de Discord van a revisión y cómo se entregan a la web.
export const TIPOS = new Set(['image/png', 'image/jpeg', 'image/webp']);
export const MAX_BYTES = 8 * 1024 * 1024;

export function imagenesDe(mensaje, canal) {
    if (mensaje.channelId !== canal || mensaje.author?.bot) return [];
    return [...mensaje.attachments.values()]
        .filter((a) => TIPOS.has(String(a.contentType || '').split(';')[0]) && a.size <= MAX_BYTES)
        .slice(0, 3);
}

export async function entregar(adjunto, mensaje, { destino, secreto, traer = fetch }) {
    const bajada = await traer(adjunto.url);
    if (!bajada.ok) return false;
    const datos = await bajada.blob();
    if (datos.size > MAX_BYTES) return false;
    const formulario = new FormData();
    formulario.set('nombre', mensaje.member?.displayName || mensaje.author.username);
    formulario.set('quien', mensaje.author.id);
    formulario.set('archivo', datos, 'fanart');
    const r = await traer(destino, { method: 'POST', headers: { 'X-Iudex-Interno': secreto }, body: formulario });
    return r.ok;
}
