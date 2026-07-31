/**
 * PIXIV/src/poller.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Background polling loop.
 * Every POLL_INTERVAL_MS:
 *   1. Load all guild subscriptions from DB.
 *   2. Group by pixiv_user_id to avoid redundant API calls.
 *   3. For each artist, fetch their latest illust IDs.
 *   4. For each subscription pointing at that artist, find IDs newer than last_post_id.
 *   5. Post up to MAX_POST_BURST new works to the configured channel.
 *   6. Update last_post_id in DB.
 */

"use strict";

const { scheduler } = require("../../core/Scheduler");
const db = require("./database");
const { fetchUserIllustIds, fetchIllustDetail, fetchUserProfile } = require("./pixivApi");
const { EmbedBuilder } = require("discord.js");

const POLL_INTERVAL_MS = parseInt(process.env.PIXIV_POLL_INTERVAL_MS) || 5 * 60 * 1000; // 5 min
const POST_DELAY_MS    = parseInt(process.env.PIXIV_POST_DELAY_MS) || 3000; // 3 seconds between posts
const MAX_POST_BURST   = 3; // max new posts per artist per poll cycle (avoid spam)
const INITIAL_POSTS    = 3; // number of recent posts to show on first subscription

// ── Embed builder ─────────────────────────────────────────────────────────────

function buildIllustEmbed(illust, profile, pageIndex = 0) {
  const typeEmoji = { illust: "🖼️", manga: "📖", ugoira: "🎞️" };

  const embed = new EmbedBuilder()
    .setColor(0x0096FA)   // Pixiv blue
    .setAuthor({
      name: illust.authorName,
      url:  `https://www.pixiv.net/en/users/${illust.authorId}`,
      iconURL: profile?.profileImageUrl ?? undefined,
    })
    .setTitle(`${typeEmoji[illust.type] ?? "🖼️"} ${illust.title}`)
    .setURL(illust.url)
    .setTimestamp(new Date(illust.createDate));

  if (illust.description) {
    // Cap description to 300 chars to keep embeds clean
    const desc = illust.description.length > 300
      ? illust.description.slice(0, 297) + "…"
      : illust.description;
    embed.setDescription(desc);
  }

  if (illust.tags.length > 0) {
    const tagStr = illust.tags
      .slice(0, 10)
      .map(t => `\`${t}\``)
      .join(" ");
    embed.addFields({ name: "Tags", value: tagStr, inline: false });
  }

  if (illust.pageCount > 1) {
    embed.addFields({ 
      name: "Pages", 
      value: `${pageIndex + 1} / ${illust.pageCount}`, 
      inline: true 
    });
  }

  // Special handling for animated works
  if (illust.type === "ugoira") {
    embed.addFields({
      name:   "🎞️ Animation",
      value:  `[View animated version](${illust.url})`,
      inline: true,
    });
  }

  // Use the specific page URL if available, otherwise fall back to thumbnail
  const imageUrl = illust.pageUrls?.[pageIndex] ?? illust.thumbnailUrl;
  if (imageUrl) {
    embed.setImage(imageUrl);
  }

  const isR18 = illust.xRestrict >= 1;
  embed.setFooter({
    text: `Pixiv${isR18 ? " · 🔞 R-18" : ""}`,
    iconURL: "https://www.pixiv.net/favicon.ico",
  });

  return embed;
}

/**
 * Build multiple embeds for a multi-page post
 * @param {IllustDetail} illust
 * @param {Object} profile
 * @returns {Object[]} Array of embed objects
 */
function buildMultiPageEmbeds(illust, profile) {
  if (illust.pageCount <= 1 || !illust.pageUrls || illust.pageUrls.length <= 1) {
    return [buildIllustEmbed(illust, profile, 0)];
  }

  // Discord allows up to 10 embeds per message, so we'll post all pages
  return illust.pageUrls.map((_, pageIndex) => 
    buildIllustEmbed(illust, profile, pageIndex)
  );
}

// ── Core poll logic ───────────────────────────────────────────────────────────

let _client = null;

