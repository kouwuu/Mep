/**
 * BLUESKY/src/commands.js
 */

"use strict";

const {
  SlashCommandBuilder,
  ChannelType,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

const bluesky = new SlashCommandBuilder()
  .setName("bluesky")
  .setDescription("Bluesky account subscription — deliver new posts to a channel")
  .setContexts(InteractionContextType.Guild) // only usable inside a real guild
  .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild

  .addSubcommand(sub =>
    sub
      .setName("subscribe")
      .setDescription("Subscribe to a Bluesky account and post new content to a channel")
      .addStringOption(opt =>
        opt
          .setName("account")
          .setDescription("Bluesky handle, profile URL, or DID (e.g. someone.bsky.social)")
          .setRequired(true)
      )
      .addChannelOption(opt =>
        opt
          .setName("channel")
          .setDescription("Channel to deliver posts to")
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true)
      )
  )

  .addSubcommand(sub =>
    sub
      .setName("unsubscribe")
      .setDescription("Stop following a Bluesky account in this server")
      .addStringOption(opt =>
        opt
          .setName("account")
          .setDescription("Bluesky handle, profile URL, or DID")
          .setRequired(true)
      )
  )

  .addSubcommand(sub =>
    sub
      .setName("list")
      .setDescription("Show all Bluesky subscriptions in this server")
  );

module.exports = [bluesky.toJSON()];
