"use strict";

// ColorRoles/index.js
const { PluginDatabase } = require("../core/PluginDatabase");
const { errorHandler } = require("../core/errorHandler");
const dbApi = require("./src/database");

// Created inside onLoad so hot-reloads get a fresh reference.
let _db = null;

let _interactionListener = null;
let _reactionAddListener = null;
let _reactionRemoveListener = null;

module.exports = {
  name: "ColorRoles",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  async onLoad(client) {
    _db = new PluginDatabase("ColorRoles");
    await _db.autoInit(
      [
        {
          version: 1,
          sql: `
            CREATE TABLE IF NOT EXISTS color_roles_setup (
              guild_id    TEXT PRIMARY KEY,
              channel_id  TEXT NOT NULL,
              message1_id TEXT NOT NULL,
              message2_id TEXT NOT NULL,
              updated_at  INTEGER DEFAULT (strftime('%s','now'))
            );

            CREATE TABLE IF NOT EXISTS color_roles_map (
              guild_id  TEXT NOT NULL,
              color_key TEXT NOT NULL,
              role_id   TEXT NOT NULL,
              PRIMARY KEY (guild_id, color_key)
            );

            CREATE TABLE IF NOT EXISTS color_roles_user (
              guild_id   TEXT NOT NULL,
              user_id    TEXT NOT NULL,
              color_key  TEXT NOT NULL,
              message_id TEXT NOT NULL,
              emoji      TEXT NOT NULL,
              PRIMARY KEY (guild_id, user_id)
            );
          `,
        },
      ],
      dbApi.init
    );
    console.log("[ColorRoles] 🗄️ Ready.");
  },

  async onEnable(client) {
    const { handleInteraction, handleReactionAdd, handleReactionRemove } = require("./src/handlers");

    _interactionListener = (interaction) =>
      errorHandler.withBoundary(
        { plugin: "ColorRoles", phase: "interactionCreate" },
        async () => handleInteraction(interaction)
      );

    _reactionAddListener = (reaction, user) =>
      errorHandler.withBoundary(
        { plugin: "ColorRoles", phase: "messageReactionAdd" },
        async () => handleReactionAdd(reaction, user)
      );

    _reactionRemoveListener = (reaction, user) =>
      errorHandler.withBoundary(
        { plugin: "ColorRoles", phase: "messageReactionRemove" },
        async () => handleReactionRemove(reaction, user)
      );

    client.on("interactionCreate", _interactionListener);
    client.on("messageReactionAdd", _reactionAddListener);
    client.on("messageReactionRemove", _reactionRemoveListener);

    console.log("[ColorRoles] ✅ Ready.");
  },

  async onDisable(client) {
    if (_interactionListener) client.off("interactionCreate", _interactionListener);
    if (_reactionAddListener) client.off("messageReactionAdd", _reactionAddListener);
    if (_reactionRemoveListener) client.off("messageReactionRemove", _reactionRemoveListener);
    _interactionListener = null;
    _reactionAddListener = null;
    _reactionRemoveListener = null;
    console.log("[ColorRoles] 🔌 Disabled.");
  },

  async onUnload(client) {
    _db?.close();
    _db = null;
    console.log("[ColorRoles] 🛑 Unloaded.");
  },

  async healthCheck() {
    if (!_db) return { ok: false, details: "Database not initialized" };
    const health = _db.healthCheck();
    return { ok: health.ok, details: health.ok ? "healthy" : health.error };
  },
};
