/**
 * Card Database Operations
 * 
 * Card stores user-set information like titles, about text, favorites, etc.
 * Activity tracking (if needed) should be handled by dedicated plugins that
 * register as stat providers.
 */

let db = null;

function init(pluginDb) {
  db = pluginDb;
}

function getDb() {
  return db.get();
}

// ── Card-Specific Functions ──────────────────────────────────────────────────
function setCardField(userId, field, value) {
  const database = getDb();
  database.prepare(`
    INSERT INTO cards (user_id, ${field}) VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET ${field} = excluded.${field}
  `).run(userId, value);
}

function getCard(userId) {
  const database = getDb();
  return database.prepare(`SELECT * FROM cards WHERE user_id = ?`).get(userId);
}

/**
 * Get a random card from all users who have cards.
 * @returns {object | null} Random card data or null if no cards exist
 */
function getRandomCard() {
  const database = getDb();
  return database.prepare(`
    SELECT * FROM cards 
    ORDER BY RANDOM() 
    LIMIT 1
  `).get();
}

// ── Title collection ──────────────────────────────────────────────────────────

/**
 * Awards a title to a user.
 *
 * 1. Inserts into card_titles (INSERT OR IGNORE — duplicate = no-op).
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
    `SELECT 1 FROM card_titles WHERE user_id = ? AND title = ?`
  ).get(userId, title);

  database.prepare(`
    INSERT OR IGNORE INTO card_titles (user_id, title, source)
    VALUES (?, ?, ?)
  `).run(userId, title, source);

  const awarded = !before;

  // Auto-equip: if no active title, or caller forced it
  const card = database.prepare(
    `SELECT title FROM cards WHERE user_id = ?`
  ).get(userId);

  const shouldEquip = !card?.title || options.force === true;

  if (shouldEquip) {
    database.prepare(`
      INSERT INTO cards (user_id, title, title_source, title_awarded_at)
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
    FROM card_titles
    WHERE user_id = ?
    ORDER BY awarded_at DESC
  `).all(userId);
}

/**
 * Equips an already-earned title as the user's active title.
 * Only succeeds if the title exists in card_titles for this user.
 *
 * @param {string} userId
 * @param {string | null} title  null = unequip (set to no title)
 * @returns {{ ok: boolean, reason?: string }}
 */
function setActiveTitle(userId, title) {
  const database = getDb();

  if (title !== null) {
    // Check if this is an earned title (has a source)
    const earned = database.prepare(
      `SELECT source FROM card_titles WHERE user_id = ? AND title = ?`
    ).get(userId, title);

    const titleSource = earned ? earned.source : 'custom';

    database.prepare(`
      INSERT INTO cards (user_id, title, title_source, title_awarded_at)
      VALUES (?, ?, ?, strftime('%s','now'))
      ON CONFLICT(user_id) DO UPDATE SET
        title           = excluded.title,
        title_source    = excluded.title_source,
        title_awarded_at = excluded.title_awarded_at
    `).run(userId, title, titleSource);
  } else {
    // Unequip — clear the active title and its metadata
    database.prepare(`
      UPDATE cards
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
    `SELECT 1 FROM card_more_fields WHERE user_id = ? AND field_name = ?`
  ).get(userId, name);

  if (!isExisting) {
    const { cnt } = database.prepare(
      `SELECT COUNT(*) as cnt FROM card_more_fields WHERE user_id = ?`
    ).get(userId);

    if (cnt >= 3) {
      return { ok: false, reason: "max" };
    }
  }

  database.prepare(`
    INSERT OR REPLACE INTO card_more_fields (user_id, field_name, field_value)
    VALUES (?, ?, ?)
  `).run(userId, name, value);

  return { ok: true };
}

function removeMoreField(userId, name) {
  const database = getDb();
  return database.prepare(`
    DELETE FROM card_more_fields WHERE user_id = ? AND field_name = ?
  `).run(userId, name);
}

// FIX: enforce max interests and duplicate check, return { ok, reason }
function addInterest(userId, interest) {
  const MAX_INTERESTS = 10;
  const database = getDb();

  const isExisting = database.prepare(
    `SELECT 1 FROM card_interests WHERE user_id = ? AND interest = ?`
  ).get(userId, interest);

  if (isExisting) {
    return { ok: false, reason: "duplicate" };
  }

  const { cnt } = database.prepare(
    `SELECT COUNT(*) as cnt FROM card_interests WHERE user_id = ?`
  ).get(userId);

  if (cnt >= MAX_INTERESTS) {
    return { ok: false, reason: "max" };
  }

  database.prepare(`
    INSERT INTO card_interests (user_id, interest)
    VALUES (?, ?)
  `).run(userId, interest);

  return { ok: true };
}

function removeInterest(userId, interest) {
  const database = getDb();
  return database.prepare(`
    DELETE FROM card_interests WHERE user_id = ? AND interest = ?
  `).run(userId, interest);
}

function getInterests(userId) {
  const database = getDb();
  const rows = database.prepare(`
    SELECT interest FROM card_interests WHERE user_id = ?
  `).all(userId);
  return rows.map(row => row.interest);
}

function getMoreFields(userId) {
  const database = getDb();
  return database.prepare(`
    SELECT field_name, field_value FROM card_more_fields WHERE user_id = ?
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
    SELECT provider_name FROM card_hidden_providers WHERE user_id = ?
  `).all(userId);
  return new Set(rows.map(r => r.provider_name));
}

/**
 * Show or hide a stat provider section for a user.
 * - hidden = true  → INSERT OR IGNORE into card_hidden_providers
 * - hidden = false → DELETE from card_hidden_providers
 *
 * @param {string}  userId
 * @param {string}  providerName
 * @param {boolean} hidden
 */
function setProviderVisibility(userId, providerName, hidden) {
  const database = getDb();
  if (hidden) {
    database.prepare(`
      INSERT OR IGNORE INTO card_hidden_providers (user_id, provider_name)
      VALUES (?, ?)
    `).run(userId, providerName);
  } else {
    database.prepare(`
      DELETE FROM card_hidden_providers WHERE user_id = ? AND provider_name = ?
    `).run(userId, providerName);
  }
}

module.exports = {
  init,
  setCardField,
  getCard,
  getRandomCard,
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