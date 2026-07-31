/**
 * MEOWSIC/src/commands.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Slash command definitions for /music.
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
    .setDescription("Manage and play your music video library")
    .addSubcommand((sub) =>
      sub
        .setName("upload")
        .setDescription("Upload a new track from file (dev only)")
        .addAttachmentOption((opt) =>
          opt
            .setName("file")
            .setDescription("Audio/video file to upload")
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
            .setDescription("Artist name (default: you)")
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName("notify")
            .setDescription("Notify all subscribed channels (default: true)")
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("add")
        .setDescription("Add a new track from URL (dev only)")
        .addStringOption((opt) =>
          opt
            .setName("url")
            .setDescription("Video URL (Cloudinary or Vimeo)")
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
            .setDescription("Artist name (default: you)")
            .setRequired(false)
        )
    )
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
        .setDescription("Show all tracks in the library")
    )
    .addSubcommand((sub) =>
      sub
        .setName("subscribe")
        .setDescription("Subscribe a channel to receive latest music posts")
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
        .setDescription("Unsubscribe a channel from music auto-posts")
        .addChannelOption((opt) =>
          opt
            .setName("channel")
            .setDescription("Channel to unsubscribe (defaults to current channel)")
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("remove")
        .setDescription("Remove a track from the library (dev only)")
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
