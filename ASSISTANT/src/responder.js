const { callAI }          = require("../../core/aiClient");
const { getLanguage } = require("../../core/guildSettings");
const {
  buildSystemPrompt,
  SUMMARY_PROMPT,
  DEFAULTS,
  PREMIUM_ROLE_ID,
} = require("../config");
const {
  getConfig,
  isOnGlobalCooldown,
  markReplied,
  isOnSummaryCooldown,
  getSummaryCooldownRemaining,
  markSummaryUsed,
} = require("./state");

// ── Intent detection ──────────────────────────────────────────────────────────

/**
 * Detect if user is asking for a summary or explanation of conversation.
 */
function detectSummaryIntent(content) {
  const lower = content.toLowerCase();
  const patterns = [
    /\bsummar(y|ize|ise)/i,
    /\bwhat.*happening/i,
    /\bwhat.*going on/i,
    /\bwhat.*about/i,
    /\bexplain/i,
    /\btldr/i,
    /\brecap/i,
    /\bcatch.*up/i,
    /\bwhat.*discuss/i,
    /\bwhat.*talk/i,
    /\bcontext/i,
  ];
  return patterns.some(p => p.test(lower));
}

/**
 * Detect time-based filtering intent and extract timeframe in minutes.
 * Returns null if no time intent detected.
 */
function detectTimeIntent(content) {
  const lower = content.toLowerCase();
  
  // Match patterns like "last 2 hours", "past 30 minutes"
  const hourMatch = lower.match(/(?:last|past)\s+(\d+)\s+hours?/i);
  if (hourMatch) return parseInt(hourMatch[1]) * 60;
  
  const minuteMatch = lower.match(/(?:last|past)\s+(\d+)\s+(?:min|minute)s?/i);
  if (minuteMatch) return parseInt(minuteMatch[1]);

  // Singular without number: "last hour", "past hour"
  if (/(?:last|past)\s+hour\b/i.test(lower)) return 60;

  // Half-hour: "last 30", "past 30" (bare number assumed minutes)
  const bareMinuteMatch = lower.match(/(?:last|past)\s+(\d+)\s*(?:m|mins?)?$/);
  if (bareMinuteMatch) return parseInt(bareMinuteMatch[1]);

  // Special cases
  if (/\btoday\b/i.test(lower)) {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.floor((now - startOfDay) / (1000 * 60)); // minutes since midnight
  }
  
  if (/\byesterday\b/i.test(lower)) return 24 * 60;
  if (/\bthis morning\b/i.test(lower)) return 6 * 60; // rough estimate
  
  return null;
}

/**
 * Detect user-specific filtering intent.
 * Returns userId if user wants to filter by specific user.
 *
 * Triggers on any message that:
 *   a) mentions a non-bot user, AND
 *   b) contains a summary-intent keyword OR an action keyword near the mention
 */
function detectUserIntent(message) {
  const content = message.content.toLowerCase();

  // No non-bot mention → nothing to filter by
  const targetUser = [...message.mentions.users.values()]
    .find(u => u.id !== message.client.user.id);
  if (!targetUser) return null;

  // Explicit action patterns (kept for precision)
  const actionPatterns = [
    /what (did|has|does).*@/i,
    /@.*\b(said|say|think|mention|talk|discuss)/i,
    /what.*@.*saying/i,
  ];

  // Summary-intent words — if the message already wants a summary AND has a
  // non-bot mention, treat the mention as the target user
  const summaryWords = [
    /\bsummar(y|ize|ise)/i,
    /\brecap/i,
    /\btldr/i,
    /\bwhat.*happen/i,
    /\bwhat.*going on/i,
    /\bwhat.*about/i,
    /\bcatch.*up/i,
    /\bwhat.*discuss/i,
    /\bwhat.*talk/i,
    /\bexplain/i,
    /\bcontext/i,
  ];

  if (
    actionPatterns.some(p => p.test(content)) ||
    summaryWords.some(p => p.test(content))
  ) {
    return targetUser.id;
  }

  return null;
}

// ── Context builder ───────────────────────────────────────────────────────────

/**
 * Format a single message into a context line, optionally with rich metadata
 * (timestamp, attachments, reaction counts) for summary calls.
 */
function formatMessageLine(m, channel, deepContext) {
  const name = m.author.bot && m.author.id === channel.client.user.id
    ? "Mep"
    : m.member?.displayName ?? m.author.username;

  let line = `${name}: ${m.content}`;

  if (deepContext) {
    const time = new Date(m.createdTimestamp).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });
    line = `[${time}] ${line}`;

    if (m.attachments.size > 0) {
      const attachTypes = [...m.attachments.values()].map(a => {
        if (a.contentType?.startsWith('image')) return 'image';
        if (a.contentType?.startsWith('video')) return 'video';
        return 'file';
      }).join(', ');
      line += ` [attached: ${attachTypes}]`;
    }

    if (m.reactions.cache.size > 0) {
      const reactionCount = m.reactions.cache.reduce((sum, r) => sum + r.count, 0);
      line += ` [${reactionCount} reactions]`;
    }
  }

  return line;
}

