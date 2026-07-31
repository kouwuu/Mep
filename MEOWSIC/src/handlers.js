/**
 * MEOWSIC/src/handlers.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Command handlers for /music subcommands.
 */

"use strict";

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType } = require("discord.js");
const { isBotDeveloper } = require("../../core/permissions");
const db = require("./database");
const { parseUrl } = require("./urlParser");
const { EMBED_COLOR, MAX_TRACKS, MAX_SUBSCRIPTIONS_PER_GUILD } = require("../constants");
const loc = require("../locales/en"); // TODO: support multi-language

/**
 * Main interaction handler for /music commands.
 */
async function handleInteraction(interaction) {
  const subcommand = interaction.options.getSubcommand();

  // Handle button interactions
  if (interaction.isButton()) {
    return handleButton(interaction);
  }

  // Handle autocomplete requests
  if (interaction.isAutocomplete()) {
    return handleAutocomplete(interaction, subcommand);
  }

  // Route to appropriate subcommand handler
  switch (subcommand) {
    case "add":
      return handleAdd(interaction);
    case "upload":
      return handleUpload(interaction);
    case "play":
      return handlePlay(interaction);
    case "random":
      return handleRandom(interaction);
    case "latest":
      return handleLatest(interaction);
    case "list":
      return handleList(interaction);
    case "subscribe":
      return handleSubscribe(interaction);
    case "unsubscribe":
      return handleUnsubscribe(interaction);
    case "remove":
      return handleRemove(interaction);
    default:
      return interaction.reply({
        content: loc.UNKNOWN_SUBCOMMAND,
        ephemeral: true,
      });
  }
}

/**
 * Handle button interactions.
 */
async function handleButton(interaction) {
  if (interaction.customId === "music_shuffle") {
    const track = db.getRandomTrack();
    
    if (!track) {
      return interaction.reply({
        content: loc.NO_TRACKS_IN_LIBRARY,
        ephemeral: true,
      });
    }

    // Acknowledge button click
    await interaction.deferUpdate();

    // Post new random track with shuffle button
    await postTrackWithShuffle(interaction.channel, track);
  }
}

/**
 * Handle autocomplete for track titles.
 */
async function handleAutocomplete(interaction, subcommand) {
  const focusedValue = interaction.options.getFocused().toLowerCase();
  const tracks = db.listTracks();

  const filtered = tracks
    .filter((t) => t.title.toLowerCase().includes(focusedValue))
    .slice(0, 25)
    .map((t) => ({ name: `${t.title} - ${t.artist}`, value: t.title }));

  return interaction.respond(filtered);
}

/**
 * /music add <url> <title> <artist>
 * Dev only. Add a new track to the library.
 */
async function handleAdd(interaction) {
  // Check bot developer permissions
  if (!isBotDeveloper(interaction.user.id)) {
    return interaction.reply({
      content: loc.NO_PERMISSION,
      ephemeral: true,
    });
  }

  const url = interaction.options.getString("url");
  const title = interaction.options.getString("title");
  const artist = interaction.options.getString("artist") || interaction.user.username;

  // Check if track limit reached
  const count = db.countTracks();
  if (count >= MAX_TRACKS) {
    return interaction.reply({
      content: loc.TRACK_LIMIT_REACHED.replace("{max}", MAX_TRACKS),
      ephemeral: true,
    });
  }

  // Check if track already exists
  if (db.trackExists(title)) {
    return interaction.reply({
      content: loc.TRACK_ALREADY_EXISTS.replace("{title}", title),
      ephemeral: true,
    });
  }

  // Parse and validate URL
  const parsed = parseUrl(url);
  if (!parsed) {
    return interaction.reply({
      content: loc.INVALID_URL,
      ephemeral: true,
    });
  }

  // Add to database
  db.addTrack({
    url: parsed.embedUrl,
    title,
    artist,
    platform: parsed.platform,
  });

  // Reply to user
  await interaction.reply({
    content: loc.TRACK_ADDED
      .replace("{title}", title)
      .replace("{artist}", artist)
      .replace("{platform}", parsed.platform),
    ephemeral: true,
  });

  // Auto-post to subscribed channels
  await notifySubscribedChannels(interaction.client, { url: parsed.embedUrl, title, artist });
}

