/**
 * ROOMLET/src/commands.js
 */

"use strict";

const {
  SlashCommandBuilder,
  ChannelType,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

const roomlet = new SlashCommandBuilder()
  .setName("roomlet")
  .setDescription("Roomlet collection subscription — deliver new collections to a channel")
  .setContexts(InteractionContextType.Guild) // only usable inside a real guild
  .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild

  .addSubcommand(sub =>
    sub
      .setName("subscribe")
      .setDescription("Subscribe to a Roomlet category or creator")
      .addStringOption(opt =>
        opt
          .setName("type")
          .setDescription("Subscription type")
          .setRequired(true)
          .addChoices(
            { name: "Category", value: "category" },
            { name: "Creator", value: "creator" }
          )
      )
      .addStringOption(opt =>
        opt
          .setName("identifier")
          .setDescription("Category slug (e.g. photography) or creator username (e.g. @username)")
          .setRequired(true)
      )
      .addChannelOption(opt =>
        opt
          .setName("channel")
          .setDescription("Channel to deliver collections to")
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true)
      )
  )

  .addSubcommand(sub =>
    sub
      .setName("unsubscribe")
      .setDescription("Stop following a Roomlet category or creator")
      .addStringOption(opt =>
        opt
          .setName("type")
          .setDescription("Subscription type")
          .setRequired(true)
          .addChoices(
            { name: "Category", value: "category" },
            { name: "Creator", value: "creator" }
          )
      )
      .addStringOption(opt =>
        opt
          .setName("identifier")
          .setDescription("Category slug or creator username")
          .setRequired(true)
      )
  )

  .addSubcommand(sub =>
    sub
      .setName("list")
      .setDescription("Show all Roomlet subscriptions in this server")
  )
  
  .addSubcommand(sub =>
    sub
      .setName("debug")
      .setDescription("[Admin] Show subscription status and optionally reset tracking")
      .addStringOption(opt =>
        opt
          .setName("type")
          .setDescription("Subscription type")
          .setRequired(true)
          .addChoices(
            { name: "Category", value: "category" },
            { name: "Creator", value: "creator" }
          )
      )
      .addStringOption(opt =>
        opt
          .setName("identifier")
          .setDescription("Category slug or creator username")
          .setRequired(true)
      )
      .addBooleanOption(opt =>
        opt
          .setName("reset")
          .setDescription("Reset tracking to fetch all recent items on next poll")
          .setRequired(false)
      )
  );

module.exports = [roomlet.toJSON()];