/**
 * Fetch recent messages and format them as conversation context.
 *
 * Discord's API caps a single fetch at 100 messages — `maxTotal` lets us
 * page past that with repeated `before`-cursor fetches when more history is
 * needed (e.g. a wide time-window or whole-channel summary request). Normal
 * chat replies pass maxTotal === limit, so behavior there is unchanged.
 *
 * @param {Object} channel - Discord channel
 * @param {number} limit - Messages per Discord fetch call (hard-capped at 100)
 * @param {boolean} deepContext - Whether to fetch extended context for summaries
 * @param {Object} filters - Optional filters { timeMinutes, userId }
 * @param {number} [maxTotal=limit] - Total messages to gather across paginated fetches
 * @returns {Promise<{context: string, messageCount: number, oldestTimestamp: number, truncated: boolean}>}
 */
async function fetchContext(channel, limit = DEFAULTS.contextSize, deepContext = false, filters = {}, maxTotal = limit) {
  try {
    const perBatch = Math.min(limit, 100); // Discord's real per-request cap
    const target = Math.max(maxTotal, perBatch);

    let collected = [];   // newest → oldest as we accumulate
    let beforeId;
    let hitCutoff = false;
    let exhaustedChannel = false;

    while (collected.length < target) {
      const batch = await channel.messages.fetch({
        limit: perBatch,
        ...(beforeId && { before: beforeId }),
      });
      if (batch.size === 0) { exhaustedChannel = true; break; }

      const batchArr = [...batch.values()]; // newest → oldest within this batch
      collected.push(...batchArr);
      beforeId = batchArr[batchArr.length - 1].id;

      // Stop paging once we've gone past the requested time window — no
      // point fetching messages older than what was asked for.
      if (filters.timeMinutes) {
        const cutoffTime = Date.now() - (filters.timeMinutes * 60 * 1000);
        if (batchArr[batchArr.length - 1].createdTimestamp < cutoffTime) {
          hitCutoff = true;
          break;
        }
      }

      if (batch.size < perBatch) { exhaustedChannel = true; break; } // reached channel start
    }

    // We may have overshot the target on the last batch — that's fine, the
    // time/user filters below trim it back down.
    let sorted = collected.reverse(); // oldest → newest

    if (filters.timeMinutes) {
      const cutoffTime = Date.now() - (filters.timeMinutes * 60 * 1000);
      sorted = sorted.filter(m => m.createdTimestamp >= cutoffTime);
    }

    if (filters.userId) {
      sorted = sorted.filter(m => m.author.id === filters.userId);
    }

    const messageCount = sorted.length;
    const oldestTimestamp = sorted.length > 0 ? sorted[0].createdTimestamp : Date.now();

    const contextStr = sorted.map((m) => formatMessageLine(m, channel, deepContext)).join("\n");

    // Flag when we stopped because we hit the maxTotal cap, not because we
    // ran out of channel history or satisfied a time filter — the caller can
    // use this to warn that the summary may not cover the full window asked for.
    const truncated = !hitCutoff && !exhaustedChannel && collected.length >= target;

    return {
      context: contextStr,
      messageCount,
      oldestTimestamp,
      truncated,
    };
  } catch (error) {
    console.error("[Assistant] Error fetching context:", error.message);
    return { context: "", messageCount: 0, oldestTimestamp: Date.now(), truncated: false };
  }
}

/**
 * Build the full messages array for the AI call.
 * @param {boolean} isSummary - Whether this is a summary request (changes prompt behavior)
 * @param {Object} filterInfo - Information about applied filters { timeframe, userName, messageCount }
 */
