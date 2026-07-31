"use strict";

const { PluginDatabase } = require("../core/PluginDatabase");
const { errorHandler } = require("../core/errorHandler");
const { scheduler } = require("../core/Scheduler");
const db = new PluginDatabase("Vibe");
const handlers = require("./src/handlers");
const database = require("./src/database");

let _messageListener = null;
let _reactionListener = null;

module.exports = {
  name: "Vibe",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: {
    required: [],
    optional: [],
  },

  async onLoad(client) {
    await db.autoInit([
      {
        version: 1,
        sql: `
          CREATE TABLE IF NOT EXISTS vibe_posts (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            guild_id    TEXT    NOT NULL,
            channel_id  TEXT    NOT NULL,
            message_id  TEXT    NOT NULL UNIQUE,
            posted_at   INTEGER NOT NULL,
            expires_at  INTEGER NOT NULL
          );
          CREATE INDEX IF NOT EXISTS idx_vibe_expires ON vibe_posts(expires_at);
        `,
      },
    ], database.init);
  },

  async onEnable(client) {
    _messageListener = (message) =>
      errorHandler.withBoundary({ plugin: "Vibe", phase: "messageCreate" }, () =>
        handlers.onMessage(client, message)
      );

    _reactionListener = (reaction, user) =>
      errorHandler.withBoundary({ plugin: "Vibe", phase: "messageReactionAdd" }, () =>
        handlers.onReactionAdd(reaction, user)
      );

    client.on("messageCreate", _messageListener);
    client.on("messageReactionAdd", _reactionListener);

    scheduler.schedule("vibe:expiry_check", 5 * 60 * 1000, () =>
      errorHandler.withBoundary({ plugin: "Vibe", phase: "expiry_check" }, () =>
        handlers.checkExpired(client)
      )
    );

    console.log("[Vibe] ✅ Ready.");
  },

  async onDisable(client) {
    if (_messageListener) {
      client.off("messageCreate", _messageListener);
      _messageListener = null;
    }
    if (_reactionListener) {
      client.off("messageReactionAdd", _reactionListener);
      _reactionListener = null;
    }
    scheduler.stop("vibe:expiry_check");
    console.log("[Vibe] 🔌 Disabled.");
  },

  async onUnload(client) {
    db.close();
    console.log("[Vibe] 🛑 Unloaded.");
  },

  async healthCheck() {
    const health = db.healthCheck();
    return { ok: health.ok, details: health.ok ? "healthy" : health.error };
  },

  // ── Public API for other plugins ──────────────────────────────────────────
  api: {
    /**
     * Check if a message is tracked as a music post by VIBE.
     * @param {string} messageId
     * @returns {boolean}
     */
    isTracked: (messageId) => database.isTracked(messageId),

    /**
     * Get the reaction count for a tracked music post.
     * Returns null if not tracked, otherwise the live reaction count.
     * @param {import("discord.js").Client} client
     * @param {string} messageId
     * @returns {Promise<number|null>}
     */
    getReactionCount: (client, messageId) => database.getReactionCount(client, messageId),

    /**
     * Get the minimum reactions required for a post to be preserved.
     * @returns {number}
     */
    getMinReactions: () => require("./constants").MIN_REACTIONS,
  },
};
