/**
 * DELVIANT/src/database.js
 * ─────────────────────────────────────────────────────────────────────────────
 * All DB helpers for the Delviant plugin (better-sqlite3, synchronous).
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
 * Returns { ok: boolean, error?: string } for better error handling.
 */
function addTrack({ url, title, artist, platform }) {
  try {
    const result = raw()
      .prepare(
        `INSERT INTO tracks (url, title, artist, platform)
         VALUES (@url, @title, @artist, @platform)`
      )
      .run({ url, title, artist, platform });
    return { ok: true, result };
  } catch (err) {
    // UNIQUE constraint failed on URL
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE' || err.message.includes('UNIQUE constraint failed')) {
      return { ok: false, error: 'duplicate_url' };
    }
    throw err;
  }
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

/**
 * Check if a track with this URL already exists.
 */
function trackExistsByUrl(url) {
  const row = raw()
    .prepare("SELECT 1 FROM tracks WHERE url = @url")
    .get({ url });
  return !!row;
}

// ── Usage Logging ─────────────────────────────────────────────────────────────

/**
 * Log a track play for analytics and bandwidth estimation.
 * @param {number} trackId - Track ID
 * @param {string} [guildId] - Guild ID (null for DMs)
 * @param {string} [channelId] - Channel ID
 * @param {string} [userId] - User ID who triggered the play
 */
function logTrackPlay(trackId, guildId = null, channelId = null, userId = null) {
  return raw()
    .prepare(`
      INSERT INTO track_plays (track_id, guild_id, channel_id, user_id, played_at)
      VALUES (@trackId, @guildId, @channelId, @userId, @playedAt)
    `)
    .run({ 
      trackId, 
      guildId, 
      channelId, 
      userId, 
      playedAt: Math.floor(Date.now() / 1000) 
    });
}

/**
 * Get play count for a track.
 * @param {number} trackId - Track ID
 * @param {number} [daysAgo] - Only count plays within last N days (optional)
 */
function getPlayCount(trackId, daysAgo = null) {
  let query = "SELECT COUNT(*) AS cnt FROM track_plays WHERE track_id = @trackId";
  const params = { trackId };

  if (daysAgo !== null) {
    const cutoff = Math.floor(Date.now() / 1000) - (daysAgo * 24 * 60 * 60);
    query += " AND played_at > @cutoff";
    params.cutoff = cutoff;
  }

  return raw().prepare(query).get(params).cnt;
}

/**
 * Get most popular tracks by play count.
 * @param {number} [limit=10] - Number of tracks to return
 * @param {number} [daysAgo] - Only count plays within last N days (optional)
 */
function getPopularTracks(limit = 10, daysAgo = null) {
  // Check if track_plays table exists
  try {
    const tableExists = raw()
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='track_plays'")
      .get();
    
    if (!tableExists) {
      return []; // Return empty array if table doesn't exist yet
    }
  } catch (err) {
    console.error("[Delviant] Error checking for track_plays table:", err.message);
    return [];
  }

  let query = `
    SELECT t.*, COUNT(p.id) as play_count
    FROM tracks t
    LEFT JOIN track_plays p ON t.id = p.track_id
  `;

  const params = { limit };

  if (daysAgo !== null) {
    const cutoff = Math.floor(Date.now() / 1000) - (daysAgo * 24 * 60 * 60);
    query += " WHERE p.played_at > @cutoff OR p.played_at IS NULL";
    params.cutoff = cutoff;
  }

  query += `
    GROUP BY t.id
    ORDER BY play_count DESC, t.date_added DESC
    LIMIT @limit
  `;

  return raw().prepare(query).all(params);
}

/**
 * Get total play count across all tracks.
 * @param {number} [daysAgo] - Only count plays within last N days (optional)
 */
function getTotalPlayCount(daysAgo = null) {
  // Check if track_plays table exists
  try {
    const tableExists = raw()
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='track_plays'")
      .get();
    
    if (!tableExists) {
      return 0; // Return 0 if table doesn't exist yet
    }
  } catch (err) {
    console.error("[Delviant] Error checking for track_plays table:", err.message);
    return 0;
  }

  let query = "SELECT COUNT(*) AS cnt FROM track_plays";
  const params = {};

  if (daysAgo !== null) {
    const cutoff = Math.floor(Date.now() / 1000) - (daysAgo * 24 * 60 * 60);
    query += " WHERE played_at > @cutoff";
    params.cutoff = cutoff;
  }

  return raw().prepare(query).get(params).cnt;
}

