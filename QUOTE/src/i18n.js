"use strict";

const fs = require("fs");
const path = require("path");

const LOCALES = ["en", "vi", "de"];
const LOCALE_DIR = path.join(__dirname, "..", "locales");

// Load all locale files
const locales = {};
for (const lang of LOCALES) {
  const localePath = path.join(LOCALE_DIR, `${lang}.js`);
  if (fs.existsSync(localePath)) {
    locales[lang] = require(localePath);
  } else {
    locales[lang] = {};
  }
}

/**
 * Translate a key for the given guild's language.
 * Falls back to English if guild language isn't found or key is missing.
 * Falls back to the key itself if not found anywhere.
 * 
 * @param {string|null} guildId - Guild ID (null for DMs/cross-server)
 * @param {string} key - Translation key (e.g., "quote.btn.post")
 * @param {Object} args - Optional template variables {category: "style"}
 * @returns {string}
 */
function t(guildId, key, args = {}) {
  // Try to get guild language from core settings if available
  let lang = "en";
  if (guildId) {
    try {
      const guildSettings = require("../../core/guildSettings");
      lang = guildSettings.getLanguage(guildId) || "en";
    } catch {
      // If core/guildSettings isn't available or fails, default to English
      lang = "en";
    }
  }

  // Get translation from guild language, fallback to English, fallback to key
  let str = locales[lang]?.[key] ?? locales.en?.[key] ?? key;

  // Replace template variables {category} etc.
  for (const [k, v] of Object.entries(args)) {
    str = str.replace(new RegExp(`\\{${k}\\}`, "g"), v);
  }

  return str;
}

module.exports = { t };
