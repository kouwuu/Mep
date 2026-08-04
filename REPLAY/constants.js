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
  // DISABLED - Not reliable
  // {
  //   name: "Threads",
  //   // Matches threads.net and threads.com post/profile/share links (Meta
  //   // moved the primary domain from .net to .com in 2026, so both are
  //   // handled). Share links (/share/xxxx) are redirects and need to be
  //   // resolved to their canonical /@user/post/id form first — see
  //   // threadsHandler.js — so this rule is async like Facebook's.
  //   pattern: /https?:\/\/(?:www\.)?threads\.(?:net|com)\/[^\s<>"']*/gi,
  //   fix: null, // Handled by async threadsHandler
  //   async: true,
  // },
  {
    name: "Pixiv",
    // Matches pixiv.net artwork/member links
    pattern: /https?:\/\/(?:www\.)?pixiv\.net\/[^\s<>"']*/gi,
    fix: (url) => url.replace(/(?:www\.)?pixiv\.net/, "phixiv.net"),
  },
  {
    name: "Bilibili",
    // Matches full bilibili.com video/bangumi links
    pattern: /https?:\/\/(?:www\.)?bilibili\.com\/[^\s<>"']*/gi,
    fix: (url) => url.replace(/(?:www\.)?bilibili\.com/, "vxbilibili.com"),
  },
  {
    name: "Bilibili Short",
    // Matches b23.tv short links
    pattern: /https?:\/\/b23\.tv\/[^\s<>"']*/gi,
    fix: (url) => url.replace("b23.tv", "vxb23.tv"),
  },
  {
    name: "Bilibili TV",
    // Matches bilibili.tv (Bstar International) — a separate platform
    // from bilibili.com/b23.tv with its own backend, so none of the
    // vxbilibili-style link proxies work on it. Downloaded directly via
    // yt-dlp instead (see bilibiliTvHandler.js), same pattern as the
    // Facebook direct-download path. Premium/gated episodes can't be
    // fetched this way — those quietly fall through and the original
    // message is left untouched.
    pattern: /https?:\/\/(?:www\.)?bilibili\.tv\/[^\s<>"']*/gi,
    fix: null, // Handled by async bilibiliTvHandler
    async: true,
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