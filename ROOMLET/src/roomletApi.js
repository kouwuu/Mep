/**
 * ROOMLET/src/roomletApi.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Thin wrapper around Roomlet's public feed API.
 * No authentication required for public data.
 *
 * Base: https://koregous.vercel.app/api/feed/latest
 *
 * Key endpoints used:
 *   /api/feed/latest                    → get latest collections
 *   /api/feed/latest?category=<slug>    → filter by category
 *   /api/feed/latest?creator=<username> → filter by creator
 */

"use strict";

const axios = require("axios");

const BASE_URL = process.env.ROOMLET_API_URL || "https://koregous.vercel.app/api/feed/latest";

const CLIENT = axios.create({
  timeout: parseInt(process.env.ROOMLET_API_TIMEOUT_MS) || 30_000, // 30s default, configurable
  headers: {
    "User-Agent": "Mep-Discord-Bot/1.0 (Roomlet plugin)",
    Accept: "application/json",
    // Force fresh responses, bypass intermediary caches
    "Cache-Control": "no-cache, no-store, must-revalidate",
    "Pragma": "no-cache",
    "Expires": "0",
  },
});

// ── Type Definitions ──────────────────────────────────────────────────────────

/**
 * @typedef {Object} RoomletFeedItem
 * @property {string} id
 * @property {string} title
 * @property {string} section_url
 * @property {string} thumbnail_url
 * @property {string[]} images - Array of all image URLs in the collection
 * @property {number} image_count - Total number of images
 * @property {Object} category
 * @property {string} category.id
 * @property {string} category.name
 * @property {string} category.slug
 * @property {string} category.icon
 * @property {Object} creator
 * @property {string} creator.username
 * @property {string} creator.display_name
 * @property {string|null} creator.avatar_url
 * @property {string} published_at - ISO timestamp
 * @property {boolean} is_nsfw
 * @property {number} view_count
 */

/**
 * @typedef {Object} RoomletFeedResponse
 * @property {RoomletFeedItem[]} items
 * @property {string} [cursor]
 * @property {boolean} has_more
 */

// ── Helper Functions ──────────────────────────────────────────────────────────

/**
 * Extract category slug from various input formats:
 *   photography
 *   #photography
 *   https://koregous.vercel.app/gallery?category=photography
 *
 * @param {string} input
 * @returns {string|null}
 */
function extractCategory(input) {
  if (!input) return null;
  const trimmed = input.trim();

  // URL format
  const urlMatch = trimmed.match(/category=([a-z-]+)/i);
  if (urlMatch) return urlMatch[1].toLowerCase();

  // Remove # prefix if present
  const bare = trimmed.replace(/^#/, "").toLowerCase();
  
  // Validate slug format (alphanumeric + hyphens)
  if (/^[a-z][a-z0-9-]*$/.test(bare)) {
    return bare;
  }

  return null;
}

/**
 * Extract creator username from various input formats:
 *   johndoe
 *   @johndoe
 *   https://koregous.vercel.app/johndoe
 *
 * @param {string} input
 * @returns {string|null}
 */
function extractCreator(input) {
  if (!input) return null;
  const trimmed = input.trim();

  // URL format
  const urlMatch = trimmed.match(/koregous\.vercel\.app\/([a-zA-Z0-9_-]+)/i);
  if (urlMatch) return urlMatch[1];

  // Remove @ prefix if present
  const bare = trimmed.replace(/^@/, "");
  
  // Validate username format
  if (/^[a-zA-Z0-9_-]+$/.test(bare)) {
    return bare;
  }

  return null;
}

// ── API Functions ─────────────────────────────────────────────────────────────

/**
 * Fetch the latest collections from Roomlet feed.
 * 
 * @param {Object} [options]
 * @param {string} [options.category] - Filter by category slug
 * @param {string} [options.creator] - Filter by creator username
 * @param {string} [options.since] - ISO timestamp for items published after this time
 * @param {number} [options.limit=20] - Max items to return
 * @param {boolean} [options.bustCache=false] - Add cache-busting parameter
 * @param {number} [options._retryCount=0] - Internal retry counter
 * @returns {Promise<RoomletFeedItem[]>}
 */
async function fetchFeed(options = {}) {
  const params = new URLSearchParams();
  
  if (options.category) params.append("category", options.category);
  if (options.creator) params.append("creator", options.creator);
  if (options.since) params.append("since", options.since);
  params.append("limit", String(options.limit || 20));
  
  // Cache busting: add timestamp to force fresh response
  if (options.bustCache) {
    params.append("_t", Date.now().toString());
  }

  const url = params.toString() ? `${BASE_URL}?${params.toString()}` : BASE_URL;
  const maxRetries = parseInt(process.env.ROOMLET_API_MAX_RETRIES) || 2;
  const retryCount = options._retryCount || 0;
  
  try {
    // Add unique request ID header to bypass aggressive proxy caches
    const requestId = `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const { data } = await CLIENT.get(url, {
      headers: {
        "X-Request-ID": requestId,
        "X-Cache-Bust": Date.now().toString(),
      }
    });
    return data.items || [];
  } catch (error) {
    const isTimeout = error.code === 'ECONNABORTED' || error.message.includes('timeout');
    const shouldRetry = isTimeout && retryCount < maxRetries;
    
    if (shouldRetry) {
      const delay = Math.min(1000 * Math.pow(2, retryCount), 8000); // exponential backoff, max 8s
      console.warn(`[Roomlet API] Timeout (attempt ${retryCount + 1}/${maxRetries + 1}), retrying in ${delay}ms...`);
      await new Promise(resolve => setTimeout(resolve, delay));
      return fetchFeed({ ...options, _retryCount: retryCount + 1 });
    }
    
    console.error("[Roomlet API] Fetch error:", error.message);
    throw new Error(`Failed to fetch Roomlet feed: ${error.message}`);
  }
}

/**
 * Verify a category exists and get its display name.
 * Returns null if category doesn't exist.
 * 
 * @param {string} slug
 * @returns {Promise<{slug: string, name: string}|null>}
 */
async function verifyCategory(slug) {
  try {
    const items = await fetchFeed({ category: slug, limit: 1 });
    if (items.length > 0) {
      return {
        slug: items[0].category.slug,
        name: items[0].category.name,
      };
    }
    // No items but might be valid category, return optimistic result
    return { slug, name: slug };
  } catch {
    return null;
  }
}

/**
 * Verify a creator exists and get their display name.
 * Returns null if creator doesn't exist or has no public collections.
 * 
 * @param {string} username
 * @returns {Promise<{username: string, displayName: string, avatarUrl: string|null}|null>}
 */
async function verifyCreator(username) {
  try {
    const items = await fetchFeed({ creator: username, limit: 1 });
    if (items.length > 0) {
      return {
        username: items[0].creator.username,
        displayName: items[0].creator.display_name,
        avatarUrl: items[0].creator.avatar_url,
      };
    }
    return null;
  } catch {
    return null;
  }
}

module.exports = {
  extractCategory,
  extractCreator,
  fetchFeed,
  verifyCategory,
  verifyCreator,
};
