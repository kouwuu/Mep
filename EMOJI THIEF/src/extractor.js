const { StickerFormatType } = require("discord.js");

// ─── Regex patterns ───────────────────────────────────────────────────────────

/** Matches <:name:id> and <a:name:id> (animated) custom emojis */
const CUSTOM_EMOJI_RE = /<(a?):([^:>]+):(\d+)>/g;

/** Matches bare Tenor / Giphy GIF URLs in message content */
const GIF_URL_RE = /https?:\/\/(?:tenor\.com\/view\/[^\s>]+|media\.tenor\.com\/[^\s>]+\.gif|giphy\.com\/gifs\/[^\s>]+|i\.giphy\.com\/[^\s>]+\.gif)/gi;

// ─── CDN helpers ──────────────────────────────────────────────────────────────

const DISCORD_CDN = "https://cdn.discordapp.com";
const DISCORD_MEDIA = "https://media.discordapp.net";

/**
 * Returns the CDN URL for a custom emoji.
 * @param {string} id     Snowflake
 * @param {boolean} animated
 * @param {number} size   Power-of-two pixel size (default 256)
 */
function emojiUrl(id, animated, size = 256) {
  const ext = animated ? "gif" : "png";
  return `${DISCORD_CDN}/emojis/${id}.${ext}?size=${size}&quality=lossless`;
}

/**
 * Returns the CDN URL for a Discord sticker.
 * Lottie stickers (.json) are returned as-is; everything else as PNG/GIF.
 */
function stickerUrl(id, format) {
  switch (format) {
    case StickerFormatType.GIF:
      return `${DISCORD_MEDIA}/stickers/${id}.gif?size=320`;
    case StickerFormatType.Lottie:
      // Lottie = vector JSON — Discord serves it at this endpoint
      return `${DISCORD_CDN}/stickers/${id}.json`;
    case StickerFormatType.APNG:
    case StickerFormatType.PNG:
    default:
      return `${DISCORD_MEDIA}/stickers/${id}.png?size=320`;
  }
}

// ─── Asset types ──────────────────────────────────────────────────────────────

/**
 * @typedef {Object} Asset
 * @property {"emoji"|"sticker"|"gif"} type
 * @property {string} name     Human-readable label
 * @property {string} url      Direct CDN URL
 * @property {string} filename Suggested download filename
 * @property {boolean} animated
 * @property {boolean} lottie  True for Lottie (JSON) stickers
 */

// ─── Extraction ───────────────────────────────────────────────────────────────

/**
 * Extracts all downloadable assets from a Discord Message object.
 * Returns up to MAX_ASSETS distinct assets.
 *
 * @param {import("discord.js").Message} message
 * @returns {Asset[]}
 */
function extractAssets(message) {
  const assets = [];
  const seen = new Set(); // deduplicate by url

  const add = (asset) => {
    if (seen.has(asset.url)) return;
    seen.add(asset.url);
    assets.push(asset);
  };

  // 1. Stickers (highest priority — most likely intentional)
  for (const sticker of message.stickers.values()) {
    const url = stickerUrl(sticker.id, sticker.format);
    const lottie = sticker.format === StickerFormatType.Lottie;
    const animated =
      sticker.format === StickerFormatType.GIF ||
      sticker.format === StickerFormatType.APNG;
    const ext = lottie ? "json" : animated ? "gif" : "png";

    add({
      type: "sticker",
      name: sticker.name,
      url,
      filename: `sticker_${sticker.name}_${sticker.id}.${ext}`,
      animated,
      lottie,
    });
  }

  // 2. Custom emojis in message content
  const content = message.content ?? "";
  for (const match of content.matchAll(CUSTOM_EMOJI_RE)) {
    const [, a, name, id] = match;
    const animated = a === "a";
    const url = emojiUrl(id, animated);
    add({
      type: "emoji",
      name,
      url,
      filename: `emoji_${name}_${id}.${animated ? "gif" : "png"}`,
      animated,
      lottie: false,
    });
  }

  // 3. Custom emojis used as reactions (visible on the message object)
  // Note: message.reactions is only populated if the message was fetched with full data
  for (const reaction of message.reactions?.cache?.values() ?? []) {
    const e = reaction.emoji;
    if (!e.id) continue; // skip standard Unicode emoji
    const animated = !!e.animated;
    const url = emojiUrl(e.id, animated);
    add({
      type: "emoji",
      name: e.name,
      url,
      filename: `emoji_${e.name}_${e.id}.${animated ? "gif" : "png"}`,
      animated,
      lottie: false,
    });
  }

  // 4. GIF attachments (e.g. uploaded .gif files)
  for (const att of message.attachments.values()) {
    if (!att.contentType?.startsWith("image/gif")) continue;
    add({
      type: "gif",
      name: att.name ?? "attachment",
      url: att.url,
      filename: att.name ?? `gif_${att.id}.gif`,
      animated: true,
      lottie: false,
    });
  }

  // 5. Tenor / Giphy GIF links embedded in message content
  for (const match of content.matchAll(GIF_URL_RE)) {
    const url = match[0];
    // Derive a clean filename from the URL slug
    const slug = url.split("/").pop().split("?")[0] || "gif";
    const filename = slug.endsWith(".gif") ? slug : `${slug}.gif`;
    add({
      type: "gif",
      name: slug,
      url,
      filename,
      animated: true,
      lottie: false,
    });
  }

  // 6. Embeds that are images (e.g. Discord inline GIF previews)
  for (const embed of message.embeds) {
    const imgUrl = embed.image?.url ?? embed.thumbnail?.url ?? "";
    if (!imgUrl) continue;
    if (!/\.(gif|png|jpg|jpeg|webp)/i.test(imgUrl)) continue;
    const ext = imgUrl.match(/\.(gif|png|jpg|jpeg|webp)/i)?.[1] ?? "png";
    const slug = embed.title ?? embed.url?.split("/").pop() ?? "image";
    add({
      type: "gif",
      name: slug,
      url: imgUrl,
      filename: `${slug.replace(/[^\w-]/g, "_")}.${ext}`,
      animated: ext === "gif",
      lottie: false,
    });
  }

  return assets.slice(0, MAX_ASSETS);
}

/** Hard cap — Discord's 10-file attachment limit, minus one for the message itself */
const MAX_ASSETS = 9;

module.exports = { extractAssets, MAX_ASSETS };
