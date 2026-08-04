/**
 * YOUTUBE/src/poller.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Background polling loop — checks all subscribed YouTube channels for new
 * videos every POLL_INTERVAL_MS and delivers them to their configured channels.
 *
 * Per-cycle logic:
 *   1. Load all subscriptions from DB.
 *   2. Group by YouTube channel ID to avoid duplicate API calls when multiple guilds
 *      watch the same channel.
 *   3. For each channel, fetch the latest videos (newest first).
 *   4. For each subscription, find videos newer than last_video_id.
 *   5. Post up to MAX_BURST new videos to the Discord channel (oldest → newest).
 *   6. Persist the new last_video_id.
 */

"use strict";

const { scheduler }        = require("../../core/Scheduler");
const db                   = require("./database");
const { fetchLatestVideos } = require("./youtubeApi");
const { EmbedBuilder }     = require("discord.js");

const POLL_INTERVAL_MS = parseInt(process.env.YOUTUBE_POLL_INTERVAL_MS) || 10 * 60 * 1000; // 10 minutes
const POST_DELAY_MS    = parseInt(process.env.YOUTUBE_POST_DELAY_MS) || 3000; // 3 seconds
const MAX_BURST        = 3; // max new videos delivered per channel per poll cycle
const INITIAL_VIDEOS   = 2; // number of recent videos to show on first subscription

// ── Embed builder ─────────────────────────────────────────────────────────────

const YOUTUBE_RED = 0xFF0000;

/**
 * Build a Discord embed for a single YouTube video.
 * @param {import('./youtubeApi').Video} video
 * @returns {EmbedBuilder}
 */
function buildVideoEmbed(video) {
  const embed = new EmbedBuilder()
    .setColor(YOUTUBE_RED)
    .setAuthor({
      name: video.channelTitle,
      url:  `https://youtube.com/channel/${video.channelId}`,
    })
    .setTitle(video.title)
    .setURL(video.url)
    .setImage(video.thumbnailUrl)
    .setTimestamp(new Date(video.publishedAt))
    .setFooter({
      text:    "YouTube",
      iconURL: "https://www.youtube.com/s/desktop/d743f786/img/favicon_32x32.png",
    });

  // Truncate description to 300 chars
  if (video.description) {
    const desc = video.description.length > 300
      ? video.description.slice(0, 297) + "…"
      : video.description;
    embed.setDescription(desc);
  }

  return embed;
}

// ── Core poll ─────────────────────────────────────────────────────────────────

let _client = null;

async function pollOnce() {
  if (!_client) return;

  const subscriptions = db.getAllSubscriptions();
  if (!subscriptions.length) return;

  // Group by YouTube channel ID so we only call the API once per channel
  /** @type {Map<string, typeof subscriptions>} */
  const byChannelId = new Map();
  for (const sub of subscriptions) {
    if (!byChannelId.has(sub.yt_channel_id)) byChannelId.set(sub.yt_channel_id, []);
    byChannelId.get(sub.yt_channel_id).push(sub);
  }

  for (const [ytChannelId, subs] of byChannelId.entries()) {
    try {
      const videos = await fetchLatestVideos(ytChannelId, 15);
      if (!videos.length) continue;

      for (const sub of subs) {
        const lastVideoId = sub.last_video_id ?? null;

        // Get the Discord channel
        const channel = await _client.channels.fetch(sub.channel_id).catch(() => null);
        if (!channel) {
          console.warn(`[YouTube] Channel ${sub.channel_id} not found, skipping`);
          continue;
        }

        // First run — post initial videos
        if (!lastVideoId) {
          const toPost = videos.slice(0, INITIAL_VIDEOS).reverse(); // oldest first

          for (const video of toPost) {
            const label = `**${video.channelTitle}** uploaded a new video`;
            const embed = buildVideoEmbed(video);
            await channel.send({ content: label, embeds: [embed] });
            await sleep(POST_DELAY_MS);
          }

          // Set the latest video ID as seed
          db.updateLastVideoId({
            guildId: sub.guild_id,
            ytChannelId,
            lastVideoId: videos[0].videoId,
          });

          console.log(
            `[YouTube] Posted ${toPost.length} initial videos for guild=${sub.guild_id} channel=${ytChannelId}`
          );
          continue;
        }

        // Find videos newer than the last seen
        // Videos are newest-first; collect until we hit the known video ID
        const newVideos = [];
        for (const video of videos) {
          if (video.videoId === lastVideoId) break;
          newVideos.push(video);
        }

        if (!newVideos.length) continue;

        // Reverse so we deliver oldest→newest, cap to burst limit
        const toDeliver = newVideos.reverse().slice(-MAX_BURST);

        for (const video of toDeliver) {
          const label = `**${video.channelTitle}** uploaded a new video`;
          const embed = buildVideoEmbed(video);
          await channel.send({ content: label, embeds: [embed] });
          await sleep(POST_DELAY_MS);
        }

        // Persist the newest video ID we posted
        const newestVideoId = toDeliver[toDeliver.length - 1].videoId;
        db.updateLastVideoId({
          guildId: sub.guild_id,
          ytChannelId,
          lastVideoId: newestVideoId,
        });

        console.log(
          `[YouTube] guild=${sub.guild_id} channel=${ytChannelId} posted ${toDeliver.length} video(s)`
        );
      }

      await sleep(1500); // polite gap between channels
    } catch (err) {
      console.error(`[YouTube] Poll error for channel=${ytChannelId}:`, err.message);
    }
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ── Public API ────────────────────────────────────────────────────────────────

async function startPolling(client) {
  _client = client;
  console.log(
    `[YouTube] Polling started — interval ${POLL_INTERVAL_MS / 1000}s, post delay ${POST_DELAY_MS / 1000}s`
  );
  scheduler.schedule("youtube:poll", POLL_INTERVAL_MS, pollOnce);
}

function stopPolling() {
  scheduler.stop("youtube:poll");
  _client = null;
}

module.exports = { startPolling, stopPolling };
