// Welcomer/constants.js

const EMBED_COLOR = 0x5865f2; // Discord blurple, used if/when an embed variant is added later

// Limits
const MAX_MESSAGES_FREE = 3;      // Free users limited to 3 messages
const MAX_MESSAGES_PREMIUM = 10;  // Premium/supporter users get 10 messages
const MAX_MESSAGES_DEV = 10;      // Dev servers (same as premium for now)

module.exports = {
  EMBED_COLOR,
  MAX_MESSAGES_FREE,
  MAX_MESSAGES_PREMIUM,
  MAX_MESSAGES_DEV,
  // Legacy exports (deprecated, will be removed)
  MAX_MESSAGES_NORMAL: MAX_MESSAGES_FREE,
};
