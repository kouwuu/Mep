const { PluginDatabase } = require("../core/PluginDatabase");
const { errorHandler } = require("../core/errorHandler");
const { scheduler } = require("../core/Scheduler");
const { init, getConfig, getAllConfigs, trackMessage, getDueMessages, removePendingMessage, isTracked } = require("./src/handler");
const command = require("./src/commands");

const db = new PluginDatabase("Eraser");

let _interactionListener = null;
let _messageListener = null;

/**
 * On startup, fetch recent message history for every configured channel and
 * insert any messages that aren't already in pending_deletions.
 * This handles messages sent while the bot was offline or before tracking began.
 */
async function backfillChannel(client, guildId, channelId, seconds, ignorePinned) {
  try {
    const guild = client.guilds.cache.get(guildId);
    const channel = guild?.channels.cache.get(channelId);
    if (!channel) return;

    const now = Date.now();
    const cutoff = now - seconds * 1000; // messages older than this are already overdue

    let lastId = undefined;
    let fetched = 0;

    // Paginate through history in 100-message chunks (Discord API limit)
    while (true) {
      const options = { limit: 100 };
      if (lastId) options.before = lastId;

      const batch = await channel.messages.fetch(options).catch(() => null);
      if (!batch || batch.size === 0) break;

      for (const msg of batch.values()) {
        // Skip pinned if configured
        if (ignorePinned && msg.pinned) continue;
        // Skip if already tracked
        if (isTracked(msg.id)) continue;

        const msgTimestamp = msg.createdTimestamp;

        if (msgTimestamp < cutoff) {
          // Message is already past its deadline — schedule for immediate deletion
          trackMessage(guildId, channelId, msg.id, now);
        } else {
          // Still within its lifetime — schedule normally
          trackMessage(guildId, channelId, msg.id, msgTimestamp + seconds * 1000);
        }
        fetched++;
      }

      // Stop paginating once we've passed the deletion window boundary
      const oldest = batch.last();
      if (oldest && oldest.createdTimestamp < cutoff) break;

      lastId = batch.last()?.id;
      if (batch.size < 100) break;
    }

    if (fetched > 0) {
      console.log(`[Eraser] Backfilled ${fetched} messages in #${channel.name} (${guildId})`);
    }
  } catch (err) {
    console.error(`[Eraser] Backfill failed for channel ${channelId}:`, err.message);
  }
}

module.exports = {
  name: "Eraser",
  version: "1.1.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: ["Vibe"] },  // Preserves VIBE music posts

  async healthCheck() {
    return { ok: true, details: "healthy" };
  },

  async onLoad(client) {
    try {
      await db.autoInit([
        {
          version: 1,
          sql: `
            CREATE TABLE IF NOT EXISTS eraser_config (
              guild_id      TEXT NOT NULL,
              channel_id    TEXT NOT NULL,
              seconds       INTEGER NOT NULL DEFAULT 86400,
              ignore_pinned INTEGER NOT NULL DEFAULT 1,
              PRIMARY KEY (guild_id, channel_id)
            );

            CREATE TABLE IF NOT EXISTS pending_deletions (
              message_id TEXT PRIMARY KEY,
              channel_id TEXT NOT NULL,
              guild_id   TEXT NOT NULL,
              delete_at  INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_pending_delete_at
              ON pending_deletions(delete_at);
          `
        }
      ], init);
    } catch (err) {
      console.error("[Eraser] ❌ Failed to initialize:", err.message);
      throw err;
    }
  },

  async onEnable(client) {
    // Slash command handler
    _interactionListener = (interaction) => {
      return errorHandler.withBoundary(
        { plugin: "Eraser", command: interaction.commandName },
        async () => {
          if (!interaction.isChatInputCommand() || interaction.commandName !== "eraser") return;
          await command.execute(interaction);
        }
      );
    };

    // Message tracker — stores messages for deferred deletion
    _messageListener = async (message) => {
      if (!message.guild) return;

      const config = getConfig(message.guild.id, message.channel.id);
      if (!config) return;

      if (config.ignore_pinned && message.pinned) return;

      const deleteAt = Date.now() + (config.seconds * 1000);
      trackMessage(message.guild.id, message.channel.id, message.id, deleteAt);
    };

    client.on("interactionCreate", _interactionListener);
    client.on("messageCreate", _messageListener);

    // Backfill all configured channels so messages sent during downtime are tracked
    const allConfigs = getAllConfigs();
    if (allConfigs.length > 0) {
      console.log(`[Eraser] Starting backfill for ${allConfigs.length} configured channel(s)...`);
      // Run backfills concurrently but don't block plugin startup
      Promise.all(
        allConfigs.map(cfg =>
          backfillChannel(client, cfg.guild_id, cfg.channel_id, cfg.seconds, cfg.ignore_pinned === 1)
        )
      ).catch(err => console.error("[Eraser] Backfill error:", err.message));
    }

    // Scheduler polls for due deletions every 30 seconds
    scheduler.schedule("traceEraser:cleanup", 30_000, async () => {
      const due = getDueMessages(Date.now());

      // Get VIBE API if available to check for protected music posts
      const { getPluginAPI } = require("../core/pluginHelpers");
      const VibeAPI = getPluginAPI("Vibe");

      for (const entry of due) {
        try {
          const guild = client.guilds.cache.get(entry.guild_id);
          const channel = guild?.channels.cache.get(entry.channel_id);
          if (channel) {
            const msg = await channel.messages.fetch(entry.message_id).catch(() => null);
            if (msg) {
              // Check if this is a VIBE-tracked music post that has met the reaction requirement
              let shouldPreserve = false;
              if (VibeAPI) {
                try {
                  const isVibePost = VibeAPI.isTracked(entry.message_id);
                  if (isVibePost) {
                    const reactionCount = await VibeAPI.getReactionCount(client, entry.message_id);
                    const minReactions = VibeAPI.getMinReactions();
                    if (reactionCount !== null && reactionCount >= minReactions) {
                      shouldPreserve = true;
                      console.log(`[Eraser] Preserving VIBE music post ${entry.message_id} (${reactionCount}/${minReactions} reactions)`);
                    }
                  }
                } catch (err) {
                  console.error("[Eraser] Failed to check VIBE status:", err);
                }
              }

              if (!shouldPreserve) {
                // Re-check pinned status before deleting, respecting the guild's config
                const config = getConfig(entry.guild_id, entry.channel_id);
                const shouldIgnorePinned = config ? config.ignore_pinned === 1 : true;
                if (!msg.pinned || !shouldIgnorePinned) {
                  await msg.delete();
                }
              }
            }
          }
          removePendingMessage(entry.message_id);
        } catch (err) {
          // Message may already be deleted or inaccessible
          removePendingMessage(entry.message_id);
        }
      }
    });

    console.log("[Eraser] ✅ Ready");
  },

  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
    if (_messageListener) {
      client.off("messageCreate", _messageListener);
      _messageListener = null;
    }
    scheduler.stop("traceEraser:cleanup");
  },

  async onUnload(client) {
    db.close();
  },

  // Export command data for deploy-all-commands.js
  data: command.data.toJSON()
};