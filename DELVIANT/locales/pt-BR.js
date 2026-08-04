/**
 * DELVIANT/locales/pt-BR.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Brazilian Portuguese translations for Delviant plugin.
 */

"use strict";

module.exports = {
  // Permissions
  NO_PERMISSION: "só devs",

  // Track management
  TRACK_ADDED: "salvou **{title}** de {artist} ({platform})",
  TRACK_REMOVED: "**{title}** removido",
  TRACK_ALREADY_EXISTS: "**{title}** já existe",
  TRACK_NOT_FOUND: "não encontro **{title}**",
  TRACK_LIMIT_REACHED: "biblioteca cheia ({max} máx)",

  // Library
  NO_TRACKS_IN_LIBRARY: "nada ainda",
  TRACK_LIST_TITLE: "🎵 biblioteca musical",
  TRACK_LIST_FOOTER: "{count} músicas",

  // Subscriptions
  SUBSCRIBED: "{channel} inscrito em música nova",
  UNSUBSCRIBED: "{channel} desinscrito de música",
  ALREADY_SUBSCRIBED: "já inscrito",
  NOT_SUBSCRIBED: "não inscrito",
  SUBSCRIPTION_LIMIT_REACHED: "limite de inscrições alcançado ({max} máx)",
  INVALID_CHANNEL_TYPE: "o canal deve ser texto ou anúncio",

  // Errors
  INVALID_URL: "url inválida (só cloudinary ou vimeo)",
  TRACK_URL_DUPLICATE: "esta url já está na biblioteca",
  TRACK_ADD_ERROR: "falhou ao adicionar música",
  UNKNOWN_SUBCOMMAND: "comando desconhecido",
  TRACK_POSTED: "publicado",
};
