// Bot de Discord de la web: recibe fanarts del canal (👀 = en revisión, ⚠️ = no se pudo) y la votación del juego.
import { Client, Events, GatewayIntentBits } from 'discord.js';
import { atender, COMANDOS } from './comandos.js';
import { entregar, imagenesDe } from './mensajes.js';

const { DISCORD_BOT_TOKEN: token, DISCORD_FANART_CANAL: canal, IUDEX_INTERNO: secreto } = process.env;
const web = process.env.IUDEX_WEB || 'http://127.0.0.1';

if (!token || !secreto) {
    console.log('bot-discord: sin configurar');
    process.exit(0);
}

const intents = [GatewayIntentBits.Guilds];
if (canal) intents.push(GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent);
const cliente = new Client({ intents });
const registrar = (servidor) => servidor.commands.set(COMANDOS).catch((e) => console.error('bot-discord: comandos:', e.message));

cliente.once(Events.ClientReady, () => {
    cliente.guilds.cache.forEach(registrar);
    console.log('bot-discord: listo');
});
cliente.on(Events.GuildCreate, registrar);
cliente.on(Events.InteractionCreate, (i) => atender(i, { web, secreto }).catch((e) => console.error('bot-discord:', e.message)));
cliente.on(Events.MessageCreate, async (mensaje) => {
    for (const adjunto of imagenesDe(mensaje, canal)) {
        try {
            const bien = await entregar(adjunto, mensaje, { destino: `${web}/api/fanart.php`, secreto });
            await mensaje.react(bien ? '👀' : '⚠️');
        } catch (e) {
            console.error('bot-discord:', e.message);
        }
    }
});
cliente.on(Events.Error, (e) => console.error('bot-discord:', e.message));
cliente.login(token).catch((e) => {
    console.error('bot-discord: no se pudo entrar:', e.message);
    process.exit(1);
});
