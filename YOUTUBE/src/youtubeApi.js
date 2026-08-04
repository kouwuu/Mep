/**
 * YOUTUBE/src/youtubeApi.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Thin wrapper around YouTube Data API v3.
 * Requires YOUTUBE_API_KEY in .env
 *
 * API Docs: https://developers.google.com/youtube/v3/docs
 *
 * Key endpoints used:
 *   channels.list → resolve handle/URL → channel ID + metadata
 *   search.list   → latest videos from a channel
 */

"use strict";

const axios = require("axios");

const API_KEY = process.env.YOUTUBE_API_KEY;
const BASE = "https://www.googleapis.com/youtube/v3";

if (!API_KEY) {
  console.warn("[YouTube] YOUTUBE_API_KEY not set in .env — plugin will fail to poll");
}

const CLIENT = axios.create({
  baseURL: BASE,
  timeout: 15_000,
  headers: {
    "User-Agent": "Mep-Discord-Bot/1.0 (YouTube plugin)",
    Accept: "application/json",
  },
});

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Extract YouTube channel identifier from various input formats:
 *   https://www.youtube.com/channel/UC...
 *   https://www.youtube.com/@username
 *   https://youtube.com/c/CustomName
 *   @username
 *   UC... (raw channel ID)
 *
 * Returns { type: 'id'|'handle'|'custom', value: string } or null
 * @param {string} input
 * @returns {{type: string, value: string}|null}
 */
function parseChannelInput(input) {
  if (!input) return null;
  const trimmed = input.trim();

  // Channel ID format: UC followed by 22 chars
  if (/^UC[a-zA-Z0-9_-]{22}$/.test(trimmed)) {
    return { type: "id", value: trimmed };
  }

  // URL: youtube.com/channel/UC...
  let match = trimmed.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{22})/i);
  if (match) return { type: "id", value: match[1] };

  // URL: youtube.com/@handle
  match = trimmed.match(/youtube\.com\/@([a-zA-Z0-9_.-]+)/i);
  if (match) return { type: "handle", value: `@${match[1]}` };

  // URL: youtube.com/c/CustomName or youtube.com/user/Username
  match = trimmed.match(/youtube\.com\/(?:c|user)\/([a-zA-Z0-9_-]+)/i);
  if (match) return { type: "custom", value: match[1] };

  // Handle format: @username
  if (/^@[a-zA-Z0-9_.-]+$/.test(trimmed)) {
    return { type: "handle", value: trimmed };
  }

  // Legacy username or custom URL (no @)
  if (/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
    return { type: "custom", value: trimmed };
  }

  return null;
}

/**
 * @typedef {Object} ChannelInfo
 * @property {string}      id           - Channel ID (UC...)
 * @property {string}      title        - Channel name
 * @property {string|null} description
 * @property {string|null} thumbnailUrl
 * @property {string|null} customUrl    - @handle if available
 */

/**
 * Resolve a channel identifier (handle, custom name, or ID) to full channel info.
 * @param {string} input
 * @returns {Promise<ChannelInfo>}
 */
async function fetchChannelInfo(input) {
  const parsed = parseChannelInput(input);
  if (!parsed) throw new Error("Invalid YouTube channel format");

  let channelId = null;

  if (parsed.type === "id") {
    channelId = parsed.value;
  } else if (parsed.type === "handle") {
    // Use the forHandle parameter for direct handle lookup (more reliable than search)
    // Handle should be in format @username
    try {
      const { data } = await CLIENT.get("/channels", {
        params: {
          key: API_KEY,
          part: "snippet",
          forHandle: parsed.value.replace(/^@/, ""), // Remove @ prefix for API call
        },
      });

      if (!data.items || data.items.length === 0) {
        throw new Error("Channel not found");
      }

      // Return early with the full channel info
      const channel = data.items[0];
      const snippet = channel.snippet;

      return {
        id:           channel.id,
        title:        snippet.title,
        description:  snippet.description || null,
        thumbnailUrl: snippet.thumbnails?.default?.url || null,
        customUrl:    snippet.customUrl || null,
      };
    } catch (err) {
      // If forHandle fails, fall through to search method
      if (err.response?.status !== 404) {
        throw err;
      }
    }
    
    // Fallback: use search
    const { data } = await CLIENT.get("/search", {
      params: {
        key: API_KEY,
        part: "snippet",
        type: "channel",
        q: parsed.value,
        maxResults: 1,
      },
    });

    if (!data.items || data.items.length === 0) {
      throw new Error("Channel not found");
    }

    channelId = data.items[0].snippet.channelId || data.items[0].id.channelId;
  } else {
    // For custom names, use search
    const { data } = await CLIENT.get("/search", {
      params: {
        key: API_KEY,
        part: "snippet",
        type: "channel",
        q: parsed.value,
        maxResults: 1,
      },
    });

    if (!data.items || data.items.length === 0) {
      throw new Error("Channel not found");
    }

    channelId = data.items[0].snippet.channelId || data.items[0].id.channelId;
  }

  // Fetch full channel details
  const { data } = await CLIENT.get("/channels", {
    params: {
      key: API_KEY,
      part: "snippet",
      id: channelId,
    },
  });

  if (!data.items || data.items.length === 0) {
    throw new Error("Channel not found");
  }

  const channel = data.items[0];
  const snippet = channel.snippet;

  return {
    id:           channel.id,
    title:        snippet.title,
    description:  snippet.description || null,
    thumbnailUrl: snippet.thumbnails?.default?.url || null,
    customUrl:    snippet.customUrl || null,
  };
}

/**
 * @typedef {Object} Video
 * @property {string}      videoId
 * @property {string}      title
 * @property {string}      description
 * @property {string}      publishedAt  - ISO timestamp
 * @property {string}      channelId
 * @property {string}      channelTitle
 * @property {string}      thumbnailUrl
 * @property {string}      url          - https://youtube.com/watch?v=...
 */

/**
 * Fetch the latest videos from a YouTube channel.
 * Returns up to `maxResults` videos, newest first.
 *
 * @param {string} channelId
 * @param {number} [maxResults=10]
 * @returns {Promise<Video[]>}
 */
async function fetchLatestVideos(channelId, maxResults = 10) {
  const { data } = await CLIENT.get("/search", {
    params: {
      key: API_KEY,
      part: "snippet",
      channelId,
      type: "video",
      order: "date",
      maxResults,
    },
  });

  const videos = [];

  for (const item of data.items || []) {
    const snippet = item.snippet;
    const videoId = item.id.videoId;

    videos.push({
      videoId,
      title:        snippet.title,
      description:  snippet.description || "",
      publishedAt:  snippet.publishedAt,
      channelId:    snippet.channelId,
      channelTitle: snippet.channelTitle,
      thumbnailUrl: snippet.thumbnails?.high?.url || snippet.thumbnails?.medium?.url || "",
      url:          `https://www.youtube.com/watch?v=${videoId}`,
    });
  }

  return videos;
}

module.exports = {
  parseChannelInput,
  fetchChannelInfo,
  fetchLatestVideos,
};
