const fs = require("fs");
const path = require("path");
const { getLanguage } = require("./guildSettings");

const LOCALES = ["en", "vi", "de", "es"];
const SKIP_PLUGIN_DIRS = new Set(["core", "node_modules", ".git", "data", ".env"]);
const ROOT_DIR = path.join(__dirname, "..");

// Scan up to two levels deep to find plugin folders that contain a locales/ dir
function discoverPluginFolders() {
  const folders = [];

  for (const entry of fs.readdirSync(ROOT_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || SKIP_PLUGIN_DIRS.has(entry.name)) continue;

    const subPath = path.join(ROOT_DIR, entry.name);
    const subEntries = fs.readdirSync(subPath, { withFileTypes: true });

    const localesPath = path.join(subPath, "locales");
    if (fs.existsSync(localesPath) && fs.statSync(localesPath).isDirectory()) {
      folders.push(entry.name);
    } else {
      // Otherwise scan one level deeper (e.g. plugins/fishing/)
      for (const sub of subEntries) {
        if (sub.isDirectory() && !SKIP_PLUGIN_DIRS.has(sub.name)) {
          const nestedLocalesPath = path.join(subPath, sub.name, "locales");
          if (fs.existsSync(nestedLocalesPath) && fs.statSync(nestedLocalesPath).isDirectory()) {
            folders.push(path.join(entry.name, sub.name));
          }
        }
      }
    }
  }

  return folders;
}

const pluginFolders = discoverPluginFolders();
console.log("[i18n] Discovered plugin folders:", pluginFolders);

function deepMerge(target, source) {
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === "object" && !Array.isArray(source[key])) {
      target[key] = deepMerge(target[key] ?? {}, source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

function buildLocales() {
  return Object.fromEntries(
    LOCALES.map(lang => {
      const basePath = path.join(__dirname, "locales", `${lang}.js`);
      const merged = fs.existsSync(basePath) ? require(basePath) : {};

      for (const pluginFolder of pluginFolders) {
        const pluginLocalePath = path.join(ROOT_DIR, pluginFolder, "locales", `${lang}.js`);
        try {
          const pluginLocale = require(pluginLocalePath);
          deepMerge(merged, pluginLocale);
          console.log(`[i18n] Loaded ${pluginFolder} locale for ${lang}`);
        } catch (err) {
          console.error(`[i18n] ❌ Failed to load ${pluginFolder} locale for ${lang}:`, err.message);
        }
      }

      return [lang, merged];
    })
  );
}

let locales = buildLocales();
console.log("[i18n] Locale keys loaded for 'en':", Object.keys(locales.en).join(", "));

/**
 * Reload all locale files, clearing the require cache first so changes on disk
 * are picked up without a full bot restart.
 */
function reloadLocales() {
  // Clear require cache for every locale file
  for (const pluginFolder of pluginFolders) {
    for (const lang of LOCALES) {
      const localePath = path.join(ROOT_DIR, pluginFolder, "locales", `${lang}.js`);
      if (require.cache[localePath]) {
        delete require.cache[localePath];
      }
    }
  }
  // Also clear core locale files
  for (const lang of LOCALES) {
    const basePath = path.join(__dirname, "locales", `${lang}.js`);
    if (require.cache[basePath]) {
      delete require.cache[basePath];
    }
  }

  locales = buildLocales();
  console.log("[i18n] Locales reloaded. Keys for 'en':", Object.keys(locales.en).join(", "));
}

function t(guildId, key, args = {}) {
  const lang = getLanguage(guildId) || "en";
  const keys = key.split(".");

  let obj = locales[lang];
  for (const k of keys) {
    if (obj == null) break;
    obj = obj[k];
  }

  if (typeof obj !== "string") {
    obj = locales.en;
    for (const k of keys) {
      if (obj == null) break;
      obj = obj[k];
    }
  }

  if (typeof obj !== "string") return key;

  let str = obj;
  for (const [k, v] of Object.entries(args)) {
    str = str.replace(new RegExp(`\\{${k}\\}`, "g"), v);
  }
  return str;
}

/**
 * Like t() but returns the raw value at the key path — arrays, objects, strings.
 * Falls back to "en" if the guild's language doesn't have the key.
 * Returns null if the key doesn't exist in any locale.
 *
 * @param {string} guildId
 * @param {string} key  — dot-separated path
 * @returns {*}
 */
function tRaw(guildId, key) {
  const lang = getLanguage(guildId) || "en";
  const keys = key.split(".");

  for (const l of [lang, "en"]) {
    let obj = locales[l];
    for (const k of keys) {
      if (obj == null) break;
      obj = obj[k];
    }
    if (obj !== undefined && obj !== null) return obj;
  }
  return null;
}

module.exports = { t, tRaw, reloadLocales };