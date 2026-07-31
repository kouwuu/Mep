// Welcomer/src/database.js

let db = null;

function init(pluginDb) {
  db = pluginDb;
}

/**
 * Get the welcomer config for a guild.
 * Returns null if the guild has never configured welcomer.
 */
function getConfig(guildId) {
  const row = db
    .get()
    .prepare(
      "SELECT guild_id, channel_id, side_content FROM welcomer_config WHERE guild_id = ?"
    )
    .get(guildId);
  return row || null;
}

/**
 * Set (or update) the welcomer config for a guild.
 * Passing channelId = null disables welcomer for that guild.
 */
function setConfig(guildId, channelId, sideContent) {
  db.get()
    .prepare(
      `
      INSERT INTO welcomer_config (guild_id, channel_id, side_content)
      VALUES (?, ?, ?)
      ON CONFLICT(guild_id) DO UPDATE SET
        channel_id = excluded.channel_id,
        side_content = excluded.side_content
      `
    )
    .run(guildId, channelId, sideContent ?? null);
}

/**
 * Disable welcomer for a guild (channel_id -> NULL) without wiping side_content,
 * in case they want to re-enable later with the same wording.
 */
function disable(guildId) {
  const existing = getConfig(guildId);
  if (!existing) return;
  db.get()
    .prepare("UPDATE welcomer_config SET channel_id = NULL WHERE guild_id = ?")
    .run(guildId);
}

/**
 * Get all custom welcome messages for a guild.
 * Returns array of { id, guild_id, message }
 */
function getMessages(guildId) {
  return db
    .get()
    .prepare("SELECT id, guild_id, message FROM welcomer_messages WHERE guild_id = ? ORDER BY id ASC")
    .all(guildId);
}

/**
 * Add a custom welcome message for a guild.
 * Returns the new message ID.
 */
function addMessage(guildId, message) {
  const result = db
    .get()
    .prepare("INSERT INTO welcomer_messages (guild_id, message) VALUES (?, ?)")
    .run(guildId, message);
  return result.lastInsertRowid;
}

/**
 * Remove a custom welcome message by ID.
 * Returns true if deleted, false if not found.
 */
function removeMessage(messageId, guildId) {
  const result = db
    .get()
    .prepare("DELETE FROM welcomer_messages WHERE id = ? AND guild_id = ?")
    .run(messageId, guildId);
  return result.changes > 0;
}

/**
 * Count how many custom messages a guild has.
 */
function countMessages(guildId) {
  const row = db
    .get()
    .prepare("SELECT COUNT(*) as count FROM welcomer_messages WHERE guild_id = ?")
    .get(guildId);
  return row.count;
}

module.exports = {
  init,
  getConfig,
  setConfig,
  disable,
  getMessages,
  addMessage,
  removeMessage,
  countMessages,
};
