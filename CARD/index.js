/**
 * Card/index.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Plugin entry point — loaded by core/loader.js at startup.
 * 
 * Card displays user information and stats from other plugins via the
 * stat provider registry pattern. Other plugins can register stat providers
 * to contribute sections to the card embed.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const path = require("path");
const { PluginDatabase }  = require("../core/PluginDatabase");
const { errorHandler }    = require("../core/errorHandler");
const dbApi               = require(path.join(__dirname, "src", "db"));
const { handleCard, handleAutocomplete } = require(path.join(__dirname, "src", "handlers"));
const { registerStatProvider, unregisterStatProvider } = require(path.join(__dirname, "src", "statProviders"));

const db = new PluginDatabase("Card");

let _interactionListener = null;

// ── Plugin module ─────────────────────────────────────────────────────────────

const cardModule = {
  name: "Card",
  version: "1.1.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  /**
   * Public API consumed by other plugins.
   * Usage in another plugin's onEnable:
   *
   *   const CardPlugin = client.plugins?.get("Card");
   *   CardPlugin?.api?.registerStatProvider("Duel", myProviderFn);
   *
   * Always degrade gracefully if Card isn't loaded.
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
    // Initialize database first
    await db.autoInit([
      {
        version: 1,
        sql: `
          CREATE TABLE IF NOT EXISTS cards (
            user_id      TEXT    PRIMARY KEY,
            title        TEXT    DEFAULT NULL,
            about        TEXT    DEFAULT NULL,
            fav_song     TEXT    DEFAULT NULL,
            fav_song_url TEXT    DEFAULT NULL,
            created_at   INTEGER DEFAULT (strftime('%s','now'))
          );
        `
      },
      {
        version: 2,
        sql: `
          CREATE TABLE IF NOT EXISTS card_more_fields (
            user_id     TEXT    NOT NULL,
            field_name  TEXT    NOT NULL,
            field_value TEXT,
            created_at  INTEGER DEFAULT (strftime('%s','now')),
            PRIMARY KEY (user_id, field_name)
          );

          CREATE TABLE IF NOT EXISTS card_interests (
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
          ALTER TABLE cards ADD COLUMN fav_artist     TEXT    DEFAULT NULL;
          ALTER TABLE cards ADD COLUMN fav_artist_url TEXT    DEFAULT NULL;
          ALTER TABLE cards ADD COLUMN fav_food       TEXT    DEFAULT NULL;
          ALTER TABLE cards ADD COLUMN fav_game       TEXT    DEFAULT NULL;
          ALTER TABLE cards ADD COLUMN fav_book       TEXT    DEFAULT NULL;
          ALTER TABLE cards ADD COLUMN fav_person     TEXT    DEFAULT NULL;
          ALTER TABLE cards ADD COLUMN theme          TEXT    DEFAULT 'default';
          ALTER TABLE cards ADD COLUMN banner         TEXT    DEFAULT NULL;
          ALTER TABLE cards ADD COLUMN hide_stats     INTEGER DEFAULT 0;
        `
      },
      {
        version: 4,
        sql: `
          CREATE TABLE IF NOT EXISTS card_hidden_providers (
            user_id       TEXT NOT NULL,
            provider_name TEXT NOT NULL,
            PRIMARY KEY (user_id, provider_name)
          );

          INSERT OR IGNORE INTO card_hidden_providers (user_id, provider_name)
          SELECT user_id, 'Activity'
          FROM cards
          WHERE hide_stats = 1;
        `
      },
      {
        version: 5,
        sql: `
          CREATE TABLE IF NOT EXISTS card_titles (
            user_id    TEXT    NOT NULL,
            title      TEXT    NOT NULL,
            source     TEXT    NOT NULL,
            awarded_at INTEGER NOT NULL DEFAULT (strftime('%s','now')),
            PRIMARY KEY (user_id, title)
          );

          ALTER TABLE cards ADD COLUMN title_source    TEXT    DEFAULT NULL;
          ALTER TABLE cards ADD COLUMN title_awarded_at INTEGER DEFAULT NULL;
        `
      },
    ], dbApi.init);
    
    // Post-initialization: Auto-migrate from old PROFILE plugin naming if needed
    try {
      const raw = db.get();
      
      const hasOldTable = raw.prepare(`
        SELECT name FROM sqlite_master 
        WHERE type='table' AND name = 'profiles'
      `).get();
      
      if (hasOldTable) {
        console.log("[Card] 🔄 Detected old PROFILE tables, migrating to CARD naming...");
        
        const renames = [
          { from: "profiles", to: "cards" },
          { from: "profile_more_fields", to: "card_more_fields" },
          { from: "profile_interests", to: "card_interests" },
          { from: "profile_hidden_providers", to: "card_hidden_providers" },
          { from: "profile_titles", to: "card_titles" },
        ];
        
        for (const { from, to } of renames) {
          const exists = raw.prepare(`
            SELECT name FROM sqlite_master 
            WHERE type='table' AND name = ?
          `).get(from);
          
          if (exists) {
            raw.exec(`ALTER TABLE ${from} RENAME TO ${to}`);
            console.log(`[Card]   ✅ Renamed ${from} → ${to}`);
          }
        }
        
        console.log("[Card] ✅ Migration from PROFILE to CARD complete!");
      }
    } catch (err) {
      console.error("[Card] ❌ Migration check failed:", err.message);
    }
  },

  async onEnable(client) {
    // Handle /card interactions, context menu, and autocomplete
    _interactionListener = (interaction) => {
      // Autocomplete is handled outside the error boundary — it must respond
      // immediately and has its own lightweight error path.
      if (interaction.isAutocomplete() && interaction.commandName === "card") {
        return handleAutocomplete(interaction).catch(err => {
          console.error("[Card] Autocomplete error:", err);
          // Respond with empty choices so Discord doesn't show an error
          interaction.respond([]).catch(() => {});
        });
      }

      return errorHandler.withBoundary(
        { plugin: "Card", command: interaction.commandName },
        async () => {
          const isCardCommand = interaction.isChatInputCommand() && interaction.commandName === "card";
          const isContextMenu = interaction.isUserContextMenuCommand() && interaction.commandName === "View Card";

          if (!isCardCommand && !isContextMenu) return;
          await handleCard(interaction);
        }
      );
    };

    client.on("interactionCreate", _interactionListener);

    console.log("[Card] ✅ Ready");
  },

  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }

    console.log("[Card] 🔌 Disabled.");
  },

  async onUnload(client) {
    db.close();
  }
};

module.exports = cardModule;