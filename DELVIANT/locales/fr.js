/**
 * DELVIANT/locales/fr.js
 * ─────────────────────────────────────────────────────────────────────────────
 * French translations for Delviant plugin.
 */

"use strict";

module.exports = {
  // Permissions
  NO_PERMISSION: "devs seulement",

  // Track management
  TRACK_ADDED: "enregistré **{title}** par {artist} ({platform})",
  TRACK_REMOVED: "**{title}** supprimé",
  TRACK_ALREADY_EXISTS: "**{title}** existe déjà",
  TRACK_NOT_FOUND: "trouve pas **{title}**",
  TRACK_LIMIT_REACHED: "bibliothèque pleine ({max} max)",

  // Library
  NO_TRACKS_IN_LIBRARY: "rien encore",
  TRACK_LIST_TITLE: "🎵 bibliothèque musicale",
  TRACK_LIST_FOOTER: "{count} morceaux",

  // Subscriptions
  SUBSCRIBED: "{channel} abonné à la nouvelle musique",
  UNSUBSCRIBED: "{channel} désabonné de la musique",
  ALREADY_SUBSCRIBED: "déjà abonné",
  NOT_SUBSCRIBED: "pas abonné",
  SUBSCRIPTION_LIMIT_REACHED: "limite d'abonnements atteinte ({max} max)",
  INVALID_CHANNEL_TYPE: "le canal doit être texte ou annonce",

  // Errors
  INVALID_URL: "url invalide (cloudinary ou vimeo seulement)",
  TRACK_URL_DUPLICATE: "cette url est déjà dans la bibliothèque",
  TRACK_ADD_ERROR: "échec de l'ajout du morceau",
  UNKNOWN_SUBCOMMAND: "commande inconnue",
  TRACK_POSTED: "publié",
};
