/**
 * DELVIANT/constants.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Constants and configuration for the Delviant plugin.
 */

"use strict";

module.exports = {
  // Command name (used in command registration)
  COMMAND_NAME: "delviant",

  // Spotify playlist URL
  SPOTIFY_PLAYLIST_URL: "https://open.spotify.com/playlist/5GITRUaKWSym17VQsNxeze?si=f3098f551b3b4d53",

  // Supported platforms
  PLATFORMS: {
    CLOUDINARY: "cloudinary",
    VIMEO: "vimeo",
    UNKNOWN: "unknown",
  },

  // Embed colors
  EMBED_COLOR: 0x7B68EE, // Electric blue (medium slate blue - purple shade)

  // Limits
  MAX_TRACKS: 500,
  MAX_SUBSCRIPTIONS_PER_GUILD: 10,
  
  // Premium feature limits
  MAX_SHUFFLES_FREE: 15,  // Daily shuffle limit for free users (rolling 24h window)
  // MAX_SHUFFLES_PREMIUM: unlimited (no limit enforced)

  // URL patterns
  URL_PATTERNS: {
    // Direct delivery URL, e.g. res.cloudinary.com/<cloud_name>/video/upload/<public_id>
    CLOUDINARY: /cloudinary\.com\/[^/]+\/video\/upload\//i,
    // Player embed URL, e.g. player.cloudinary.com/embed/?cloud_name=X&public_id=Y
    // Matched separately so urlParser can convert it to a direct delivery URL
    // before the CLOUDINARY pattern above even sees it.
    CLOUDINARY_EMBED: /player\.cloudinary\.com\/embed\//i,
    VIMEO: /vimeo\.com\/(\d+)/i,
  },
};