/**
 * PIXIV/src/handlers.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Interaction handlers for /pixiv subscribe | unsubscribe | list
 */

"use strict";

const { EmbedBuilder } = require("discord.js");
const { t } = require("../../core/i18n");
const { isAdmin, isBotDeveloper } = require("../../core/permissions");
const db = require("./database");
const { extractUserId, fetchUserProfile, fetchUserIllustIds, fetchIllustDetail } = require("./pixivApi");
const { buildMultiPageEmbeds } = require("./poller");

// Servers whose OWNER is a bot developer bypass the subscription cap.
// Otherwise limit is MAX_SUBSCRIPTIONS_FREE.
const MAX_SUBSCRIPTIONS_FREE = 15;

/**
 * Whether the guild's owner is a bot developer — used to lift the 7-artist cap.
 * @param {import('discord.js').Guild} guild
 * @returns {boolean}
 */
function isPrivilegedGuild(guild) {
  return isBotDeveloper(guild.ownerId);
}

// ── /pixiv subscribe ──────────────────────────────────────────────────────────

async function handleSubscribe(interaction) {
  const guildId  = interaction.guildId;
  const member   = interaction.member;
  const guild    = interaction.guild;

  // Admin-only
  if (!isAdmin(member)) {
    return interaction.reply({
      content: t(guildId, "pixiv.adminOnly"),
      ephemeral: true,
    });
  }

  await interaction.deferReply({ ephemeral: true });

  const artistInput = interaction.options.getString("artist");
  const channel     = interaction.options.getChannel("channel");
  const filterNsfw  = interaction.options.getBoolean("filter_nsfw") ?? false;

  // Parse user ID
  const pixivUserId = extractUserId(artistInput);
  if (!pixivUserId) {
    return interaction.editReply({
      content: t(guildId, "pixiv.invalidArtist"),
    });
  }

  // Check subscription cap
  if (!isPrivilegedGuild(guild)) {
    const count = db.countSubscriptions(guildId);
    if (count >= MAX_SUBSCRIPTIONS_FREE) {
      return interaction.editReply({
        content: t(guildId, "pixiv.capReached", { max: MAX_SUBSCRIPTIONS_FREE }),
      });
    }
  }

  // Check for duplicate
  const existing = db.getSubscription({ guildId, pixivUserId });
  if (existing) {
    return interaction.editReply({
      content: t(guildId, "pixiv.alreadySubscribed", {
        name:    existing.pixiv_user_name,
        channel: `<#${existing.channel_id}>`,
      }),
    });
  }

  // Resolve display name from Pixiv
  let artistName = `User ${pixivUserId}`;
  let profileUrl = `https://www.pixiv.net/en/users/${pixivUserId}`;
  try {
    const profile = await fetchUserProfile(pixivUserId);
    artistName = profile.name;
  } catch (err) {
    console.warn(`[Pixiv] Could not fetch profile for ${pixivUserId}: ${err.message}`);
    // Non-fatal — we store the ID and continue
  }

  db.addSubscription({
    guildId,
    channelId:      channel.id,
    pixivUserId,
    pixivUserName:  artistName,
    filterNsfw:     filterNsfw ? 1 : 0,
  });

  const nsfwStatus = filterNsfw ? "🔞 NSFW content will be filtered" : "✅ All content (including NSFW)";

  const embed = new EmbedBuilder()
    .setColor(0x0096FA)
    .setTitle(t(guildId, "pixiv.subscribeTitle"))
    .setDescription(
      t(guildId, "pixiv.subscribeDesc", {
        name:    `[${artistName}](${profileUrl})`,
        channel: `<#${channel.id}>`,
      })
    )
    .addFields({ name: "Content Filter", value: nsfwStatus, inline: false })
    .setFooter({ text: t(guildId, "pixiv.pollNote") })
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

// ── /pixiv unsubscribe ────────────────────────────────────────────────────────

async function handleUnsubscribe(interaction) {
  const guildId = interaction.guildId;
  const member  = interaction.member;

  if (!isAdmin(member)) {
    return interaction.reply({
      content: t(guildId, "pixiv.adminOnly"),
      ephemeral: true,
    });
  }

  const artistInput = interaction.options.getString("artist");
  const pixivUserId = extractUserId(artistInput);

  if (!pixivUserId) {
    return interaction.reply({
      content: t(guildId, "pixiv.invalidArtist"),
      ephemeral: true,
    });
  }

  const existing = db.getSubscription({ guildId, pixivUserId });
  if (!existing) {
    return interaction.reply({
      content: t(guildId, "pixiv.notSubscribed"),
      ephemeral: true,
    });
  }

  db.removeSubscription({ guildId, pixivUserId });

  return interaction.reply({
    content: t(guildId, "pixiv.unsubscribedOk", { name: existing.pixiv_user_name }),
    ephemeral: true,
  });
}

// ── /pixiv list ───────────────────────────────────────────────────────────────

async function handleList(interaction) {
  const guildId = interaction.guildId;
  const guild   = interaction.guild;
  const subs    = db.listSubscriptions(guildId);

  if (!subs.length) {
    return interaction.reply({
      content: t(guildId, "pixiv.noSubs"),
      ephemeral: true,
    });
  }

  const privileged = isPrivilegedGuild(guild);
  const limit      = privileged ? "∞" : String(MAX_SUBSCRIPTIONS_FREE);

  const lines = subs.map((s, i) => {
    const url = `https://www.pixiv.net/en/users/${s.pixiv_user_id}`;
    const filterIcon = s.filter_nsfw ? "🔞" : "✅";
    const filterText = s.filter_nsfw ? "NSFW filtered" : "All content";
    return `**${i + 1}.** [${s.pixiv_user_name}](${url}) → <#${s.channel_id}> (${filterIcon} ${filterText})`;
  });

  const embed = new EmbedBuilder()
    .setColor(0x0096FA)
    .setTitle(t(guildId, "pixiv.listTitle"))
    .setDescription(lines.join("\n"))
    .setFooter({
      text: t(guildId, "pixiv.listFooter", {
        count: subs.length,
        limit,
      }),
    })
    .setTimestamp();

  return interaction.reply({ embeds: [embed], ephemeral: true });
}

// ── /pixiv trace ──────────────────────────────────────────────────────────────

async function handleTrace(interaction) {
  const guildId  = interaction.guildId;
  const member   = interaction.member;

  // Admin-only
  if (!isAdmin(member)) {
    return interaction.reply({
      content: t(guildId, "pixiv.adminOnly"),
      ephemeral: true,
    });
  }

  await interaction.deferReply({ ephemeral: true });

  const artistInput = interaction.options.getString("artist");
  const channel     = interaction.options.getChannel("channel");
  const limit       = interaction.options.getInteger("limit") || null;
  const fastMode    = interaction.options.getBoolean("fast") ?? false;

  // Parse user ID
  const pixivUserId = extractUserId(artistInput);
  if (!pixivUserId) {
    return interaction.editReply({
      content: t(guildId, "pixiv.invalidArtist"),
    });
  }

  // Fetch artist profile
  let profile;
  try {
    profile = await fetchUserProfile(pixivUserId);
  } catch (err) {
    console.error(`[Pixiv] Failed to fetch profile for ${pixivUserId}:`, err.message);
    return interaction.editReply({
      content: t(guildId, "pixiv.profileFetchFailed", { error: err.message }),
    });
  }

  // Fetch all illust IDs
  let allIds;
  try {
    allIds = await fetchUserIllustIds(pixivUserId);
  } catch (err) {
    console.error(`[Pixiv] Failed to fetch illusts for ${pixivUserId}:`, err.message);
    return interaction.editReply({
      content: t(guildId, "pixiv.illustFetchFailed", { error: err.message }),
    });
  }

  if (!allIds.length) {
    return interaction.editReply({
      content: t(guildId, "pixiv.noWorks", { name: profile.name }),
    });
  }

  // Apply limit if specified
  const idsToFetch = limit ? allIds.slice(0, limit) : allIds;
  const totalCount = idsToFetch.length;

  // Determine delay based on fast mode
  const postDelay = fastMode ? 2000 : 3000; // 2s or 3s
  const modeDesc = fastMode ? "⚡ Fast (2s)" : "🐢 Normal (3s)";
  const estimatedMinutes = Math.ceil((totalCount * postDelay) / 60000);

  await interaction.editReply({
    content: `🔄 Tracing **${totalCount}** work(s) from **${profile.name}**...\n` +
             `Delivery mode: **${modeDesc}**\n` +
             `Estimated time: **~${estimatedMinutes} minutes**\n` +
             `Starting delivery to <#${channel.id}>...`,
  });

  // Post directly from oldest to newest
  idsToFetch.reverse();

  let successCount = 0;
  let failCount = 0;

  for (const illustId of idsToFetch) {
    try {
      const illust = await fetchIllustDetail(illustId);
      const embeds = buildMultiPageEmbeds(illust, profile);
      
      await channel.send({
        content: `**${profile.name}** — traced work from ${new Date(illust.createDate).toLocaleDateString()}`,
        embeds:  embeds,
      });

      successCount++;

      // Rate limiting delay
      await new Promise(resolve => setTimeout(resolve, postDelay));
    } catch (err) {
      console.error(`[Pixiv] Trace failed for illust ${illustId}:`, err.message);
      failCount++;
    }
  }

  // Update the reply with final status
  return interaction.followUp({
    content: `✅ Trace complete for **${profile.name}**!\n` +
             `Successfully posted: **${successCount}** work(s)\n` +
             (failCount > 0 ? `Failed: **${failCount}** work(s)\n` : "") +
             `All posts delivered to <#${channel.id}>!`,
    ephemeral: true,
  });
}

// ── Router ────────────────────────────────────────────────────────────────────

async function handleInteraction(interaction) {
  const sub = interaction.options.getSubcommand();
  switch (sub) {
    case "subscribe":    return handleSubscribe(interaction);
    case "unsubscribe":  return handleUnsubscribe(interaction);
    case "list":         return handleList(interaction);
    case "trace":        return handleTrace(interaction);
    default:
      return interaction.reply({ content: "Unknown subcommand.", ephemeral: true });
  }
}

module.exports = { handleInteraction };
