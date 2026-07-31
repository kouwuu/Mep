const { PluginDatabase } = require("../core/PluginDatabase");
const { errorHandler } = require("../core/errorHandler");
const dbApi = require("./src/database");
const commands = require("./src/commands");
const { handleInteraction, handleMessageCreate } = require("./src/handlers");

const db = new PluginDatabase("Sticky");
let _interactionListener = null;
let _messageListener = null;

module.exports = {
  name: "Sticky",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  async onLoad(client) {
    await db.autoInit(
      [
        {
          version: 1,
          sql: `
            CREATE TABLE IF NOT EXISTS sticky_messages (
              id                  INTEGER PRIMARY KEY AUTOINCREMENT,
              guild_id            TEXT NOT NULL,
              channel_id          TEXT NOT NULL,
              content             TEXT,
              embed_json          TEXT,
              author_id           TEXT NOT NULL,
              current_message_id  TEXT,
              trigger_after       INTEGER DEFAULT 4,
              message_counter     INTEGER DEFAULT 0,
              enabled             INTEGER DEFAULT 1,
              last_reposted_at    INTEGER,
              created_at          INTEGER DEFAULT (strftime('%s','now')),
              updated_at          INTEGER DEFAULT (strftime('%s','now'))
            );
            CREATE UNIQUE INDEX IF NOT EXISTS idx_sticky_channel ON sticky_messages(channel_id);
            CREATE INDEX IF NOT EXISTS idx_sticky_guild ON sticky_messages(guild_id);
          `,
        },
      ],
      dbApi.init
    );
    console.log("[Sticky] 🗄️ Ready.");
  },

  async onEnable(client) {
    _interactionListener = (interaction) =>
      errorHandler.withBoundary(
        { plugin: "Sticky", command: interaction.commandName },
        async () => {
          await handleInteraction(interaction);
        }
      );

    _messageListener = (message) =>
      errorHandler.withBoundary(
        { plugin: "Sticky", phase: "messageCreate" },
        async () => {
          await handleMessageCreate(message);
        }
      );

    client.on("interactionCreate", _interactionListener);
    client.on("messageCreate", _messageListener);
    console.log("[Sticky] ✅ Ready.");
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
    console.log("[Sticky] 🔌 Disabled.");
  },

  async onUnload(client) {
    db.close();
    console.log("[Sticky] 🛑 Unloaded.");
  },

  async healthCheck() {
    const health = db.healthCheck();
    return { ok: health.ok, details: health.ok ? "healthy" : health.error };
  },

  data: commands.commands,
};
