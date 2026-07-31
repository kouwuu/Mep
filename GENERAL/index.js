"use strict";

const { handleInteraction } = require("./src/handlers");
const { errorHandler } = require("../core/errorHandler");

let _interactionListener = null;

module.exports = {
  name: "General",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  async healthCheck() {
    return { ok: true, details: "healthy" };
  },

  async onEnable(client) {
    _interactionListener = (interaction) =>
      errorHandler.withBoundary({ plugin: "General", command: interaction.commandName }, () =>
        handleInteraction(interaction)
      );

    client.on("interactionCreate", _interactionListener);
    console.log("[General] ✅ Ready");
  },

  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
    console.log("[General] Plugin disabled.");
  },

  async onUnload(client) {
    await this.onDisable(client);
    console.log("[General] Plugin unloaded.");
  },
};
