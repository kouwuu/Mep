/**
 * YOUTUBE/src/database.js
 * ─────────────────────────────────────────────────────────────────────────────
 * All DB helpers for the YouTube plugin (better-sqlite3, synchronous).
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
 * Add/update a subscription (YouTube channel → Discord channel) for a guild.
 * Primary key is (guild_id, yt_channel_id) so re-subscribing the same channel
 * just updates the Discord channel.
 */
function addSubscription({ guildId, channelId, ytChannelId, ytChannelName }) {
  return raw()
    .prepare(
      `INSERT INTO subscriptions (guild_id, channel_id, yt_channel_id, yt_channel_name)
       VALUES (@guildId, @channelId, @ytChannelId, @ytChannelName)
       ON CONFLICT(guild_id, yt_channel_id) DO UPDATE SET
         channel_id      = excluded.channel_id,
         yt_channel_name = excluded.yt_channel_name`
    )
    .run({ guildId, channelId, ytChannelId, ytChannelName });
}

/**
 * Remove a subscription by guild + YouTube channel ID.
 */
function removeSubscription({ guildId, ytChannelId }) {
  return raw()
    .prepare("DELETE FROM subscriptions WHERE guild_id = @guildId AND yt_channel_id = @ytChannelId")
    .run({ guildId, ytChannelId });
}

/**
 * List all subscriptions for a guild, oldest first.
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
  return raw().prepare("SELECT * FROM subscriptions").all();
}

/**
 * Update the last seen video ID for a subscription.
 */
function updateLastVideoId({ guildId, ytChannelId, lastVideoId }) {
  return raw()
    .prepare(
      `UPDATE subscriptions SET last_video_id = @lastVideoId
       WHERE guild_id = @guildId AND yt_channel_id = @ytChannelId`
    )
    .run({ guildId, ytChannelId, lastVideoId });
}

/**
 * Check if a subscription already exists for guild + YouTube channel.
 */
function getSubscription({ guildId, ytChannelId }) {
  return raw()
    .prepare("SELECT * FROM subscriptions WHERE guild_id = @guildId AND yt_channel_id = @ytChannelId")
    .get({ guildId, ytChannelId });
}

module.exports = {
  init,
  addSubscription,
  removeSubscription,
  listSubscriptions,
  countSubscriptions,
  getAllSubscriptions,
  updateLastVideoId,
  getSubscription,
};