/**
 * /music upload <file> <title> <artist> <notify>
 * Dev only. Upload a track (placeholder - not implemented yet).
 */
async function handleUpload(interaction) {
  return interaction.reply({
    content: loc.UPLOAD_NOT_IMPLEMENTED,
    ephemeral: true,
  });
}

/**
 * /music play <title>
 * Play a specific track by title.
 */
async function handlePlay(interaction) {
  const title = interaction.options.getString("title");
  const track = db.getTrack(title);

  if (!track) {
    return interaction.reply({
      content: loc.TRACK_NOT_FOUND.replace("{title}", title),
      ephemeral: true,
    });
  }

  await postTrack(interaction, track);
}

/**
 * /music random
 * Play a random track from the library with a shuffle button.
 */
async function handleRandom(interaction) {
  const track = db.getRandomTrack();

  if (!track) {
    return interaction.reply({
      content: loc.NO_TRACKS_IN_LIBRARY,
      ephemeral: true,
    });
  }

  await postTrackWithShuffle(interaction, track);
}

/**
 * /music latest
 * Play the most recently added track.
 */
async function handleLatest(interaction) {
  const track = db.getLatestTrack();

  if (!track) {
    return interaction.reply({
      content: loc.NO_TRACKS_IN_LIBRARY,
      ephemeral: true,
    });
  }

  await postTrack(interaction, track);
}

/**
 * /music list
 * Show all tracks in the library.
 */
async function handleList(interaction) {
  const tracks = db.listTracks();

  if (tracks.length === 0) {
    return interaction.reply({
      content: loc.NO_TRACKS_IN_LIBRARY,
      ephemeral: true,
    });
  }

  // Build paginated list (max 10 per page for now, simple version)
  const list = tracks
    .slice(0, 25) // Show first 25
    .map((t, i) => `${i + 1}. **${t.title}** by ${t.artist} (${t.platform})`)
    .join("\n");

  const embed = new EmbedBuilder()
    .setTitle(loc.TRACK_LIST_TITLE)
    .setDescription(list)
    .setColor(EMBED_COLOR)
    .setFooter({ text: loc.TRACK_LIST_FOOTER.replace("{count}", tracks.length) });

  return interaction.reply({ embeds: [embed], ephemeral: true });
}

/**
 * /music subscribe [channel]
 * Subscribe a channel to auto-posts of latest tracks.
 */
async function handleSubscribe(interaction) {
  const guildId = interaction.guildId;
  const channelOption = interaction.options.getChannel("channel");
  const targetChannel = channelOption || interaction.channel;
  const channelId = targetChannel.id;

  // Validate channel type (must be text-based)
  if (channelOption && channelOption.type !== ChannelType.GuildText && channelOption.type !== ChannelType.GuildAnnouncement) {
    return interaction.reply({
      content: loc.INVALID_CHANNEL_TYPE,
      ephemeral: true,
    });
  }

  // Check subscription limit
  const count = db.countSubscriptions(guildId);
  if (count >= MAX_SUBSCRIPTIONS_PER_GUILD) {
    return interaction.reply({
      content: loc.SUBSCRIPTION_LIMIT_REACHED.replace("{max}", MAX_SUBSCRIPTIONS_PER_GUILD),
      ephemeral: true,
    });
  }

  // Check if already subscribed
  if (db.isSubscribed(guildId, channelId)) {
    return interaction.reply({
      content: loc.ALREADY_SUBSCRIBED,
      ephemeral: true,
    });
  }

  db.addSubscription(guildId, channelId);

  // Reply to user first
  await interaction.reply({
    content: loc.SUBSCRIBED.replace("{channel}", `<#${channelId}>`),
    ephemeral: true,
  });

  // Post 10 most recent tracks to the subscribed channel
  const recentTracks = db.listTracks().slice(0, 10);
  if (recentTracks.length > 0) {
    const channel = await interaction.client.channels.fetch(channelId);
    if (channel && channel.isTextBased()) {
      for (const track of recentTracks) {
        try {
          await channel.send({
            content: `${track.title} – ${track.artist}\n\n${track.url}`,
          });
        } catch (error) {
          console.error(`[Meowsic] Failed to post track ${track.title}:`, error.message);
        }
      }
    }
  }
}

