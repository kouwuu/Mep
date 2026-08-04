/**
 * DELVIANT/locales/de.js
 * ─────────────────────────────────────────────────────────────────────────────
 * German translations for Delviant plugin.
 */

"use strict";

module.exports = {
  // Permissions
  NO_PERMISSION: "nur für devs",

  // Track management
  TRACK_ADDED: "**{title}** von {artist} gespeichert ({platform})",
  TRACK_REMOVED: "**{title}** entfernt",
  TRACK_ALREADY_EXISTS: "**{title}** existiert bereits",
  TRACK_NOT_FOUND: "**{title}** nicht gefunden",
  TRACK_LIMIT_REACHED: "bibliothek voll ({max} max)",

  // Library
  NO_TRACKS_IN_LIBRARY: "noch nichts hier",
  TRACK_LIST_TITLE: "🎵 musikbibliothek",
  TRACK_LIST_FOOTER: "{count} titel",

  // Subscriptions
  SUBSCRIBED: "{channel} hat musik abonniert",
  UNSUBSCRIBED: "{channel} hat musik deabonniert",
  ALREADY_SUBSCRIBED: "bereits abonniert",
  NOT_SUBSCRIBED: "nicht abonniert",
  SUBSCRIPTION_LIMIT_REACHED: "abo-limit erreicht ({max} max)",
  INVALID_CHANNEL_TYPE: "kanal muss text oder ankündigung sein",

  // Errors
  INVALID_URL: "ungültige url (nur cloudinary oder vimeo)",
  TRACK_URL_DUPLICATE: "diese url ist bereits in der bibliothek",
  TRACK_ADD_ERROR: "fehler beim hinzufügen des titels",
  UNKNOWN_SUBCOMMAND: "unbekannter befehl",
  TRACK_POSTED: "gepostet",
};
