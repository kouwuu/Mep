/**
 * Locket Database Operations
 * Self-contained module — manages its own PluginDatabase reference.
 * index.js calls setLocketDbApi(db) once at startup; all functions
 * below then call getLocketDbApi() to get the live instance.
 */

let db = null;

function init(pluginDb) {
  db = pluginDb;
}

function getLocketDbApi() {
  if (!db) throw new Error("[Locket] DB not initialized — call init() first");
  return db;
}

// Convenience: returns the raw better-sqlite3 instance
function raw() {
  return db.get();
}

// ─── User operations ──────────────────────────────────────────────────────────

function upsertUser(guildId, userId, locketUid, email, idToken, refreshToken, locketUsername) {
  raw().prepare(`
    INSERT INTO users (guild_id, user_id, locket_uid, email, id_token, refresh_token, locket_username, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, strftime('%s','now'))
    ON CONFLICT(guild_id, user_id) DO UPDATE SET
      locket_uid       = excluded.locket_uid,
      email            = excluded.email,
      id_token         = excluded.id_token,
      refresh_token    = excluded.refresh_token,
      locket_username  = excluded.locket_username,
      updated_at       = strftime('%s','now')
  `).run(guildId, userId, locketUid, email, idToken, refreshToken, locketUsername);
}

function getUser(guildId, userId) {
  return raw().prepare(`SELECT * FROM users WHERE guild_id = ? AND user_id = ?`).get(guildId, userId);
}

function removeUser(guildId, userId) {
  raw().prepare(`DELETE FROM users WHERE guild_id = ? AND user_id = ?`).run(guildId, userId);
}

function setShowUsername(guildId, userId, show) {
  raw().prepare(`UPDATE users SET show_username = ?, updated_at = strftime('%s','now') WHERE guild_id = ? AND user_id = ?`)
       .run(show ? 1 : 0, guildId, userId);
}

function setShowAvatar(guildId, userId, show) {
  raw().prepare(`UPDATE users SET show_avatar = ?, updated_at = strftime('%s','now') WHERE guild_id = ? AND user_id = ?`)
       .run(show ? 1 : 0, guildId, userId);
}

function setCustomNickname(guildId, userId, nickname) {
  raw().prepare(`UPDATE users SET custom_nickname = ?, updated_at = strftime('%s','now') WHERE guild_id = ? AND user_id = ?`)
       .run(nickname, guildId, userId);
}

// Alias used by the /locket nickname handler
const setDisplayName = setCustomNickname;

function setCustomIconUrl(guildId, userId, url) {
  raw().prepare(`UPDATE users SET custom_icon_url = ?, updated_at = strftime('%s','now') WHERE guild_id = ? AND user_id = ?`)
       .run(url, guildId, userId);
}

function getAllRegisteredUsers() {
  return raw().prepare(`SELECT * FROM users`).all();
}

function updateLastMoment(guildId, userId, momentId) {
  // Safely add the column if an older schema doesn't have it yet
  try {
    raw().prepare(`ALTER TABLE users ADD COLUMN last_moment_id TEXT`).run();
  } catch { /* already exists */ }

  raw().prepare(`
    UPDATE users SET last_moment_id = ?, updated_at = strftime('%s','now')
    WHERE guild_id = ? AND user_id = ?
  `).run(momentId, guildId, userId);
}

// ─── Server config ────────────────────────────────────────────────────────────

function setServerChannel(guildId, channelId) {
  raw().prepare(`INSERT OR REPLACE INTO server_config (guild_id, channel_id) VALUES (?, ?)`)
       .run(guildId, channelId);
}

function getServerConfig(guildId) {
  return raw().prepare(`SELECT * FROM server_config WHERE guild_id = ?`).get(guildId);
}

// ─── Photos ───────────────────────────────────────────────────────────────────

function savePhoto(photo) {
  raw().prepare(`INSERT OR REPLACE INTO photos (id, guild_id, url, caption, author, timestamp) VALUES (?, ?, ?, ?, ?, ?)`)
       .run(photo.id, photo.guildId, photo.url, photo.caption, photo.author, photo.timestamp);
}

function getPhotos(guildId, limit = 10) {
  return raw().prepare(`SELECT * FROM photos WHERE guild_id = ? ORDER BY timestamp DESC LIMIT ?`).all(guildId, limit);
}

