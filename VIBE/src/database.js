"use strict";

/** @type {import("../../core/PluginDatabase").PluginDatabase|null} */
let db = null;

function init(pluginDb) {
  db = pluginDb;
}

const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Track a new music message.
 */
function trackPost(guildId, channelId, messageId) {
  const now = Date.now();
  db.get()
    .prepare(
      `INSERT OR IGNORE INTO vibe_posts
         (guild_id, channel_id, message_id, posted_at, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(guildId, channelId, messageId, now, now + TTL_MS);
}

/**
 * Returns all posts whose expiry window has passed.
 */
function getExpiredPosts() {
  return db.get()
    .prepare(`SELECT * FROM vibe_posts WHERE expires_at <= ?`)
    .all(Date.now());
}

/**
 * Delete a tracked post record.
 */
function deletePost(messageId) {
  db.get()
    .prepare(`DELETE FROM vibe_posts WHERE message_id = ?`)
    .run(messageId);
}

/**
 * Check if a message is being tracked.
 */
function isTracked(messageId) {
  const row = db.get()
    .prepare(`SELECT 1 FROM vibe_posts WHERE message_id = ?`)
    .get(messageId);
  return Boolean(row);
}

/**
 * Get the reaction count for a tracked message.
 * Returns null if not tracked, otherwise returns the count from the live message.
 * Used by other plugins (e.g. ERASER) to check if a music post should be preserved.
 */
async function getReactionCount(client, messageId) {
  const post = db.get()
    .prepare(`SELECT * FROM vibe_posts WHERE message_id = ?`)
    .get(messageId);
  
  if (!post) return null;

  try {
    const channel = await client.channels.fetch(post.channel_id).catch(() => null);
    if (!channel) return null;

    const message = await channel.messages.fetch(messageId).catch(() => null);
    if (!message) return null;

    const { LOVEIT_EMOJI_NAME, LOVEIT_EMOJI_ID } = require("../constants");
    const emojiKey = `${LOVEIT_EMOJI_NAME}:${LOVEIT_EMOJI_ID}`;
    const reaction = message.reactions.cache.get(emojiKey)
      ?? message.reactions.cache.find(
        (r) => r.emoji.id === LOVEIT_EMOJI_ID || r.emoji.name === LOVEIT_EMOJI_NAME
      );

    return reaction ? reaction.count : 0;
  } catch {
    return null;
  }
}

module.exports = { init, trackPost, getExpiredPosts, deletePost, isTracked, getReactionCount };
