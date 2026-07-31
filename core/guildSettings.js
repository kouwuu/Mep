/**
 * core/guildSettings.js
 * ────────────────────────────────────────────────────────────────────────────
 * Global per-guild settings shared across all plugins.
 *
 * Currently manages:
 *   - language — "en" | "vi" | "de"  (default: "en")
 *   - timezone — IANA timezone string (default: "UTC")
 *   - behavior — "sarcastic" | "sleepy" | "chaotic" | "wholesome" (default: "sarcastic")
 *
 * Settings are persisted to a database and cached in-memory for fast reads.
 * Call initialize() once at boot (before plugins load) to restore state.
 *
 * Usage:
 *   const { getLanguage, setLanguage } = require("../core/guildSettings");
 *   const lang = getLanguage(guildId);   // → "en"
 *   setLanguage(guildId, "vi");
 * ────────────────────────────────────────────────────────────────────────────
 */

const VALID_LANGUAGES = new Set(["en", "vi", "de"]);
const DEFAULT_LANGUAGE = "en";

const VALID_BEHAVIORS = new Set(["sarcastic", "sleepy", "chaotic", "wholesome"]);
const DEFAULT_BEHAVIOR = "sarcastic";

const VALID_PRESENCES = new Set(["lurking", "active", "feral"]);
const DEFAULT_PRESENCE = "active";

const VALID_MOODS = new Set(["cozy", "lively", "quiet", "festive"]);
const DEFAULT_MOOD = "cozy";

const DEFAULT_TIMEZONE = "UTC";
/** @type {Map<string, string>} guildId → language code */
const languages = new Map();

/** @type {Map<string, string>} guildId → IANA timezone */
const timezones = new Map();

/** @type {Map<string, string>} guildId → behavior style */
const behaviors = new Map();

/** @type {Map<string, string>} guildId → presence level (lurking/active/feral) */
const presences = new Map();

/**
 * @typedef  {Object} GuildMood
 * @property {"cozy"|"lively"|"quiet"|"festive"} level
 * @property {string[]} triggers  - event names that caused this mood
 * @property {number}   expiresAt - epoch ms; mood reverts to default after this
 */
/** @type {Map<string, GuildMood>} guildId → current mood */
const moods = new Map();

/** @type {import('./PluginDatabase').PluginDatabase|null} */
let _db = null;
let _initialized = false;

// ---------------------------------------------------------------------------
// Persistence layer
// ---------------------------------------------------------------------------

/**
 * Initialize the guild settings database.
 * Must be called once at boot, before any plugin loads.
 */
async function initialize() {
  if (_initialized) return;

  const { PluginDatabase } = require("./PluginDatabase");
  _db = new PluginDatabase("GuildSettings");

  _db.registerMigrations([
    {
      version: 1,
      sql: `
        CREATE TABLE IF NOT EXISTS guild_settings (
          guild_id TEXT PRIMARY KEY,
          language TEXT NOT NULL DEFAULT 'en',
          timezone TEXT NOT NULL DEFAULT 'UTC',
          behavior TEXT NOT NULL DEFAULT 'sarcastic'
        );
      `
    },
    {
      version: 2,
      sql: `
        ALTER TABLE guild_settings ADD COLUMN persona_channel  TEXT    DEFAULT NULL;
        ALTER TABLE guild_settings ADD COLUMN persona_reply_mode TEXT  DEFAULT 'reply';
      `
    },
    {
      version: 3,
      sql: `
        ALTER TABLE guild_settings ADD COLUMN presence TEXT NOT NULL DEFAULT 'active';
      `
    },
    {
      version: 4,
      sql: `
        -- Drop stale persona_channel and persona_reply_mode columns.
        -- SQLite does not support DROP COLUMN before 3.35, so we rebuild the table.
        CREATE TABLE IF NOT EXISTS guild_settings_new (
          guild_id TEXT PRIMARY KEY,
          language TEXT NOT NULL DEFAULT 'en',
          timezone TEXT NOT NULL DEFAULT 'UTC',
          behavior TEXT NOT NULL DEFAULT 'sarcastic',
          presence TEXT NOT NULL DEFAULT 'active'
        );
        INSERT INTO guild_settings_new (guild_id, language, timezone, behavior, presence)
          SELECT guild_id, language, timezone, behavior, presence FROM guild_settings;
        DROP TABLE guild_settings;
        ALTER TABLE guild_settings_new RENAME TO guild_settings;
      `
    }
  ]);

  await _db.initialize();

  // Hydrate in-memory caches from DB
  const rows = _db.get().prepare("SELECT * FROM guild_settings").all();
  for (const row of rows) {
    if (row.language && VALID_LANGUAGES.has(row.language)) languages.set(row.guild_id, row.language);
    if (row.timezone) timezones.set(row.guild_id, row.timezone);
    if (row.behavior && VALID_BEHAVIORS.has(row.behavior)) behaviors.set(row.guild_id, row.behavior);
    if (row.presence && VALID_PRESENCES.has(row.presence)) presences.set(row.guild_id, row.presence);
  }

  _initialized = true;
  console.log(`[GuildSettings] ✅ Loaded settings for ${rows.length} guild(s)`);
}

/**
 * Upsert a single field in the guild_settings table.
 * @param {string} guildId
 * @param {string} field - column name
 * @param {string} value
 */