function deletePhoto(photoId) {
  raw().prepare(`DELETE FROM photos WHERE id = ?`).run(photoId);
}

// ─── Migration helper ─────────────────────────────────────────────────────────

function ensureUsersTable() {
  const database = raw();

  const tableExists = database.prepare(`
    SELECT name FROM sqlite_master WHERE type='table' AND name='users'
  `).get();

  if (!tableExists) {
    console.log("[Locket] Creating users table...");
    database.exec(`
      CREATE TABLE IF NOT EXISTS users (
        guild_id       TEXT NOT NULL,
        user_id        TEXT NOT NULL,
        locket_uid     TEXT NOT NULL,
        email          TEXT,
        password       TEXT,
        id_token       TEXT,
        refresh_token  TEXT,
        locket_username TEXT,
        show_username  INTEGER DEFAULT 1,
        show_avatar    INTEGER DEFAULT 1,
        custom_nickname TEXT,
        custom_icon_url TEXT,
        last_moment_id TEXT,
        created_at     INTEGER DEFAULT (strftime('%s','now')),
        updated_at     INTEGER DEFAULT (strftime('%s','now')),
        PRIMARY KEY (guild_id, user_id)
      );
    `);
    console.log("[Locket] Users table created");
    return;
  }

  // Table exists — check for and add any missing columns
  const columns = database.prepare(`PRAGMA table_info(users)`).all().map(c => c.name);

  if (!columns.includes('user_id')) {
    // Schema is too old — drop and recreate
    console.log("[Locket] Recreating users table (missing user_id column)...");
    database.exec(`DROP TABLE users`);
    database.exec(`
      CREATE TABLE users (
        guild_id       TEXT NOT NULL,
        user_id        TEXT NOT NULL,
        locket_uid     TEXT NOT NULL,
        email          TEXT,
        password       TEXT,
        id_token       TEXT,
        refresh_token  TEXT,
        locket_username TEXT,
        show_username  INTEGER DEFAULT 1,
        show_avatar    INTEGER DEFAULT 1,
        custom_nickname TEXT,
        custom_icon_url TEXT,
        last_moment_id TEXT,
        created_at     INTEGER DEFAULT (strftime('%s','now')),
        updated_at     INTEGER DEFAULT (strftime('%s','now')),
        PRIMARY KEY (guild_id, user_id)
      );
    `);
    console.log("[Locket] Users table recreated");
    return;
  }

  // Add any columns that didn't exist in earlier versions
  const addIfMissing = (col, definition) => {
    if (!columns.includes(col)) {
      database.prepare(`ALTER TABLE users ADD COLUMN ${col} ${definition}`).run();
      console.log(`[Locket] Added missing column: ${col}`);
    }
  };

  addIfMissing('custom_nickname',  'TEXT');
  addIfMissing('custom_icon_url',  'TEXT');
  addIfMissing('last_moment_id',   'TEXT');
  addIfMissing('show_username',    'INTEGER DEFAULT 1');
  addIfMissing('show_avatar',      'INTEGER DEFAULT 1');
  addIfMissing('locket_username',  'TEXT');

  // Security cleanup: stop retaining raw Locket passwords. Wipe any
  // previously-stored values, then drop the column outright if the
  // SQLite build supports it (falls back to leaving it NULL-only otherwise).
  if (columns.includes('password')) {
    database.prepare(`UPDATE users SET password = NULL WHERE password IS NOT NULL`).run();
    try {
      database.prepare(`ALTER TABLE users DROP COLUMN password`).run();
      console.log("[Locket] Dropped legacy password column");
    } catch (err) {
      console.warn("[Locket] Could not drop password column (old SQLite?) — left NULLed:", err.message);
    }
  }
}

// ─── Exports ──────────────────────────────────────────────────────────────────

module.exports = {
  // DB wiring — called once by index.js at startup
  init,
  getLocketDbApi,
  // User operations
  upsertUser,
  getUser,
  removeUser,
  setShowUsername,
  setShowAvatar,
  setCustomNickname,
  setDisplayName,
  setCustomIconUrl,
  getAllRegisteredUsers,
  updateLastMoment,
  // Server config
  setServerChannel,
  getServerConfig,
  // Photos
  savePhoto,
  getPhotos,
  deletePhoto,
  // Migration helper
  ensureUsersTable,
};