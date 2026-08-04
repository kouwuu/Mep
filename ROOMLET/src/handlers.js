/**
 * ROOMLET/src/handlers.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Interaction handlers for /roomlet subscribe | unsubscribe | list
 */

"use strict";

const { EmbedBuilder } = require("discord.js");
const { t }            = require("../../core/i18n");
const { isAdmin, isBotDeveloper } = require("../../core/permissions");
const db               = require("./database");
const {
  extractCategory,
  extractCreator,
  verifyCategory,
  verifyCreator,
} = require("./roomletApi");

const MAX_SUBSCRIPTIONS_FREE = 7;
const ROOMLET_PURPLE = 0x8B5CF6;

/**
 * Whether the guild's owner is a bot developer — lifts subscription cap.
 * @param {import('discord.js').Guild} guild
 */
function isPrivilegedGuild(guild) {
  return isBotDeveloper(guild.ownerId);
}

// ── /roomlet subscribe ────────────────────────────────────────────────────────

async function handleSubscribe(interaction) {
  const guildId = interaction.guildId;
  const guild   = interaction.guild;
  const member  = interaction.member;

  if (!isAdmin(member)) {
    return interaction.reply({ content: t(guildId, "roomlet.adminOnly"), ephemeral: true });
  }

  try {
    await interaction.deferReply({ ephemeral: true });
  } catch (deferErr) {
    console.error("[Roomlet] Failed to defer subscribe interaction:", deferErr.message);
    try {
      return await interaction.reply({ content: t(guildId, "core.error"), ephemeral: true });
    } catch {
      return; // Already responded or interaction expired
    }
  }

  const subType    = interaction.options.getString("type");
  const identifier = interaction.options.getString("identifier");
  const channel    = interaction.options.getChannel("channel");

  // Extract and validate identifier based on type
  let cleanId, displayName, profileUrl;

  if (subType === "category") {
    cleanId = extractCategory(identifier);
    if (!cleanId) {
      return interaction.editReply({ content: t(guildId, "roomlet.invalidCategory") });
    }

    // Verify category exists
    const categoryInfo = await verifyCategory(cleanId);
    if (!categoryInfo) {
      return interaction.editReply({ content: t(guildId, "roomlet.categoryNotFound") });
    }

    displayName = categoryInfo.name;
    profileUrl = `https://koregous.vercel.app/gallery?category=${cleanId}`;
  } else if (subType === "creator") {
    cleanId = extractCreator(identifier);
    if (!cleanId) {
      return interaction.editReply({ content: t(guildId, "roomlet.invalidCreator") });
    }

    // Verify creator exists
    const creatorInfo = await verifyCreator(cleanId);
    if (!creatorInfo) {
      return interaction.editReply({ content: t(guildId, "roomlet.creatorNotFound") });
    }

    displayName = creatorInfo.displayName;
    profileUrl = `https://koregous.vercel.app/${cleanId}`;
  } else {
    return interaction.editReply({ content: t(guildId, "roomlet.invalidType") });
  }

  // Subscription cap check
  if (!isPrivilegedGuild(guild)) {
    const count = db.countSubscriptions(guildId);
    if (count >= MAX_SUBSCRIPTIONS_FREE) {
      return interaction.editReply({
        content: t(guildId, "roomlet.capReached", { max: MAX_SUBSCRIPTIONS_FREE }),
      });
    }
  }

  // Duplicate check
  const existing = db.getSubscription({ guildId, subType, identifier: cleanId });
  if (existing) {
    return interaction.editReply({
      content: t(guildId, "roomlet.alreadySubscribed", {
        name:    existing.display_name,
        channel: `<#${existing.channel_id}>`,
      }),
    });
  }

  db.addSubscription({
    guildId,
    channelId:   channel.id,
    subType,
    identifier:  cleanId,
    displayName,
  });

  const typeLabel = subType === "category" ? "📁 Category" : "👤 Creator";

  const embed = new EmbedBuilder()
    .setColor(ROOMLET_PURPLE)
    .setTitle(t(guildId, "roomlet.subscribeTitle"))
    .setDescription(
      t(guildId, "roomlet.subscribeDesc", {
        type:    typeLabel,
        name:    `[${displayName}](${profileUrl})`,
        channel: `<#${channel.id}>`,
      })
    )
    .setFooter({ text: t(guildId, "roomlet.pollNote") })
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

// ── /roomlet unsubscribe ──────────────────────────────────────────────────────

async function handleUnsubscribe(interaction) {
  const guildId = interaction.guildId;
  const member  = interaction.member;

  if (!isAdmin(member)) {
    return interaction.reply({ content: t(guildId, "roomlet.adminOnly"), ephemeral: true });
  }

  try {
    await interaction.deferReply({ ephemeral: true });
  } catch (deferErr) {
    console.error("[Roomlet] Failed to defer unsubscribe interaction:", deferErr.message);
    try {
      return await interaction.reply({ content: t(guildId, "core.error"), ephemeral: true });
    } catch {
      return; // Already responded or interaction expired
    }
  }

  const subType    = interaction.options.getString("type");
  const identifier = interaction.options.getString("identifier");

  // Extract identifier based on type
  let cleanId;
  if (subType === "category") {
    cleanId = extractCategory(identifier);
  } else if (subType === "creator") {
    cleanId = extractCreator(identifier);
  } else {
    return interaction.editReply({ content: t(guildId, "roomlet.invalidType") });
  }

  if (!cleanId) {
    return interaction.editReply({ content: t(guildId, "roomlet.invalidIdentifier") });
  }

  const existing = db.getSubscription({ guildId, subType, identifier: cleanId });
  if (!existing) {
    return interaction.editReply({ content: t(guildId, "roomlet.notSubscribed") });
  }

  db.removeSubscription({ guildId, subType, identifier: cleanId });

  return interaction.editReply({
    content: t(guildId, "roomlet.unsubscribedOk", {
      name: existing.display_name || cleanId,
    }),
  });
}

// ── /roomlet list ─────────────────────────────────────────────────────────────

async function handleList(interaction) {
  const guildId = interaction.guildId;
  const guild   = interaction.guild;
  const subs    = db.listSubscriptions(guildId);

  if (!subs.length) {
    return interaction.reply({ content: t(guildId, "roomlet.noSubs"), ephemeral: true });
  }

  const privileged = isPrivilegedGuild(guild);
  const limit      = privileged ? "∞" : String(MAX_SUBSCRIPTIONS_FREE);

  const lines = subs.map((s, i) => {
    const icon = s.sub_type === "category" ? "📁" : "👤";
    let profileUrl;
    
    if (s.sub_type === "category") {
      profileUrl = `https://koregous.vercel.app/gallery?category=${s.identifier}`;
    } else {
      profileUrl = `https://koregous.vercel.app/${s.identifier}`;
    }

    const label = s.display_name || s.identifier;
    return `**${i + 1}.** ${icon} [${label}](${profileUrl}) → <#${s.channel_id}>`;
  });

  const embed = new EmbedBuilder()
    .setColor(ROOMLET_PURPLE)
    .setTitle(t(guildId, "roomlet.listTitle"))
    .setDescription(lines.join("\n"))
    .setFooter({
      text: t(guildId, "roomlet.listFooter", { count: subs.length, limit }),
    })
    .setTimestamp();

  return interaction.reply({ embeds: [embed], ephemeral: true });
}

// ── /roomlet debug ────────────────────────────────────────────────────────────

async function handleDebug(interaction) {
  const guildId = interaction.guildId;
  const member  = interaction.member;

  if (!isAdmin(member)) {
    return interaction.reply({ content: t(guildId, "roomlet.adminOnly"), ephemeral: true });
  }

  try {
    await interaction.deferReply({ ephemeral: true });
  } catch (deferErr) {
    console.error("[Roomlet] Failed to defer debug interaction:", deferErr.message);
    try {
      return await interaction.reply({ content: t(guildId, "core.error"), ephemeral: true });
    } catch {
      return;
    }
  }

  const subType    = interaction.options.getString("type");
  const identifier = interaction.options.getString("identifier");
  const shouldReset = interaction.options.getBoolean("reset") || false;

  // Extract identifier based on type
  let cleanId;
  if (subType === "category") {
    cleanId = extractCategory(identifier);
  } else if (subType === "creator") {
    cleanId = extractCreator(identifier);
  } else {
    return interaction.editReply({ content: t(guildId, "roomlet.invalidType") });
  }

  if (!cleanId) {
    return interaction.editReply({ content: t(guildId, "roomlet.invalidIdentifier") });
  }

  const existing = db.getSubscription({ guildId, subType, identifier: cleanId });
  if (!existing) {
    return interaction.editReply({ content: t(guildId, "roomlet.notSubscribed") });
  }

  // If reset requested, clear the last_item_id
  if (shouldReset) {
    db.updateLastItemId({
      guildId,
      subType,
      identifier: cleanId,
      lastItemId: null,
    });
  }

  const statusEmbed = new EmbedBuilder()
    .setColor(shouldReset ? 0x10B981 : ROOMLET_PURPLE) // green if reset, purple otherwise
    .setTitle("🔍 Roomlet Subscription Debug")
    .addFields(
      { name: "Type", value: subType === "category" ? "📁 Category" : "👤 Creator", inline: true },
      { name: "Identifier", value: cleanId, inline: true },
      { name: "Display Name", value: existing.display_name || "N/A", inline: true },
      { name: "Channel", value: `<#${existing.channel_id}>`, inline: true },
      { name: "Last Item ID", value: existing.last_item_id || "Not set (first run)", inline: false },
      { 
        name: "Status", 
        value: shouldReset 
          ? "✅ **Reset successful!** Next poll cycle will fetch and post recent items."
          : "ℹ️ Tracking active. Use `reset: True` to clear and re-fetch.",
        inline: false 
      }
    )
    .setFooter({ text: "Next poll cycle will check for new items" })
    .setTimestamp();

  return interaction.editReply({ embeds: [statusEmbed] });
}

// ── Router ────────────────────────────────────────────────────────────────────

async function handleInteraction(interaction) {
  const sub = interaction.options.getSubcommand();
  switch (sub) {
    case "subscribe":    return handleSubscribe(interaction);
    case "unsubscribe":  return handleUnsubscribe(interaction);
    case "list":         return handleList(interaction);
    case "debug":        return handleDebug(interaction);
    default:
      return interaction.reply({ content: "Unknown subcommand.", ephemeral: true });
  }
}

module.exports = { handleInteraction };
