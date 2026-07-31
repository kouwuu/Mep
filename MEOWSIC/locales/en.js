/**
 * MEOWSIC/locales/en.js
 * ─────────────────────────────────────────────────────────────────────────────
 * English translations for Meowsic plugin.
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
  TRACK_LIST_TITLE: "🎵 music library",
  TRACK_LIST_FOOTER: "{count} tracks",

  // Subscriptions
  SUBSCRIBED: "{channel} subscribed to latest music",
  UNSUBSCRIBED: "{channel} unsubscribed from music",
  ALREADY_SUBSCRIBED: "already subscribed",
  NOT_SUBSCRIBED: "not subscribed",
  SUBSCRIPTION_LIMIT_REACHED: "subscription limit reached ({max} max)",
  INVALID_CHANNEL_TYPE: "channel must be text or announcement",

  // Errors
  INVALID_URL: "invalid url (cloudinary or vimeo only)",
  UNKNOWN_SUBCOMMAND: "unknown command",
  UPLOAD_NOT_IMPLEMENTED: "upload feature not yet implemented",
};
