const { PluginDatabase } = require("../core/PluginDatabase");
const { errorHandler } = require("../core/errorHandler");
const dbApi = require("./src/database");

const db = new PluginDatabase("RESPONDER");

let _interactionListener = null;
let _messageListener = null;

module.exports = {
  name: "RESPONDER",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  async onLoad(client) {
    await db.autoInit([
      {
        version: 1,
        sql: `
          CREATE TABLE IF NOT EXISTS responders (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            guild_id   TEXT NOT NULL,
            trigger    TEXT NOT NULL,
            reply      TEXT NOT NULL,
            matchmode  TEXT NOT NULL DEFAULT 'contains',
            created_at INTEGER DEFAULT (strftime('%s','now'))
          );
          CREATE INDEX IF NOT EXISTS idx_responders_guild ON responders(guild_id);
        `,
      },
    ], dbApi.init);
  },

  async onEnable(client) {
    const handlers = require("./src/handlers");

    _interactionListener = (interaction) =>
      errorHandler.withBoundary(
        { plugin: "RESPONDER", phase: "interactionCreate" },
        async () => {
          if (interaction.isChatInputCommand()) {
            return handlers.handleSlashCommand(interaction);
          }
          if (interaction.isStringSelectMenu() && interaction.customId.startsWith("responder:")) {
            return handlers.handleSelectMenu(interaction);
          }
          if (interaction.isButton() && interaction.customId.startsWith("responder:")) {
            return handlers.handleButton(interaction);
          }
          if (interaction.isModalSubmit() && interaction.customId.startsWith("responder:")) {
            return handlers.handleModalSubmit(interaction);
          }
        }
      );

    _messageListener = (message) =>
      errorHandler.withBoundary(
        { plugin: "RESPONDER", phase: "messageCreate" },
        async () => handlers.handleMessage(message)
      );

    client.on("interactionCreate", _interactionListener);
    client.on("messageCreate", _messageListener);
    console.log("[RESPONDER] ✅ Ready.");
  },

  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
    if (_messageListener) {
      client.off("messageCreate", _messageListener);
      _messageListener = null;
    }
    console.log("[RESPONDER] 🔌 Disabled.");
  },

  async onUnload(client) {
    db.close();
    console.log("[RESPONDER] 🛑 Unloaded.");
  },

  async healthCheck() {
    const health = db.healthCheck();
    return { ok: health.ok, details: health.ok ? "healthy" : health.error };
  },
};
