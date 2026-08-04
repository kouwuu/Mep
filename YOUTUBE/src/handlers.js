/**
 * YOUTUBE/src/handlers.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Interaction handlers for /youtube subscribe | unsubscribe | list
 */

"use strict";

const { EmbedBuilder } = require("discord.js");
const { t }            = require("../../core/i18n");
const { isAdmin, isBotDeveloper } = require("../../core/permissions");
const db               = require("./database");
const { fetchChannelInfo } = require("./youtubeApi");

const MAX_SUBSCRIPTIONS_FREE = 15;
const YOUTUBE_RED = 0xFF0000;

/**
 * Whether the guild's owner is a bot developer — lifts the subscription cap.
 * @param {import('discord.js').Guild} guild
 */
function isPrivilegedGuild(guild) {
  return isBotDeveloper(guild.ownerId);
}

// ── /youtube subscribe ────────────────────────────────────────────────────────

async function handleSubscribe(interaction) {
  // Defer immediately to prevent "Unknown interaction" errors from 3s timeout
  await interaction.deferReply({ ephemeral: true });

  const guildId = interaction.guildId;
  const guild   = interaction.guild;
  const member  = interaction.member;

  if (!isAdmin(member)) {
    return interaction.editReply({ content: t(guildId, "youtube.adminOnly") });
  }

  const channelInput = interaction.options.getString("channel");
  const discordChannel = interaction.options.getChannel("discord_channel");

  // Subscription cap check
  if (!isPrivilegedGuild(guild)) {
    const count = db.countSubscriptions(guildId);
    if (count >= MAX_SUBSCRIPTIONS_FREE) {
      return interaction.editReply({
        content: t(guildId, "youtube.capReached", { max: MAX_SUBSCRIPTIONS_FREE }),
      });
    }
  }

  // Resolve the channel input to a full channel ID and metadata
  let channelInfo;
  try {
    channelInfo = await fetchChannelInfo(channelInput);
  } catch (err) {
    console.error(`[YouTube] fetchChannelInfo failed for "${channelInput}":`, err.message);
    return interaction.editReply({ content: t(guildId, "youtube.notFound") });
  }

  // Duplicate check
  const existing = db.getSubscription({ guildId, ytChannelId: channelInfo.id });
  if (existing) {
    return interaction.editReply({
      content: t(guildId, "youtube.alreadySubscribed", {
        name:    existing.yt_channel_name,
        channel: `<#${existing.channel_id}>`,
      }),
    });
  }

  db.addSubscription({
    guildId,
    channelId:     discordChannel.id,
    ytChannelId:   channelInfo.id,
    ytChannelName: channelInfo.title,
  });

  const channelUrl = channelInfo.customUrl
    ? `https://youtube.com/${channelInfo.customUrl}`
    : `https://youtube.com/channel/${channelInfo.id}`;

  const embed = new EmbedBuilder()
    .setColor(YOUTUBE_RED)
    .setTitle(t(guildId, "youtube.subscribeTitle"))
    .setDescription(
      t(guildId, "youtube.subscribeDesc", {
        name:    `[${channelInfo.title}](${channelUrl})`,
        channel: `<#${discordChannel.id}>`,
      })
    )
    .setFooter({ text: t(guildId, "youtube.pollNote") })
    .setTimestamp();

  if (channelInfo.thumbnailUrl) embed.setThumbnail(channelInfo.thumbnailUrl);

  return interaction.editReply({ embeds: [embed] });
}

// ── /youtube unsubscribe ──────────────────────────────────────────────────────

async function handleUnsubscribe(interaction) {
  // Defer immediately to prevent "Unknown interaction" errors from 3s timeout
  await interaction.deferReply({ ephemeral: true });

  const guildId = interaction.guildId;
  const member  = interaction.member;

  if (!isAdmin(member)) {
    return interaction.editReply({ content: t(guildId, "youtube.adminOnly") });
  }

  const channelInput = interaction.options.getString("channel");

  // Try to resolve the input to a channel ID
  let ytChannelId = null;
  let channelName = channelInput;

  try {
    const channelInfo = await fetchChannelInfo(channelInput);
    ytChannelId = channelInfo.id;
    channelName = channelInfo.title;
  } catch {
    // If resolution fails, try matching by stored channel name
    const subs = db.listSubscriptions(guildId);
    const match = subs.find(s =>
      s.yt_channel_name.toLowerCase() === channelInput.toLowerCase() ||
      s.yt_channel_id === channelInput
    );

    if (match) {
      ytChannelId = match.yt_channel_id;
      channelName = match.yt_channel_name;
    } else {
      return interaction.editReply({ content: t(guildId, "youtube.notSubscribed") });
    }
  }

  const existing = db.getSubscription({ guildId, ytChannelId });
  if (!existing) {
    return interaction.editReply({ content: t(guildId, "youtube.notSubscribed") });
  }

  db.removeSubscription({ guildId, ytChannelId });

  return interaction.editReply({
    content: t(guildId, "youtube.unsubscribedOk", { name: channelName }),
  });
}

// ── /youtube list ─────────────────────────────────────────────────────────────

async function handleList(interaction) {
  const guildId = interaction.guildId;
  const guild   = interaction.guild;
  const subs    = db.listSubscriptions(guildId);

  if (!subs.length) {
    return interaction.reply({ content: t(guildId, "youtube.noSubs"), ephemeral: true });
  }

  const privileged = isPrivilegedGuild(guild);
  const limit      = privileged ? "∞" : String(MAX_SUBSCRIPTIONS_FREE);

  const lines = subs.map((s, i) => {
    const channelUrl = `https://youtube.com/channel/${s.yt_channel_id}`;
    return `**${i + 1}.** [${s.yt_channel_name}](${channelUrl}) → <#${s.channel_id}>`;
  });

  const embed = new EmbedBuilder()
    .setColor(YOUTUBE_RED)
    .setTitle(t(guildId, "youtube.listTitle"))
    .setDescription(lines.join("\n"))
    .setFooter({
      text: t(guildId, "youtube.listFooter", { count: subs.length, limit }),
    })
    .setTimestamp();

  return interaction.reply({ embeds: [embed], ephemeral: true });
}

// ── Router ────────────────────────────────────────────────────────────────────

async function handleInteraction(interaction) {
  const sub = interaction.options.getSubcommand();
  switch (sub) {
    case "subscribe":    return handleSubscribe(interaction);
    case "unsubscribe":  return handleUnsubscribe(interaction);
    case "list":         return handleList(interaction);
    default:
      return interaction.reply({ content: "Unknown subcommand.", ephemeral: true });
  }
}

module.exports = { handleInteraction };
