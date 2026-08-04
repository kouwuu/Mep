/**
 * DELVIANT/src/commands.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Slash command definitions for /delviant.
 */

"use strict";

const { 
  SlashCommandBuilder, 
  PermissionFlagBits,
  ApplicationIntegrationType,
  InteractionContextType 
} = require("discord.js");
const { COMMAND_NAME } = require("../constants");

module.exports = [
  new SlashCommandBuilder()
    .setName(COMMAND_NAME)
    .setDescription("Discover curated music from @delviant's collection")
    .addSubcommand((sub) =>
      sub
        .setName("play")
        .setDescription("Play a specific track by title")
        .addStringOption((opt) =>
          opt
            .setName("title")
            .setDescription("Track title")
            .setRequired(true)
            .setAutocomplete(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("random")
        .setDescription("Play a random track from the library")
    )
    .addSubcommand((sub) =>
      sub
        .setName("latest")
        .setDescription("Play the most recently added track")
    )
    .addSubcommand((sub) =>
      sub
        .setName("list")
        .setDescription("View the full playlist on Spotify")
    )
    .addSubcommand((sub) =>
      sub
        .setName("subscribe")
        .setDescription("Subscribe a channel to receive latest delviant posts")
        .addChannelOption((opt) =>
          opt
            .setName("channel")
            .setDescription("Channel to subscribe (defaults to current channel)")
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("unsubscribe")
        .setDescription("Unsubscribe a channel from delviant auto-posts")
        .addChannelOption((opt) =>
          opt
            .setName("channel")
            .setDescription("Channel to unsubscribe (defaults to current channel)")
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("add")
        .setDescription("[DEV] Add a new track to the library")
        .addStringOption((opt) =>
          opt
            .setName("url")
            .setDescription("Cloudinary or Vimeo URL")
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName("title")
            .setDescription("Track title")
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName("artist")
            .setDescription("Artist name (defaults to your username)")
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("remove")
        .setDescription("[DEV] Remove a track from the library")
        .addStringOption((opt) =>
          opt
            .setName("title")
            .setDescription("Track title to remove")
            .setRequired(true)
            .setAutocomplete(true)
        )
    )
    .setDefaultMemberPermissions(null)
    // Enable cross-server usage via app authorization
    .setIntegrationTypes(
      ApplicationIntegrationType.GuildInstall,  // Can be installed to guilds
      ApplicationIntegrationType.UserInstall    // Can be added to user profiles
    )
    .setContexts(
      InteractionContextType.Guild,        // Can be used in guilds
      InteractionContextType.BotDM,        // Can be used in bot DMs
      InteractionContextType.PrivateChannel // Can be used in DMs/group DMs
    ),
];
