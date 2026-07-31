"use strict";

const { errorHandler } = require("../core/errorHandler");
const { scheduler } = require("../core/Scheduler");
const { PLUGIN_ID, SESSION_TTL_MS } = require("./constants");

let _interactionListener = null;

module.exports = {
  name: "Quote",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  async onLoad(client) {
    console.log("[Quote] eep. ready.");
  },

  async onEnable(client) {
    const { handleContextMenu, handleComponent, cleanupExpiredSessions } = require("./src/handlers");

    _interactionListener = (interaction) =>
      errorHandler.withBoundary({ plugin: "Quote", phase: "interactionCreate" }, async () => {
        if (interaction.isMessageContextMenuCommand() && interaction.commandName === "Quote This Message") {
          return handleContextMenu(interaction);
        }
        if (
          (interaction.isButton() || interaction.isStringSelectMenu()) &&
          interaction.customId.startsWith(`${PLUGIN_ID}:`)
        ) {
          return handleComponent(interaction);
        }
      });

    client.on("interactionCreate", _interactionListener);

    // sweep expired customization sessions instead of letting the Map grow forever
    scheduler.schedule("quote:session-sweep", SESSION_TTL_MS, cleanupExpiredSessions);

    console.log("[Quote] ✅ Ready.");
  },

  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
    scheduler.stop("quote:session-sweep");
    console.log("[Quote] 🔌 Disabled.");
  },

  async onUnload(client) {
    console.log("[Quote] 🛑 Unloaded.");
  },

  async healthCheck() {
    return { ok: true, details: "healthy" };
  },
};
