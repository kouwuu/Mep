/**
 * DELVIANT/src/urlParser.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Parse and normalize Cloudinary and Vimeo URLs for embedding.
 */

"use strict";

const { PLATFORMS, URL_PATTERNS } = require("../constants");

/**
 * Parse a video URL and return platform + embed-friendly URL.
 * Returns null if unsupported.
 *
 * @param {string} url
 * @returns {{ platform: string, embedUrl: string } | null}
 */
function parseUrl(url) {
  // Cloudinary player embed link (player.cloudinary.com/embed/?cloud_name=...&public_id=...)
  // Convert this to a direct res.cloudinary.com delivery URL first, since that's
  // the only form Discord will reliably auto-unfurl as a playable video.
  const converted = convertCloudinaryEmbedUrl(url);
  if (converted) {
    return {
      platform: PLATFORMS.CLOUDINARY,
      embedUrl: converted,
    };
  }

  // Cloudinary direct delivery link (res.cloudinary.com/.../video/upload/...)
  if (URL_PATTERNS.CLOUDINARY.test(url)) {
    return {
      platform: PLATFORMS.CLOUDINARY,
      embedUrl: normalizeCloudinaryUrl(url),
    };
  }

  // Vimeo
  const vimeoMatch = url.match(URL_PATTERNS.VIMEO);
  if (vimeoMatch) {
    const videoId = vimeoMatch[1];
    return {
      platform: PLATFORMS.VIMEO,
      embedUrl: `https://vimeo.com/${videoId}`, // Direct link for Discord embed
    };
  }

  // Unsupported platform
  return null;
}

/**
 * Convert a Cloudinary player embed URL into a direct delivery URL.
 *
 * Input:  https://player.cloudinary.com/embed/?cloud_name=X&public_id=Y
 * Output: https://res.cloudinary.com/X/video/upload/Y.mp4
 *
 * Returns null if the URL doesn't match the player embed pattern (i.e. it's
 * some other kind of URL and should fall through to the other checks in
 * parseUrl()).
 *
 * @param {string} url
 * @returns {string|null}
 */
function convertCloudinaryEmbedUrl(url) {
  if (!URL_PATTERNS.CLOUDINARY_EMBED.test(url)) {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null; // Not a valid URL at all
  }

  const cloudName = parsed.searchParams.get("cloud_name");
  const publicId = parsed.searchParams.get("public_id");

  if (!cloudName || !publicId) {
    return null; // Missing required params, can't build a delivery URL
  }

  // public_id comes through URL-decoded already via searchParams, but it may
  // still contain characters that need to stay as-is for Cloudinary's path
  // (letters, numbers, underscores, hyphens are all valid path segments).
  return `https://res.cloudinary.com/${cloudName}/video/upload/${publicId}.mp4`;
}

/**
 * Normalize Cloudinary URL to ensure it's embed-friendly.
 * Discord can embed Cloudinary videos directly if the URL is clean.
 */
function normalizeCloudinaryUrl(url) {
  // Just return the URL as-is for now
  // Cloudinary URLs like https://res.cloudinary.com/.../video/upload/...
  // Discord should auto-embed them
  return url;
}

module.exports = {
  parseUrl,
  convertCloudinaryEmbedUrl,
};