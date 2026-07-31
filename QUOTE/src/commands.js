"use strict";

const { 
  ContextMenuCommandBuilder, 
  ApplicationCommandType,
  ApplicationIntegrationType,
  InteractionContextType 
} = require("discord.js");

module.exports = [
  new ContextMenuCommandBuilder()
    .setName("Quote This Message")
    .setType(ApplicationCommandType.Message)
    // Enable cross-server usage via app authorization
    .setIntegrationTypes(
      ApplicationIntegrationType.GuildInstall,  // Can be installed to guilds
      ApplicationIntegrationType.UserInstall    // Can be added to user profiles
    )
    .setContexts(
      InteractionContextType.Guild,        // Can be used in guilds
      InteractionContextType.BotDM,        // Can be used in bot DMs
      InteractionContextType.PrivateChannel // Can be used in DMs/group DMs
    )
    .toJSON(),
];
