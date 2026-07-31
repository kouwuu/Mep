/**
 * MEOWSIC/src/database.js
 * ─────────────────────────────────────────────────────────────────────────────
 * All DB helpers for the Meowsic plugin (better-sqlite3, synchronous).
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

// ── Tracks ────────────────────────────────────────────────────────────────────

/**
 * Add a new track to the library.
 */
function addTrack({ url, title, artist, platform }) {
  return raw()
    .prepare(
      `INSERT INTO tracks (url, title, artist, platform)
       VALUES (@url, @title, @artist, @platform)`
    )
    .run({ url, title, artist, platform });
}

/**
 * Remove a track by title (case-insensitive).
 */
function removeTrack(title) {
  return raw()
    .prepare("DELETE FROM tracks WHERE LOWER(title) = LOWER(@title)")
    .run({ title });
}

/**
 * Get a specific track by title (case-insensitive).
 */
function getTrack(title) {
  return raw()
    .prepare("SELECT * FROM tracks WHERE LOWER(title) = LOWER(@title)")
    .get({ title });
}

/**
 * Get a random track from the library.
 */
function getRandomTrack() {
  return raw()
    .prepare("SELECT * FROM tracks ORDER BY RANDOM() LIMIT 1")
    .get();
}

/**
 * Get the most recent track added.
 */
function getLatestTrack() {
  return raw()
    .prepare("SELECT * FROM tracks ORDER BY date_added DESC LIMIT 1")
    .get();
}

/**
 * List all tracks, newest first.
 */
function listTracks() {
  return raw()
    .prepare("SELECT * FROM tracks ORDER BY date_added DESC")
    .all();
}

/**
 * Count total tracks in library.
 */
function countTracks() {
  return raw()
    .prepare("SELECT COUNT(*) AS cnt FROM tracks")
    .get().cnt;
}

/**
 * Check if a track with this title already exists (case-insensitive).
 */
function trackExists(title) {
  const row = raw()
    .prepare("SELECT 1 FROM tracks WHERE LOWER(title) = LOWER(@title)")
    .get({ title });
  return !!row;
}

// ── Subscriptions ─────────────────────────────────────────────────────────────

/**
 * Subscribe a channel to auto-posts.
 */
function addSubscription(guildId, channelId) {
  return raw()
    .prepare(
      `INSERT OR REPLACE INTO subscriptions (guild_id, channel_id)
       VALUES (@guildId, @channelId)`
    )
    .run({ guildId, channelId });
}

/**
 * Unsubscribe a channel from auto-posts.
 */
function removeSubscription(guildId, channelId) {
  return raw()
    .prepare("DELETE FROM subscriptions WHERE guild_id = @guildId AND channel_id = @channelId")
    .run({ guildId, channelId });
}

/**
 * Check if a channel is subscribed.
 */
function isSubscribed(guildId, channelId) {
  const row = raw()
    .prepare("SELECT 1 FROM subscriptions WHERE guild_id = @guildId AND channel_id = @channelId")
    .get({ guildId, channelId });
  return !!row;
}

/**
 * List all subscribed channels for a guild.
 */
function listSubscriptions(guildId) {
  return raw()
    .prepare("SELECT * FROM subscriptions WHERE guild_id = @guildId")
    .all({ guildId });
}

/**
 * Get all subscriptions across all guilds (for future auto-post features).
 */
function getAllSubscriptions() {
  return raw()
    .prepare("SELECT * FROM subscriptions")
    .all();
}

/**
 * Count subscriptions for a guild.
 */
function countSubscriptions(guildId) {
  return raw()
    .prepare("SELECT COUNT(*) AS cnt FROM subscriptions WHERE guild_id = @guildId")
    .get({ guildId }).cnt;
}

module.exports = {
  init,
  // tracks
  addTrack,
  removeTrack,
  getTrack,
  getRandomTrack,
  getLatestTrack,
  listTracks,
  countTracks,
  trackExists,
  // subscriptions
  addSubscription,
  removeSubscription,
  isSubscribed,
  listSubscriptions,
  getAllSubscriptions,
  countSubscriptions,
};
