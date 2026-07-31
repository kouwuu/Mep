/**
 * BLUESKY/index.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Bluesky RSS-style plugin — subscribe to Bluesky accounts and have their
 * new posts automatically delivered to a Discord channel.
 *
 * Commands (admin-only for subscribe/unsubscribe):
 *   /bluesky subscribe <account> <channel>
 *   /bluesky unsubscribe <account>
 *   /bluesky list
 *
 * Background task:
 *   Polls Bluesky's public AT Protocol API every 5 minutes
 *   (override with BLUESKY_POLL_INTERVAL_MS in .env).
 *   No authentication required.
 */

"use strict";

const { PluginDatabase }    = require("../core/PluginDatabase");
const { errorHandler }      = require("../core/errorHandler");
const db                    = require("./src/database");
const { handleInteraction } = require("./src/handlers");

const pluginDb = new PluginDatabase("Bluesky");
let _interactionListener = null;

const blueskyModule = {
  name:          "Bluesky",
  version:       "1.0.0",
  minBotVersion: "1.0.0",
  dependencies:  { required: [], optional: [] },

  async healthCheck() {
    const h = pluginDb.healthCheck();
    return h.ok ? { ok: true, details: "healthy" } : { ok: false, details: h.error };
  },

  // ── onLoad ──────────────────────────────────────────────────────────────────
  async onLoad(_client) {
    await pluginDb.autoInit([
      {
        version: 1,
        sql: `
          CREATE TABLE IF NOT EXISTS subscriptions (
            guild_id     TEXT NOT NULL,
            channel_id   TEXT NOT NULL,
            did          TEXT NOT NULL,
            handle       TEXT NOT NULL DEFAULT '',
            display_name TEXT NOT NULL DEFAULT '',
            last_post_uri TEXT,
            created_at   INTEGER NOT NULL DEFAULT (strftime('%s','now')),
            PRIMARY KEY (guild_id, did)
          );

          CREATE INDEX IF NOT EXISTS idx_bsky_subs_guild
            ON subscriptions(guild_id);
        `,
      },
    ], db.init);
  },

  // ── onEnable ─────────────────────────────────────────────────────────────────
  async onEnable(client) {
    _interactionListener = (interaction) => {
      return errorHandler.withBoundary(
        { plugin: "Bluesky", command: interaction.commandName },
        async () => {
          if (!interaction.isChatInputCommand()) return;
          if (interaction.commandName !== "bluesky") return;
          await handleInteraction(interaction);
        }
      );
    };

    client.on("interactionCreate", _interactionListener);

    try {
      const { startPolling } = require("./src/poller");
      await startPolling(client);
    } catch (err) {
      console.error("[Bluesky] Failed to start poller (slash commands still work):", err.message);
    }

    console.log("[Bluesky] ✅ Ready");
  },

  // ── onDisable ────────────────────────────────────────────────────────────────
  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
    try {
      const { stopPolling } = require("./src/poller");
      stopPolling();
    } catch {
      // poller may not have started
    }
  },

  // ── onUnload ─────────────────────────────────────────────────────────────────
  async onUnload(_client) {
    pluginDb.close();
  },
};

module.exports = blueskyModule;
