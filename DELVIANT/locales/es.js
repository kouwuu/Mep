/**
 * DELVIANT/locales/es.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Spanish translations for Delviant plugin.
 */

"use strict";

module.exports = {
  // Permissions
  NO_PERMISSION: "solo devs",

  // Track management
  TRACK_ADDED: "guardado **{title}** de {artist} ({platform})",
  TRACK_REMOVED: "**{title}** eliminado",
  TRACK_ALREADY_EXISTS: "**{title}** ya existe",
  TRACK_NOT_FOUND: "no encuentro **{title}**",
  TRACK_LIMIT_REACHED: "biblioteca llena ({max} máx)",

  // Library
  NO_TRACKS_IN_LIBRARY: "nada aún",
  TRACK_LIST_TITLE: "🎵 biblioteca musical",
  TRACK_LIST_FOOTER: "{count} canciones",

  // Subscriptions
  SUBSCRIBED: "{channel} suscrito a música nueva",
  UNSUBSCRIBED: "{channel} desuscrito de música",
  ALREADY_SUBSCRIBED: "ya suscrito",
  NOT_SUBSCRIBED: "no suscrito",
  SUBSCRIPTION_LIMIT_REACHED: "límite de suscripciones alcanzado ({max} máx)",
  INVALID_CHANNEL_TYPE: "el canal debe ser texto o anuncio",

  // Errors
  INVALID_URL: "url inválida (solo cloudinary o vimeo)",
  TRACK_URL_DUPLICATE: "esta url ya está en la biblioteca",
  TRACK_ADD_ERROR: "falló al agregar canción",
  UNKNOWN_SUBCOMMAND: "comando desconocido",
  TRACK_POSTED: "publicado",
};
