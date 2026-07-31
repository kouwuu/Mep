"use strict";

const database = require("./database");
const { LOVEIT_EMOJI_ID, LOVEIT_EMOJI_NAME, MIN_REACTIONS, MUSIC_PATTERNS } = require("../constants");

/**
 * Returns true if the message content contains a music link.
 */
function hasMusicLink(content) {
  return MUSIC_PATTERNS.some((pattern) => pattern.test(content));
}

/**
 * React to a new message if it contains a music link.
 */
async function onMessage(client, message) {
  if (message.author.bot) return;
  if (!message.guild) return;
  if (!hasMusicLink(message.content)) return;

  try {
    // React with the loveit emoji. Format: name:id for custom emojis.
    await message.react(`${LOVEIT_EMOJI_NAME}:${LOVEIT_EMOJI_ID}`);
    database.trackPost(message.guild.id, message.channel.id, message.id);
    console.log(`[Vibe] tracked music post ${message.id} in ${message.channel.id}`);
  } catch (err) {
    // Emoji may not be available in this guild — log and skip silently.
    console.warn(`[Vibe] failed to react to ${message.id}: ${err.message}`);
  }
}

/**
 * No-op listener — kept for future use (e.g. boosting expiry on active posts).
 */
async function onReactionAdd(reaction, user) {
  // intentionally empty for now
}

/**
 * Check all posts that have passed their 24h window.
 * Delete those that didn't reach MIN_REACTIONS (including Mep's own).
 */
async function checkExpired(client) {
  const expired = database.getExpiredPosts();
  if (!expired.length) return;

  console.log(`[Vibe] checking ${expired.length} expired post(s)...`);

  for (const post of expired) {
    try {
      const channel = await client.channels.fetch(post.channel_id).catch(() => null);
      if (!channel) {
        database.deletePost(post.message_id);
        continue;
      }

      const message = await channel.messages.fetch(post.message_id).catch(() => null);

      // Message already gone — just clean up the record.
      if (!message) {
        database.deletePost(post.message_id);
        continue;
      }

      // Count reactions on the loveit emoji.
      const emojiKey = `${LOVEIT_EMOJI_NAME}:${LOVEIT_EMOJI_ID}`;
      const reaction = message.reactions.cache.get(emojiKey)
        ?? message.reactions.cache.find(
          (r) => r.emoji.id === LOVEIT_EMOJI_ID || r.emoji.name === LOVEIT_EMOJI_NAME
        );

      const count = reaction ? reaction.count : 0;

      if (count < MIN_REACTIONS) {
        console.log(`[Vibe] deleting under-reacted post ${post.message_id} (${count}/${MIN_REACTIONS} reactions)`);
        await message.delete().catch(() => {});
      }

      database.deletePost(post.message_id);
    } catch (err) {
      console.error(`[Vibe] error processing expired post ${post.message_id}:`, err.message);
      database.deletePost(post.message_id);
    }
  }
}

module.exports = { onMessage, onReactionAdd, checkExpired };
