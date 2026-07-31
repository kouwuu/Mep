// ColorRoles/src/commands.js
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

module.exports = [
  new SlashCommandBuilder()
    .setName("colorroles")
    .setDescription("Manage the color role picker")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setContexts(InteractionContextType.Guild) // only usable inside a real guild
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild
    .addSubcommand((sub) =>
      sub
        .setName("setup")
        .setDescription("Post the two color role embeds in this channel (creates roles if needed)")
    )
    .toJSON(),
];
