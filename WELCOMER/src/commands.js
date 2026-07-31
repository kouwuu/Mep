// Welcomer/src/commands.js

const {
  SlashCommandBuilder,
  ChannelType,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

module.exports = [
  new SlashCommandBuilder()
    .setName("welcomer")
    .setDescription("Configure custom welcome messages for new members")
    .setDefaultMemberPermissions(0) // hidden by default, permissions.js still does the real check
    .setContexts(InteractionContextType.Guild) // only usable inside a real guild
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild
    .addSubcommand((sub) =>
      sub
        .setName("channel")
        .setDescription("Set the channel for welcome messages (omit to disable)")
        .addChannelOption((opt) =>
          opt
            .setName("channel")
            .setDescription("Channel to send welcome messages in. Leave empty to disable.")
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("add")
        .setDescription("Add a custom welcome message (use {user} for mention")
        .addStringOption((opt) =>
          opt
            .setName("message")
            .setDescription('e.g. "hellu {user}" or "Welcome {user}! Check the rules"')
            .setMinLength(5)
            .setMaxLength(500)
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("remove")
        .setDescription("Remove a custom welcome message by its ID")
        .addIntegerOption((opt) =>
          opt
            .setName("id")
            .setDescription("The message ID to remove (see /welcomer list)")
            .setMinValue(1)
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("list")
        .setDescription("List all your custom welcome messages")
    ),
].map((cmd) => cmd.toJSON());
