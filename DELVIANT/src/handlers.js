/**
 * DELVIANT/src/handlers.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Command handlers for /delviant subcommands.
 */

"use strict";

const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType } = require("discord.js");
const { isBotDeveloper, isExempt } = require("../../core/permissions");
const db = require("./database");
const { parseUrl } = require("./urlParser");
const { MAX_TRACKS, MAX_SUBSCRIPTIONS_PER_GUILD, MAX_SHUFFLES_FREE, SPOTIFY_PLAYLIST_URL } = require("../constants");
const loc = require("../locales/en"); // TODO: support multi-language

/**
 * Get human-readable time until shuffle limit resets.
 * @param {string} guildId - Guild ID (null for DMs)
 * @param {string} userId - User ID
 * @returns {string} - e.g. "4h 23m" or "45m"
 */
function getShuffleResetTime(guildId, userId) {
  const now = Math.floor(Date.now() / 1000);
  const shuffleKey = guildId || `user:${userId}`;
  const cutoff = now - (24 * 60 * 60);
  
  // Get oldest shuffle in current 24h window
  const row = db.raw()
    .prepare(`
      SELECT shuffled_at 
      FROM shuffle_uses 
      WHERE shuffle_key = @shuffleKey AND shuffled_at > @cutoff
      ORDER BY shuffled_at ASC
      LIMIT 1
    `)
    .get({ shuffleKey, cutoff });
  
  if (!row) return "24h"; // Shouldn't happen but safe fallback
  
  const resetAt = row.shuffled_at + (24 * 60 * 60);
  const secondsUntilReset = resetAt - now;
  
  const hours = Math.floor(secondsUntilReset / 3600);
  const minutes = Math.floor((secondsUntilReset % 3600) / 60);
  
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

/**
 * Main interaction handler for /delviant commands.
 */
async function handleInteraction(interaction) {
  // Handle button interactions FIRST (they don't have options/subcommands)
  if (interaction.isButton()) {
    return handleButton(interaction);
  }

  // Handle autocomplete requests
  if (interaction.isAutocomplete()) {
    return handleAutocomplete(interaction);
  }

  // Get subcommand for chat input commands
  const subcommand = interaction.options.getSubcommand();

  // Route to appropriate subcommand handler
  switch (subcommand) {
    case "add":
      return handleAdd(interaction);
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
 * Handle button interactions (shuffle button).
 */
async function handleButton(interaction) {
  if (interaction.customId !== "delviant_shuffle") return;

  const guildId = interaction.guildId;
  const userId = interaction.user.id;
  const isPremium = interaction.member ? isExempt(interaction.member) : false;
  
  // Check daily shuffle limit for free users
  if (!isPremium && db.hasReachedShuffleLimit(guildId, userId, MAX_SHUFFLES_FREE)) {
    const remaining = getShuffleResetTime(guildId, userId);
    return interaction.reply({
      content: loc.SHUFFLE_LIMIT_REACHED
        ?.replace("{limit}", MAX_SHUFFLES_FREE)
        ?.replace("{remaining}", remaining) ||
        `⏱️ You've reached your daily shuffle limit (${MAX_SHUFFLES_FREE}/day). Try again in ${remaining}.`,
      ephemeral: true,
    });
  }
  
  const track = db.getRandomTrackWithCooldown(guildId, userId, 24);
  
  if (!track) {
    return interaction.reply({
      content: loc.NO_TRACKS_AVAILABLE || "All tracks on cooldown! Try again later.",
      ephemeral: true,
    });
  }

  // Log the play
  db.logTrackPlay(track.id, guildId, interaction.channel?.id, userId);

  // Record post for cooldown tracking (works for both servers and DMs)
  db.recordTrackPost(track.id, guildId, userId);
  
  // Record shuffle use for daily limit tracking (free users only)
  if (!isPremium) {
    db.recordShuffleUse(guildId, userId);
  }

  // Create shuffle button
  const shuffleButton = new ButtonBuilder()
    .setCustomId("delviant_shuffle")
    .setLabel("🔀 Shuffle")
    .setStyle(ButtonStyle.Secondary);

  const row = new ActionRowBuilder().addComponents(shuffleButton);

  // Update the existing message with the new track (keeps same message, avoids spam)
  await interaction.update({
    content: `${track.title} – ${track.artist}\n\n${track.url}`,
    components: [row],
  });
}

/**
 * Handle autocomplete for track titles.
 */
async function handleAutocomplete(interaction) {
  const focusedValue = interaction.options.getFocused().toLowerCase();
  const tracks = db.listTracks();

  const filtered = tracks
    .filter((t) => t.title.toLowerCase().includes(focusedValue))
    .slice(0, 25)
    .map((t) => ({ name: `${t.title} - ${t.artist}`, value: t.title }));

  return interaction.respond(filtered);
}

/**
 * /delviant add <url> <title> <artist>
 * Dev only. Add a new track to the library with automatic URL optimization.
 */
async function handleAdd(interaction) {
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

  // Use direct URL without optimization - Discord auto-play requires clean URLs
  const trackUrl = parsed.embedUrl;

  // Add to database
  const result = db.addTrack({
    url: trackUrl,
    title,
    artist,
    platform: parsed.platform,
  });

  if (!result.ok) {
    if (result.error === 'duplicate_url') {
      return interaction.reply({
        content: loc.TRACK_URL_DUPLICATE || "⚠️ This URL is already in the library.",
        ephemeral: true,
      });
    }
    return interaction.reply({
      content: loc.TRACK_ADD_ERROR || "❌ Failed to add track to library.",
      ephemeral: true,
    });
  }

  await interaction.reply({
    content: loc.TRACK_ADDED
      .replace("{title}", title)
      .replace("{artist}", artist)
      .replace("{platform}", parsed.platform),
    ephemeral: true,
  });

  // Auto-post to subscribed channels
  await notifySubscribedChannels(interaction.client, { url: trackUrl, title, artist });
}

/**
 * /delviant play <title>
 * Play a specific track by title.
 * Works across guilds and in DMs. No cooldown - specific requests are always allowed.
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

  // Log the play
  db.logTrackPlay(
    track.id,
    interaction.guildId,
    interaction.channelId,
    interaction.user.id
  );

  // Record post for cooldown tracking (doesn't affect this play, but tracks for random)
  if (interaction.guildId) {
    db.recordTrackPost(track.id, interaction.guildId);
  }

  await interaction.reply({
    content: `${track.title} – ${track.artist}\n\n${track.url}`,
  });
}

/**
 * /delviant random
 * Play a random track from the library with a shuffle button.
 * Works across guilds and in DMs.
 * Uses per-server cooldown in guilds, per-user cooldown in DMs (24h).
 * Free users: 6 shuffles per day. Supporters: Unlimited.
 */
async function handleRandom(interaction) {
  const guildId = interaction.guildId;
  const userId = interaction.user.id;
  const isPremium = interaction.member ? isExempt(interaction.member) : false;
  
  // Check daily shuffle limit for free users
  if (!isPremium && db.hasReachedShuffleLimit(guildId, userId, MAX_SHUFFLES_FREE)) {
    const remaining = getShuffleResetTime(guildId, userId);
    return interaction.reply({
      content: loc.SHUFFLE_LIMIT_REACHED
        ?.replace("{limit}", MAX_SHUFFLES_FREE)
        ?.replace("{remaining}", remaining) ||
        `⏱️ You've reached your daily shuffle limit (${MAX_SHUFFLES_FREE}/day). Try again in ${remaining}.\n\n✨ **Supporters get unlimited shuffles!**`,
      ephemeral: true,
    });
  }
  
  const track = db.getRandomTrackWithCooldown(guildId, userId, 24);

  if (!track) {
    return interaction.reply({
      content: loc.NO_TRACKS_AVAILABLE || "All tracks on cooldown! Try again later.",
      ephemeral: true,
    });
  }

  // Log the play
  db.logTrackPlay(track.id, guildId, interaction.channelId, userId);

  // Record post for cooldown tracking (works for both servers and DMs)
  db.recordTrackPost(track.id, guildId, userId);
  
  // Record shuffle use for daily limit tracking (free users only)
  if (!isPremium) {
    db.recordShuffleUse(guildId, userId);
  }

  await postTrackWithShuffle(interaction, track);
}

/**
 * /delviant latest
 * Play the most recently added track.
 * Works across guilds and in DMs. No cooldown - specific requests are always allowed.
 */
async function handleLatest(interaction) {
  const track = db.getLatestTrack();

  if (!track) {
    return interaction.reply({
      content: loc.NO_TRACKS_IN_LIBRARY,
      ephemeral: true,
    });
  }

  // Log the play
  db.logTrackPlay(
    track.id,
    interaction.guildId,
    interaction.channelId,
    interaction.user.id
  );

  // Record post for cooldown tracking (doesn't affect this play, but tracks for random)
  if (interaction.guildId) {
    db.recordTrackPost(track.id, interaction.guildId);
  }

  await interaction.reply({
    content: `${track.title} – ${track.artist}\n\n${track.url}`,
  });
}

/**
 * /delviant list
 * Send the Spotify playlist link.
 */
async function handleList(interaction) {
  return interaction.reply({
    content: SPOTIFY_PLAYLIST_URL,
    ephemeral: true,
  });
}

/**
 * /delviant subscribe [channel]
 * Subscribe a channel to auto-posts of latest tracks.
 * Premium only - free users cannot subscribe channels.
 */
async function handleSubscribe(interaction) {
  const guildId = interaction.guildId;
  
  // Check premium status - subscribe is premium-only
  if (!isExempt(interaction.member)) {
    return interaction.reply({
      content: loc.SUBSCRIBE_PREMIUM_ONLY ||
        "✨ **Channel subscriptions are for supporters only!**\n\n" +
        "Free users can still use `/delviant play`, `/delviant latest`, and `/delviant random` manually.\n\n" +
        "Supporters get:\n• Unlimited shuffles per day\n• Auto-posting to subscribed channels\n• Priority access to new tracks",
      ephemeral: true,
    });
  }
  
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
          console.error(`[Delviant] Failed to post track ${track.title}:`, error.message);
        }
      }
    }
  }
}

/**
 * /delviant unsubscribe [channel]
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
 * /delviant remove <title>
 * Dev only. Remove a track from the library.
 */
async function handleRemove(interaction) {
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
 * Post a track with a shuffle button for random playback.
 */
async function postTrackWithShuffle(interaction, track) {
  const shuffleButton = new ButtonBuilder()
    .setCustomId("delviant_shuffle")
    .setLabel("🔀 Shuffle")
    .setStyle(ButtonStyle.Secondary);

  const row = new ActionRowBuilder().addComponents(shuffleButton);

  await interaction.reply({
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
      console.error(`[Delviant] Failed to notify channel ${sub.channel_id}:`, error.message);
    }
  }
}

module.exports = {
  handleInteraction,
};