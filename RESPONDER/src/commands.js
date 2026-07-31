const {
  SlashCommandBuilder,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

module.exports = [
  new SlashCommandBuilder()
    .setName("responder")
    .setDescription("auto-replies that watch for words")
    .setContexts(InteractionContextType.Guild) // only usable inside a real guild
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild
    .addSubcommand((sub) =>
      sub
        .setName("add")
        .setDescription("teach Mep a new trigger")
        .addStringOption((opt) =>
          opt
            .setName("trigger")
            .setDescription("the word or phrase to watch for")
            .setRequired(true)
            .setMaxLength(100)
        )
        .addStringOption((opt) =>
          opt
            .setName("matchmode")
            .setDescription("how strict the match should be")
            .setRequired(true)
            .addChoices(
              { name: "exact — message must match exactly", value: "exact" },
              { name: "contains — trigger appears anywhere", value: "contains" },
              { name: "startswith — message starts with trigger", value: "startswith" }
            )
        )
    )
    .addSubcommand((sub) =>
      sub.setName("remove").setDescription("pick a responder to remove")
    )
    .addSubcommand((sub) =>
      sub.setName("config").setDescription("pick a responder to edit")
    )
    .addSubcommand((sub) =>
      sub.setName("reset").setDescription("wipe every responder in this server")
    )
    .toJSON(),
];
