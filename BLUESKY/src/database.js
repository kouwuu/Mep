/**
 * BLUESKY/src/database.js
 * ─────────────────────────────────────────────────────────────────────────────
 * All DB helpers for the Bluesky plugin (better-sqlite3, synchronous).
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
 * Add/update a subscription (actor → channel) for a guild.
 * Primary key is (guild_id, did) so re-subscribing the same actor
 * just updates the channel.
 */
function addSubscription({ guildId, channelId, did, handle, displayName }) {
  return raw()
    .prepare(
      `INSERT INTO subscriptions (guild_id, channel_id, did, handle, display_name)
       VALUES (@guildId, @channelId, @did, @handle, @displayName)
       ON CONFLICT(guild_id, did) DO UPDATE SET
         channel_id   = excluded.channel_id,
         handle       = excluded.handle,
         display_name = excluded.display_name`
    )
    .run({ guildId, channelId, did, handle, displayName });
}

/**
 * Remove a subscription by guild + DID.
 */
function removeSubscription({ guildId, did }) {
  return raw()
    .prepare("DELETE FROM subscriptions WHERE guild_id = @guildId AND did = @did")
    .run({ guildId, did });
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
 * Update the last seen post URI (AT-URI) for a subscription.
 */
function updateLastPostUri({ guildId, did, lastPostUri }) {
  return raw()
    .prepare(
      `UPDATE subscriptions SET last_post_uri = @lastPostUri
       WHERE guild_id = @guildId AND did = @did`
    )
    .run({ guildId, did, lastPostUri });
}

/**
 * Check if a subscription already exists for guild + DID.
 */
function getSubscription({ guildId, did }) {
  return raw()
    .prepare("SELECT * FROM subscriptions WHERE guild_id = @guildId AND did = @did")
    .get({ guildId, did });
}

module.exports = {
  init,
  addSubscription,
  removeSubscription,
  listSubscriptions,
  countSubscriptions,
  getAllSubscriptions,
  updateLastPostUri,
  getSubscription,
};
