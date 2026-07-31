/**
 * PIXIV/src/database.js
 * ─────────────────────────────────────────────────────────────────────────────
 * All DB helpers for the Pixiv plugin.
 * Called with db.get() (better-sqlite3 instance) — synchronous.
 */

"use strict";

/** @type {import('../../core/PluginDatabase').PluginDatabase} */
let _db;

function init(pluginDatabase) {
  _db = pluginDatabase;
}

function raw() {
  return _db.get();
}

// ── Subscriptions ─────────────────────────────────────────────────────────────

/**
 * Add a new subscription (artist → channel) for a guild.
 */
function addSubscription({ guildId, channelId, pixivUserId, pixivUserName, filterNsfw = 0 }) {
  return raw()
    .prepare(
      `INSERT OR REPLACE INTO subscriptions
         (guild_id, channel_id, pixiv_user_id, pixiv_user_name, filter_nsfw, last_post_id)
       VALUES (@guildId, @channelId, @pixivUserId, @pixivUserName, @filterNsfw,
               COALESCE((SELECT last_post_id FROM subscriptions
                         WHERE guild_id = @guildId AND pixiv_user_id = @pixivUserId), NULL))`
    )
    .run({ guildId, channelId, pixivUserId, pixivUserName, filterNsfw });
}

/**
 * Remove a subscription for a guild+artist.
 * @returns {import('better-sqlite3').RunResult}
 */
function removeSubscription({ guildId, pixivUserId }) {
  return raw()
    .prepare(
      "DELETE FROM subscriptions WHERE guild_id = @guildId AND pixiv_user_id = @pixivUserId"
    )
    .run({ guildId, pixivUserId });
}

/**
 * List all subscriptions for a guild.
 */
function listSubscriptions(guildId) {
  return raw()
    .prepare("SELECT * FROM subscriptions WHERE guild_id = @guildId ORDER BY created_at ASC")
    .all({ guildId });
}

/**
 * Count active subscriptions for a guild.
 */
function countSubscriptions(guildId) {
  return raw()
    .prepare("SELECT COUNT(*) AS cnt FROM subscriptions WHERE guild_id = @guildId")
    .get({ guildId }).cnt;
}

/**
 * Get all subscriptions across all guilds (used by the poller).
 */
function getAllSubscriptions() {
  return raw()
    .prepare("SELECT * FROM subscriptions")
    .all();
}

/**
 * Update the last seen post ID for a subscription.
 */
function updateLastPostId({ guildId, pixivUserId, lastPostId }) {
  return raw()
    .prepare(
      `UPDATE subscriptions SET last_post_id = @lastPostId
       WHERE guild_id = @guildId AND pixiv_user_id = @pixivUserId`
    )
    .run({ guildId, pixivUserId, lastPostId });
}

/**
 * Check if a subscription already exists for guild+artist.
 */
function getSubscription({ guildId, pixivUserId }) {
  return raw()
    .prepare(
      "SELECT * FROM subscriptions WHERE guild_id = @guildId AND pixiv_user_id = @pixivUserId"
    )
    .get({ guildId, pixivUserId });
}

module.exports = {
  init,
  addSubscription,
  removeSubscription,
  listSubscriptions,
  countSubscriptions,
  getAllSubscriptions,
  updateLastPostId,
  getSubscription,
};
