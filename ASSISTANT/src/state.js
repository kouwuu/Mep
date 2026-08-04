const { DEFAULTS, COOLDOWNS } = require("../config");

// ── Per-guild cooldown state (in-memory only — intentionally resets on restart) ──

/** @type {Map<string, number>} guildId → timestamp of last Mep reply */
const lastReply = new Map();

/**
 * Per-user summary cooldown, scoped per guild (key: `${guildId}:${userId}`).
 * Summaries are the expensive path (paginated fetches + a much larger
 * prompt), so they get their own longer cooldown separate from the cheap
 * global per-guild reply cooldown above.
 * @type {Map<string, number>} "guildId:userId" → timestamp of last summary
 */
const lastSummary = new Map();

// ── Config ────────────────────────────────────────────────────────────────────

function getConfig(_guildId) {
  return {
    replyMode: DEFAULTS.replyMode,
  };
}

// ── Cooldown helpers ──────────────────────────────────────────────────────────

function isOnGlobalCooldown(guildId) {
  const last = lastReply.get(guildId) ?? 0;
  return Date.now() - last < COOLDOWNS.global;
}

function markReplied(guildId) {
  lastReply.set(guildId, Date.now());
}

function isOnSummaryCooldown(guildId, userId) {
  const last = lastSummary.get(`${guildId}:${userId}`) ?? 0;
  return Date.now() - last < COOLDOWNS.summary;
}

/** Milliseconds remaining before this user can request another summary. */
function getSummaryCooldownRemaining(guildId, userId) {
  const last = lastSummary.get(`${guildId}:${userId}`) ?? 0;
  return Math.max(0, COOLDOWNS.summary - (Date.now() - last));
}

function markSummaryUsed(guildId, userId) {
  lastSummary.set(`${guildId}:${userId}`, Date.now());
}

module.exports = {
  getConfig,
  isOnGlobalCooldown,
  markReplied,
  isOnSummaryCooldown,
  getSummaryCooldownRemaining,
  markSummaryUsed,
};