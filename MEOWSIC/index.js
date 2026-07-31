/**
 * MEOWSIC/index.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Music video library plugin — store and share your own music hosted on
 * Cloudinary and Vimeo. Zero disk space: URLs only.
 *
 * Commands:
 *   /music add <url> <title> <artist>      — Add track (admin only)
 *   /music play <title>                    — Post specific track
 *   /music random                          — Post random track
 *   /music latest                          — Post most recent track
 *   /music list                            — Show all tracks
 *   /music subscribe                       — Subscribe channel to auto-posts
 *   /music unsubscribe                     — Unsubscribe channel
 *   /music remove <title>                  — Remove track (admin only)
 */

"use strict";

const { PluginDatabase }    = require("../core/PluginDatabase");
const { errorHandler }      = require("../core/errorHandler");
const db                    = require("./src/database");
const { handleInteraction } = require("./src/handlers");

const pluginDb = new PluginDatabase("Meowsic");
let _interactionListener = null;

const meowsicModule = {
  name:          "Meowsic",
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
          CREATE TABLE IF NOT EXISTS tracks (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            url         TEXT NOT NULL,
            title       TEXT NOT NULL,
            artist      TEXT NOT NULL DEFAULT '',
            platform    TEXT NOT NULL,
            date_added  INTEGER NOT NULL DEFAULT (strftime('%s','now'))
          );

          CREATE TABLE IF NOT EXISTS subscriptions (
            guild_id    TEXT NOT NULL,
            channel_id  TEXT NOT NULL,
            PRIMARY KEY (guild_id, channel_id)
          );

          CREATE INDEX IF NOT EXISTS idx_meowsic_tracks_date
            ON tracks(date_added);
        `,
      },
    ], db.init);
  },

  // ── onEnable ─────────────────────────────────────────────────────────────────
  async onEnable(client) {
    _interactionListener = (interaction) => {
      return errorHandler.withBoundary(
        { plugin: "Meowsic", command: interaction.commandName },
        async () => {
          // Handle slash commands
          if (interaction.isChatInputCommand() && interaction.commandName === "music") {
            await handleInteraction(interaction);
            return;
          }
          
          // Handle button interactions
          if (interaction.isButton() && interaction.customId === "music_shuffle") {
            await handleInteraction(interaction);
            return;
          }
        }
      );
    };

    client.on("interactionCreate", _interactionListener);

    console.log("[Meowsic] ✅ Ready");
  },

  // ── onDisable ────────────────────────────────────────────────────────────────
  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
  },

  // ── onUnload ─────────────────────────────────────────────────────────────────
  async onUnload(_client) {
    pluginDb.close();
  },
};

module.exports = meowsicModule;
