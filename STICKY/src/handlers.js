const { EmbedBuilder, PermissionFlagsBits } = require("discord.js");
const { t } = require("../../core/i18n");
const dbApi = require("./database");
const {
  DEFAULT_TRIGGER_AFTER,
  MIN_REPOST_INTERVAL_MS,
  MAX_EMBEDS,
  MAX_STICKIES_PER_GUILD,
  EMBED_COLOR,
} = require("../constants");

// ---------- shared helpers ----------

function extractFromMessage(msg) {
  const content = msg.content && msg.content.trim().length ? msg.content : null;
  const embeds = (msg.embeds || [])
    .slice(0, MAX_EMBEDS)
    .map((e) => (typeof e.toJSON === "function" ? e.toJSON() : e));
  return { content, embeds };
}

function buildPayload(config) {
  const payload = {};
  if (config.content) payload.content = config.content;
  if (config.embeds && config.embeds.length) {
    payload.embeds = config.embeds.map((e) => EmbedBuilder.from(e));
  }
  return payload;
}

/** Deletes the previous sticky post (if any) and sends a fresh one at the bottom of chat. */
async function publishSticky(channel, config) {
  // Delete the old sticky message first
  if (config.current_message_id) {
    try {
      const old = await channel.messages.fetch(config.current_message_id);
      await old.delete();
    } catch (err) {
      // Already deleted by a user/mod or message not found — fine, we just post fresh.
      console.log(`[Sticky] Could not delete old message ${config.current_message_id}:`, err.message);
    }
  }
  
  // Post the new sticky message
  const sent = await channel.send(buildPayload(config));
  
  // Update database with new message ID and reset counter
  dbApi.markReposted(channel.id, sent.id);
  
  return sent;
}

function parseMessageRef(input, interaction) {
  const trimmed = input.trim();
  const linkMatch = trimmed.match(/discord\.com\/channels\/(\d+)\/(\d+)\/(\d+)/);
  if (linkMatch) {
    const [, guildId, channelId, messageId] = linkMatch;
    return { guildId, channelId, messageId };
  }
  if (/^\d{15,25}$/.test(trimmed)) {
    return { guildId: interaction.guildId, channelId: interaction.channelId, messageId: trimmed };
  }
  return null;
}

// ---------- interaction entrypoint ----------

async function handleInteraction(interaction) {
  if (interaction.isChatInputCommand() && interaction.commandName === "sticky") {
    return handleSlash(interaction);
  }
  if (interaction.isMessageContextMenuCommand() && interaction.commandName === "Make Sticky") {
    return handleContextMenu(interaction);
  }
}

