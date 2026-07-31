"use strict";

const { errorHandler } = require("../core/errorHandler");
const handlers = require("./src/handlers");

let _messageListener = null;

module.exports = {
  name: "REPLAY",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  async onLoad(_client) {
    // No database needed — this plugin is fully stateless
    console.log("[REPLAY] Loaded.");
  },

  async onEnable(client) {
    _messageListener = (message) =>
      errorHandler.withBoundary(
        { plugin: "REPLAY", phase: "messageCreate" },
        () => handlers.onMessage(message)
      );

    client.on("messageCreate", _messageListener);
    console.log("[REPLAY] ✅ Ready.");
  },

  async onDisable(client) {
    if (_messageListener) {
      client.off("messageCreate", _messageListener);
      _messageListener = null;
    }
    console.log("[REPLAY] 🔌 Disabled.");
  },

  async onUnload(_client) {
    console.log("[REPLAY] 🛑 Unloaded.");
  },

  async healthCheck() {
    return { ok: true, details: "stateless — always healthy" };
  },

  api: {
    onMessage: handlers.onMessage,
  },

  data: [],
};
