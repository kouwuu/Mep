const {
  SlashCommandBuilder,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

module.exports = [
  // /locket — Main Locket command
  new SlashCommandBuilder()
    .setName("locket")
    .setDescription("Manage your Locket accoun")
    .setContexts(InteractionContextType.Guild) // only usable inside a real guild
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild

    .addSubcommand((sub) =>
      sub
        .setName("setup")
        .setDescription("[CFG] [Admin] Select channel for bot to post Locket photos")
 
        .addChannelOption((opt) =>
          opt.setName("channel")
             .setDescription("Channel to receive Locket photo")
             .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("register")
        .setDescription(" Link your Locket account to this server")
   
        .addStringOption((opt) =>
          opt.setName("email")
             .setDescription("Locket login email")
             .setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName("password")
             .setDescription("Locket password")
             .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("privacy")
        .setDescription("Hide/show your name and avatar in Discord embeds")
        .addBooleanOption((opt) =>
          opt
            .setName("show_name")
            .setDescription("true = show name | false = show as Anonymous")
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName("show_avatar")
            .setDescription("true = show avatar | false = hide avatar")
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("avatar")
        .setDescription("Set custom avatar URL for your Discord embed")
        .addStringOption((opt) =>
          opt.setName("url")
             .setDescription("Avatar image URL (leave empty to reset to Locket avatar")
             .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("nickname")
        .setDescription("Set custom display name instead of real Locket name")
        .addStringOption((opt) =>
          opt.setName("name")
             .setDescription("Name to display (leave empty to reset)")
             .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName("status")
         .setDescription("View your Locket registration status")
    )
    .addSubcommand((sub) =>
      sub.setName("unregister")
         .setDescription("Unlink your Locket account")
    ),
].map((cmd) => cmd.toJSON());