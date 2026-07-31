// Welcomer/index.js

const { PluginDatabase } = require("../core/PluginDatabase");
const { errorHandler } = require("../core/errorHandler");
const dbApi = require("./src/database");

const db = new PluginDatabase("Welcomer");

let _interactionListener = null;
let _memberAddListener = null;

module.exports = {
  name: "Welcomer",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  async onLoad(client) {
    await db.autoInit([
      {
        version: 1,
        sql: `
          CREATE TABLE IF NOT EXISTS welcomer_config (
            guild_id     TEXT PRIMARY KEY,
            channel_id   TEXT,
            side_content TEXT,
            updated_at   INTEGER DEFAULT (strftime('%s','now'))
          );
        `,
      },
      {
        version: 2,
        sql: `
          CREATE TABLE IF NOT EXISTS welcomer_messages (
            id        INTEGER PRIMARY KEY AUTOINCREMENT,
            guild_id  TEXT NOT NULL,
            message   TEXT NOT NULL,
            created_at INTEGER DEFAULT (strftime('%s','now'))
          );
          CREATE INDEX IF NOT EXISTS idx_welcomer_messages_guild 
            ON welcomer_messages(guild_id);
        `,
      },
    ], dbApi.init);
  },

  async onEnable(client) {
    const { handleInteraction, handleMemberJoin } = require("./src/handlers");

    _interactionListener = (interaction) =>
      errorHandler.withBoundary(
        { plugin: "Welcomer", phase: "interactionCreate" },
        async () => {
          await handleInteraction(interaction);
        }
      );

    _memberAddListener = (member) =>
      errorHandler.withBoundary(
        { plugin: "Welcomer", phase: "guildMemberAdd" },
        async () => {
          await handleMemberJoin(member);
        }
      );

    client.on("interactionCreate", _interactionListener);
    client.on("guildMemberAdd", _memberAddListener);
    console.log("[Welcomer] ✅ Ready.");
  },

  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
    if (_memberAddListener) {
      client.off("guildMemberAdd", _memberAddListener);
      _memberAddListener = null;
    }
    console.log("[Welcomer] 🔌 Disabled.");
  },

  async onUnload(client) {
    db.close();
    console.log("[Welcomer] 🛑 Unloaded.");
  },

  async healthCheck() {
    const health = db.healthCheck();
    return { ok: health.ok, details: health.ok ? "healthy" : health.error };
  },
};
