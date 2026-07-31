/**
 * BLUESKY/src/handlers.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Interaction handlers for /bluesky subscribe | unsubscribe | list
 */

"use strict";

const { EmbedBuilder } = require("discord.js");
const { t }            = require("../../core/i18n");
const { isAdmin, isBotDeveloper } = require("../../core/permissions");
const db               = require("./database");
const { extractHandle, fetchProfile } = require("./bskyApi");

const MAX_SUBSCRIPTIONS_FREE = 15;
const BSKY_BLUE = 0x0085FF;

/**
 * Whether the guild's owner is a bot developer — lifts the 7-account cap.
 * @param {import('discord.js').Guild} guild
 */
function isPrivilegedGuild(guild) {
  return isBotDeveloper(guild.ownerId);
}

// ── /bluesky subscribe ────────────────────────────────────────────────────────

async function handleSubscribe(interaction) {
  const guildId = interaction.guildId;
  const guild   = interaction.guild;
  const member  = interaction.member;

  if (!isAdmin(member)) {
    return interaction.reply({ content: t(guildId, "bluesky.adminOnly"), ephemeral: true });
  }

  await interaction.deferReply({ ephemeral: true });

  const accountInput = interaction.options.getString("account");
  const channel      = interaction.options.getChannel("channel");

  const handleOrDid = extractHandle(accountInput);
  if (!handleOrDid) {
    return interaction.editReply({ content: t(guildId, "bluesky.invalidAccount") });
  }

  // Subscription cap check
  if (!isPrivilegedGuild(guild)) {
    const count = db.countSubscriptions(guildId);
    if (count >= MAX_SUBSCRIPTIONS_FREE) {
      return interaction.editReply({
        content: t(guildId, "bluesky.capReached", { max: MAX_SUBSCRIPTIONS_FREE }),
      });
    }
  }

  // Resolve the handle/DID to a full profile (gets us the canonical DID)
  let profile;
  try {
    profile = await fetchProfile(handleOrDid);
  } catch (err) {
    console.error(`[Bluesky] fetchProfile failed for "${handleOrDid}":`, err.message);
    return interaction.editReply({ content: t(guildId, "bluesky.notFound") });
  }

  // Duplicate check (keyed by DID so handle changes don't create duplicates)
  const existing = db.getSubscription({ guildId, did: profile.did });
  if (existing) {
    return interaction.editReply({
      content: t(guildId, "bluesky.alreadySubscribed", {
        name:    existing.display_name || existing.handle,
        channel: `<#${existing.channel_id}>`,
      }),
    });
  }

  db.addSubscription({
    guildId,
    channelId:   channel.id,
    did:         profile.did,
    handle:      profile.handle,
    displayName: profile.displayName,
  });

  const profileUrl = `https://bsky.app/profile/${profile.handle}`;

  const embed = new EmbedBuilder()
    .setColor(BSKY_BLUE)
    .setTitle(t(guildId, "bluesky.subscribeTitle"))
    .setDescription(
      t(guildId, "bluesky.subscribeDesc", {
        name:    `[${profile.displayName}](${profileUrl})`,
        handle:  `@${profile.handle}`,
        channel: `<#${channel.id}>`,
      })
    )
    .setFooter({ text: t(guildId, "bluesky.pollNote") })
    .setTimestamp();

  if (profile.avatarUrl) embed.setThumbnail(profile.avatarUrl);

  return interaction.editReply({ embeds: [embed] });
}

// ── /bluesky unsubscribe ──────────────────────────────────────────────────────

async function handleUnsubscribe(interaction) {
  const guildId = interaction.guildId;
  const member  = interaction.member;

  if (!isAdmin(member)) {
    return interaction.reply({ content: t(guildId, "bluesky.adminOnly"), ephemeral: true });
  }

  await interaction.deferReply({ ephemeral: true });

  const accountInput = interaction.options.getString("account");
  const handleOrDid  = extractHandle(accountInput);

  if (!handleOrDid) {
    return interaction.editReply({ content: t(guildId, "bluesky.invalidAccount") });
  }

  // Resolve to DID so we can look up the subscription reliably
  let did = handleOrDid;
  let displayName = handleOrDid;

  if (!handleOrDid.startsWith("did:")) {
    try {
      const profile = await fetchProfile(handleOrDid);
      did         = profile.did;
      displayName = profile.displayName || profile.handle;
    } catch {
      // If the account can't be resolved, try matching by stored handle
      const subs = db.listSubscriptions(guildId);
      const match = subs.find(s => s.handle.toLowerCase() === handleOrDid.toLowerCase());
      if (match) {
        did         = match.did;
        displayName = match.display_name || match.handle;
      } else {
        return interaction.editReply({ content: t(guildId, "bluesky.notSubscribed") });
      }
    }
  }

  const existing = db.getSubscription({ guildId, did });
  if (!existing) {
    return interaction.editReply({ content: t(guildId, "bluesky.notSubscribed") });
  }

  db.removeSubscription({ guildId, did });

  return interaction.editReply({
    content: t(guildId, "bluesky.unsubscribedOk", {
      name: existing.display_name || existing.handle,
    }),
  });
}

// ── /bluesky list ─────────────────────────────────────────────────────────────

async function handleList(interaction) {
  const guildId = interaction.guildId;
  const guild   = interaction.guild;
  const subs    = db.listSubscriptions(guildId);

  if (!subs.length) {
    return interaction.reply({ content: t(guildId, "bluesky.noSubs"), ephemeral: true });
  }

  const privileged = isPrivilegedGuild(guild);
  const limit      = privileged ? "∞" : String(MAX_SUBSCRIPTIONS_FREE);

  const lines = subs.map((s, i) => {
    const profileUrl = `https://bsky.app/profile/${s.handle}`;
    const name       = s.display_name ? `${s.display_name} (@${s.handle})` : `@${s.handle}`;
    return `**${i + 1}.** [${name}](${profileUrl}) → <#${s.channel_id}>`;
  });

  const embed = new EmbedBuilder()
    .setColor(BSKY_BLUE)
    .setTitle(t(guildId, "bluesky.listTitle"))
    .setDescription(lines.join("\n"))
    .setFooter({
      text: t(guildId, "bluesky.listFooter", { count: subs.length, limit }),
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
