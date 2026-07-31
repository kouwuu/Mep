const {
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

/**
 * Exported so deploy-all-commands.js can pick this up automatically.
 * This is a Message Context Menu command — it appears under
 * Right-click message → Apps → "Steal Emoji / Sticker"
 */
const commands = [
  new ContextMenuCommandBuilder()
    .setName("Steal Emoji / Sticker")
    .setType(ApplicationCommandType.Message)
    .setContexts(InteractionContextType.Guild) // only usable inside a real guild
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall), // only usable when installed to the guild
];

module.exports = { commands };
