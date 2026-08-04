const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { t } = require("../../core/i18n");
const { EMBED_COLOR, IMAGE_SIZE } = require("../constants");

async function handleInteraction(interaction) {
  const guildId = interaction.guildId;
  const targetUser = interaction.options.getUser("user") || interaction.user;

  if (interaction.commandName === "avatar") {
    return handleAvatar(interaction, targetUser, guildId);
  }

  if (interaction.commandName === "banner") {
    return handleBanner(interaction, targetUser, guildId);
  }
}

/**
 * Create download buttons for different image formats
 */
function createDownloadButtons(baseUrl) {
  const pngUrl = baseUrl.replace(/\.(png|jpg|jpeg|webp|gif)(\?|$)/, ".png$2");
  const jpgUrl = baseUrl.replace(/\.(png|jpg|jpeg|webp|gif)(\?|$)/, ".jpg$2");
  const webpUrl = baseUrl.replace(/\.(png|jpg|jpeg|webp|gif)(\?|$)/, ".webp$2");

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setLabel("PNG")
      .setStyle(ButtonStyle.Link)
      .setURL(pngUrl),
    new ButtonBuilder()
      .setLabel("JPG")
      .setStyle(ButtonStyle.Link)
      .setURL(jpgUrl),
    new ButtonBuilder()
      .setLabel("WEBP")
      .setStyle(ButtonStyle.Link)
      .setURL(webpUrl)
  );

  return row;
}

async function handleAvatar(interaction, targetUser, guildId) {
  await interaction.deferReply();

  // Global (account-level) avatar
  const globalAvatarUrl = targetUser.displayAvatarURL({
    size: IMAGE_SIZE,
    extension: "png",
    forceStatic: false,
  });

  // Per-server avatar, if the member set one and we're in a guild
  let guildAvatarUrl = null;
  if (interaction.guild) {
    const member = await interaction.guild.members
      .fetch(targetUser.id)
      .catch(() => null);
    if (member && member.avatar) {
      guildAvatarUrl = member.displayAvatarURL({
        size: IMAGE_SIZE,
        extension: "png",
        forceStatic: false,
      });
    }
  }

  const displayUrl = guildAvatarUrl || globalAvatarUrl;

  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setAuthor({ name: t(guildId, "userpic.avatar.title", { user: targetUser.username }) })
    .setImage(displayUrl)
    .setFooter({
      text: guildAvatarUrl
        ? t(guildId, "userpic.avatar.server_footer")
        : t(guildId, "userpic.avatar.global_footer"),
    });

  // If there's a server-specific avatar, also link the global one
  if (guildAvatarUrl) {
    embed.addFields({
      name: t(guildId, "userpic.avatar.global_field"),
      value: `[${t(guildId, "userpic.avatar.link_text")}](${globalAvatarUrl})`,
    });
  }

  // Add download buttons
  const buttons = createDownloadButtons(displayUrl);

  await interaction.editReply({ embeds: [embed], components: [buttons] });
}

async function handleBanner(interaction, targetUser, guildId) {
  await interaction.deferReply();

  // Banner isn't included in the default cache — force a fresh fetch.
  const fullUser = await interaction.client.users
    .fetch(targetUser.id, { force: true })
    .catch(() => null);

  if (!fullUser || !fullUser.banner) {
    await interaction.editReply({
      content: t(guildId, "userpic.banner.none", { user: targetUser.username }),
    });
    return;
  }

  const bannerUrl = fullUser.bannerURL({
    size: IMAGE_SIZE,
    extension: "png",
    forceStatic: false,
  });

  const embed = new EmbedBuilder()
    .setColor(fullUser.accentColor || EMBED_COLOR)
    .setAuthor({ name: t(guildId, "userpic.banner.title", { user: fullUser.username }) })
    .setImage(bannerUrl);

  // Add download buttons
  const buttons = createDownloadButtons(bannerUrl);

  await interaction.editReply({ embeds: [embed], components: [buttons] });
}

module.exports = { handleInteraction };