// ── Per-Server Dedup ──────────────────────────────────────────────────────────

/**
 * Check if a track should be posted to a server or user (DM cooldown check).
 * For DMs (null guildId), uses userId prefixed with 'user:' as the cooldown key.
 * @param {number} trackId - Track ID
 * @param {string} guildId - Guild ID (null for DMs)
 * @param {string} [userId] - User ID (used when guildId is null for per-user DM cooldown)
 * @param {number} [cooldownHours=24] - Cooldown period in hours
 * @returns {boolean} - True if track can be posted
 */
function canPostToServer(trackId, guildId, userId = null, cooldownHours = 24) {
  // Use userId as key for DMs (prefixed to avoid collision), guildId for servers
  const cooldownKey = guildId || `user:${userId}`;
  
  const row = raw()
    .prepare("SELECT last_posted FROM track_posts WHERE track_id = @trackId AND guild_id = @cooldownKey")
    .get({ trackId, cooldownKey });

  if (!row) return true; // Never posted to this server/user

  const now = Math.floor(Date.now() / 1000);
  const cooldownSeconds = cooldownHours * 60 * 60;
  const secondsSincePost = now - row.last_posted;

  return secondsSincePost >= cooldownSeconds;
}

/**
 * Record that a track was posted to a server or user (DM).
 * For DMs, stores userId prefixed with 'user:' as the guild_id value.
 * @param {number} trackId - Track ID
 * @param {string} guildId - Guild ID (null for DMs)
 * @param {string} [userId] - User ID (used when guildId is null for per-user DM cooldown)
 */
function recordTrackPost(trackId, guildId, userId = null) {
  const now = Math.floor(Date.now() / 1000);
  // Use userId as key for DMs (prefixed to avoid collision), guildId for servers
  const cooldownKey = guildId || `user:${userId}`;
  
  return raw()
    .prepare(`
      INSERT INTO track_posts (track_id, guild_id, last_posted, post_count)
      VALUES (@trackId, @cooldownKey, @now, 1)
      ON CONFLICT(track_id, guild_id) 
      DO UPDATE SET 
        last_posted = @now,
        post_count = post_count + 1
    `)
    .run({ trackId, cooldownKey, now });
}

/**
 * Get tracks that haven't been posted to a server/user within the cooldown period.
 * @param {string} guildId - Guild ID (null for DMs)
 * @param {string} [userId] - User ID (used when guildId is null for per-user DM cooldown)
 * @param {number} [cooldownHours=24] - Cooldown period in hours
 * @returns {Array} - Array of available track IDs
 */
function getAvailableTracksForServer(guildId, userId = null, cooldownHours = 24) {
  const now = Math.floor(Date.now() / 1000);
  const cooldownSeconds = cooldownHours * 60 * 60;
  const cutoff = now - cooldownSeconds;
  const cooldownKey = guildId || `user:${userId}`;

  return raw()
    .prepare(`
      SELECT t.id
      FROM tracks t
      LEFT JOIN track_posts tp ON t.id = tp.track_id AND tp.guild_id = @cooldownKey
      WHERE tp.last_posted IS NULL OR tp.last_posted < @cutoff
    `)
    .all({ cooldownKey, cutoff })
    .map(row => row.id);
}

/**
 * Get a random track that hasn't been posted to this server/user recently.
 * @param {string} [guildId] - Guild ID (null for DMs)
 * @param {string} [userId] - User ID (used when guildId is null for per-user DM cooldown)
 * @param {number} [cooldownHours=24] - Cooldown period in hours
 */
