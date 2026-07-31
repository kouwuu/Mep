const path = require("path");
const { PluginManager } = require(path.join(__dirname, "pluginManager"));
const { monitoring } = require(path.join(__dirname, "monitoring"));
const { reloadLocales } = require(path.join(__dirname, "i18n"));

let manager = null;

async function run(client, options = {}) {
  manager = new PluginManager({
    rootDir: path.join(__dirname, ".."),
    botVersion: options.botVersion || process.env.BOT_VERSION || "1.0.0",
  });
  await manager.initialize(client);

  // Reload all locale files after plugins are initialized. This ensures any
  // locale changes made between process start and plugin load are picked up,
  // and that plugin-level locale files added during onLoad/onEnable are merged.
  reloadLocales();

  await manager.runHealthChecks();
}

async function reloadPlugin(pluginName, client) {
  if (!manager) return false;
  return manager.reloadPlugin(pluginName, client);
}

async function shutdown(client) {
  if (!manager) return;
  const names = [...manager.plugins.keys()].reverse();
  for (const name of names) {
    await manager.unloadPlugin(name, client);
  }
  monitoring.info("All plugins unloaded");
}

function getManager() {
  return manager;
}

module.exports = { run, reloadPlugin, shutdown, getManager };
