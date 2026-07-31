/**
 * ROOMLET/src/poller.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Background polling loop — checks all subscribed Roomlet categories/creators
 * for new collections every POLL_INTERVAL_MS and delivers them to configured
 * channels.
 *
 * Per-cycle logic:
 *   1. Load all subscriptions from DB.
 *   2. Group by (sub_type, identifier) to avoid duplicate API calls.
 *   3. For each unique subscription, fetch the feed.
 *   4. Find items newer than last_item_id.
 *   5. Post up to MAX_BURST new items to the channel (oldest → newest).
 *   6. Persist the new last_item_id.
 *   7. Apply NSFW filtering based on channel settings.
 */

"use strict";

const { scheduler }      = require("../../core/Scheduler");
const db                 = require("./database");
const { fetchFeed }      = require("./roomletApi");
const { EmbedBuilder }   = require("discord.js");

const POLL_INTERVAL_MS = parseInt(process.env.ROOMLET_POLL_INTERVAL_MS) || 2 * 60 * 1000; // 2 minutes
const POST_DELAY_MS    = parseInt(process.env.ROOMLET_POST_DELAY_MS) || 3000; // 3 seconds
const MAX_BURST        = 3; // max new collections delivered per subscription per poll cycle
const INITIAL_ITEMS    = 3; // number of recent collections to show on first subscription

// ── Embed builder ─────────────────────────────────────────────────────────────

const ROOMLET_PURPLE = 0x8B5CF6;

/**
 * Get embed color based on category slug.
 */
function getCategoryColor(categorySlug) {
  const colors = {
    photography: 0x3B82F6, // blue-500
    art:         0xEC4899, // pink-500
    gaming:      0x8B5CF6, // purple-500
    design:      0x06B6D4, // cyan-500
    music:       0xF59E0B, // amber-500
    writing:     0x10B981, // emerald-500
  };
  return colors[categorySlug] || ROOMLET_PURPLE;
}

/**
 * Build Discord embeds for a single Roomlet collection.
 * Returns array of embeds - single embed for 1 image, multiple embeds for 2-4 images.
 * @param {import('./roomletApi').RoomletFeedItem} item
 * @returns {EmbedBuilder[]}
 */
function buildCollectionEmbeds(item) {
  const images = item.images || [item.thumbnail_url];
  const imageCount = item.image_count || images.length;
  const displayImages = images.slice(0, 4); // Discord max: 10 embeds, we'll use up to 4
  
  const embeds = [];
  const color = getCategoryColor(item.category.slug);
  
  // Main embed with metadata
  const mainEmbed = new EmbedBuilder()
    .setColor(color)
    .setTitle(item.title)
    .setURL(item.section_url)
    .setAuthor({
      name:    item.creator.display_name,
      url:     `https://koregous.vercel.app/${item.creator.username}`,
      iconURL: item.creator.avatar_url ?? undefined,
    })
    .setImage(displayImages[0])
    .setDescription(`#${item.category.slug}`)
    .setTimestamp(new Date(item.published_at));

  // Add footer based on image count
  if (imageCount > 1) {
    const footerText = imageCount > 4
      ? `📸 ${imageCount} images • Showing ${displayImages.length} • View all on Roomlet`
      : `📸 ${imageCount} images • Roomlet Collection`;
    mainEmbed.setFooter({
      text: footerText,
      iconURL: "https://koregous.vercel.app/favicon.ico",
    });
  } else {
    mainEmbed.setFooter({
      text: "Roomlet Collection",
      iconURL: "https://koregous.vercel.app/favicon.ico",
    });
  }

  // Add NSFW indicator if needed
  if (item.is_nsfw) {
    mainEmbed.addFields({ name: "⚠️", value: "NSFW Content", inline: true });
  }

  embeds.push(mainEmbed);

  // Add additional image embeds (2-4 images only)
  if (displayImages.length > 1 && displayImages.length <= 4) {
    for (let i = 1; i < displayImages.length; i++) {
      const imageEmbed = new EmbedBuilder()
        .setURL(item.section_url)
        .setImage(displayImages[i])
        .setColor(color);
      embeds.push(imageEmbed);
    }
  }

  return embeds;
}

