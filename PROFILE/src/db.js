/**
 * Profile Database Operations
 * 
 * NOTE: Activity tracking (messages/voice) has been REMOVED from this module.
 * Profile now reads activity data from the Activity plugin API.
 * 
 * The old message_stats and voice_sessions tables are deprecated but preserved
 * for backward compatibility. They are no longer written to.
 */

let db = null;

function init(pluginDb) {
  db = pluginDb;
}

function getDb() {
  return db.get();
}

// ── Profile-Specific Functions ───────────────────────────────────────────────
function setProfileField(userId, field, value) {
  const database = getDb();
  database.prepare(`
    INSERT INTO profiles (user_id, ${field}) VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET ${field} = excluded.${field}
  `).run(userId, value);
}

function getProfile(userId) {
  const database = getDb();
  return database.prepare(`SELECT * FROM profiles WHERE user_id = ?`).get(userId);
}

// ── Title collection ──────────────────────────────────────────────────────────

/**
 * Awards a title to a user.
 *
 * 1. Inserts into profile_titles (INSERT OR IGNORE — duplicate = no-op).
 * 2. Auto-equips if the user has no active title, OR if options.force is true.
 *
 * @param {string} userId
 * @param {string} title
 * @param {string} source  Human-readable source label, e.g. "Duel"
 * @param {{ force?: boolean }} [options]
 * @returns {{ awarded: boolean, equipped: boolean }}
 */
function awardTitle(userId, title, source, options = {}) {
  const database = getDb();

  const before = database.prepare(
    `SELECT 1 FROM profile_titles WHERE user_id = ? AND title = ?`
  ).get(userId, title);

  database.prepare(`
    INSERT OR IGNORE INTO profile_titles (user_id, title, source)
    VALUES (?, ?, ?)
  `).run(userId, title, source);

  const awarded = !before;

  // Auto-equip: if no active title, or caller forced it
  const profile = database.prepare(
    `SELECT title FROM profiles WHERE user_id = ?`
  ).get(userId);

  const shouldEquip = !profile?.title || options.force === true;

  if (shouldEquip) {
    database.prepare(`
      INSERT INTO profiles (user_id, title, title_source, title_awarded_at)
      VALUES (?, ?, ?, strftime('%s','now'))
      ON CONFLICT(user_id) DO UPDATE SET
        title           = excluded.title,
        title_source    = excluded.title_source,
        title_awarded_at = excluded.title_awarded_at
    `).run(userId, title, source);
  }

  return { awarded, equipped: shouldEquip };
}

/**
 * Returns all earned titles for a user, newest first.
 *
 * @param {string} userId
 * @returns {{ title: string, source: string, awarded_at: number }[]}
 */
function getUserTitles(userId) {
  const database = getDb();
  return database.prepare(`
    SELECT title, source, awarded_at
    FROM profile_titles
    WHERE user_id = ?
    ORDER BY awarded_at DESC
  `).all(userId);
}

/**
 * Equips an already-earned title as the user's active title.
 * Only succeeds if the title exists in profile_titles for this user.
 *
 * @param {string} userId
 * @param {string | null} title  null = unequip (set to no title)
 * @returns {{ ok: boolean, reason?: string }}
 */
function setActiveTitle(userId, title) {
  const database = getDb();

  if (title !== null) {
    const owned = database.prepare(
      `SELECT source FROM profile_titles WHERE user_id = ? AND title = ?`
    ).get(userId, title);

    if (!owned) return { ok: false, reason: "not_owned" };

    database.prepare(`
      INSERT INTO profiles (user_id, title, title_source, title_awarded_at)
      VALUES (?, ?, ?, strftime('%s','now'))
      ON CONFLICT(user_id) DO UPDATE SET
        title           = excluded.title,
        title_source    = excluded.title_source,
        title_awarded_at = excluded.title_awarded_at
    `).run(userId, title, owned.source);
  } else {
    // Unequip — clear the active title and its metadata
    database.prepare(`
      UPDATE profiles
      SET title = NULL, title_source = NULL, title_awarded_at = NULL
      WHERE user_id = ?
    `).run(userId);
  }

  return { ok: true };
}

