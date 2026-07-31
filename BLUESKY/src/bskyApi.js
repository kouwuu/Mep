/**
 * BLUESKY/src/bskyApi.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Thin wrapper around Bluesky's public AT Protocol API.
 * No authentication required for public data.
 *
 * Base: https://public.api.bsky.app/xrpc/
 *
 * Key endpoints used:
 *   app.bsky.actor.getProfile   → resolve handle → DID + display info
 *   app.bsky.feed.getAuthorFeed → latest posts for a DID
 */

"use strict";

const axios = require("axios");

const BASE = "https://public.api.bsky.app/xrpc";

const CLIENT = axios.create({
  baseURL: BASE,
  timeout: 12_000,
  headers: {
    "User-Agent": "Mep-Discord-Bot/1.0 (Bluesky plugin)",
    Accept: "application/json",
  },
});

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Extract a Bluesky handle or DID from various input formats:
 *   https://bsky.app/profile/someone.bsky.social
 *   https://bsky.app/profile/did:plc:xxxx
 *   @someone.bsky.social
 *   someone.bsky.social
 *   did:plc:xxxx
 *
 * Returns the raw handle/DID string (no leading @), or null if unrecognised.
 * @param {string} input
 * @returns {string|null}
 */
function extractHandle(input) {
  if (!input) return null;
  const trimmed = input.trim();

  // Full bsky.app URL  →  extract whatever is after /profile/
  const urlMatch = trimmed.match(/bsky\.app\/profile\/([^/?#\s]+)/i);
  if (urlMatch) return urlMatch[1];

  // DID
  if (/^did:[a-z]+:[a-zA-Z0-9._:-]+$/.test(trimmed)) return trimmed;

  // @handle or bare handle
  const bare = trimmed.replace(/^@/, "");
  if (/^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+$/.test(bare)) {
    return bare;
  }

  return null;
}

/**
 * @typedef {Object} ActorProfile
 * @property {string}      did
 * @property {string}      handle
 * @property {string}      displayName
 * @property {string|null} avatarUrl
 * @property {string|null} description
 */

/**
 * Resolve a handle (or DID) to a full profile.
 * @param {string} handleOrDid
 * @returns {Promise<ActorProfile>}
 */
async function fetchProfile(handleOrDid) {
  const { data } = await CLIENT.get("app.bsky.actor.getProfile", {
    params: { actor: handleOrDid },
  });

  return {
    did:         data.did,
    handle:      data.handle,
    displayName: data.displayName || data.handle,
    avatarUrl:   data.avatar ?? null,
    description: data.description ?? null,
  };
}

/**
 * @typedef {Object} FeedPost
 * @property {string}      uri          - AT-URI  (at://did:plc:xxx/app.bsky.feed.post/rkey)
 * @property {string}      cid
 * @property {string}      authorDid
 * @property {string}      authorHandle
 * @property {string}      authorName
 * @property {string|null} authorAvatar
 * @property {string}      text
 * @property {string}      createdAt    - ISO timestamp
 * @property {string}      webUrl       - https://bsky.app/profile/handle/post/rkey
 * @property {string[]}    imageUrls    - up to 4 image fullsize URLs (may be empty)
 * @property {Object|null} video        - video info {url, thumbnail, aspectRatio} or null
 * @property {boolean}     isRepost     - true when this feed item is a repost
 * @property {boolean}     isReply      - true when the post is a reply to another
 */

/**
 * Fetch the latest posts (author feed) for a DID.
 * Returns up to `limit` posts, newest first.
 * Excludes replies by default (they tend to be noisy for subscriptions).
 *
 * @param {string}  did
 * @param {number}  [limit=20]
 * @param {boolean} [includeReplies=false]
 * @returns {Promise<FeedPost[]>}
 */
async function fetchAuthorFeed(did, limit = 20, includeReplies = false) {
  const { data } = await CLIENT.get("app.bsky.feed.getAuthorFeed", {
    params: {
      actor:  did,
      limit,
      filter: includeReplies ? "posts_and_author_threads" : "posts_no_replies",
    },
  });

  const posts = [];

  for (const item of data.feed ?? []) {
    const post   = item.post;
    const record = post?.record;
    if (!record || record.$type !== "app.bsky.feed.post") continue;

    const isRepost = !!item.reason && item.reason.$type === "app.bsky.feed.defs#reasonRepost";
    const isReply  = !!(record.reply);

    // Collect media from embed (if any)
    const imageUrls = [];
    let video = null;
    const embed = post.embed;
    if (embed) {
      // images embed
      if (embed.$type === "app.bsky.embed.images#view") {
        for (const img of embed.images ?? []) {
          if (img.fullsize) imageUrls.push(img.fullsize);
        }
      }
      // video embed
      else if (embed.$type === "app.bsky.embed.video#view") {
        video = {
          url:         embed.playlist ?? null,
          thumbnail:   embed.thumbnail ?? null,
          aspectRatio: embed.aspectRatio ?? null,
        };
      }
      // external link embed with thumbnail (skip — not an image/video post)
      // record embed (quote post) — also skip media extraction
    }

    // Derive web URL from URI: at://did/app.bsky.feed.post/rkey
    const rkey   = post.uri.split("/").pop();
    const webUrl = `https://bsky.app/profile/${post.author.handle}/post/${rkey}`;

    posts.push({
      uri:          post.uri,
      cid:          post.cid,
      authorDid:    post.author.did,
      authorHandle: post.author.handle,
      authorName:   post.author.displayName || post.author.handle,
      authorAvatar: post.author.avatar ?? null,
      text:         record.text ?? "",
      createdAt:    record.createdAt ?? new Date().toISOString(),
      webUrl,
      imageUrls,
      video,
      isRepost,
      isReply,
    });
  }

  return posts;
}

module.exports = { extractHandle, fetchProfile, fetchAuthorFeed };
