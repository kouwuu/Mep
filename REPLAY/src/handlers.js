"use strict";

const { PLATFORM_RULES } = require("../constants");
const { getRedditVideoUrl } = require("./redditHandler");
const { getFacebookWatchUrl, getFacebookVideoDownload } = require("./facebookHandler");
// const { resolveThreadsUrl } = require("./threadsHandler"); // DISABLED - Not reliable
const { getBilibiliTvDownload } = require("./bilibiliTvHandler");

/**
 * Extract all matched URLs and their fixed counterparts from a message string.
 *
 * @param {string} content
 * @returns {Promise<{ original: string, fixed: string, name: string }[]>}
 */
async function extractMatches(content) {
  const results = [];

  for (const rule of PLATFORM_RULES) {
    // Reset lastIndex for global regex between calls
    rule.pattern.lastIndex = 0;
    const matches = [...content.matchAll(rule.pattern)];

    for (const match of matches) {
      const original = match[0];
      
      // Handle async rules (Reddit, Facebook)
      if (rule.async && rule.name === "Reddit") {
        const videoUrl = await getRedditVideoUrl(original);
        if (videoUrl) {
          results.push({ original, fixed: videoUrl, name: rule.name });
        } else {
          console.warn(`[REPLAY] Could not extract Reddit video from: ${original}`);
        }
      } else if (rule.async && rule.name === "Facebook") {
        // Prefer downloading the real video and attaching it directly —
        // more reliable than the facebed proxy, which depends on
        // Facebook's page/login-wall behavior for the specific URL shape.
        const direct = await getFacebookVideoDownload(original);
        if (direct) {
          results.push({ original, name: rule.name, attachment: direct, sourceUrl: original });
        } else {
          const watchUrl = await getFacebookWatchUrl(original);
          if (watchUrl) {
            results.push({ original, fixed: watchUrl, name: rule.name });
          } else {
            console.warn(`[REPLAY] Could not extract Facebook video from: ${original}`);
          }
        }
      // DISABLED - Threads not reliable
      // } else if (rule.async && rule.name === "Threads") {
      //   // Resolve /share/ redirect links to their canonical post URL
      //   // first, then swap the domain for the vxthreads proxy.
      //   const canonical = await resolveThreadsUrl(original);
      //   const fixed = canonical.replace(/(?:www\.)?threads\.(?:net|com)/, "vxthreads.net");
      //   results.push({ original, fixed, name: rule.name });
      } else if (rule.async && rule.name === "Bilibili TV") {
        // No link-proxy fixer exists for bilibili.tv, so download the
        // video directly via yt-dlp instead. Premium/gated episodes
        // fail extraction and are intentionally NOT pushed to results —
        // that leaves the original message (and its native Discord
        // preview) untouched rather than deleting it with nothing to
        // replace it.
        const direct = await getBilibiliTvDownload(original);
        if (direct) {
          results.push({ original, name: rule.name, attachment: direct, sourceUrl: original });
        } else {
          console.warn(`[REPLAY] Could not download bilibili.tv video (likely premium-gated): ${original}`);
        }
      } else if (rule.fix) {
        const fixed = rule.fix(original);
        results.push({ original, fixed, name: rule.name });
      }
    }
  }

  return results;
}

/**
 * Strip all matched original URLs from the content string and trim whitespace.
 *
 * @param {string} content
 * @param {{ original: string }[]} matches
 * @returns {string}
 */
function stripUrls(content, matches) {
  let result = content;
  for (const { original } of matches) {
    result = result.replace(original, "");
  }
  // Collapse multiple blank lines into one, trim edges
  return result.replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Handle an incoming message. If it contains a supported media link:
 *  1. Extract and fix the URL(s).
 *  2. Delete the original message.
 *  3. Repost with the clean layout:
 *
 *  [Remaining text if any]
 *
 *  **[Source](<fixed_url>)** <@DiscordUser>
 *  fixed_url
 *
 * The plain fixed_url on its own line is what triggers the Discord embed.
 * The masked [Source] link above it gives a clean label without a bare URL.
 *
 * @param {import("discord.js").Message} message
 */
async function onMessage(message) {
  if (message.author.bot) return;
  if (!message.guild) return;

  const matches = await extractMatches(message.content);
  
  // Don't proceed if no URLs were successfully converted
  // This prevents deleting the original message when extraction fails
  if (!matches.length) return;

  console.log(`[REPLAY] Found ${matches.length} match(es) from ${message.author.username}`);

  const first = matches[0];

  // Strip the original URL(s) from the message body
  const remaining = stripUrls(message.content, matches);

  const userMention = `<@${message.author.id}>`;
  let output;
  let files;

  if (first.attachment) {
    // Direct-download case (currently Facebook): no "fixed" URL to embed —
    // the video itself is attached, so the Source line links back to the
    // original post instead.
    console.log(`[REPLAY] Attaching downloaded ${first.name} video (${first.attachment.buffer.length} bytes)`);
    output = remaining
      ? `${remaining}\n\n**[Source](<${first.sourceUrl}>)** ${userMention}`
      : `**[Source](<${first.sourceUrl}>)** ${userMention}`;
    files = [{ attachment: first.attachment.buffer, name: first.attachment.filename }];
  } else {
    const { fixed } = first;
    console.log(`[REPLAY] Converting ${first.name}: ${first.original} -> ${fixed}`);
    // The plain fixed URL on its own line is what Discord embeds.
    output = remaining
      ? `${remaining}\n\n${userMention}\n${fixed}`
      : `${userMention}\n${fixed}`;
  }

  // Delete the original message first (requires Manage Messages permission).
  // If delete fails we still send the repost — the original will just linger.
  await message.delete().catch((err) => {
    console.warn(`[REPLAY] Could not delete message ${message.id}: ${err.message}`);
  });

  // Post the clean repost in the same channel.
  await message.channel.send({ content: output, files }).catch((err) => {
    console.error(`[REPLAY] Failed to send repost in ${message.channel.id}: ${err.message}`);
  });

  console.log(`[REPLAY] Reposted ${matches[0].name} link from ${message.author.username} in #${message.channel.name}`);
}

module.exports = { onMessage };