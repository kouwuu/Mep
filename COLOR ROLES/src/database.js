// ColorRoles/src/database.js
let db = null;

function init(pluginDb) {
  db = pluginDb;
}

/** Save/update the channel + message IDs for a guild's two color-role embeds. */
function saveSetup(guildId, channelId, message1Id, message2Id) {
  db.get()
    .prepare(
      `INSERT INTO color_roles_setup (guild_id, channel_id, message1_id, message2_id, updated_at)
       VALUES (?, ?, ?, ?, strftime('%s','now'))
       ON CONFLICT(guild_id) DO UPDATE SET
         channel_id = excluded.channel_id,
         message1_id = excluded.message1_id,
         message2_id = excluded.message2_id,
         updated_at = excluded.updated_at`
    )
    .run(guildId, channelId, message1Id, message2Id);
}

function getSetup(guildId) {
  return db
    .get()
    .prepare(`SELECT * FROM color_roles_setup WHERE guild_id = ?`)
    .get(guildId);
}

/** Map a color key to its created role for this guild. */
function saveRole(guildId, colorKey, roleId) {
  db.get()
    .prepare(
      `INSERT INTO color_roles_map (guild_id, color_key, role_id)
       VALUES (?, ?, ?)
       ON CONFLICT(guild_id, color_key) DO UPDATE SET role_id = excluded.role_id`
    )
    .run(guildId, colorKey, roleId);
}

function getRoleId(guildId, colorKey) {
  const row = db
    .get()
    .prepare(`SELECT role_id FROM color_roles_map WHERE guild_id = ? AND color_key = ?`)
    .get(guildId, colorKey);
  return row ? row.role_id : null;
}

/** All color_key -> role_id pairs for a guild (used to detect "is this a color role"). */
function getAllRoleMappings(guildId) {
  return db
    .get()
    .prepare(`SELECT color_key, role_id FROM color_roles_map WHERE guild_id = ?`)
    .all(guildId);
}

/** Track which color a user currently holds + which message/emoji they reacted with. */
function setUserColor(guildId, userId, colorKey, messageId, emoji) {
  db.get()
    .prepare(
      `INSERT INTO color_roles_user (guild_id, user_id, color_key, message_id, emoji)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(guild_id, user_id) DO UPDATE SET
         color_key = excluded.color_key,
         message_id = excluded.message_id,
         emoji = excluded.emoji`
    )
    .run(guildId, userId, colorKey, messageId, emoji);
}

function getUserColor(guildId, userId) {
  return db
    .get()
    .prepare(`SELECT * FROM color_roles_user WHERE guild_id = ? AND user_id = ?`)
    .get(guildId, userId);
}

function clearUserColor(guildId, userId) {
  db.get()
    .prepare(`DELETE FROM color_roles_user WHERE guild_id = ? AND user_id = ?`)
    .run(guildId, userId);
}

module.exports = {
  init,
  saveSetup,
  getSetup,
  saveRole,
  getRoleId,
  getAllRoleMappings,
  setUserColor,
  getUserColor,
  clearUserColor,
};