// ── Core poll ─────────────────────────────────────────────────────────────────

let _client = null;

async function pollOnce() {
  if (!_client) return;

  const subscriptions = db.getAllSubscriptions();
  if (!subscriptions.length) return;

  // Group by (sub_type, identifier) so we only call the API once per unique subscription
  /** @type {Map<string, typeof subscriptions>} */
  const byKey = new Map();
  for (const sub of subscriptions) {
    const key = `${sub.sub_type}:${sub.identifier}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(sub);
  }

  for (const [key, subs] of byKey.entries()) {
    const [subType, identifier] = key.split(":");

    try {
      const options = { limit: 20 };
      if (subType === "category") {
        options.category = identifier;
      } else if (subType === "creator") {
        options.creator = identifier;
      }

      const items = await fetchFeed(options);
      if (!items.length) continue;

      for (const sub of subs) {
        const lastItemId = sub.last_item_id ?? null;

        // Get the Discord channel
        const channel = await _client.channels.fetch(sub.channel_id).catch(() => null);
        if (!channel) {
          console.warn(`[Roomlet] Channel ${sub.channel_id} not found, skipping`);
          continue;
        }

        // First run — post initial recent items
        if (!lastItemId) {
          const toPost = items.slice(0, INITIAL_ITEMS).reverse(); // oldest first

          for (const item of toPost) {
            // NSFW filtering
            if (item.is_nsfw && !channel.nsfw) {
              console.log(`[Roomlet] Skipping NSFW content in SFW channel: ${item.id}`);
              continue;
            }

            const label = `**${item.creator.display_name}** shared a new collection on Roomlet`;
            const embeds = buildCollectionEmbeds(item);
            await channel.send({ content: label, embeds });
            await sleep(POST_DELAY_MS);
          }

          // Set the latest item ID as seed
          db.updateLastItemId({
            guildId: sub.guild_id,
            subType: sub.sub_type,
            identifier: sub.identifier,
            lastItemId: items[0].id,
          });
          console.log(`[Roomlet] Posted ${toPost.length} initial items for guild=${sub.guild_id} ${key}`);
          continue;
        }

        // Find items newer than the last seen (items are newest-first)
        const newItems = [];
        for (const item of items) {
          if (item.id === lastItemId) break;
          newItems.push(item);
        }

        if (!newItems.length) continue;

        // Reverse so we deliver oldest→newest, cap to burst limit
        const toDeliver = newItems.reverse().slice(-MAX_BURST);

        for (const item of toDeliver) {
          // NSFW filtering
          if (item.is_nsfw && !channel.nsfw) {
            console.log(`[Roomlet] Skipping NSFW content in SFW channel: ${item.id}`);
            continue;
          }

          const label = `**${item.creator.display_name}** shared a new collection on Roomlet`;
          const embeds = buildCollectionEmbeds(item);
          await channel.send({ content: label, embeds });
          await sleep(POST_DELAY_MS);
        }

        // Persist the newest ID we posted
        const newestId = toDeliver[toDeliver.length - 1].id;
        db.updateLastItemId({
          guildId: sub.guild_id,
          subType: sub.sub_type,
          identifier: sub.identifier,
          lastItemId: newestId,
        });

        console.log(
          `[Roomlet] guild=${sub.guild_id} ${key} posted ${toDeliver.length} item(s)`
        );
      }

      await sleep(1500); // polite gap between subscriptions
    } catch (err) {
      console.error(`[Roomlet] Poll error for ${key}:`, err.message);
    }
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ── Public API ────────────────────────────────────────────────────────────────

async function startPolling(client) {
  _client = client;
  console.log(`[Roomlet] Polling started — interval ${POLL_INTERVAL_MS / 1000}s, post delay ${POST_DELAY_MS / 1000}s`);
  scheduler.schedule("roomlet:poll", POLL_INTERVAL_MS, pollOnce);
}

function stopPolling() {
  scheduler.stop("roomlet:poll");
  _client = null;
}

module.exports = { startPolling, stopPolling };
