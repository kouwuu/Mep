"use strict";

// ---------------------------------------------------------------------------
// URL fix rules — each entry matches a platform and rewrites to its
// Discord-friendly proxy equivalent.
// ---------------------------------------------------------------------------

const PLATFORM_RULES = [
  {
    name: "TikTok",
    // Matches full tiktok.com links (www or bare)
    pattern: /https?:\/\/(?:www\.)?tiktok\.com\/[^\s<>"']*/gi,
    fix: (url) => url.replace(/(?:www\.)?tiktok\.com/, "tfxktok.com"),
  },
  {
    name: "TikTok Short",
    // Matches vm.tiktok.com short links
    pattern: /https?:\/\/vm\.tiktok\.com\/[^\s<>"']*/gi,
    fix: (url) => url.replace("vm.tiktok.com", "vm.tfxktok.com"),
  },
  {
    name: "Instagram",
    // Matches instagram.com posts, reels, stories
    pattern: /https?:\/\/(?:www\.)?instagram\.com\/[^\s<>"']*/gi,
    fix: (url) => url.replace(/(?:www\.)?instagram\.com/, "kkclip.com"),
  },
  {
    name: "Facebook",
    // Matches facebook.com (bare/www./m./web.) video links AND fb.watch
    // short links - converts to facebed.com proxy (fb.watch is resolved
    // to its canonical facebook.com URL first, inside facebookHandler.js)
    pattern: /https?:\/\/(?:(?:www\.|m\.|web\.)?facebook\.com|fb\.watch)\/[^\s<>"']*/gi,
    fix: null, // Handled by async facebookHandler
    async: true,
  },
  {
    name: "YouTube Shorts",
    // Matches youtube.com/shorts/{videoId}
    pattern: /https?:\/\/(?:www\.)?youtube\.com\/shorts\/[^\s<>"']*/gi,
    fix: (url) => url.replace(/(?:www\.)?youtube\.com/, "koutube.com"),
  },
  {
    name: "Bluesky",
    // Matches bsky.app profile/post links
    pattern: /https?:\/\/bsky\.app\/[^\s<>"']*/gi,
    fix: (url) => url.replace("bsky.app", "bskye.app"),
  },
  {
    name: "Twitter/X",
    // Matches both x.com and twitter.com
    pattern: /https?:\/\/(?:www\.)?(?:twitter|x)\.com\/[^\s<>"']*/gi,
    fix: (url) => url.replace(/(?:www\.)?(?:twitter|x)\.com/, "vxtwitter.com"),
  },
];

// Reddit is DISABLED - requires OAuth approval from Reddit (bureaucratic process)
// To enable Reddit, see REDDIT_OAUTH_SETUP.md for instructions
// Note: Even with OAuth, Reddit videos have no audio due to Reddit's architecture

module.exports = { PLATFORM_RULES };