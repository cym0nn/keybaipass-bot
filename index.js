const http = require('http');
const { Client, GatewayIntentBits, Events, SlashCommandBuilder, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');

try { process.loadEnvFile(); } catch {} // reads .env if present

// Remove stray spaces, quotes or a "Bot " prefix from pasted values
const clean = v => (v || '').trim().replace(/^["']|["']$/g, '').replace(/^Bot\s+/i, '');
const DISCORD_TOKEN = clean(process.env.DISCORD_TOKEN);
const KEYBYPASS_API_KEY = clean(process.env.KEYBYPASS_API_KEY);
const PORT = process.env.PORT || 3000;
const RED = 0xff2e47;

// From keybypass.net/supported. Edit when their list changes.
const SUPPORTED = {
  'Ad links': [
    'Linkvertise: linkvertise.com, link-to.net, link-hub.net, link-target.net/org',
    'LootLabs / AdMaven: loot-link.com, links.lootlabs.gg, lootdest.com/org, free-content.pro and more',
    'Work.ink: work.ink, workink.net', 'Lockr: lockr.so, lockr.net, lockr.to',
    'Fly.inc: rinku.pro, rinku.me, 7mb.io', 'Shrtfly: stfly.vip, shrtslug.biz',
  ],
  'Key systems': [
    'Platoboost: auth.platorelay.com, auth.platoboost.app/me',
    'PandaDevelopment: pandadevelopment.net, ads.pandauth.com',
    'Trigon: trigonevo.com', 'Violated: violated.lol', 'Blox-script: blox-script.com, boblox-script.com',
    'Hydrogen: hydrogen.lat', 'Codex: key.codex.lol',
  ],
};

const commands = [
  new SlashCommandBuilder().setName('support').setDescription('List supported links'),
  new SlashCommandBuilder().setName('bypass').setDescription('Bypass a link')
    .addStringOption(o => o.setName('link').setDescription('The link').setRequired(true)),
];

async function bypass(link) {
  const r = await fetch('https://keybypass.net/api/v1/bypass', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': KEYBYPASS_API_KEY },
    body: JSON.stringify({ url: link }),
    signal: AbortSignal.timeout(60000),
  });
  const data = await r.json();
  const direct = data.success ? String(data.direct || '') : '';
  if (!direct) throw new Error(data.error || data.message || `KeyBypass replied ${r.status}`);
  return direct;
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.once(Events.ClientReady, async c => {
  await c.application.commands.set(commands);
  console.log('v3 online as ' + c.user.tag);
});

client.on(Events.InteractionCreate, async i => {
  if (!i.isChatInputCommand()) return;
  const flags = MessageFlags.Ephemeral;
  try {
    if (i.commandName === 'support') {
      const embed = new EmbedBuilder().setColor(RED).setTitle('Supported links').addFields(
        Object.entries(SUPPORTED).map(([name, list]) => ({ name, value: list.join('\n') })));
      return await i.reply({ embeds: [embed], flags });
    }

    await i.deferReply({ flags });
    let url;
    try { url = new URL(i.options.getString('link').trim()); } catch {}
    if (!url || !/^https?:$/.test(url.protocol))
      return await i.editReply('Enter a full link starting with http:// or https://');
    const direct = await bypass(url.href);
    const embed = new EmbedBuilder().setColor(RED).setTitle('Bypassed');
    const files = [];
    if (direct.length <= 4000 && !direct.includes('```')) embed.setDescription('```\n' + direct + '\n```');
    else {
      embed.setDescription('The result is in the attached file.');
      files.push({ attachment: Buffer.from(direct), name: 'result.txt' });
    }
    const components = /^https?:\/\/\S+$/i.test(direct) && direct.length <= 512
      ? [new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel('Open link').setStyle(ButtonStyle.Link).setURL(direct))]
      : [];
    await i.editReply({ embeds: [embed], files, components });
  } catch (err) {
    console.error(err.message);
    const content = ('Could not bypass that link: ' + err.message).slice(0, 1900);
    await (i.deferred ? i.editReply(content) : i.reply({ content, flags })).catch(() => {});
  }
});

// Render's free web service needs an open port
http.createServer((req, res) => res.end((client.isReady() ? 'online' : 'starting') + ' v3')).listen(PORT);
client.login(DISCORD_TOKEN).catch(e => { console.error(e.message); process.exit(1); });
