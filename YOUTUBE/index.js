/**
 * YOUTUBE/index.js
 * ─────────────────────────────────────────────────────────────────────────────
 * YouTube RSS-style plugin — subscribe to YouTube channels and have their new
 * videos automatically posted to a Discord channel.
 *
 * Commands:
 *   /youtube subscribe <channel> <discord_channel>   — admin only; max 15 channels per server
 *                                                       (unlimited for bot-developer-owned guilds)
 *   /youtube unsubscribe <channel>                   — admin only
 *   /youtube list                                     — show active subscriptions
 *
 * Background task:
 *   Polls YouTube Data API v3 every 10 minutes (configurable via
 *   YOUTUBE_POLL_INTERVAL_MS in .env).
 */

"use strict";

const { PluginDatabase } = require("../core/PluginDatabase");
const { errorHandler }   = require("../core/errorHandler");
const db                 = require("./src/database");
const { handleInteraction } = require("./src/handlers");

const pluginDb = new PluginDatabase("YouTube");
let _interactionListener = null;

const youtubeModule = {
  name:           "YouTube",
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
            yt_channel_id   TEXT NOT NULL,
            yt_channel_name TEXT NOT NULL DEFAULT '',
            last_video_id   TEXT,
            created_at      INTEGER NOT NULL DEFAULT (strftime('%s','now')),
            PRIMARY KEY (guild_id, yt_channel_id)
          );

          CREATE INDEX IF NOT EXISTS idx_yt_subs_guild
            ON subscriptions(guild_id);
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
        { plugin: "YouTube", command: interaction.commandName },
        async () => {
          if (!interaction.isChatInputCommand()) return;
          if (interaction.commandName !== "youtube") return;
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
      console.error("[YouTube] Failed to start poller (slash commands still work):", err.message);
    }

    console.log("[YouTube] ✅ Ready");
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

module.exports = youtubeModule;