async function handleSlash(interaction) {
  const sub = interaction.options.getSubcommand();
  const guildId = interaction.guildId;
  const channelId = interaction.channelId;

  switch (sub) {
    case "create": {
      const text = interaction.options.getString("text", true);
      const after = interaction.options.getInteger("after") || DEFAULT_TRIGGER_AFTER;

      if (!(await underGuildLimit(interaction, guildId, channelId))) return;

      const config = dbApi.upsertSticky(guildId, channelId, {
        content: text,
        embeds: [],
        authorId: interaction.user.id,
        triggerAfter: after,
      });
      await interaction.deferReply({ ephemeral: true });
      await publishSticky(interaction.channel, config);
      return interaction.editReply({ content: t(guildId, "sticky.success.created") });
    }

    case "from": {
      const ref = parseMessageRef(interaction.options.getString("message", true), interaction);
      if (!ref) {
        return interaction.reply({ content: t(guildId, "sticky.error.invalid_message_ref"), ephemeral: true });
      }
      if (ref.guildId !== guildId) {
        return interaction.reply({ content: t(guildId, "sticky.error.cross_guild"), ephemeral: true });
      }

      let targetMessage;
      try {
        const targetChannel = await interaction.client.channels.fetch(ref.channelId);
        targetMessage = await targetChannel.messages.fetch(ref.messageId);
      } catch (_) {
        return interaction.reply({ content: t(guildId, "sticky.error.message_not_found"), ephemeral: true });
      }

      const { content, embeds } = extractFromMessage(targetMessage);
      if (!content && !embeds.length) {
        return interaction.reply({ content: t(guildId, "sticky.error.no_content"), ephemeral: true });
      }
      if (!(await underGuildLimit(interaction, guildId, channelId))) return;

      const after = interaction.options.getInteger("after") || DEFAULT_TRIGGER_AFTER;
      const config = dbApi.upsertSticky(guildId, channelId, {
        content,
        embeds,
        authorId: interaction.user.id,
        triggerAfter: after,
      });
      await interaction.deferReply({ ephemeral: true });
      await publishSticky(interaction.channel, config);
      return interaction.editReply({ content: t(guildId, "sticky.success.created") });
    }

    case "remove": {
      const config = dbApi.getSticky(channelId);
      if (!config) return interaction.reply({ content: t(guildId, "sticky.error.not_found"), ephemeral: true });
      dbApi.removeSticky(channelId);
      if (config.current_message_id) {
        try {
          const old = await interaction.channel.messages.fetch(config.current_message_id);
          await old.delete();
        } catch (_) {}
      }
      return interaction.reply({ content: t(guildId, "sticky.success.removed"), ephemeral: true });
    }

    case "pause": {
      const config = dbApi.getSticky(channelId);
      if (!config) return interaction.reply({ content: t(guildId, "sticky.error.not_found"), ephemeral: true });
      dbApi.setEnabled(channelId, false);
      return interaction.reply({ content: t(guildId, "sticky.success.paused"), ephemeral: true });
    }

    case "resume": {
      const config = dbApi.getSticky(channelId);
      if (!config) return interaction.reply({ content: t(guildId, "sticky.error.not_found"), ephemeral: true });
      dbApi.setEnabled(channelId, true);
      return interaction.reply({ content: t(guildId, "sticky.success.resumed"), ephemeral: true });
    }

    case "interval": {
      const config = dbApi.getSticky(channelId);
      if (!config) return interaction.reply({ content: t(guildId, "sticky.error.not_found"), ephemeral: true });
      const after = interaction.options.getInteger("after", true);
      dbApi.setTriggerAfter(channelId, after);
      return interaction.reply({ content: t(guildId, "sticky.success.interval_updated", { after }), ephemeral: true });
    }

    case "info": {
      const config = dbApi.getSticky(channelId);
      if (!config) return interaction.reply({ content: t(guildId, "sticky.error.not_found"), ephemeral: true });

      const link = config.current_message_id
        ? `https://discord.com/channels/${guildId}/${channelId}/${config.current_message_id}`
        : null;

      const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle(t(guildId, "sticky.info.title"))
        .addFields(
          {
            name: t(guildId, "sticky.info.field_status"),
            value: config.enabled ? t(guildId, "sticky.info.status_active") : t(guildId, "sticky.info.status_paused"),
            inline: true,
          },
          {
            name: t(guildId, "sticky.info.field_interval"),
            value: t(guildId, "sticky.info.field_interval_value", { after: config.trigger_after }),
            inline: true,
          },
          {
            name: t(guildId, "sticky.info.field_progress"),
            value: t(guildId, "sticky.info.field_progress_value", {
              counter: config.message_counter,
              after: config.trigger_after,
            }),
            inline: true,
          }
        );
      if (link) embed.addFields({ name: t(guildId, "sticky.info.field_message_link"), value: `[Jump](${link})` });

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    case "list": {
      const stickies = dbApi.listStickiesForGuild(guildId);
      if (!stickies.length) {
        return interaction.reply({ content: t(guildId, "sticky.list.empty"), ephemeral: true });
      }
      const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle(t(guildId, "sticky.list.title"))
        .setDescription(
          stickies
            .map((s) =>
              t(guildId, "sticky.list.entry", {
                channel: `<#${s.channel_id}>`,
                status: s.enabled ? "🟢" : "⏸️",
                after: s.trigger_after,
              })
            )
            .join("\n")
        );
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    default:
      return interaction.reply({ content: t(guildId, "sticky.error.not_found"), ephemeral: true });
  }
}

async function handleContextMenu(interaction) {
  const guildId = interaction.guildId;
  const channelId = interaction.channelId;
  const targetMessage = interaction.targetMessage;

  const { content, embeds } = extractFromMessage(targetMessage);
  if (!content && !embeds.length) {
    return interaction.reply({ content: t(guildId, "sticky.error.no_content"), ephemeral: true });
  }
  if (!(await underGuildLimit(interaction, guildId, channelId))) return;

  const config = dbApi.upsertSticky(guildId, channelId, {
    content,
    embeds,
    authorId: interaction.user.id,
    triggerAfter: DEFAULT_TRIGGER_AFTER,
  });
  await interaction.deferReply({ ephemeral: true });
  await publishSticky(interaction.channel, config);
  return interaction.editReply({ content: t(guildId, "sticky.success.created") });
}

async function underGuildLimit(interaction, guildId, channelId) {
  const existing = dbApi.getSticky(channelId);
  if (existing) return true; // replacing, not adding
  if (dbApi.countStickiesForGuild(guildId) >= MAX_STICKIES_PER_GUILD) {
    await interaction.reply({ content: t(guildId, "sticky.error.limit_reached"), ephemeral: true });
    return false;
  }
  return true;
}

// ---------- message event ----------

async function handleMessageCreate(message) {
  if (!message.guildId) return;
  if (message.author.bot) return; // Ignore bot messages including our own sticky reposts
  
  const config = dbApi.getSticky(message.channelId);
  if (!config || !config.enabled) return;
  
  // Don't count the sticky message itself
  if (message.id === config.current_message_id) return;

  // Increment counter
  const counter = dbApi.incrementCounter(message.channelId);
  
  // Check if we've reached the trigger threshold
  if (counter < config.trigger_after) return;

  // Check rate limit
  const now = Date.now();
  if (config.last_reposted_at && now - config.last_reposted_at < MIN_REPOST_INTERVAL_MS) return;

  // Fetch fresh config to ensure we have the latest current_message_id
  const freshConfig = dbApi.getSticky(message.channelId);
  if (!freshConfig) return;

  // Repost the sticky
  await publishSticky(message.channel, freshConfig);
}

module.exports = { handleInteraction, handleMessageCreate };
