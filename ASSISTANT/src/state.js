const { DEFAULTS, COOLDOWNS } = require("../config");

// ── Per-guild cooldown state (in-memory only — intentionally resets on restart) ──

/** @type {Map<string, number>} guildId → timestamp of last Mep reply */
const lastReply = new Map();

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

module.exports = {
  getConfig,
  isOnGlobalCooldown,
  markReplied,
};
