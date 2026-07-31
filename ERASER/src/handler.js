let db;

function init(pluginDb) {
  db = pluginDb;
}

// ── Config operations ─────────────────────────────────────────────────────────

function saveConfig(guildId, channelId, seconds, ignorePinned) {
  const database = db.get();
  const ignoreVal = ignorePinned ? 1 : 0;
  database.prepare(
    `INSERT OR REPLACE INTO eraser_config (guild_id, channel_id, seconds, ignore_pinned)
     VALUES (?, ?, ?, ?)`
  ).run(guildId, channelId, seconds, ignoreVal);
}

function getConfig(guildId, channelId) {
  const database = db.get();
  return database.prepare(
    `SELECT * FROM eraser_config WHERE guild_id = ? AND channel_id = ?`
  ).get(guildId, channelId);
}

/** Returns every row in eraser_config — used by the startup backfill. */
function getAllConfigs() {
  const database = db.get();
  return database.prepare(`SELECT * FROM eraser_config`).all();
}

function deleteConfig(guildId, channelId) {
  const database = db.get();
  database.prepare(
    `DELETE FROM eraser_config WHERE guild_id = ? AND channel_id = ?`
  ).run(guildId, channelId);
  database.prepare(
    `DELETE FROM pending_deletions WHERE guild_id = ? AND channel_id = ?`
  ).run(guildId, channelId);
}

function clearGuildConfigs(guildId) {
  const database = db.get();
  database.prepare(`DELETE FROM eraser_config WHERE guild_id = ?`).run(guildId);
  database.prepare(`DELETE FROM pending_deletions WHERE guild_id = ?`).run(guildId);
}

function getGuildConfigs(guildId) {
  const database = db.get();
  return database.prepare(
    `SELECT * FROM eraser_config WHERE guild_id = ? ORDER BY channel_id`
  ).all(guildId);
}

function getPendingCount(guildId, channelId) {
  const database = db.get();
  const result = database.prepare(
    `SELECT COUNT(*) as count FROM pending_deletions 
     WHERE guild_id = ? AND channel_id = ?`
  ).get(guildId, channelId);
  return result?.count ?? 0;
}

function getTotalPendingCount(guildId) {
  const database = db.get();
  const result = database.prepare(
    `SELECT COUNT(*) as count FROM pending_deletions WHERE guild_id = ?`
  ).get(guildId);
  return result?.count ?? 0;
}

// ── Message tracking for persistent deletion ──────────────────────────────────

function trackMessage(guildId, channelId, messageId, deleteAt) {
  const database = db.get();
  database.prepare(
    `INSERT OR REPLACE INTO pending_deletions (message_id, channel_id, guild_id, delete_at)
     VALUES (?, ?, ?, ?)`
  ).run(messageId, channelId, guildId, deleteAt);
}

/** Returns true if a message is already in pending_deletions. */
function isTracked(messageId) {
  const database = db.get();
  const row = database.prepare(
    `SELECT 1 FROM pending_deletions WHERE message_id = ?`
  ).get(messageId);
  return !!row;
}

function getDueMessages(now) {
  const database = db.get();
  return database.prepare(
    `SELECT message_id, channel_id, guild_id FROM pending_deletions WHERE delete_at <= ?`
  ).all(now);
}

function removePendingMessage(messageId) {
  const database = db.get();
  database.prepare(`DELETE FROM pending_deletions WHERE message_id = ?`).run(messageId);
}

module.exports = {
  init,
  saveConfig,
  getConfig,
  getAllConfigs,
  deleteConfig,
  clearGuildConfigs,
  getGuildConfigs,
  getPendingCount,
  getTotalPendingCount,
  trackMessage,
  isTracked,
  getDueMessages,
  removePendingMessage,
};