const { PluginDatabase } = require("../core/PluginDatabase");
const { errorHandler } = require("../core/errorHandler");
const { scheduler } = require("../core/Scheduler");
const dbApi = require("./src/database");
const { handleInteraction, handleLocketLinkDrop } = require("./src/handlers");
const databaseOps = require("./src/database");

// NOTE: poller is required lazily inside onEnable (see below).
// A top-level require here would crash the entire plugin if bot credentials
// are missing or any poller dependency fails — preventing slash commands too.

const db = new PluginDatabase("Locket");

let _interactionListener = null;
let _messageListener = null;
dbApi.init(db);

const locketModule = {
  name: "Locket",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  async healthCheck() {
    return { ok: true, details: "healthy" };
  },

  async onLoad(client) {
    await db.autoInit([
      {
        version: 1,
        sql: `
          CREATE TABLE IF NOT EXISTS server_config (
            guild_id TEXT PRIMARY KEY,
            channel_id TEXT NOT NULL,
            created_at INTEGER DEFAULT (strftime('%s','now'))
          );

          CREATE TABLE IF NOT EXISTS photos (
            id TEXT PRIMARY KEY,
            guild_id TEXT NOT NULL,
            url TEXT NOT NULL,
            caption TEXT,
            author TEXT,
            timestamp INTEGER NOT NULL,
            created_at INTEGER DEFAULT (strftime('%s','now'))
          );

          CREATE INDEX IF NOT EXISTS idx_photos_guild_timestamp 
            ON photos(guild_id, timestamp DESC);
        `
      },
      {
        version: 2,
        sql: `
          CREATE TABLE IF NOT EXISTS users (
            guild_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            locket_uid TEXT NOT NULL,
            email TEXT,
            password TEXT,
            id_token TEXT,
            refresh_token TEXT,
            locket_username TEXT,
            show_username INTEGER DEFAULT 1,
            show_avatar INTEGER DEFAULT 1,
            custom_nickname TEXT,
            custom_icon_url TEXT,
            last_moment_id TEXT,
            created_at INTEGER DEFAULT (strftime('%s','now')),
            updated_at INTEGER DEFAULT (strftime('%s','now')),
            PRIMARY KEY (guild_id, user_id)
          );
        `
      }
    ]);

    databaseOps.ensureUsersTable();

    const fs = require('fs');
    const path = require('path');
    const dataDir = path.join(__dirname, 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
  },

  async onEnable(client) {
    // Register the interaction handler FIRST — this must not be gated on
    // anything else. A poller failure below should never silence slash commands.
    _interactionListener = async (interaction) => {
      if (!interaction.isChatInputCommand() || interaction.commandName !== 'locket') {
        return;
      }

      console.log(`[Locket] Received interaction: ${interaction.commandName}`);
      try {
        const result = await errorHandler.withBoundary(
          { plugin: "Locket", command: interaction.commandName },
          async () => {
            await handleInteraction(interaction);
            return { success: true };
          }
        );

        // Only try to respond if the interaction hasn't been handled yet
        if (result === null) {
          console.error("[Locket] Command failed - checking interaction state");
          try {
            if (interaction.deferred) {
              await interaction.editReply({ content: "❌ An error occurred processing your request. Check logs." });
            } else if (!interaction.replied) {
              await interaction.reply({
                content: "❌ An error occurred processing your request. Check logs.",
                flags: 64
              });
            }
          } catch (replyErr) {
            console.error("[Locket] Failed to send error response (interaction may have expired):", replyErr.message);
          }
        }
      } catch (err) {
        console.error("[Locket] Unhandled interaction error:", err);
        console.error(err.stack);
        try {
          if (interaction.deferred) {
            await interaction.editReply({ content: "❌ An error occurred processing your request." });
          } else if (!interaction.replied) {
            await interaction.reply({ content: "❌ An error occurred processing your request.", flags: 64 });
          }
        } catch (replyErr) {
          console.error("[Locket] Failed to send error response (interaction may have expired):", replyErr.message);
        }
      }
    };

    client.on("interactionCreate", _interactionListener);

    _messageListener = async (message) => {
      if (message.author.bot) return;
      await handleLocketLinkDrop(message);
    };
    client.on("messageCreate", _messageListener);

    // Start polling AFTER the interaction handler is registered, inside a
    // try/catch so any poller failure (bad credentials, network issue, missing
    // config keys) does NOT prevent slash commands from working.
    try {
      const { startPolling } = require("./src/poller");
      startPolling(client);
      console.log("[Locket] Polling started");
    } catch (err) {
      console.error("[Locket] Failed to start poller (slash commands still work):", err.message);
    }

    console.log("[Locket] ✅ Ready");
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
    scheduler.stop("locket:poll");
  },

  async onUnload(client) {
    db.close();
  }
};

module.exports = locketModule;