function getRandomTrackWithCooldown(guildId = null, userId = null, cooldownHours = 24) {
  // If neither guildId nor userId provided, just return random (shouldn't happen but safe fallback)
  if (!guildId && !userId) {
    return getRandomTrack();
  }

  // Check if track_posts table exists (migration v3 might not have run yet)
  try {
    const tableExists = raw()
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='track_posts'")
      .get();
    
    if (!tableExists) {
      console.warn("[Delviant] track_posts table not found - cooldown feature unavailable. Restart bot to run migrations.");
      return getRandomTrack();
    }
  } catch (err) {
    console.error("[Delviant] Error checking for track_posts table:", err.message);
    return getRandomTrack();
  }

  const availableIds = getAvailableTracksForServer(guildId, userId, cooldownHours);
  
  if (availableIds.length === 0) {
    // No tracks available - all on cooldown
    return null;
  }

  // Pick random from available tracks
  const randomId = availableIds[Math.floor(Math.random() * availableIds.length)];
  return raw()
    .prepare("SELECT * FROM tracks WHERE id = @id")
    .get({ id: randomId });
}

// ── Daily Shuffle Limits (Premium Feature) ───────────────────────────────────

/**
 * Get shuffle count for a user/server in the last 24 hours.
 * @param {string} guildId - Guild ID (null for DMs)
 * @param {string} userId - User ID
 * @returns {number} - Number of shuffles in last 24h
 */
function getShuffleCount(guildId, userId) {
  const now = Math.floor(Date.now() / 1000);
  const cutoff = now - (24 * 60 * 60); // 24 hours ago
  
  // Use same key format as cooldown system
  const shuffleKey = guildId || `user:${userId}`;
  
  const row = raw()
    .prepare(`
      SELECT COUNT(*) AS cnt 
      FROM shuffle_uses 
      WHERE shuffle_key = @shuffleKey AND shuffled_at > @cutoff
    `)
    .get({ shuffleKey, cutoff });
  
  return row.cnt;
}

/**
 * Record a shuffle use for daily limit tracking.
 * @param {string} guildId - Guild ID (null for DMs)
 * @param {string} userId - User ID
 */
function recordShuffleUse(guildId, userId) {
  const now = Math.floor(Date.now() / 1000);
  const shuffleKey = guildId || `user:${userId}`;
  
  return raw()
    .prepare(`
      INSERT INTO shuffle_uses (shuffle_key, shuffled_at)
      VALUES (@shuffleKey, @now)
    `)
    .run({ shuffleKey, now });
}

/**
 * Check if a user has reached their daily shuffle limit.
 * @param {string} guildId - Guild ID (null for DMs)
 * @param {string} userId - User ID
 * @param {number} limit - Shuffle limit to check against
 * @returns {boolean} - True if limit reached
 */
function hasReachedShuffleLimit(guildId, userId, limit) {
  // Check if shuffle_uses table exists (migration v4 might not have run yet)
  try {
    const tableExists = raw()
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='shuffle_uses'")
      .get();
    
    if (!tableExists) {
      console.warn("[Delviant] shuffle_uses table not found - shuffle limits unavailable. Restart bot to run migrations.");
      return false; // Don't block users if table doesn't exist yet
    }
  } catch (err) {
    console.error("[Delviant] Error checking for shuffle_uses table:", err.message);
    return false;
  }

  const count = getShuffleCount(guildId, userId);
  return count >= limit;
}

/**
 * Clean up old shuffle records (older than 7 days) to prevent database bloat.
 * Should be run periodically via cron/scheduler.
 */
function cleanupOldShuffleRecords() {
  const now = Math.floor(Date.now() / 1000);
  const cutoff = now - (7 * 24 * 60 * 60); // 7 days ago
  
  const result = raw()
    .prepare("DELETE FROM shuffle_uses WHERE shuffled_at < @cutoff")
    .run({ cutoff });
  
  return result.changes;
}

module.exports = {
  init,
  // tracks
  addTrack,
  removeTrack,
  getTrack,
  getRandomTrack,
  getRandomTrackWithCooldown,
  getLatestTrack,
  listTracks,
  countTracks,
  trackExists,
  trackExistsByUrl,
  // subscriptions
  addSubscription,
  removeSubscription,
  isSubscribed,
  listSubscriptions,
  getAllSubscriptions,
  countSubscriptions,
  // usage logging
  logTrackPlay,
  getPlayCount,
  getPopularTracks,
  getTotalPlayCount,
  // per-server dedup
  canPostToServer,
  recordTrackPost,
  getAvailableTracksForServer,
  // daily shuffle limits
  getShuffleCount,
  recordShuffleUse,
  hasReachedShuffleLimit,
  cleanupOldShuffleRecords,
};
