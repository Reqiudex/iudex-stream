import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entregar, imagenesDe, MAX_BYTES } from '../bot-discord/mensajes.js';
import { atender, sugerencias, tablero, votar } from '../bot-discord/comandos.js';

const mensaje = (extra = {}) => ({
    channelId: '10',
    author: { id: '77', username: 'ana', bot: false },
    member: { displayName: 'Anita' },
    attachments: new Map([
        ['1', { url: 'https://cdn/1', contentType: 'image/png', size: 100 }],
        ['2', { url: 'https://cdn/2', contentType: 'video/mp4', size: 100 }],
        ['3', { url: 'https://cdn/3', contentType: 'image/jpeg; charset=x', size: MAX_BYTES + 1 }],
    ]),
    ...extra,
});

test('solo las imágenes del canal de fanarts, de personas y sin pasarse de peso', () => {
    assert.deepEqual(imagenesDe(mensaje(), '10').map((a) => a.url), ['https://cdn/1']);
    assert.equal(imagenesDe(mensaje(), '11').length, 0);
    assert.equal(imagenesDe(mensaje({ author: { bot: true } }), '10').length, 0);
});

test('entrega la imagen a la web con el nombre y la clave interna', async () => {
    const llamadas = [];
    const traer = async (url, op) => {
        llamadas.push([url, op]);
        return op ? { ok: true } : { ok: true, blob: async () => new Blob(['abc']) };
    };
    const bien = await entregar({ url: 'https://cdn/1' }, mensaje(), { destino: 'http://web/api', secreto: 's', traer });
    assert.equal(bien, true);
    const [destino, op] = llamadas[1];
    assert.equal(destino, 'http://web/api');
    assert.equal(op.headers['X-Iudex-Interno'], 's');
    assert.equal(op.body.get('nombre'), 'Anita');
    assert.equal(op.body.get('quien'), '77');
});

test('el autocompletado ofrece juegos con su código y no deja votar un nombre escrito a mano', async () => {
    const traer = async () => ({ json: async () => ({ juegos: [{ id: 'Q49740', nombre: 'Minecraft' }] }) });
    assert.deepEqual(await sugerencias('mine', { web: 'w', traer }), [{ name: 'Minecraft', value: 'Q49740' }]);
    assert.deepEqual(await sugerencias('m', { web: 'w', traer }), []);
    let llamadas = 0;
    const respuesta = await votar('maincraf', '1', { web: 'w', secreto: 's', traer: async () => { llamadas += 1; } });
    assert.match(respuesta, /lista/);
    assert.equal(llamadas, 0);
});

test('los botones del tablero llevan cada uno su juego y el voto va con la persona', async () => {
    const datos = { abierta: true, cierre: 1800000000, opciones: [{ id: 'Q1', nombre: 'Uno', votos: 2 }, { id: 'Q2', nombre: 'Dos', votos: 1 }], proximo: null };
    const t = await tablero({ web: 'w', traer: async () => ({ json: async () => datos }) });
    assert.deepEqual(t.components[0].components.map((b) => b.custom_id), ['votar:Q1', 'votar:Q2']);
    let enviado;
    const traer = async (url, op) => { enviado = op; return { json: async () => ({ mensaje: '✅ Tu voto: Dos.' }) }; };
    const contestado = [];
    await atender({ isAutocomplete: () => false, isChatInputCommand: () => false, isButton: () => true, customId: 'votar:Q2', user: { id: '77' }, reply: async (r) => contestado.push(r) }, { web: 'w', secreto: 's', traer });
    assert.equal(enviado.body.get('juego'), 'Q2');
    assert.equal(enviado.body.get('quien'), '77');
    assert.equal(contestado[0].content, '✅ Tu voto: Dos.');
});
