/**
 * YOUTUBE/src/commands.js
 */

"use strict";

const {
  SlashCommandBuilder,
  ChannelType,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

const youtube = new SlashCommandBuilder()
  .setName("youtube")
  .setDescription("YouTube channel subscription — deliver new videos to a Discord channel")
  .setContexts(InteractionContextType.Guild) // only usable inside a real guild
  .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild

  .addSubcommand(sub =>
    sub
      .setName("subscribe")
      .setDescription("Subscribe to a YouTube channel and post new videos to a Discord channel")
      .addStringOption(opt =>
        opt
          .setName("channel")
          .setDescription("YouTube channel URL, handle (@username), or channel ID (UC...)")
          .setRequired(true)
      )
      .addChannelOption(opt =>
        opt
          .setName("discord_channel")
          .setDescription("Discord channel to deliver videos to")
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true)
      )
  )

  .addSubcommand(sub =>
    sub
      .setName("unsubscribe")
      .setDescription("Stop following a YouTube channel in this server")
      .addStringOption(opt =>
        opt
          .setName("channel")
          .setDescription("YouTube channel URL, handle, or channel ID")
          .setRequired(true)
      )
  )

  .addSubcommand(sub =>
    sub
      .setName("list")
      .setDescription("Show all YouTube subscriptions in this server")
  );

module.exports = [youtube.toJSON()];