async function pollOnce() {
  if (!_client) return;

  const subscriptions = db.getAllSubscriptions();
  if (!subscriptions.length) return;

  // Group subs by pixiv_user_id so we call the API once per artist
  const byArtist = new Map();
  for (const sub of subscriptions) {
    if (!byArtist.has(sub.pixiv_user_id)) {
      byArtist.set(sub.pixiv_user_id, []);
    }
    byArtist.get(sub.pixiv_user_id).push(sub);
  }

  for (const [pixivUserId, subs] of byArtist.entries()) {
    try {
      // Fetch latest IDs (sorted newest first)
      const allIds = await fetchUserIllustIds(pixivUserId);
      if (!allIds.length) continue;

      // Fetch profile once per artist (for embed author icon)
      let profile = null;
      try {
        profile = await fetchUserProfile(pixivUserId);
      } catch {
        // profile is cosmetic — non-fatal
      }

      for (const sub of subs) {
        const lastId = sub.last_post_id ? String(sub.last_post_id) : null;

        // Get the Discord channel
        const channel = await _client.channels.fetch(sub.channel_id).catch(() => null);
        if (!channel) {
          console.warn(`[Pixiv] Channel ${sub.channel_id} not found, skipping`);
          continue;
        }

        // Find IDs newer than what we last posted
        // Since IDs are numeric and increasing, "newer" = higher numeric ID
        let newIds;
        if (!lastId) {
          // First subscription — post the 3 most recent posts
          newIds = allIds.slice(0, INITIAL_POSTS);
          
          // Post from oldest to newest
          newIds.reverse();
          
          for (const illustId of newIds) {
            try {
              const illust = await fetchIllustDetail(illustId);
              
              // Apply NSFW filter if enabled for this subscription
              const isR18 = illust.xRestrict >= 1;
              if (sub.filter_nsfw && isR18) {
                console.log(`[Pixiv] Filtering NSFW content (illust ${illustId}) for guild=${sub.guild_id} artist=${pixivUserId}`);
                continue; // Skip this post
              }
              
              const embeds = buildMultiPageEmbeds(illust, profile);
              
              await channel.send({
                content: `**${illust.authorName}** posted a new work on Pixiv`,
                embeds:  embeds,
              });
              
              await sleep(POST_DELAY_MS);
            } catch (err) {
              console.error(`[Pixiv] Failed to post illust ${illustId}:`, err.message);
            }
          }
          
          // Set the latest ID as the seed
          const latestId = allIds[0];
          db.updateLastPostId({
            guildId:      sub.guild_id,
            pixivUserId,
            lastPostId:   latestId,
          });
          console.log(`[Pixiv] Posted ${newIds.length} initial posts for guild=${sub.guild_id} artist=${pixivUserId}, latestId=${latestId}`);
          continue;
        }

        newIds = allIds
          .filter(id => Number(id) > Number(lastId))
          .slice(0, MAX_POST_BURST); // cap burst

        if (!newIds.length) continue;

        // Post from oldest to newest so the channel reads chronologically
        newIds.reverse();

        for (const illustId of newIds) {
          try {
            const illust = await fetchIllustDetail(illustId);
            
            // Apply NSFW filter if enabled for this subscription
            const isR18 = illust.xRestrict >= 1;
            if (sub.filter_nsfw && isR18) {
              console.log(`[Pixiv] Filtering NSFW content (illust ${illustId}) for guild=${sub.guild_id} artist=${pixivUserId}`);
              continue; // Skip this post
            }
            
            const embeds = buildMultiPageEmbeds(illust, profile);

            await channel.send({
              content: `**${illust.authorName}** posted a new work on Pixiv`,
              embeds:  embeds,
            });

            // Small delay between posts
            await sleep(POST_DELAY_MS);
          } catch (err) {
            console.error(`[Pixiv] Failed to post illust ${illustId}:`, err.message);
          }
        }

        // Update last seen to the highest ID we posted (regardless of post errors)
        const newestPostedId = newIds[newIds.length - 1]; // reversed → last = newest
        db.updateLastPostId({
          guildId:    sub.guild_id,
          pixivUserId,
          lastPostId: newestPostedId,
        });

        console.log(
          `[Pixiv] guild=${sub.guild_id} artist=${pixivUserId} posted ${newIds.length} new work(s), lastId=${newestPostedId}`
        );
      }

      // Polite delay between artists
      await sleep(2000);
    } catch (err) {
      console.error(`[Pixiv] Poll error for artist ${pixivUserId}:`, err.message);
    }
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ── Public API ────────────────────────────────────────────────────────────────

async function startPolling(client) {
  _client = client;
  console.log(`[Pixiv] Polling started — interval ${POLL_INTERVAL_MS / 1000}s, post delay ${POST_DELAY_MS / 1000}s`);
  scheduler.schedule("pixiv:poll", POLL_INTERVAL_MS, pollOnce);
}

function stopPolling() {
  scheduler.stop("pixiv:poll");
  _client = null;
}

module.exports = { startPolling, stopPolling, buildMultiPageEmbeds };
