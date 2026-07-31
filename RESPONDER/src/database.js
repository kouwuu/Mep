let db = null;

function init(pluginDb) {
  db = pluginDb;
}

function listResponders(guildId) {
  return db
    .get()
    .prepare(
      "SELECT id, trigger, reply, matchmode FROM responders WHERE guild_id = ? ORDER BY created_at ASC"
    )
    .all(guildId);
}

function countResponders(guildId) {
  const row = db
    .get()
    .prepare("SELECT COUNT(*) AS count FROM responders WHERE guild_id = ?")
    .get(guildId);
  return row ? row.count : 0;
}

function getResponderById(guildId, id) {
  return db
    .get()
    .prepare("SELECT id, trigger, reply, matchmode FROM responders WHERE guild_id = ? AND id = ?")
    .get(guildId, id);
}

function addResponder(guildId, trigger, reply, matchmode) {
  const result = db
    .get()
    .prepare(
      "INSERT INTO responders (guild_id, trigger, reply, matchmode) VALUES (?, ?, ?, ?)"
    )
    .run(guildId, trigger, reply, matchmode);
  return result.lastInsertRowid;
}

function removeResponder(guildId, id) {
  return db
    .get()
    .prepare("DELETE FROM responders WHERE guild_id = ? AND id = ?")
    .run(guildId, id);
}

function updateTrigger(guildId, id, trigger) {
  return db
    .get()
    .prepare("UPDATE responders SET trigger = ? WHERE guild_id = ? AND id = ?")
    .run(trigger, guildId, id);
}

function updateReply(guildId, id, reply) {
  return db
    .get()
    .prepare("UPDATE responders SET reply = ? WHERE guild_id = ? AND id = ?")
    .run(reply, guildId, id);
}

function updateMatchmode(guildId, id, matchmode) {
  return db
    .get()
    .prepare("UPDATE responders SET matchmode = ? WHERE guild_id = ? AND id = ?")
    .run(matchmode, guildId, id);
}

function resetGuild(guildId) {
  return db.get().prepare("DELETE FROM responders WHERE guild_id = ?").run(guildId);
}

// For passive message matching — loaded per guild, cheap query, called on every message.
function findMatch(guildId, content) {
  const rows = listResponders(guildId);
  const lower = content.toLowerCase();

  // exact matches take priority, then startswith, then contains
  const exact = rows.find(
    (r) => r.matchmode === "exact" && lower === r.trigger.toLowerCase()
  );
  if (exact) return exact;

  const startswith = rows.find(
    (r) => r.matchmode === "startswith" && lower.startsWith(r.trigger.toLowerCase())
  );
  if (startswith) return startswith;

  const contains = rows.find(
    (r) => r.matchmode === "contains" && lower.includes(r.trigger.toLowerCase())
  );
  if (contains) return contains;

  return null;
}

module.exports = {
  init,
  listResponders,
  countResponders,
  getResponderById,
  addResponder,
  removeResponder,
  updateTrigger,
  updateReply,
  updateMatchmode,
  resetGuild,
  findMatch,
};
