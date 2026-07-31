/**
 * PIXIV/src/commands.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Slash command definition for /pixiv
 */

"use strict";

const {
  SlashCommandBuilder,
  ChannelType,
  InteractionContextType,
  ApplicationIntegrationType,
} = require("discord.js");

const pixiv = new SlashCommandBuilder()
  .setName("pixiv")
  .setDescription("Pixiv artist subscription — get new posts delivered to a channel")
  .setContexts(InteractionContextType.Guild) // only usable inside a real guild
  .setIntegrationTypes(ApplicationIntegrationType.GuildInstall) // only usable when installed to the guild

  // ── /pixiv subscribe ──────────────────────────────────────────────────────
  .addSubcommand(sub =>
    sub
      .setName("subscribe")
      .setDescription("Subscribe to a Pixiv artist and post new works to a channel")
      .addStringOption(opt =>
        opt
          .setName("artist")
          .setDescription("Artist profile URL or numeric Pixiv user ID")
          .setRequired(true)
      )
      .addChannelOption(opt =>
        opt
          .setName("channel")
          .setDescription("Channel to post new works in")
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true)
      )
      .addBooleanOption(opt =>
        opt
          .setName("filter_nsfw")
          .setDescription("Filter out R-18/NSFW content (default: false - allow all)")
          .setRequired(false)
      )
  )

  // ── /pixiv unsubscribe ────────────────────────────────────────────────────
  .addSubcommand(sub =>
    sub
      .setName("unsubscribe")
      .setDescription("Stop following a Pixiv artist in this server")
      .addStringOption(opt =>
        opt
          .setName("artist")
          .setDescription("Artist profile URL or numeric Pixiv user ID")
          .setRequired(true)
      )
  )

  // ── /pixiv list ───────────────────────────────────────────────────────────
  .addSubcommand(sub =>
    sub
      .setName("list")
      .setDescription("Show all Pixiv subscriptions in this server")
  )

  // ── /pixiv trace ──────────────────────────────────────────────────────────
  .addSubcommand(sub =>
    sub
      .setName("trace")
      .setDescription("Fetch and post ALL historical works from a Pixiv artist")
      .addStringOption(opt =>
        opt
          .setName("artist")
          .setDescription("Artist profile URL or numeric Pixiv user ID")
          .setRequired(true)
      )
      .addChannelOption(opt =>
        opt
          .setName("channel")
          .setDescription("Channel to post all works in")
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true)
      )
      .addIntegerOption(opt =>
        opt
          .setName("limit")
          .setDescription("Maximum number of posts to trace (default: all)")
          .setMinValue(1)
          .setMaxValue(500)
          .setRequired(false)
      )
      .addBooleanOption(opt =>
        opt
          .setName("fast")
          .setDescription("Use fast mode (2s delays instead of 3s)")
          .setRequired(false)
      )
  );

module.exports = [pixiv.toJSON()];