/**
 * /music unsubscribe [channel]
 * Unsubscribe a channel from auto-posts.
 */
async function handleUnsubscribe(interaction) {
  const guildId = interaction.guildId;
  const channelOption = interaction.options.getChannel("channel");
  const targetChannel = channelOption || interaction.channel;
  const channelId = targetChannel.id;

  if (!db.isSubscribed(guildId, channelId)) {
    return interaction.reply({
      content: loc.NOT_SUBSCRIBED,
      ephemeral: true,
    });
  }

  db.removeSubscription(guildId, channelId);

  return interaction.reply({
    content: loc.UNSUBSCRIBED.replace("{channel}", `<#${channelId}>`),
    ephemeral: true,
  });
}

/**
 * /music remove <title>
 * Dev only. Remove a track from the library.
 */
async function handleRemove(interaction) {
  // Check bot developer permissions
  if (!isBotDeveloper(interaction.user.id)) {
    return interaction.reply({
      content: loc.NO_PERMISSION,
      ephemeral: true,
    });
  }

  const title = interaction.options.getString("title");

  if (!db.trackExists(title)) {
    return interaction.reply({
      content: loc.TRACK_NOT_FOUND.replace("{title}", title),
      ephemeral: true,
    });
  }

  db.removeTrack(title);

  return interaction.reply({
    content: loc.TRACK_REMOVED.replace("{title}", title),
    ephemeral: true,
  });
}

/**
 * Post a track as plain text with an auto-unfurled video link.
 *
 * IMPORTANT — two things had to be true to get the video to actually unfurl:
 *   1. It can't go through interaction.reply() / webhook responses — that path
 *      goes through the interactions API, not a normal channel message, and link
 *      previews often silently fail to generate on it. So we send the real track
 *      via channel.send() instead, and use interaction.reply() only for a quiet
 *      ephemeral ack (avoids "This interaction failed.").
 *   2. The message can't carry an `embeds` array alongside the bare URL — once a
 *      message already has embed data attached, Discord's crawler treats it as
 *      already resolved and won't generate a second unfurl for the plain URL.
 *      So no EmbedBuilder here — title/artist are just plain text above the link.
 */
async function postTrack(interaction, track) {
  // Quietly acknowledge the interaction (avoids "interaction failed" on Discord's end)
  await interaction.reply({
    content: loc.TRACK_POSTED ?? "🎶 Posted!",
    ephemeral: true,
  });

  // Single plain-content message: "Title – Artist", blank line, bare URL.
  // No embeds array — that's what lets the crawler unfurl the video.
  await interaction.channel.send({
    content: `${track.title} – ${track.artist}\n\n${track.url}`,
  });
}

/**
 * Post a track with a shuffle button for random playback.
 */
async function postTrackWithShuffle(interactionOrChannel, track) {
  // Create shuffle button
  const shuffleButton = new ButtonBuilder()
    .setCustomId("music_shuffle")
    .setLabel("🔀 Shuffle")
    .setStyle(ButtonStyle.Secondary);

  const row = new ActionRowBuilder().addComponents(shuffleButton);

  // If it's an interaction, reply first
  if (interactionOrChannel.isCommand && interactionOrChannel.isCommand()) {
    await interactionOrChannel.reply({
      content: loc.TRACK_POSTED ?? "🎶 Posted!",
      ephemeral: true,
    });
  }

  // Get the channel to send to
  const channel = interactionOrChannel.channel || interactionOrChannel;

  // Post track with shuffle button
  await channel.send({
    content: `${track.title} – ${track.artist}\n\n${track.url}`,
    components: [row],
  });
}

/**
 * Notify all subscribed channels about a new track.
 */
async function notifySubscribedChannels(client, track) {
  const subscriptions = db.getAllSubscriptions();

  for (const sub of subscriptions) {
    try {
      const channel = await client.channels.fetch(sub.channel_id);
      if (channel && channel.isTextBased()) {
        await channel.send({
          content: `${track.title} – ${track.artist}\n\n${track.url}`,
        });
      }
    } catch (error) {
      console.error(`[Meowsic] Failed to notify channel ${sub.channel_id}:`, error.message);
    }
  }
}

module.exports = {
  handleInteraction,
};