/**
 * BLUESKY/src/poller.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Background polling loop — checks all subscribed Bluesky accounts for new
 * posts every POLL_INTERVAL_MS and delivers them to their configured channels.
 *
 * Per-cycle logic:
 *   1. Load all subscriptions from DB.
 *   2. Group by DID to avoid duplicate API calls when multiple guilds
 *      watch the same account.
 *   3. For each DID, fetch the author feed (newest first).
 *   4. For each subscription, find posts newer than last_post_uri.
 *   5. Post up to MAX_BURST new posts to the channel (oldest → newest).
 *   6. Persist the new last_post_uri.
 */

"use strict";

const { scheduler }      = require("../../core/Scheduler");
const db                 = require("./database");
const { fetchAuthorFeed } = require("./bskyApi");
const { EmbedBuilder }   = require("discord.js");

const POLL_INTERVAL_MS = parseInt(process.env.BLUESKY_POLL_INTERVAL_MS) || 5 * 60 * 1000;
const POST_DELAY_MS    = parseInt(process.env.BLUESKY_POST_DELAY_MS) || 3000; // 3 seconds
const MAX_BURST        = 3; // max new posts delivered per account per poll cycle
const INITIAL_POSTS    = 3; // number of recent posts to show on first subscription

// ── Embed builder ─────────────────────────────────────────────────────────────

const BSKY_BLUE = 0x0085FF;

/**
 * Build a Discord embed for a single Bluesky post.
 * @param {import('./bskyApi').FeedPost} post
 * @returns {EmbedBuilder}
 */
function buildPostEmbed(post) {
  const embed = new EmbedBuilder()
    .setColor(BSKY_BLUE)
    .setAuthor({
      name:    `${post.authorName} (@${post.authorHandle})`,
      url:     `https://bsky.app/profile/${post.authorHandle}`,
      iconURL: post.authorAvatar ?? undefined,
    })
    .setURL(post.webUrl)
    .setTimestamp(new Date(post.createdAt))
    .setFooter({
      text:    "Bluesky",
      iconURL: "https://bsky.app/static/favicon-32x32.png",
    });

  // Post body — cap at 2000 chars (Discord embed description limit)
  const body = post.text.length > 2000
    ? post.text.slice(0, 1997) + "…"
    : post.text;

  if (body) embed.setDescription(body);

  // Attach media
  if (post.video) {
    // Video embed - Discord supports video URLs in embeds
    if (post.video.url) {
      embed.setImage(post.video.thumbnail ?? post.video.url);
      embed.addFields({
        name:   "🎥 Video",
        value:  `[Watch on Bluesky](${post.webUrl})`,
        inline: true,
      });
    }
  } else if (post.imageUrls.length > 0) {
    // Image(s) embed
    embed.setImage(post.imageUrls[0]);
    
    // Show additional image count
    if (post.imageUrls.length > 1) {
      embed.addFields({
        name:   "📷 Images",
        value:  `${post.imageUrls.length} images — [view all](${post.webUrl})`,
        inline: true,
      });
    }
  }

  return embed;
}

// ── Core poll ─────────────────────────────────────────────────────────────────

let _client = null;

async function pollOnce() {
  if (!_client) return;

  const subscriptions = db.getAllSubscriptions();
  if (!subscriptions.length) return;

  // Group by DID so we only call the API once per account even if multiple
  // guilds subscribe to the same person
  /** @type {Map<string, typeof subscriptions>} */
  const byDid = new Map();
  for (const sub of subscriptions) {
    if (!byDid.has(sub.did)) byDid.set(sub.did, []);
    byDid.get(sub.did).push(sub);
  }

  for (const [did, subs] of byDid.entries()) {
    try {
      const feed = await fetchAuthorFeed(did, 25);
      if (!feed.length) continue;

      for (const sub of subs) {
        const lastUri = sub.last_post_uri ?? null;

        // Get the Discord channel
        const channel = await _client.channels.fetch(sub.channel_id).catch(() => null);
        if (!channel) {
          console.warn(`[Bluesky] Channel ${sub.channel_id} not found, skipping`);
          continue;
        }

        // First run — fetch recent posts and post them
        if (!lastUri) {
          const toPost = feed.slice(0, INITIAL_POSTS).reverse(); // oldest first
          
          for (const post of toPost) {
            const label = post.isRepost
              ? `**${post.authorName}** reposted on Bluesky`
              : `**${post.authorName}** posted on Bluesky`;

            const embed = buildPostEmbed(post);
            await channel.send({ content: label, embeds: [embed] });
            await sleep(POST_DELAY_MS);
          }
          
          // Set the latest post URI as seed
          db.updateLastPostUri({ guildId: sub.guild_id, did, lastPostUri: feed[0].uri });
          console.log(`[Bluesky] Posted ${toPost.length} initial posts for guild=${sub.guild_id} did=${did}`);
          continue;
        }

        // Find posts newer than the last seen (AT-URIs are unique per post)
        // Feed is newest-first; collect until we hit the known URI
        const newPosts = [];
        for (const post of feed) {
          if (post.uri === lastUri) break;
          newPosts.push(post);
        }

        if (!newPosts.length) continue;

        // Reverse so we deliver oldest→newest, cap to burst limit
        const toDeliver = newPosts.reverse().slice(-MAX_BURST);

        for (const post of toDeliver) {
          const label = post.isRepost
            ? `**${post.authorName}** reposted on Bluesky`
            : `**${post.authorName}** posted on Bluesky`;

          const embed = buildPostEmbed(post);
          await channel.send({ content: label, embeds: [embed] });
          await sleep(POST_DELAY_MS);
        }

        // Persist the newest URI we posted
        const newestUri = toDeliver[toDeliver.length - 1].uri;
        db.updateLastPostUri({ guildId: sub.guild_id, did, lastPostUri: newestUri });

        console.log(
          `[Bluesky] guild=${sub.guild_id} did=${did} posted ${toDeliver.length} post(s)`
        );
      }

      await sleep(1500); // polite gap between accounts
    } catch (err) {
      console.error(`[Bluesky] Poll error for did=${did}:`, err.message);
    }
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ── Public API ────────────────────────────────────────────────────────────────

async function startPolling(client) {
  _client = client;
  console.log(`[Bluesky] Polling started — interval ${POLL_INTERVAL_MS / 1000}s, post delay ${POST_DELAY_MS / 1000}s`);
  scheduler.schedule("bluesky:poll", POLL_INTERVAL_MS, pollOnce);
}

function stopPolling() {
  scheduler.stop("bluesky:poll");
  _client = null;
}

module.exports = { startPolling, stopPolling };
