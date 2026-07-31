/**
 * Profile/index.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Plugin entry point — loaded by core/loader.js at startup.
 * 
 * Profile is a presentation layer that displays user information and stats
 * from other plugins. It does NOT track activity directly - that's delegated
 * to the Activity plugin (single source of truth for message/voice tracking).
 * ─────────────────────────────────────────────────────────────────────────────
 */

const path = require("path");
const { PluginDatabase }  = require("../core/PluginDatabase");
const { errorHandler }    = require("../core/errorHandler");
const dbApi               = require(path.join(__dirname, "src", "db"));
const { handleProfile, handleAutocomplete } = require(path.join(__dirname, "src", "handlers"));
const { registerStatProvider, unregisterStatProvider } = require(path.join(__dirname, "src", "statProviders"));

const db = new PluginDatabase("Profile");

let _interactionListener = null;

// ── Plugin module ─────────────────────────────────────────────────────────────

const profileModule = {
  name: "Profile",
  version: "1.1.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  /**
   * Public API consumed by other plugins.
   * Usage in another plugin's onEnable:
   *
   *   const ProfilePlugin = client.plugins?.get("Profile");
   *   ProfilePlugin?.api?.registerStatProvider("Duel", myProviderFn);
   *
   * Always degrade gracefully if Profile isn't loaded.
   */
  api: {
    registerStatProvider,
    unregisterStatProvider,
    awardTitle:    (...args) => dbApi.awardTitle(...args),
    getUserTitles: (...args) => dbApi.getUserTitles(...args),
  },

  async healthCheck() {
    return { ok: true, details: "healthy" };
  },

  async onLoad(client) {
    await db.autoInit([
      {
        version: 1,
        sql: `
          CREATE TABLE IF NOT EXISTS profiles (
            user_id      TEXT    PRIMARY KEY,
            title        TEXT    DEFAULT NULL,
            about        TEXT    DEFAULT NULL,
            fav_song     TEXT    DEFAULT NULL,
            fav_song_url TEXT    DEFAULT NULL,
            created_at   INTEGER DEFAULT (strftime('%s','now'))
          );

          CREATE TABLE IF NOT EXISTS message_stats (
            guild_id        TEXT    NOT NULL,
            user_id         TEXT    NOT NULL,
            message_count   INTEGER DEFAULT 0,
            last_message_at INTEGER DEFAULT (strftime('%s','now')),
            PRIMARY KEY (guild_id, user_id)
          );

          CREATE TABLE IF NOT EXISTS voice_sessions (
            guild_id         TEXT    NOT NULL,
            user_id          TEXT    NOT NULL,
            joined_at        INTEGER NOT NULL,
            left_at          INTEGER NULL,
            duration_seconds INTEGER DEFAULT 0,
            PRIMARY KEY (guild_id, user_id)
          );
        `
      },
      {
        version: 2,
        sql: `
          CREATE TABLE IF NOT EXISTS profile_more_fields (
            user_id     TEXT    NOT NULL,
            field_name  TEXT    NOT NULL,
            field_value TEXT,
            created_at  INTEGER DEFAULT (strftime('%s','now')),
            PRIMARY KEY (user_id, field_name)
          );

          CREATE TABLE IF NOT EXISTS profile_interests (
            user_id    TEXT    NOT NULL,
            interest   TEXT    NOT NULL,
            created_at INTEGER DEFAULT (strftime('%s','now')),
            PRIMARY KEY (user_id, interest)
          );
        `
      },
      {
        version: 3,
        sql: `
          ALTER TABLE profiles ADD COLUMN fav_artist     TEXT    DEFAULT NULL;
          ALTER TABLE profiles ADD COLUMN fav_artist_url TEXT    DEFAULT NULL;
          ALTER TABLE profiles ADD COLUMN fav_food       TEXT    DEFAULT NULL;
          ALTER TABLE profiles ADD COLUMN fav_game       TEXT    DEFAULT NULL;
          ALTER TABLE profiles ADD COLUMN fav_book       TEXT    DEFAULT NULL;
          ALTER TABLE profiles ADD COLUMN fav_person     TEXT    DEFAULT NULL;
          ALTER TABLE profiles ADD COLUMN theme          TEXT    DEFAULT 'default';
          ALTER TABLE profiles ADD COLUMN banner         TEXT    DEFAULT NULL;
          ALTER TABLE profiles ADD COLUMN hide_stats     INTEGER DEFAULT 0;
        `
      },
      {
        version: 4,
        sql: `
          CREATE TABLE IF NOT EXISTS profile_hidden_providers (
            user_id       TEXT NOT NULL,
            provider_name TEXT NOT NULL,
            PRIMARY KEY (user_id, provider_name)
          );

          INSERT OR IGNORE INTO profile_hidden_providers (user_id, provider_name)
          SELECT user_id, 'Activity'
          FROM profiles
          WHERE hide_stats = 1;
        `
      },
      {
        version: 5,
        sql: `
          CREATE TABLE IF NOT EXISTS profile_titles (
            user_id    TEXT    NOT NULL,
            title      TEXT    NOT NULL,
            source     TEXT    NOT NULL,
            awarded_at INTEGER NOT NULL DEFAULT (strftime('%s','now')),
            PRIMARY KEY (user_id, title)
          );

          ALTER TABLE profiles ADD COLUMN title_source    TEXT    DEFAULT NULL;
          ALTER TABLE profiles ADD COLUMN title_awarded_at INTEGER DEFAULT NULL;
        `
      },
      {
        version: 6,
        sql: `
          -- Mark tables as deprecated (data preserved for historical reference)
          -- Profile now reads activity data from Activity plugin API
          -- No schema changes needed, just documenting the architectural change
          
          -- message_stats: DEPRECATED - Activity plugin tracks messages
          -- voice_sessions: DEPRECATED - Activity plugin tracks voice
        `
      }
    ], dbApi.init);
  },

  async onEnable(client) {
    // Activity stat provider is registered by the Activity plugin itself.
    // Profile is a pure presentation layer — it does not register its own
    // activity provider to avoid overwriting the richer stars breakdown.

    // Handle /profile interactions, context menu, and autocomplete
    _interactionListener = (interaction) => {
      // Autocomplete is handled outside the error boundary — it must respond
      // immediately and has its own lightweight error path.
      if (interaction.isAutocomplete() && interaction.commandName === "profile") {
        return handleAutocomplete(interaction).catch(err => {
          console.error("[Profile] Autocomplete error:", err);
          // Respond with empty choices so Discord doesn't show an error
          interaction.respond([]).catch(() => {});
        });
      }

      return errorHandler.withBoundary(
        { plugin: "Profile", command: interaction.commandName },
        async () => {
          const isProfileCommand = interaction.isChatInputCommand() && interaction.commandName === "profile";
          const isContextMenu    = interaction.isUserContextMenuCommand() && interaction.commandName === "View Profile";

          if (!isProfileCommand && !isContextMenu) return;
          await handleProfile(interaction);
        }
      );
    };

    client.on("interactionCreate", _interactionListener);

    console.log("[Profile] ✅ Ready (Activity tracking delegated to Activity plugin)");
  },

  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }

    console.log("[Profile] 🔌 Disabled.");
  },

  async onUnload(client) {
    db.close();
  }
};

module.exports = profileModule;