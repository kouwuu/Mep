const { ContextMenuCommandBuilder, ApplicationCommandType } = require("discord.js");

module.exports = [
  new ContextMenuCommandBuilder()
    .setName("Shazam this")
    .setType(ApplicationCommandType.Message)
    .toJSON(),
];
