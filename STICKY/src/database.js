let db = null;

function init(pluginDb) {
  db = pluginDb;
}

/** One sticky per channel. `embeds` is stored as JSON (array of embed data objects). */
function upsertSticky(guildId, channelId, { content, embeds, authorId, triggerAfter }) {
  const now = Date.now();
  db.get()
    .prepare(
      `
      INSERT INTO sticky_messages
        (guild_id, channel_id, content, embed_json, author_id, current_message_id,
         trigger_after, message_counter, enabled, last_reposted_at, created_at, updated_at)
      VALUES (@guildId, @channelId, @content, @embedJson, @authorId, NULL,
              @triggerAfter, 0, 1, @now, @now, @now)
      ON CONFLICT(channel_id) DO UPDATE SET
        content = excluded.content,
        embed_json = excluded.embed_json,
        author_id = excluded.author_id,
        current_message_id = NULL,
        trigger_after = excluded.trigger_after,
        message_counter = 0,
        enabled = 1,
        updated_at = excluded.updated_at
      `
    )
    .run({
      guildId,
      channelId,
      content: content || null,
      embedJson: embeds && embeds.length ? JSON.stringify(embeds) : null,
      authorId,
      triggerAfter,
      now,
    });

  return getSticky(channelId);
}

function getSticky(channelId) {
  const row = db.get()
    .prepare("SELECT * FROM sticky_messages WHERE channel_id = ?")
    .get(channelId);
  return row ? deserialize(row) : null;
}

function listStickiesForGuild(guildId) {
  const rows = db.get()
    .prepare("SELECT * FROM sticky_messages WHERE guild_id = ? ORDER BY created_at ASC")
    .all(guildId);
  return rows.map(deserialize);
}

function countStickiesForGuild(guildId) {
  const row = db.get()
    .prepare("SELECT COUNT(*) AS c FROM sticky_messages WHERE guild_id = ?")
    .get(guildId);
  return row.c;
}

function removeSticky(channelId) {
  const result = db.get()
    .prepare("DELETE FROM sticky_messages WHERE channel_id = ?")
    .run(channelId);
  return result.changes > 0;
}

function setEnabled(channelId, enabled) {
  db.get()
    .prepare("UPDATE sticky_messages SET enabled = ?, updated_at = ? WHERE channel_id = ?")
    .run(enabled ? 1 : 0, Date.now(), channelId);
}

function setTriggerAfter(channelId, triggerAfter) {
  db.get()
    .prepare("UPDATE sticky_messages SET trigger_after = ?, updated_at = ? WHERE channel_id = ?")
    .run(triggerAfter, Date.now(), channelId);
}

/** Bumps the counter and returns the new value, without a second read round-trip. */
function incrementCounter(channelId) {
  db.get()
    .prepare("UPDATE sticky_messages SET message_counter = message_counter + 1 WHERE channel_id = ?")
    .run(channelId);
  const row = db.get()
    .prepare("SELECT message_counter FROM sticky_messages WHERE channel_id = ?")
    .get(channelId);
  return row ? row.message_counter : 0;
}

function markReposted(channelId, newMessageId) {
  db.get()
    .prepare(
      `UPDATE sticky_messages
       SET current_message_id = ?, message_counter = 0, last_reposted_at = ?, updated_at = ?
       WHERE channel_id = ?`
    )
    .run(newMessageId, Date.now(), Date.now(), channelId);
}

function deserialize(row) {
  return {
    ...row,
    embeds: row.embed_json ? JSON.parse(row.embed_json) : [],
    enabled: !!row.enabled,
  };
}

module.exports = {
  init,
  upsertSticky,
  getSticky,
  listStickiesForGuild,
  countStickiesForGuild,
  removeSticky,
  setEnabled,
  setTriggerAfter,
  incrementCounter,
  markReposted,
};