// FIX: enforce max 3 fields and return { ok, reason } instead of raw sqlite result
function setMoreField(userId, name, value) {
  const database = getDb();

  const isExisting = database.prepare(
    `SELECT 1 FROM profile_more_fields WHERE user_id = ? AND field_name = ?`
  ).get(userId, name);

  if (!isExisting) {
    const { cnt } = database.prepare(
      `SELECT COUNT(*) as cnt FROM profile_more_fields WHERE user_id = ?`
    ).get(userId);

    if (cnt >= 3) {
      return { ok: false, reason: "max" };
    }
  }

  database.prepare(`
    INSERT OR REPLACE INTO profile_more_fields (user_id, field_name, field_value)
    VALUES (?, ?, ?)
  `).run(userId, name, value);

  return { ok: true };
}

function removeMoreField(userId, name) {
  const database = getDb();
  return database.prepare(`
    DELETE FROM profile_more_fields WHERE user_id = ? AND field_name = ?
  `).run(userId, name);
}

// FIX: enforce max interests and duplicate check, return { ok, reason }
function addInterest(userId, interest) {
  const MAX_INTERESTS = 10;
  const database = getDb();

  const isExisting = database.prepare(
    `SELECT 1 FROM profile_interests WHERE user_id = ? AND interest = ?`
  ).get(userId, interest);

  if (isExisting) {
    return { ok: false, reason: "duplicate" };
  }

  const { cnt } = database.prepare(
    `SELECT COUNT(*) as cnt FROM profile_interests WHERE user_id = ?`
  ).get(userId);

  if (cnt >= MAX_INTERESTS) {
    return { ok: false, reason: "max" };
  }

  database.prepare(`
    INSERT INTO profile_interests (user_id, interest)
    VALUES (?, ?)
  `).run(userId, interest);

  return { ok: true };
}

function removeInterest(userId, interest) {
  const database = getDb();
  return database.prepare(`
    DELETE FROM profile_interests WHERE user_id = ? AND interest = ?
  `).run(userId, interest);
}

function getInterests(userId) {
  const database = getDb();
  const rows = database.prepare(`
    SELECT interest FROM profile_interests WHERE user_id = ?
  `).all(userId);
  return rows.map(row => row.interest);
}

function getMoreFields(userId) {
  const database = getDb();
  return database.prepare(`
    SELECT field_name, field_value FROM profile_more_fields WHERE user_id = ?
  `).all(userId);
}

/**
 * Returns a Set of provider names the user has hidden.
 *
 * @param {string} userId
 * @returns {Set<string>}
 */
function getHiddenProviders(userId) {
  const database = getDb();
  const rows = database.prepare(`
    SELECT provider_name FROM profile_hidden_providers WHERE user_id = ?
  `).all(userId);
  return new Set(rows.map(r => r.provider_name));
}

/**
 * Show or hide a stat provider section for a user.
 * - hidden = true  → INSERT OR IGNORE into profile_hidden_providers
 * - hidden = false → DELETE from profile_hidden_providers
 *
 * @param {string}  userId
 * @param {string}  providerName
 * @param {boolean} hidden
 */
function setProviderVisibility(userId, providerName, hidden) {
  const database = getDb();
  if (hidden) {
    database.prepare(`
      INSERT OR IGNORE INTO profile_hidden_providers (user_id, provider_name)
      VALUES (?, ?)
    `).run(userId, providerName);
  } else {
    database.prepare(`
      DELETE FROM profile_hidden_providers WHERE user_id = ? AND provider_name = ?
    `).run(userId, providerName);
  }
}

module.exports = {
  init,
  setProfileField,
  getProfile,
  setMoreField,
  removeMoreField,
  addInterest,
  removeInterest,
  getInterests,
  getMoreFields,
  getHiddenProviders,
  setProviderVisibility,
  awardTitle,
  getUserTitles,
  setActiveTitle,
};