const {
  SlashCommandBuilder,
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  PermissionFlagsBits,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");
const { MIN_TRIGGER_AFTER, MAX_TRIGGER_AFTER, MAX_CONTENT_LENGTH } = require("../constants");

const slashCommands = [
  new SlashCommandBuilder()
    .setName("sticky")
    .setDescription("Keep a message pinned to the bottom of the chat")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(InteractionContextType.Guild) // only usable inside a real guild
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild
    .addSubcommand((sub) =>
      sub
        .setName("create")
        .setDescription("Create or replace the sticky message in this channel")
        .addStringOption((opt) =>
          opt
            .setName("text")
            .setDescription("What the sticky message should say")
            .setRequired(true)
            .setMaxLength(MAX_CONTENT_LENGTH)
        )
        .addIntegerOption((opt) =>
          opt
            .setName("after")
            .setDescription("Repost after this many new messages (default 4)")
            .setMinValue(MIN_TRIGGER_AFTER)
            .setMaxValue(MAX_TRIGGER_AFTER)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("from")
        .setDescription("Stickify an existing message (works on bot messages too)")
        .addStringOption((opt) =>
          opt
            .setName("message")
            .setDescription("Message ID or message link")
            .setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName("after")
            .setDescription("Repost after this many new messages (default 4)")
            .setMinValue(MIN_TRIGGER_AFTER)
            .setMaxValue(MAX_TRIGGER_AFTER)
        )
    )
    .addSubcommand((sub) =>
      sub.setName("remove").setDescription("Remove the sticky message from this channel")
    )
    .addSubcommand((sub) =>
      sub.setName("pause").setDescription("Pause the sticky without deleting it")
    )
    .addSubcommand((sub) =>
      sub.setName("resume").setDescription("Resume a paused sticky")
    )
    .addSubcommand((sub) =>
      sub
        .setName("interval")
        .setDescription("Change how many messages trigger a repost")
        .addIntegerOption((opt) =>
          opt
            .setName("after")
            .setDescription("Repost after this many new messages")
            .setRequired(true)
            .setMinValue(MIN_TRIGGER_AFTER)
            .setMaxValue(MAX_TRIGGER_AFTER)
        )
    )
    .addSubcommand((sub) =>
      sub.setName("info").setDescription("Show the sticky status for this channel")
    )
    .addSubcommand((sub) =>
      sub.setName("list").setDescription("List every sticky message in this server")
    )
    .toJSON(),
];

const contextMenuCommands = [
  new ContextMenuCommandBuilder()
    .setName("Make Sticky")
    .setType(ApplicationCommandType.Message)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(InteractionContextType.Guild) // only usable inside a real guild
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild
    .toJSON(),
];

module.exports = {
  commands: [...slashCommands, ...contextMenuCommands],
};
