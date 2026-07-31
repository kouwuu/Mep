/**
 * Profile/src/statProviders.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Registry for stat provider plugins.
 *
 * A stat provider is any plugin that wants to contribute a stat section to the
 * /profile view embed. Profile owns all rendering; providers only supply data.
 *
 * Provider contract:
 *   async (userId, guildId) => {
 *     label:  string           — section display name, e.g. "Duel Record"
 *     value:  string           — the formatted stat line(s), markdown allowed
 *     icon:   string           — emoji prefix shown next to the label
 *     rank?:  number | null    — optional server rank for this stat
 *   }
 *   or null/undefined if the provider has no data to show for this user.
 *
 * Providers are called at embed render time. If a provider throws or returns
 * null, that section is silently skipped — a broken plugin never breaks Profile.
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

/** @typedef {{ label: string, value: string, icon: string, rank?: number | null }} StatSection */

/** @type {Map<string, (userId: string, guildId: string | null) => Promise<StatSection | null>>} */
const _providers = new Map();

/**
 * Register a stat provider.
 * Call this from your plugin's onEnable() after loading the Profile API.
 *
 * @param {string}   pluginName  Unique key, e.g. "Duel", "Chatter". Used for
 *                               /profile hide and as the display label fallback.
 * @param {Function} providerFn  async (userId, guildId) => StatSection | null
 */
function registerStatProvider(pluginName, providerFn) {
  if (typeof providerFn !== "function") {
    throw new TypeError(`[Profile] registerStatProvider: providerFn for "${pluginName}" must be a function`);
  }
  if (_providers.has(pluginName)) {
    console.warn(`[Profile] ⚠️  Stat provider "${pluginName}" is being re-registered. Overwriting.`);
  }
  _providers.set(pluginName, providerFn);
  console.log(`[Profile] 📊 Stat provider registered: ${pluginName}`);
}

/**
 * Unregister a stat provider.
 * Call this from your plugin's onDisable().
 *
 * @param {string} pluginName
 */
function unregisterStatProvider(pluginName) {
  if (_providers.delete(pluginName)) {
    console.log(`[Profile] 📊 Stat provider unregistered: ${pluginName}`);
  }
}

/**
 * Collect stat sections for a user from all registered providers.
 * Providers that throw, return null, or return undefined are silently skipped.
 *
 * @param {string}        userId
 * @param {string | null} guildId
 * @param {Set<string>}   hiddenProviders  Set of provider names the user has hidden
 * @returns {Promise<Array<{ pluginName: string, label: string, value: string, icon: string, rank?: number | null }>>}
 */
async function collectStats(userId, guildId, hiddenProviders = new Set()) {
  const results = [];

  for (const [pluginName, providerFn] of _providers) {
    if (hiddenProviders.has(pluginName)) continue;

    try {
      const section = await providerFn(userId, guildId);
      if (!section || !section.value) continue;

      results.push({
        pluginName,
        label: section.label ?? pluginName,
        value: section.value,
        icon:  section.icon  ?? "📊",
        rank:  section.rank  ?? null,
      });
    } catch (err) {
      console.error(`[Profile] ❌ Stat provider "${pluginName}" threw an error:`, err);
    }
  }

  return results;
}

/**
 * Returns the names of all currently registered providers.
 * Used by /profile hide to build the autocomplete list.
 *
 * @returns {string[]}
 */
function getProviderNames() {
  return [..._providers.keys()];
}

module.exports = { registerStatProvider, unregisterStatProvider, collectStats, getProviderNames };