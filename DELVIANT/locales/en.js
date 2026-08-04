/**
 * DELVIANT/locales/en.js
 * ─────────────────────────────────────────────────────────────────────────────
 * English translations for Delviant plugin.
 */

"use strict";

module.exports = {
  // Permissions
  NO_PERMISSION: "devs only",

  // Track management
  TRACK_ADDED: "saved **{title}** by {artist} ({platform})",
  TRACK_REMOVED: "**{title}** removed",
  TRACK_ALREADY_EXISTS: "**{title}** already exists",
  TRACK_NOT_FOUND: "can't find **{title}**",
  TRACK_LIMIT_REACHED: "library full ({max} max)",

  // Library
  NO_TRACKS_IN_LIBRARY: "nothing here yet",
  NO_TRACKS_AVAILABLE: "all tracks on cooldown — try again later (24h per server)",
  TRACK_LIST_TITLE: "🎵 music library",
  TRACK_LIST_FOOTER: "{count} tracks",

  // Subscriptions
  SUBSCRIBED: "{channel} subscribed to latest music",
  UNSUBSCRIBED: "{channel} unsubscribed from music",
  ALREADY_SUBSCRIBED: "already subscribed",
  NOT_SUBSCRIBED: "not subscribed",
  SUBSCRIPTION_LIMIT_REACHED: "subscription limit reached ({max} max)",
  INVALID_CHANNEL_TYPE: "channel must be text or announcement",
  SUBSCRIBE_PREMIUM_ONLY: "✨ **channel subscriptions are for supporters only!**\n\nfree users can still use `/delviant play`, `/delviant latest`, and `/delviant random` manually.\n\nsupporters get:\n• unlimited shuffles per day\n• auto-posting to subscribed channels\n• priority access to new tracks",

  // Premium features & limits
  SHUFFLE_LIMIT_REACHED: "⏱️ you've reached your daily shuffle limit ({limit}/day). try again in {remaining}.\n\n✨ **supporters get unlimited shuffles!**",

  // Errors
  INVALID_URL: "invalid url (cloudinary or vimeo only)",
  TRACK_URL_DUPLICATE: "this url is already in the library",
  TRACK_ADD_ERROR: "failed to add track",
  UNKNOWN_SUBCOMMAND: "unknown command",
  TRACK_POSTED: "posted",
};
