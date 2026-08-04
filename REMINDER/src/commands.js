const {
  SlashCommandBuilder,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

module.exports = [
  new SlashCommandBuilder()
    .setName("reminder")
    .setDescription("⏰ Set a message for the future")
    .setContexts(InteractionContextType.Guild) // only usable inside a real guild
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild

    // /reminder add — opens a modal, no options here
    .addSubcommand((sub) =>
      sub
        .setName("add")
        .setDescription("Create a new reminder (opens a form)")
    )

    // /reminder config — browse + edit/delete existing reminders
    .addSubcommand((sub) =>
      sub
        .setName("config")
        .setDescription("Edit, adjust or delete an existing reminder")
    )

    // /reminder remove — quick delete by title
    .addSubcommand((sub) =>
      sub
        .setName("remove")
        .setDescription("Delete a reminder")
        .addStringOption((opt) =>
          opt
            .setName("title")
            .setDescription("Title of reminder to delete")
            .setRequired(true)
        )
    )

    // /reminder list — read-only view
    .addSubcommand((sub) =>
      sub
        .setName("list")
        .setDescription("View your pending reminders")
    )

    .toJSON(),
];