function buildMessages(systemPrompt, contextStr, userMessage, isSummary = false, filterInfo = {}) {
  const messages = [
    { role: "system", content: isSummary ? SUMMARY_PROMPT : systemPrompt },
  ];

  if (contextStr) {
    if (isSummary) {
      let contextDesc = "conversation history";
      if (filterInfo.timeframe) contextDesc = `conversation from the ${filterInfo.timeframe}`;
      if (filterInfo.userName) contextDesc = `messages from ${filterInfo.userName}`;
      if (filterInfo.timeframe && filterInfo.userName) {
        contextDesc = `messages from ${filterInfo.userName} in the ${filterInfo.timeframe}`;
      }
      
      const messageCountInfo = filterInfo.messageCount ? ` (analyzing ${filterInfo.messageCount} messages)` : "";
      const truncationNote = filterInfo.truncated
        ? " Note: this channel is very active — the fetched history may not cover the full window asked for, only the most recent portion of it."
        : "";

      messages.push({
        role: "system",
        content: `here is the ${contextDesc} in this channel${messageCountInfo} (oldest to newest):${truncationNote}\n\n${contextStr}`,
      });
    } else {
      messages.push({
        role: "system",
        content: `here is the recent conversation in this channel (oldest to newest):\n\n${contextStr}\n\nrespond naturally as part of this conversation. do NOT repeat or echo previous messages.`,
      });
    }
  }

  messages.push({ role: "user", content: userMessage });
  return messages;
}

// ── Image extraction ──────────────────────────────────────────────────────────

const IMAGE_CONTENT_TYPES = /^image\/(png|jpe?g|webp|gif)/i;

/**
 * Collect image attachment URLs from a message (used for vision calls).
 * Discord CDN URLs are public and can be passed straight to a vision model
 * as image_url content.
 */
function extractImageUrls(message) {
  if (!message?.attachments?.size) return [];
  return [...message.attachments.values()]
    .filter((a) => IMAGE_CONTENT_TYPES.test(a.contentType ?? ""))
    .map((a) => a.url);
}

/**
 * Gather images from the triggering message itself, and — if it's a reply —
 * from the message being replied to. This covers both "@Mep look at this"
 * (image attached directly) and "@Mep what is this" as a reply to an image.
 */
async function collectRelevantImages(message) {
  const urls = extractImageUrls(message);

  if (message.reference?.messageId) {
    try {
      const referenced = await message.channel.messages.fetch(message.reference.messageId);
      urls.push(...extractImageUrls(referenced));
    } catch {
      // referenced message unavailable (deleted, no permission, etc.) — ignore
    }
  }

  return urls;
}

// ── Trigger checks ────────────────────────────────────────────────────────────

function isMentioned(message, client) {
  // Check mentions.users collection
  if (message.mentions.users.has(client.user.id)) return true;
  
  // Also check message content for mention patterns as fallback
  // Matches <@BOT_ID> and <@!BOT_ID> (with nickname)
  const mentionPattern = new RegExp(`<@!?${client.user.id}>`);
  return mentionPattern.test(message.content);
}



function shouldSkipMessage(message) {
  if (message.author.bot) return true;
  if (!message.content || message.content.trim().length === 0) return true;
  if (message.content.startsWith("/") || message.content.startsWith("!")) return true;
  return false;
}

// ── Response sender ───────────────────────────────────────────────────────────

async function sendResponse(message, aiResponse, replyMode) {
  const chunks = aiResponse.length > 2000
    ? aiResponse.match(/[\s\S]{1,1990}/g) || []
    : [aiResponse];

  for (const chunk of chunks) {
    if (replyMode === "send") {
      await message.channel.send({ content: chunk });
    } else {
      await message.reply({ content: chunk, allowedMentions: { repliedUser: false } });
    }
  }
}

// ── Main handler ──────────────────────────────────────────────────────────────

