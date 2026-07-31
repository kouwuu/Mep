/**
 * PIXIV/index.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Pixiv RSS-style plugin — subscribe to Pixiv artists and have their new
 * artwork automatically posted to a Discord channel.
 *
 * Commands:
 *   /pixiv subscribe <artist> <channel>   — admin only; max 7 artists per server
 *                                           (unlimited for bot-developer-owned guilds)
 *   /pixiv unsubscribe <artist>           — admin only
 *   /pixiv list                           — show active subscriptions
 *
 * Background task:
 *   Polls Pixiv's public AJAX API every 5 minutes (configurable via
 *   PIXIV_POLL_INTERVAL_MS in .env).
 */

"use strict";

const { PluginDatabase } = require("../core/PluginDatabase");
const { errorHandler }   = require("../core/errorHandler");
const db                 = require("./src/database");
const { handleInteraction } = require("./src/handlers");

const pluginDb = new PluginDatabase("Pixiv");
let _interactionListener = null;

const pixivModule = {
  name:           "Pixiv",
  version:        "1.0.0",
  minBotVersion:  "1.0.0",
  dependencies:   { required: [], optional: [] },

  async healthCheck() {
    const dbHealth = pluginDb.healthCheck();
    return dbHealth.ok
      ? { ok: true,  details: "healthy" }
      : { ok: false, details: dbHealth.error };
  },

  // ── onLoad: open DB, run migrations ────────────────────────────────────────
  async onLoad(_client) {
    await pluginDb.autoInit([
      {
        version: 1,
        sql: `
          CREATE TABLE IF NOT EXISTS subscriptions (
            guild_id        TEXT NOT NULL,
            channel_id      TEXT NOT NULL,
            pixiv_user_id   TEXT NOT NULL,
            pixiv_user_name TEXT NOT NULL DEFAULT '',
            last_post_id    TEXT,
            created_at      INTEGER NOT NULL DEFAULT (strftime('%s','now')),
            PRIMARY KEY (guild_id, pixiv_user_id)
          );

          CREATE INDEX IF NOT EXISTS idx_subs_guild
            ON subscriptions(guild_id);
        `,
      },
      {
        version: 2,
        sql: `
          -- Add NSFW filter toggle column (0 = allow all, 1 = filter NSFW)
          ALTER TABLE subscriptions ADD COLUMN filter_nsfw INTEGER NOT NULL DEFAULT 0;
        `,
      },
    ], db.init);
  },

  // ── onEnable: register interaction handler + start poller ──────────────────
  async onEnable(client) {
    // Always register the interaction handler first — poller failures must not
    // silence slash commands.
    _interactionListener = (interaction) => {
      return errorHandler.withBoundary(
        { plugin: "Pixiv", command: interaction.commandName },
        async () => {
          if (!interaction.isChatInputCommand()) return;
          if (interaction.commandName !== "pixiv") return;
          await handleInteraction(interaction);
        }
      );
    };

    client.on("interactionCreate", _interactionListener);

    // Start poller inside a try/catch so a network error at startup doesn't
    // prevent slash commands from working.
    try {
      const { startPolling } = require("./src/poller");
      await startPolling(client);
    } catch (err) {
      console.error("[Pixiv] Failed to start poller (slash commands still work):", err.message);
    }

    console.log("[Pixiv] ✅ Ready");
  },

  // ── onDisable: clean up ─────────────────────────────────────────────────────
  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
    try {
      const { stopPolling } = require("./src/poller");
      stopPolling();
    } catch {
      // poller may not have started — safe to ignore
    }
  },

  // ── onUnload: close DB ──────────────────────────────────────────────────────
  async onUnload(_client) {
    pluginDb.close();
  },
};

module.exports = pixivModule;
