/**
 * MEOWSIC/constants.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Constants and configuration for the Meowsic plugin.
 */

"use strict";

module.exports = {
  // Command name (used in command registration)
  COMMAND_NAME: "music",

  // Supported platforms
  PLATFORMS: {
    CLOUDINARY: "cloudinary",
    VIMEO: "vimeo",
    UNKNOWN: "unknown",
  },

  // Embed colors
  EMBED_COLOR: 0xFF69B4, // Hot pink for music vibes

  // Limits
  MAX_TRACKS: 500,
  MAX_SUBSCRIPTIONS_PER_GUILD: 10,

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