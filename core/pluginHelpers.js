/**
 * Load an optional plugin with error handling
 * @param {string} pluginName - Name of the plugin
 * @param {Object} options - Loading options
 * @returns {Object|null} - Plugin API or null if not found
 */
function loadOptionalPlugin(pluginName, options = {}) {
  const {
    path = `../${pluginName}`,
    factory = null,
    property = 'api',
    logger = pluginName,
    warnOnFail = true
  } = options;

  try {
    const exports = require(path);

    let instance = exports;

    // If factory function specified, call it
    if (factory && typeof exports[factory] === 'function') {
      instance = exports[factory]();
    }

    // Extract the desired property
    const api = property ? instance[property] : instance;

    console.log(`[${logger}] ✅ ${pluginName} integrated.`);
    return api;
  } catch (err) {
    if (warnOnFail) {
      // Keep log signature stable for unit tests.
      console.warn(`[${logger}] ⚠️ ${pluginName} not found or failed to load: ${err.message}`);
    }
    return null;
  }

}

/**
 * Check if a plugin is loaded
 * @param {string} pluginName - Name to check
 * @returns {boolean}
 */
function isPluginLoaded(pluginName) {
  try {
    const { getManager } = require('./loader');
    const manager = getManager();
    return manager.plugins.has(pluginName);
  } catch {
    return false;
  }
}

/**
 * Get a loaded plugin's API
 * @param {string} pluginName - Plugin name
 * @returns {Object|null}
 */
function getPluginAPI(pluginName) {
  try {
    const { getManager } = require('./loader');
    const manager = getManager();
    const plugin = manager.plugins.get(pluginName);
    if (!plugin) return null;
    // Always prefer the live _raw.api reference — the spread copy in the map
    // may be stale if the plugin replaced this.api during onLoad() (e.g. Bank
    // starts with `api: {}` then sets it to the real BankAPI instance).
    return plugin._raw?.api || plugin.api || null;
  } catch {
    return null;
  }
}

module.exports = {
  loadOptionalPlugin,
  isPluginLoaded,
  getPluginAPI
};