async function handleMessage(message, client) {
  if (!message.guild) return;
  if (shouldSkipMessage(message)) return;

  const guildId = message.guildId;
  const config  = getConfig(guildId);

  // ── Only respond to mentions ───────────────────────────
  const mentioned  = isMentioned(message, client);

  // DEBUG: Log trigger status
  if (!mentioned) {
    // Debug: Check if this should have been caught
    if (message.content.includes('@')) {
      console.log(`[Assistant] Skipped message from ${message.author.tag} with @ but no bot mention: "${message.content.substring(0, 50)}"`);
    }
    return;
  }

  console.log(`[Assistant] ✅ Triggered by ${message.author.tag} in #${message.channel.name} (mentioned: ${mentioned})`);

  // ── Global cooldown ───────────────────────────────────────────────
  if (isOnGlobalCooldown(guildId)) return;

  // ── Typing indicator ──────────────────────────────────────────────
  try {
    await message.channel.sendTyping();
  } catch {}

  // ── Build context & call AI ───────────────────────────────────────
  try {
    // Clean user message: remove the bot mention if present
    let userContent = message.content;
    if (mentioned && client.user) {
      userContent = userContent
        .replace(new RegExp(`<@!?${client.user.id}>`, "g"), "")
        .trim();
    }
    if (!userContent) userContent = "hey";

    // Detect intents
    const isSummary = detectSummaryIntent(userContent);
    const timeMinutes = detectTimeIntent(userContent);
    const targetUserId = detectUserIntent(message);

    // ── Summary cooldown gate (premium role bypasses) ─────────────────
    if (isSummary) {
      const isPremium = PREMIUM_ROLE_ID && message.member?.roles.cache.has(PREMIUM_ROLE_ID);

      if (!isPremium && isOnSummaryCooldown(guildId, message.author.id)) {
        const remainingMin = Math.ceil(getSummaryCooldownRemaining(guildId, message.author.id) / 60_000);
        const remainingLabel = remainingMin >= 60
          ? `${Math.ceil(remainingMin / 60)}h`
          : `${remainingMin}m`;
        await message.reply({
          content: `mep already did that recently... try again in ${remainingLabel}`,
          allowedMentions: { repliedUser: false },
        });
        return;
      }
    }

    // Build filters object
    const filters = {};
    const filterInfo = {};
    
    if (timeMinutes) {
      filters.timeMinutes = timeMinutes;
      if (timeMinutes >= 24 * 60) {
        filterInfo.timeframe = "last day";
      } else if (timeMinutes >= 60) {
        filterInfo.timeframe = `last ${Math.floor(timeMinutes / 60)} hours`;
      } else {
        filterInfo.timeframe = `last ${timeMinutes} minutes`;
      }
    }
    
    if (targetUserId) {
      filters.userId = targetUserId;
      const targetUser = message.mentions.users.get(targetUserId);
      filterInfo.userName = targetUser?.displayName || targetUser?.username || "user";
    }
    
    // Fetch appropriate context size. Summaries page past Discord's
    // 100-per-request cap: unfiltered summaries pull up to summaryMaxMessages,
    // time/user-filtered ones pull further since fetching stops as soon as
    // the cutoff is reached anyway.
    const contextLimit = isSummary ? DEFAULTS.summaryContextSize : DEFAULTS.contextSize;
    const maxTotal = isSummary
      ? (timeMinutes || targetUserId ? DEFAULTS.summaryMaxMessagesFiltered : DEFAULTS.summaryMaxMessages)
      : contextLimit;

    const { context: contextStr, messageCount, truncated } = await fetchContext(
      message.channel,
      contextLimit,
      isSummary,
      filters,
      maxTotal
    );

    // Add message count to filter info
    if (messageCount > 0) {
      filterInfo.messageCount = messageCount;
    }
    if (isSummary && truncated) {
      filterInfo.truncated = true;
    }
    
    // Check if filters or summary resulted in no messages
    if (contextStr.trim().length === 0) {
      if (isSummary) {
        await message.reply({
          content: "nothing interesting happened.",
          allowedMentions: { repliedUser: false },
        });
        return;
      } else if (timeMinutes || targetUserId) {
        await message.reply({
          content: "mep looked but found nothing matching that...",
          allowedMentions: { repliedUser: false },
        });
        return;
      }
    }
    
    const language     = getLanguage(guildId);
    const systemPrompt = buildSystemPrompt(language);

    const messages = buildMessages(systemPrompt, contextStr, userContent, isSummary, filterInfo);

    // Grab any images attached to this message or the message it replies to,
    // so vision-capable models can actually see them (previously these were
    // only noted as a text tag in context and never sent to the model).
    const images = await collectRelevantImages(message);

    // Use token limit for summaries
    let maxTokens = DEFAULTS.maxTokens;
    if (isSummary) {
      maxTokens = DEFAULTS.premiumSummaryMaxTokens;
    }

    const aiResponse = await callAI({
      messages,
      images,
      max_tokens:  maxTokens,
      temperature: isSummary ? 0.7 : DEFAULTS.temperature,
    });

    if (isSummary) {
      let logMsg = `[Assistant] 📝 Summary requested by ${message.author.tag} in ${message.guild.name}`;
      if (filterInfo.timeframe) logMsg += ` (${filterInfo.timeframe})`;
      if (filterInfo.userName) logMsg += ` (user: ${filterInfo.userName})`;
      logMsg += ` [${maxTokens} tokens]`;
      console.log(logMsg);
    }

    // ── Send response ─────────────────────────────────────────────
    await sendResponse(message, aiResponse, config.replyMode);
    markReplied(guildId, false);

    if (isSummary) {
      const isPremium = PREMIUM_ROLE_ID && message.member?.roles.cache.has(PREMIUM_ROLE_ID);
      if (!isPremium) markSummaryUsed(guildId, message.author.id);
    }

  } catch (error) {
    console.error("[Assistant] AI error:", error.message);

    if (mentioned) {
      await message.reply({
        content: "...",
        allowedMentions: { repliedUser: false },
      }).catch(() => {});
    }
  }
}

module.exports = { handleMessage };