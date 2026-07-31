const { errorHandler } = require("../core/errorHandler");

let _interactionListener = null;

module.exports = {
  name: "Shazam",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  // Optional dep on Vibe: if present, a matched track can be pushed straight
  // into the music-link board. Never required — Shazam must work standalone.
  dependencies: { required: [], optional: ["Vibe"] },

  async onLoad(client) {
    console.log("[Shazam] 🎧 Loading...");
  },

  async onEnable(client) {
    _interactionListener = (interaction) =>
      errorHandler.withBoundary(
        { plugin: "Shazam", phase: "interactionCreate" },
        async () => {
          if (interaction.isMessageContextMenuCommand() && interaction.commandName === "Shazam this") {
            await require("./src/handlers").handleContextMenu(interaction);
          }
        }
      );

    client.on("interactionCreate", _interactionListener);
    console.log("[Shazam] ✅ Ready.");
  },

  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
    console.log("[Shazam] 🔌 Disabled.");
  },

  async onUnload(client) {
    console.log("[Shazam] 🛑 Unloaded.");
  },

  async healthCheck() {
    return { ok: true, details: "healthy" };
  },
};
