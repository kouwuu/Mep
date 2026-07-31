/**
 * ROOMLET/index.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Roomlet RSS-style plugin — subscribe to Roomlet categories or creators and
 * have their new collections automatically posted to a Discord channel.
 *
 * Commands (admin-only for subscribe/unsubscribe):
 *   /roomlet subscribe <type> <identifier> <channel>
 *   /roomlet unsubscribe <identifier>
 *   /roomlet list
 *
 * Background task:
 *   Polls Roomlet's public feed API every 2 minutes
 *   (override with ROOMLET_POLL_INTERVAL_MS in .env).
 *   No authentication required.
 */

"use strict";

const { PluginDatabase }    = require("../core/PluginDatabase");
const { errorHandler }      = require("../core/errorHandler");
const db                    = require("./src/database");
const { handleInteraction } = require("./src/handlers");

const pluginDb = new PluginDatabase("Roomlet");
let _interactionListener = null;

const roomletModule = {
  name:          "Roomlet",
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
            guild_id       TEXT NOT NULL,
            channel_id     TEXT NOT NULL,
            sub_type       TEXT NOT NULL,
            identifier     TEXT NOT NULL,
            display_name   TEXT NOT NULL DEFAULT '',
            last_item_id   TEXT,
            created_at     INTEGER NOT NULL DEFAULT (strftime('%s','now')),
            PRIMARY KEY (guild_id, sub_type, identifier)
          );

          CREATE INDEX IF NOT EXISTS idx_roomlet_subs_guild
            ON subscriptions(guild_id);
        `,
      },
    ], db.init);
  },

  // ── onEnable ─────────────────────────────────────────────────────────────────
  async onEnable(client) {
    _interactionListener = (interaction) => {
      return errorHandler.withBoundary(
        { plugin: "Roomlet", command: interaction.commandName },
        async () => {
          if (!interaction.isChatInputCommand()) return;
          if (interaction.commandName !== "roomlet") return;
          await handleInteraction(interaction);
        }
      );
    };

    client.on("interactionCreate", _interactionListener);

    try {
      const { startPolling } = require("./src/poller");
      await startPolling(client);
    } catch (err) {
      console.error("[Roomlet] Failed to start poller (slash commands still work):", err.message);
    }

    console.log("[Roomlet] ✅ Ready");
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

module.exports = roomletModule;
