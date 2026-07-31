const { errorHandler } = require("../core/errorHandler");
const { handleGetAsset } = require("./src/handler");
const { COMMAND_NAME } = require("./src/constants");

let _interactionListener = null;

module.exports = {
  name: "EmojiThief",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: {
    required: [],
    optional: [],
  },

  async onLoad(_client) {
    // No database — this plugin is fully stateless.
    },

  async onEnable(client) {
    _interactionListener = (interaction) => {
      return errorHandler.withBoundary(
        { plugin: "EmojiThief", command: interaction.commandName },
        async () => {
          if (!interaction.isMessageContextMenuCommand()) return;
          if (interaction.commandName !== COMMAND_NAME) return;
          await handleGetAsset(interaction);
        }
      );
    };

    client.on("interactionCreate", _interactionListener);
    console.log("[EmojiThief] ✅ Ready — right-click any message → Apps → Steal Emoji / Sticker");
  },

  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
    console.log("[EmojiThief] 🔌 Disabled");
  },

  async onUnload(_client) {
    console.log("[EmojiThief] 🛑 Unloaded");
  },

  async healthCheck() {
    return { ok: true, details: "Stateless — always healthy" };
  },
};