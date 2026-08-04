const { errorHandler } = require("../core/errorHandler");
const { handleGetAsset, handleButton } = require("./src/handler");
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
        { plugin: "EmojiThief", command: interaction.commandName || interaction.customId },
        async () => {
          // Handle context menu command
          if (interaction.isMessageContextMenuCommand() && interaction.commandName === COMMAND_NAME) {
            await handleGetAsset(interaction);
            return;
          }
          
          // Handle pagination buttons
          if (interaction.isButton() && interaction.customId.startsWith('emoji_')) {
            await handleButton(interaction);
            return;
          }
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