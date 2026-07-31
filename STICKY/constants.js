module.exports = {
  PLUGIN_NAME: "Sticky",

  // How many new messages must land in the channel before we repost the sticky.
  DEFAULT_TRIGGER_AFTER: 4,
  MIN_TRIGGER_AFTER: 1,
  MAX_TRIGGER_AFTER: 50,

  // Hard floor on repost frequency, regardless of trigger_after — protects
  // against rate limits / spammy channels with after:1.
  MIN_REPOST_INTERVAL_MS: 3000,

  // Discord hard limits we validate against before hitting the API.
  MAX_CONTENT_LENGTH: 2000,
  MAX_EMBEDS: 10,

  EMBED_COLOR: 0x5865f2,

  // Guardrail so one guild can't silently create dozens of stickies.
  MAX_STICKIES_PER_GUILD: 25,
};