function _persist(guildId, field, value) {
  if (!_db || !_initialized) return;
  try {
    _db.get().prepare(`
      INSERT INTO guild_settings (guild_id, ${field})
      VALUES (?, ?)
      ON CONFLICT(guild_id) DO UPDATE SET ${field} = excluded.${field}
    `).run(guildId, value);
  } catch (err) {
    console.error(`[GuildSettings] Failed to persist ${field} for ${guildId}:`, err.message);
  }
}

/**
 * Close the database connection. Called during graceful shutdown.
 */
function close() {
  if (_db) {
    _db.close();
    _db = null;
    _initialized = false;
  }
}

// ---------------------------------------------------------------------------
// Public API — unchanged signatures
// ---------------------------------------------------------------------------

/**
 * Get the configured language for a guild.
 * @param {string} guildId
 * @returns {"en"|"vi"|"de"}
 */
function getLanguage(guildId) {
  return languages.get(guildId) ?? DEFAULT_LANGUAGE;
}

/**
 * Set the language for a guild.
 * @param {string} guildId
 * @param {string} lang — must be one of "en", "vi", "de"
 * @returns {boolean} true if set, false if invalid
 */
function setLanguage(guildId, lang) {
  if (!VALID_LANGUAGES.has(lang)) return false;
  languages.set(guildId, lang);
  _persist(guildId, "language", lang);
  return true;
}

/**
 * Get the configured timezone for a guild.
 * @param {string} guildId
 * @returns {string} IANA timezone
 */
function getTimezone(guildId) {
  return timezones.get(guildId) ?? DEFAULT_TIMEZONE;
}

/**
 * Set the timezone for a guild.
 * @param {string} guildId
 * @param {string} tz — must be a valid IANA timezone string
 * @returns {boolean} true if set, false if invalid
 */
function setTimezone(guildId, tz) {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    timezones.set(guildId, tz);
    _persist(guildId, "timezone", tz);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get the configured behavior for a guild.
 * @param {string} guildId
 * @returns {string} One of VALID_BEHAVIORS
 */
function getBehavior(guildId) {
  return behaviors.get(guildId) ?? DEFAULT_BEHAVIOR;
}

/**
 * Set the behavior for a guild.
 * @param {string} guildId
 * @param {string} behavior
 * @returns {boolean} true if set, false if invalid
 */
function setBehavior(guildId, behavior) {
  if (!VALID_BEHAVIORS.has(behavior)) return false;
  behaviors.set(guildId, behavior);
  _persist(guildId, "behavior", behavior);
  return true;
}

/**
 * Get the current server mood for a guild.
 * Automatically falls back to the default if the mood has expired.
 * @param {string} guildId
 * @returns {GuildMood}
 */
function getMood(guildId) {
  const mood = moods.get(guildId);
  if (!mood || Date.now() > mood.expiresAt) {
    return { level: DEFAULT_MOOD, triggers: [], expiresAt: Infinity };
  }
  return mood;
}

/**
 * Set the server mood for a guild.
 * Emits SERVER_MOOD_CHANGED on the eventBus so Assistant and other plugins
 * can react without importing guildSettings directly.
 *
 * @param {string}   guildId
 * @param {Object}   opts
 * @param {"cozy"|"lively"|"quiet"|"festive"} opts.level
 * @param {string[]} [opts.triggers=[]]
 * @param {number}   [opts.durationMs=3_600_000]  defaults to 1 hour
 * @returns {boolean} false if level is invalid
 */
function setMood(guildId, { level, triggers = [], durationMs = 3_600_000 } = {}) {
  if (!VALID_MOODS.has(level)) return false;
  const mood = { level, triggers, expiresAt: Date.now() + durationMs };
  moods.set(guildId, mood);

  // Lazy-require to avoid circular dependency (eventBus → monitoring → nothing)
  try {
    const { eventBus, Events } = require("./eventBus");
    eventBus.emit(Events.SERVER_MOOD_CHANGED, { guildId, ...mood });
  } catch {
    // eventBus not available (e.g. during unit tests) — safe to skip
  }

  return true;
}

/**
 * Get the presence level for a guild (controls free-will frequency).
 * @param {string} guildId
 * @returns {"lurking"|"active"|"feral"}
 */
function getPresence(guildId) {
  return presences.get(guildId) ?? DEFAULT_PRESENCE;
}

/**
 * Set the presence level for a guild.
 * @param {string} guildId
 * @param {string} presence — "lurking" | "active" | "feral"
 * @returns {boolean}
 */
function setPresence(guildId, presence) {
  if (!VALID_PRESENCES.has(presence)) return false;
  presences.set(guildId, presence);
  _persist(guildId, "presence", presence);
  return true;
}

module.exports = {
  initialize,
  close,
  getLanguage,
  setLanguage,
  getTimezone,
  setTimezone,
  getBehavior,
  setBehavior,
  getPresence,
  setPresence,
  getMood,
  setMood,
  VALID_LANGUAGES,
  DEFAULT_LANGUAGE,
  VALID_BEHAVIORS,
  DEFAULT_BEHAVIOR,
  VALID_PRESENCES,
  DEFAULT_PRESENCE,
  DEFAULT_TIMEZONE,
  VALID_MOODS,
  DEFAULT_MOOD,
};