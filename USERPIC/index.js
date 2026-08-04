const { errorHandler } = require("../core/errorHandler");

let _interactionListener = null;

module.exports = {
  name: "Userpic",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  async onLoad(client) {
    console.log("[Userpic] 🗄️ Ready.");
  },

  async onEnable(client) {
    _interactionListener = (interaction) =>
      errorHandler.withBoundary(
        { plugin: "Userpic", command: interaction.commandName },
        async () => {
          if (!interaction.isChatInputCommand()) return;
          if (!["avatar", "banner"].includes(interaction.commandName)) return;
          await require("./src/handlers").handleInteraction(interaction);
        }
      );

    client.on("interactionCreate", _interactionListener);
    console.log("[Userpic] ✅ Ready.");
  },

  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
    console.log("[Userpic] 🔌 Disabled.");
  },

  async onUnload(client) {
    console.log("[Userpic] 🛑 Unloaded.");
  },

  async healthCheck() {
    return { ok: true, details: "healthy" };
  },
};
