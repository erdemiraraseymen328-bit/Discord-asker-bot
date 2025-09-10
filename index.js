import 'dotenv/config';
import express from 'express';
import {
  Client,
  GatewayIntentBits,
  Partials,
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  Events,
  AttachmentBuilder
} from 'discord.js';

const {
  DISCORD_TOKEN,
  GUILD_ID,
  STAFF_ROLE_ID,
  TICKET_CATEGORY_ID,
  LOG_CHANNEL_ID,
  CLIENT_ID,
  PORT = 3000
} = process.env;

// --- Railway health check server ---
const app = express();
app.get('/', (_req, res) => res.send('ok'));
app.listen(PORT, () => console.log(`✅ Health server running on :${PORT}`));

// --- Discord client ---
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel, Partials.Message]
});

// --- Butonlar ---
const openTicketButton = new ButtonBuilder()
  .setCustomId('open_ticket')
  .setLabel('🎫 Bilet Aç')
  .setStyle(ButtonStyle.Success);

const closeTicketButton = new ButtonBuilder()
  .setCustomId('close_ticket')
  .setLabel('🔒 Kapat')
  .setStyle(ButtonStyle.Secondary);

const deleteTicketButton = new ButtonBuilder()
  .setCustomId('delete_ticket')
  .setLabel('🗑️ Sil')
  .setStyle(ButtonStyle.Danger);

const transcriptButton = new ButtonBuilder()
  .setCustomId('transcript_ticket')
  .setLabel('🧾 Transkript')
  .setStyle(ButtonStyle.Primary);

client.once(Events.ClientReady, (c) => {
  console.log(`🤖 Bot aktif: ${c.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    // Slash command: /setup
    if (interaction.isChatInputCommand() && interaction.commandName === 'setup') {
      const embed = new EmbedBuilder()
        .setTitle('Destek Sistemi')
        .setDescription('🎫 Aşağıdaki butona basarak destek bileti açabilirsin.')
        .setColor(0x2ecc71);

      const row = new ActionRowBuilder().addComponents(openTicketButton);
      await interaction.reply({ content: '✅ Panel gönderildi.', ephemeral: true });
      await interaction.channel.send({ embeds: [embed], components: [row] });
    }

    // Bilet açma
    if (interaction.isButton() && interaction.customId === 'open_ticket') {
      const modal = new ModalBuilder()
        .setCustomId('ticket_modal')
        .setTitle('Bilet Aç');

      const reason = new TextInputBuilder()
        .setCustomId('ticket_reason')
        .setLabel('Sorunun nedir?')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(reason));
      return interaction.showModal(modal);
    }

    // Modal submit → bilet kanalı aç
    if (interaction.isModalSubmit() && interaction.customId === 'ticket_modal') {
      const reason = interaction.fields.getTextInputValue('ticket_reason');

      const guild = await client.guilds.fetch(GUILD_ID);
      const name = `ticket-${interaction.user.username.toLowerCase()}`;

      const channel = await guild.channels.create({
        name,
        type: ChannelType.GuildText,
        parent: TICKET_CATEGORY_ID,
        topic: `Açan: ${interaction.user.id} | Sebep: ${reason}`,
        permissionOverwrites: [
          { id: guild.roles.everyone, deny: [PermissionFlagsBits.ViewChannel] },
          { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
          { id: STAFF_ROLE_ID, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] }
        ]
      });

      const embed = new EmbedBuilder()
        .setTitle('🎫 Yeni Bilet')
        .setDescription(`Hoş geldin <@${interaction.user.id}>!\n**Konu:** ${reason}`)
        .setColor(0xf1c40f);

      const row = new ActionRowBuilder().addComponents(closeTicketButton, transcriptButton);
      await channel.send({ content: `<@&${STAFF_ROLE_ID}> | <@${interaction.user.id}>`, embeds: [embed], components: [row] });

      await interaction.reply({ content: `✅ Bilet açıldı: ${channel}`, ephemeral: true });
    }

    // Bilet kapatma
    if (interaction.isButton() && interaction.customId === 'close_ticket') {
      await interaction.channel.setName(`closed-${interaction.channel.name}`);
      await interaction.reply({
        content: '🔒 Bilet kapatıldı.',
        components: [new ActionRowBuilder().addComponents(deleteTicketButton, transcriptButton)]
      });
    }

    // Bilet silme
    if (interaction.isButton() && interaction.customId === 'delete_ticket') {
      await interaction.reply({ content: '🗑️ Bilet siliniyor...' });
      setTimeout(() => interaction.channel.delete().catch(() => {}), 3000);
    }

    // Transkript alma
    if (interaction.isButton() && interaction.customId === 'transcript_ticket') {
      const messages = await interaction.channel.messages.fetch({ limit: 100 });
      const content = messages.map(m => `${m.author.tag}: ${m.content}`).reverse().join('\n');
      const file = new AttachmentBuilder(Buffer.from(content), { name: 'transcript.txt' });

      await interaction.reply({ content: '🧾 Transkript hazır.', files: [file] });
    }

  } catch (err) {
    console.error(err);
  }
});

client.login(DISCORD_TOKEN);
