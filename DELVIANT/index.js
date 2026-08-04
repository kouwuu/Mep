/**
 * DELVIANT/index.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Delviant video library plugin — store and share your own delviant hosted on
 * Cloudinary and Vimeo. Zero disk space: URLs only.
 *
 * Commands:
 *   /delviant add <url> <title> <artist>      — Add track (dev only)
 *   /delviant upload <file> <title> <artist>  — Upload track (dev only, coming soon)
 *   /delviant play <title>                    — Post specific track
 *   /delviant random                          — Post random track
 *   /delviant latest                          — Post most recent track
 *   /delviant list                            — Show all tracks
 *   /delviant subscribe [channel]             — Subscribe channel to auto-posts
 *   /delviant unsubscribe [channel]           — Unsubscribe channel
 *   /delviant remove <title>                  — Remove track (dev only)
 *   /delviant revert                          — Revert URL optimization (dev only)
 */

"use strict";

const { PluginDatabase }    = require("../core/PluginDatabase");
const { errorHandler }      = require("../core/errorHandler");
const db                    = require("./src/database");
const { handleInteraction } = require("./src/handlers");

const pluginDb = new PluginDatabase("Delviant");
let _interactionListener = null;

const delviantModule = {
  name:          "Delviant",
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

          CREATE INDEX IF NOT EXISTS idx_delviant_tracks_date
            ON tracks(date_added);
        `,
      },
      {
        version: 2,
        sql: `
          -- Add unique constraint on URL to prevent duplicate tracks
          -- URLs are the true identifier; same song at different URLs = different tracks
          CREATE UNIQUE INDEX IF NOT EXISTS idx_delviant_tracks_url ON tracks(url);
          
          -- Add index on title for faster title lookups (kept for backward compat)
          CREATE INDEX IF NOT EXISTS idx_delviant_tracks_title ON tracks(LOWER(title));
        `,
      },
      {
        version: 3,
        sql: `
          -- Usage logging: track every play for analytics and bandwidth estimation
          CREATE TABLE IF NOT EXISTS track_plays (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            track_id    INTEGER NOT NULL,
            guild_id    TEXT,
            channel_id  TEXT,
            user_id     TEXT,
            played_at   INTEGER NOT NULL DEFAULT (strftime('%s','now')),
            FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
          );

          -- Per-server dedup: track last post per track per server to prevent spam
          CREATE TABLE IF NOT EXISTS track_posts (
            track_id     INTEGER NOT NULL,
            guild_id     TEXT NOT NULL,
            last_posted  INTEGER NOT NULL DEFAULT (strftime('%s','now')),
            post_count   INTEGER NOT NULL DEFAULT 1,
            PRIMARY KEY (track_id, guild_id),
            FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
          );

          -- Indexes for performance
          CREATE INDEX IF NOT EXISTS idx_track_plays_track ON track_plays(track_id);
          CREATE INDEX IF NOT EXISTS idx_track_plays_date ON track_plays(played_at);
          CREATE INDEX IF NOT EXISTS idx_track_posts_guild ON track_posts(guild_id);
        `,
      },
      {
        version: 4,
        sql: `
          -- Daily shuffle limit tracking for premium feature gating
          -- Uses same key format as track_posts: guild_id or "user:{userId}" for DMs
          CREATE TABLE IF NOT EXISTS shuffle_uses (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            shuffle_key  TEXT NOT NULL,
            shuffled_at  INTEGER NOT NULL DEFAULT (strftime('%s','now'))
          );

          -- Index for fast limit checks (rolling 24h window queries)
          CREATE INDEX IF NOT EXISTS idx_shuffle_uses_key_date 
            ON shuffle_uses(shuffle_key, shuffled_at);
        `,
      },
    ], db.init);
  },

  // ── onEnable ─────────────────────────────────────────────────────────────────
  async onEnable(client) {
    _interactionListener = (interaction) => {
      return errorHandler.withBoundary(
        { plugin: "Delviant", command: interaction.commandName },
        async () => {
          // Handle slash commands
          if (interaction.isChatInputCommand() && interaction.commandName === "delviant") {
            await handleInteraction(interaction);
            return;
          }
          
          // Handle button interactions
          if (interaction.isButton() && interaction.customId === "delviant_shuffle") {
            await handleInteraction(interaction);
            return;
          }
        }
      );
    };

    client.on("interactionCreate", _interactionListener);

    console.log("[Delviant] ✅ Ready");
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

module.exports = delviantModule;
