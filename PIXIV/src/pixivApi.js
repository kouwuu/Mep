/**
 * PIXIV/src/pixivApi.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Thin wrapper around Pixiv's public AJAX API.
 * No login required for basic public artwork data.
 *
 * Key endpoints:
 *  - GET /ajax/user/:userId                       → user profile info
 *  - GET /ajax/user/:userId/profile/all           → all illust/manga IDs
 *  - GET /ajax/illust/:illustId                   → single illust detail
 *
 * Pixiv requires the Referer header to be set to https://www.pixiv.net/
 * and a browser-like User-Agent, otherwise it returns 403.
 */

"use strict";

const axios = require("axios");

const BASE = "https://www.pixiv.net";

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Referer: "https://www.pixiv.net/",
  "Accept-Language": "en-US,en;q=0.9",
  Accept: "application/json",
};

/**
 * Extract a numeric Pixiv user ID from various input formats:
 *  - https://www.pixiv.net/en/users/12345678
 *  - https://www.pixiv.net/users/12345678
 *  - pixiv.net/users/12345678
 *  - 12345678  (plain ID)
 *
 * Returns null if unable to parse.
 * @param {string} input
 * @returns {string|null}
 */
function extractUserId(input) {
  if (!input) return null;

  // Try URL patterns first
  const urlMatch = input.match(/pixiv\.net\/(?:en\/)?users\/(\d+)/i);
  if (urlMatch) return urlMatch[1];

  // Plain numeric ID
  const numMatch = input.match(/^\d+$/);
  if (numMatch) return input.trim();

  return null;
}

/**
 * Fetch basic user profile info (name, avatar, etc.).
 * @param {string} userId
 * @returns {Promise<{userId: string, name: string, profileImageUrl: string|null}>}
 */
async function fetchUserProfile(userId) {
  const url = `${BASE}/ajax/user/${userId}`;
  const { data } = await axios.get(url, { headers: HEADERS, timeout: 10_000 });

  if (data.error) throw new Error(`Pixiv API error: ${data.message}`);

  const body = data.body;
  return {
    userId: String(body.userId ?? userId),
    name: body.name ?? `User ${userId}`,
    profileImageUrl: body.imageBig ?? body.image ?? null,
  };
}

/**
 * Fetch all illust/manga IDs for a user (sorted newest first by ID desc).
 * Returns an array of illust ID strings (most-recent-first order).
 * @param {string} userId
 * @returns {Promise<string[]>}
 */
async function fetchUserIllustIds(userId) {
  const url = `${BASE}/ajax/user/${userId}/profile/all`;
  const { data } = await axios.get(url, { headers: HEADERS, timeout: 10_000 });

  if (data.error) throw new Error(`Pixiv API error: ${data.message}`);

  const illusts = data.body?.illusts ?? {};
  const manga   = data.body?.manga   ?? {};

  // Merge both and sort numerically descending (highest ID = newest)
  const ids = [
    ...Object.keys(illusts),
    ...Object.keys(manga),
  ];
  ids.sort((a, b) => Number(b) - Number(a));

  return ids;
}

/**
 * Fetch detail for a single illustration.
 * @param {string} illustId
 * @returns {Promise<IllustDetail>}
 *
 * @typedef {Object} IllustDetail
 * @property {string}   id
 * @property {string}   title
 * @property {string}   description
 * @property {string}   url              - direct URL to illust page
 * @property {string|null} thumbnailUrl  - first page thumbnail (proxied)
 * @property {string}   authorId
 * @property {string}   authorName
 * @property {string[]} tags
 * @property {number}   pageCount
 * @property {string}   createDate      - ISO date string
 * @property {number}   xRestrict       - 0 = all ages, 1 = R-18, 2 = R-18G
 * @property {'illust'|'manga'|'ugoira'} type
 * @property {Object|null} ugoiraInfo   - for type='ugoira': {originalSrc, mime}
 * @property {string[]} pageUrls        - array of all page image URLs
 */
async function fetchIllustDetail(illustId) {
  const url = `${BASE}/ajax/illust/${illustId}`;
  const { data } = await axios.get(url, { headers: HEADERS, timeout: 10_000 });

  if (data.error) throw new Error(`Pixiv API error: ${data.message}`);

  const b = data.body;

  // Thumbnail: Pixiv serves images from i.pximg.net with a strict referer check,
  // so direct embedding in Discord will fail. We proxy through the public
  // img-master endpoint using a workaround — redirect it to the `thumb` size.
  // Discord's embed image loader does NOT send a Referer header that matches,
  // so instead we use the publicly accessible "c/250x250_80_a2/img-master" path
  // which still requires the Referer on direct load. For Discord embeds we
  // use the embed url and set the author icon separately.
  //
  // Simplest reliable approach: link to the illust page and show the thumbnail
  // via the /c/250x250 CDN path (no direct download needed — Discord's embed
  // will try to load it; NSFW images may be gated by Pixiv's own CDN).
  const thumb = b.urls?.regular ?? b.urls?.small ?? b.urls?.thumb ?? null;

  const typeMap = { 0: "illust", 1: "manga", 2: "ugoira" };
  const illustType = typeMap[b.illustType] ?? "illust";

  // For ugoira (animated), try to get the animation source
  let ugoiraInfo = null;
  if (illustType === "ugoira" && b.urls?.original) {
    ugoiraInfo = {
      originalSrc: b.urls.original,
      mime: "image/gif", // Pixiv ugoira are typically served as zip of frames, but thumbnail may be gif
    };
  }

  // Collect all page URLs (for multi-page posts)
  const pageUrls = [];
  const pageCount = b.pageCount ?? 1;
  
  if (pageCount > 1) {
    // Need to fetch pages endpoint for multi-page works
    try {
      const pagesUrl = `${BASE}/ajax/illust/${illustId}/pages`;
      const pagesResp = await axios.get(pagesUrl, { headers: HEADERS, timeout: 10_000 });
      if (!pagesResp.data.error && pagesResp.data.body) {
        for (const page of pagesResp.data.body) {
          pageUrls.push(page.urls?.regular ?? page.urls?.original ?? page.urls?.small ?? null);
        }
      }
    } catch (err) {
      console.warn(`[Pixiv] Failed to fetch pages for ${illustId}: ${err.message}`);
      // Fallback to single thumbnail
      if (thumb) pageUrls.push(thumb);
    }
  } else {
    // Single page work
    if (thumb) pageUrls.push(thumb);
  }

  return {
    id:           String(b.id),
    title:        b.title ?? "Untitled",
    description:  (b.description ?? "").replace(/<[^>]*>/g, "").trim(),
    url:          `https://www.pixiv.net/en/artworks/${b.id}`,
    thumbnailUrl: thumb,
    authorId:     String(b.userId),
    authorName:   b.userName ?? `User ${b.userId}`,
    tags:         (b.tags?.tags ?? []).map(t => t.tag).filter(Boolean),
    pageCount:    pageCount,
    createDate:   b.createDate ?? new Date().toISOString(),
    type:         illustType,
    xRestrict:    b.xRestrict ?? 0, // 0 = all ages, 1 = R-18, 2 = R-18G
    ugoiraInfo,
    pageUrls:     pageUrls.filter(Boolean),
  };
}

module.exports = { extractUserId, fetchUserProfile, fetchUserIllustIds, fetchIllustDetail };
