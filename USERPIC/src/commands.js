const { SlashCommandBuilder, ApplicationIntegrationType, InteractionContextType } = require("discord.js");

module.exports = [
  new SlashCommandBuilder()
    .setName("avatar")
    .setDescription("Show a user's avatar")
    .addUserOption(option =>
      option
        .setName("user")
        .setDescription("Whose avatar to show (defaults to you)")
        .setRequired(false)
    )
    .setIntegrationTypes(
      ApplicationIntegrationType.GuildInstall,
      ApplicationIntegrationType.UserInstall
    )
    .setContexts(
      InteractionContextType.Guild,
      InteractionContextType.BotDM,
      InteractionContextType.PrivateChannel
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("banner")
    .setDescription("Show a user's profile banner")
    .addUserOption(option =>
      option
        .setName("user")
        .setDescription("Whose banner to show (defaults to you)")
        .setRequired(false)
    )
    .setIntegrationTypes(
      ApplicationIntegrationType.GuildInstall,
      ApplicationIntegrationType.UserInstall
    )
    .setContexts(
      InteractionContextType.Guild,
      InteractionContextType.BotDM,
      InteractionContextType.PrivateChannel
    )
    .toJSON(),
];
