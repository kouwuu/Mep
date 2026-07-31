/**
 * ROOMLET/constants.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Plugin constants for Roomlet.
 */

"use strict";

module.exports = {
  // Plugin metadata
  PLUGIN_NAME: "Roomlet",
  PLUGIN_VERSION: "1.0.0",
  
  // API
  DEFAULT_API_URL: "https://koregous.vercel.app/api/feed/latest",
  
  // Subscription limits
  MAX_SUBSCRIPTIONS_FREE: 10,
  
  // Polling configuration
  DEFAULT_POLL_INTERVAL_MS: 2 * 60 * 1000,  // 2 minutes
  DEFAULT_POST_DELAY_MS: 3000,               // 3 seconds
  
  // Posting limits
  MAX_BURST: 3,          // max new items delivered per subscription per poll
  INITIAL_ITEMS: 3,      // number of recent items to show on first subscription
  
  // Colors
  ROOMLET_PURPLE: 0x8B5CF6,
  
  // Category colors
  CATEGORY_COLORS: {
    photography: 0x3B82F6,  // blue-500
    art:         0xEC4899,  // pink-500
    gaming:      0x8B5CF6,  // purple-500
    design:      0x06B6D4,  // cyan-500
    music:       0xF59E0B,  // amber-500
    writing:     0x10B981,  // emerald-500
  },
  
  // Subscription types
  SUB_TYPE_CATEGORY: "category",
  SUB_TYPE_CREATOR: "creator",
};
