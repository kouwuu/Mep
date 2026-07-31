const { getPluginAPI } = require("../../core/pluginHelpers");
const { t } = require("../../core/i18n");
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { SUPPORTED_MIME_PREFIXES, EMBED_COLOR } = require("../constants");
const { extractClip } = require("./audio");
const { recognize } = require("./recognize");

async function handleContextMenu(interaction) {
  const targetMessage = interaction.targetMessage;
  const attachment = targetMessage.attachments.find((a) =>
    SUPPORTED_MIME_PREFIXES.some((prefix) => (a.contentType || "").startsWith(prefix))
  );

  if (!attachment) {
    return interaction.reply({
      content: t(interaction.guildId, "trackid.no_media"),
      ephemeral: true,
    });
  }

  // ffmpeg conversion + API round trip won't finish inside Discord's 3s window.
  await interaction.deferReply({ ephemeral: true });

  let clipPath;
  try {
    clipPath = await extractClip(attachment.url);
  } catch (err) {
    return interaction.editReply({ content: t(interaction.guildId, "trackid.extract_failed") });
  }

  let match;
  try {
    match = await recognize(clipPath);
  } catch (err) {
    return interaction.editReply({ content: t(interaction.guildId, "trackid.api_error") });
  }

  if (!match) {
    return interaction.editReply({ content: t(interaction.guildId, "trackid.no_match") });
  }

  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle(match.title)
    .setDescription(match.artist)
    .setThumbnail(match.coverArtUrl || null);

  const components = [];
  const vibeAPI = getPluginAPI("Vibe");
  if (vibeAPI) {
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`trackid:add_to_vibe:${match.id}`)
        .setLabel(t(interaction.guildId, "trackid.add_to_vibe"))
        .setStyle(ButtonStyle.Secondary)
    );
    components.push(row);
  }

  await interaction.editReply({ embeds: [embed], components });
}

module.exports = { handleContextMenu };
