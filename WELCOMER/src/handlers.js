// Welcomer/src/handlers.js

const { t } = require("../../core/i18n");
const { isAdmin, isBotDeveloper } = require("../../core/permissions");
const { MAX_MESSAGES_DEV, MAX_MESSAGES_NORMAL } = require("../constants");
const dbApi = require("./database");

/**
 * Builds the welcome message string from a custom message template.
 * Replaces {user} with mention.
 */
function buildWelcomeMessage(userId, messageTemplate) {
  const userMention = `<@${userId}>`;
  
  return messageTemplate.replace(/{user}/g, userMention);
}

function getMaxMessages(guildOwnerId) {
  return isBotDeveloper(guildOwnerId) ? MAX_MESSAGES_DEV : MAX_MESSAGES_NORMAL;
}

async function handleInteraction(interaction) {
  if (!interaction.isChatInputCommand() || interaction.commandName !== "welcomer") return;

  // Admin-only check using core permissions
  if (!isAdmin(interaction.member)) {
    return interaction.reply({
      content: t(interaction.guildId, "welcomer.no_permission"),
      ephemeral: true,
    });
  }

  const sub = interaction.options.getSubcommand();

  if (sub === "channel") {
    const channel = interaction.options.getChannel("channel");

    if (!channel) {
      // No channel provided -> disable
      dbApi.disable(interaction.guildId);
      return interaction.reply({
        content: "✅ Welcomer disabled. New members won't receive welcome messages.",
        ephemeral: true,
      });
    }

    const config = dbApi.getConfig(interaction.guildId) || {};
    dbApi.setConfig(interaction.guildId, channel.id, config.side_content);

    return interaction.reply({
      content: `✅ Welcome messages will be sent to <#${channel.id}>`,
      ephemeral: true,
    });
  }

  if (sub === "add") {
    const message = interaction.options.getString("message");
    const maxMessages = getMaxMessages(interaction.guild.ownerId);
    const currentCount = dbApi.countMessages(interaction.guildId);

    if (currentCount >= maxMessages) {
      const devNote = !isBotDeveloper(interaction.guild.ownerId) 
        ? "\n💎 *Dev servers can have up to 10 messages*" 
        : "";
      return interaction.reply({
        content: `⚠️ You've reached the maximum of **${maxMessages}** welcome message${maxMessages > 1 ? 's' : ''}. Remove one first with \`/welcomer remove\`.${devNote}`,
        ephemeral: true,
      });
    }

    // Validate placeholders
    if (!message.includes('{user}')) {
      return interaction.reply({
        content: "⚠️ Your message must include `{user}` to mention the new member!",
        ephemeral: true,
      });
    }

    const id = dbApi.addMessage(interaction.guildId, message);
    const preview = buildWelcomeMessage(interaction.user.id, message);

    return interaction.reply({
      content: `✅ Welcome message #${id} added!\n\n**Preview:** ${preview}\n\n*Use \`{user}\` to mention the new member*`,
      ephemeral: true,
    });
  }

  if (sub === "remove") {
    const messageId = interaction.options.getInteger("id");
    const removed = dbApi.removeMessage(messageId, interaction.guildId);

    if (!removed) {
      return interaction.reply({
        content: `❌ Message #${messageId} not found or doesn't belong to this server.`,
        ephemeral: true,
      });
    }

    return interaction.reply({
      content: `✅ Welcome message #${messageId} removed.`,
      ephemeral: true,
    });
  }

  if (sub === "list") {
    const messages = dbApi.getMessages(interaction.guildId);
    const maxMessages = getMaxMessages(interaction.guild.ownerId);
    const config = dbApi.getConfig(interaction.guildId);

    if (!messages.length) {
      return interaction.reply({
        content: `📝 No custom welcome messages yet.\n\nAdd one with: \`/welcomer add message:hello {user}!\`\n\n*You can have up to **${maxMessages}** message${maxMessages > 1 ? 's' : ''}*`,
        ephemeral: true,
      });
    }

    const list = messages
      .map(m => `**#${m.id}** — ${m.message}`)
      .join('\n');

    const channelInfo = config?.channel_id 
      ? `📢 Channel: <#${config.channel_id}>\n\n`
      : `⚠️ **No channel set!** Use \`/welcomer channel\` to enable.\n\n`;

    const devNote = !isBotDeveloper(interaction.guild.ownerId) && maxMessages < MAX_MESSAGES_DEV
      ? `\n\n💎 *Dev servers can have up to ${MAX_MESSAGES_DEV} messages*`
      : '';

    return interaction.reply({
      content: `📝 **Welcome Messages** (${messages.length}/${maxMessages})\n${channelInfo}${list}${devNote}`,
      ephemeral: true,
    });
  }
}

async function handleMemberJoin(member) {
  const config = dbApi.getConfig(member.guild.id);
  if (!config || !config.channel_id) return; // not configured / disabled

  const messages = dbApi.getMessages(member.guild.id);
  if (!messages.length) return; // no custom messages

  const channel = member.guild.channels.cache.get(config.channel_id);
  if (!channel || !channel.isTextBased()) return;

  // Pick a random message from their custom messages
  const randomMessage = messages[Math.floor(Math.random() * messages.length)];
  let content = buildWelcomeMessage(member.id, randomMessage.message);

  // Add side content if configured
  if (config.side_content) {
    content += ` ${config.side_content}`;
  }

  // Try to fetch and replace application emojis if the format is still custom emoji
  let finalContent = content;
  try {
    // If using custom emoji format, try to fetch from application
    const emojiMatch = content.match(/<a?:(\w+):(\d+)>/);
    if (emojiMatch && member.client.application) {
      const emojiId = emojiMatch[2];
      const appEmojis = await member.client.application.emojis.fetch().catch(() => null);
      if (appEmojis) {
        const emoji = appEmojis.get(emojiId);
        if (emoji) {
          // Use the emoji object directly
          finalContent = content.replace(emojiMatch[0], emoji.toString());
        }
      }
    }
  } catch (err) {
    // If emoji fetch fails, just use original content
  }

  await channel.send({ content: finalContent }).catch(() => {
    // Channel might've been deleted or perms revoked — silently ignore,
    // errorHandler.withBoundary in index.js will log if something else throws.
  });
}

module.exports = {
  handleInteraction,
  handleMemberJoin,
  buildWelcomeMessage,
};
