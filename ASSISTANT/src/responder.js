const { callAI }          = require("../../core/aiClient");
const { getLanguage } = require("../../core/guildSettings");
const { isBotDeveloper } = require("../../core/permissions");
const {
  buildSystemPrompt,
  SUMMARY_PROMPT,
  DEFAULTS,
} = require("../config");
const {
  getConfig,
  isOnGlobalCooldown,
  markReplied,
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
 * Fetch recent messages and format them as conversation context.
 * @param {Object} channel - Discord channel
 * @param {number} limit - Number of messages to fetch
 * @param {boolean} deepContext - Whether to fetch extended context for summaries
 * @param {Object} filters - Optional filters { timeMinutes, userId }
 * @returns {Promise<{context: string, messageCount: number, oldestTimestamp: number}>}
 */
async function fetchContext(channel, limit = DEFAULTS.contextSize, deepContext = false, filters = {}) {
  try {
    const messages = await channel.messages.fetch({ limit });
    let sorted = [...messages.values()].reverse(); // oldest → newest

    // Apply time-based filter if specified
    if (filters.timeMinutes) {
      const cutoffTime = Date.now() - (filters.timeMinutes * 60 * 1000);
      sorted = sorted.filter(m => m.createdTimestamp >= cutoffTime);
    }

    // Apply user-based filter if specified
    if (filters.userId) {
      sorted = sorted.filter(m => m.author.id === filters.userId);
    }

    const messageCount = sorted.length;
    const oldestTimestamp = sorted.length > 0 ? sorted[0].createdTimestamp : Date.now();

    // Format messages with richer context for summaries
    const contextStr = sorted.map((m) => {
      const name = m.author.bot && m.author.id === channel.client.user.id
        ? "Mep"
        : m.member?.displayName ?? m.author.username;
      
      let line = `${name}: ${m.content}`;
      
      // Add metadata for summaries
      if (deepContext) {
        // Include timestamp for temporal context
        const time = new Date(m.createdTimestamp).toLocaleTimeString('en-US', { 
          hour: '2-digit', 
          minute: '2-digit' 
        });
        line = `[${time}] ${line}`;
        
        // Note attachments
        if (m.attachments.size > 0) {
          const attachTypes = [...m.attachments.values()].map(a => {
            if (a.contentType?.startsWith('image')) return 'image';
            if (a.contentType?.startsWith('video')) return 'video';
            return 'file';
          }).join(', ');
          line += ` [attached: ${attachTypes}]`;
        }
        
        // Note reactions for engagement context
        if (m.reactions.cache.size > 0) {
          const reactionCount = m.reactions.cache.reduce((sum, r) => sum + r.count, 0);
          line += ` [${reactionCount} reactions]`;
        }
      }
      
      return line;
    }).join("\n");

    return {
      context: contextStr,
      messageCount,
      oldestTimestamp,
    };
  } catch (error) {
    console.error("[Assistant] Error fetching context:", error.message);
    return { context: "", messageCount: 0, oldestTimestamp: Date.now() };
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
      
      messages.push({
        role: "system",
        content: `here is the ${contextDesc} in this channel${messageCountInfo} (oldest to newest):\n\n${contextStr}`,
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

// ── Trigger checks ────────────────────────────────────────────────────────────

function isMentioned(message, client) {
  return message.mentions.users.has(client.user.id);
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
    // Silently skip - not mentioned
    return;
  }

  // ── Bot Developer Check: Only respond to authorized devs ───────────
  const isDev = isBotDeveloper(message.author.id);
  
  if (!isDev) {
    console.log(`[Assistant] Blocked non-dev user: ${message.author.tag} (${message.author.id})`);
    return; // Silently ignore non-developers
  }

  console.log(`[Assistant] Triggered by DEV ${message.author.tag} (mentioned: ${mentioned})`);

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
    
    // Fetch appropriate context size
    const contextLimit = isSummary ? DEFAULTS.summaryContextSize : DEFAULTS.contextSize;
    const { context: contextStr, messageCount } = await fetchContext(
      message.channel, 
      contextLimit, 
      isSummary, 
      filters
    );
    
    // Add message count to filter info
    if (messageCount > 0) {
      filterInfo.messageCount = messageCount;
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

    // Use premium token limit for summaries (dev-only feature)
    let maxTokens = DEFAULTS.maxTokens;
    if (isSummary) {
      maxTokens = DEFAULTS.premiumSummaryMaxTokens;
    }

    const aiResponse = await callAI({
      messages,
      max_tokens:  maxTokens,
      temperature: isSummary ? 0.7 : DEFAULTS.temperature,
    });

    if (isSummary) {
      let logMsg = `[Assistant] 📝 Summary requested by DEV in ${message.guild.name}`;
      if (filterInfo.timeframe) logMsg += ` (${filterInfo.timeframe})`;
      if (filterInfo.userName) logMsg += ` (user: ${filterInfo.userName})`;
      logMsg += ` [${maxTokens} tokens]`;
      console.log(logMsg);
    }

    // ── Send response ─────────────────────────────────────────────
    await sendResponse(message, aiResponse, config.replyMode);
    markReplied(guildId, false);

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