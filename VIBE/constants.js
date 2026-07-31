 "use strict";

// ---------------------------------------------------------------------------
// Emoji config
// From the screenshot: emoji name "loveit", ID 1516425552959901706
// ---------------------------------------------------------------------------
const LOVEIT_EMOJI_NAME = "loveit";
const LOVEIT_EMOJI_ID   = "1516425552959901706";

// ---------------------------------------------------------------------------
// Reaction threshold — including Mep's own reaction
// A song needs only 2 reactions total (including the bot's own) to be preserved.
// ---------------------------------------------------------------------------
const MIN_REACTIONS = 2;

// ---------------------------------------------------------------------------
// Music link patterns
// ---------------------------------------------------------------------------
const MUSIC_PATTERNS = [
  // Spotify — tracks, albums, playlists, episodes
  /https?:\/\/(?:open\.)?spotify\.com\/(?:track|album|playlist|episode|artist)\/[A-Za-z0-9]+/i,

  // YouTube Music only — music.youtube.com (excludes regular youtube.com and youtu.be)
  /https?:\/\/music\.youtube\.com\/[^\s]+/i,

  // SoundCloud — /user/track-slug, /user/sets/playlist-slug, or on.soundcloud.com short links
  /https?:\/\/(?:(?:www\.)?soundcloud\.com\/[A-Za-z0-9_-]+\/(?:sets\/)?[A-Za-z0-9_-]+|on\.soundcloud\.com\/[A-Za-z0-9]+)/i,

  // Apple Music
  /https?:\/\/(?:music\.apple\.com|itunes\.apple\.com)\/[a-z]{2}\/(?:album|playlist|song|music-video)\/[^\s]+/i,
];

module.exports = {
  LOVEIT_EMOJI_NAME,
  LOVEIT_EMOJI_ID,
  MIN_REACTIONS,
  MUSIC_PATTERNS,
};
