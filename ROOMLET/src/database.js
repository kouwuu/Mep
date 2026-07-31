/**
 * ROOMLET/src/database.js
 * ─────────────────────────────────────────────────────────────────────────────
 * All DB helpers for the Roomlet plugin (better-sqlite3, synchronous).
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
 * Add/update a subscription (category/creator → channel) for a guild.
 * Primary key is (guild_id, sub_type, identifier) so re-subscribing the same
 * item just updates the channel.
 */
function addSubscription({ guildId, channelId, subType, identifier, displayName }) {
  return raw()
    .prepare(
      `INSERT INTO subscriptions (guild_id, channel_id, sub_type, identifier, display_name)
       VALUES (@guildId, @channelId, @subType, @identifier, @displayName)
       ON CONFLICT(guild_id, sub_type, identifier) DO UPDATE SET
         channel_id   = excluded.channel_id,
         display_name = excluded.display_name`
    )
    .run({ guildId, channelId, subType, identifier, displayName });
}

/**
 * Remove a subscription by guild + type + identifier.
 */
function removeSubscription({ guildId, subType, identifier }) {
  return raw()
    .prepare(
      "DELETE FROM subscriptions WHERE guild_id = @guildId AND sub_type = @subType AND identifier = @identifier"
    )
    .run({ guildId, subType, identifier });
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
 * Update the last seen item ID for a subscription.
 */
function updateLastItemId({ guildId, subType, identifier, lastItemId }) {
  return raw()
    .prepare(
      `UPDATE subscriptions SET last_item_id = @lastItemId
       WHERE guild_id = @guildId AND sub_type = @subType AND identifier = @identifier`
    )
    .run({ guildId, subType, identifier, lastItemId });
}

/**
 * Check if a subscription already exists for guild + type + identifier.
 */
function getSubscription({ guildId, subType, identifier }) {
  return raw()
    .prepare(
      "SELECT * FROM subscriptions WHERE guild_id = @guildId AND sub_type = @subType AND identifier = @identifier"
    )
    .get({ guildId, subType, identifier });
}

module.exports = {
  init,
  addSubscription,
  removeSubscription,
  listSubscriptions,
  countSubscriptions,
  getAllSubscriptions,
  updateLastItemId,
  getSubscription,
};
