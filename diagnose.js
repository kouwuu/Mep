const fs = require('fs');
const path = require('path');
const { validatePlugin } = require('./core/pluginValidator');
const pluginDir = path.join(__dirname, 'REPLAY');

const details = validatePlugin(pluginDir, new Set());
console.log("Validation details:");
console.log(JSON.stringify(details, null, 2));

try {
  const plugin = require(path.join(pluginDir, "index.js"));
  console.log("Require successful!");
  console.log("Exported keys:", Object.keys(plugin));
  console.log("Has onLoad?", typeof plugin.onLoad === 'function');
  console.log("Has onEnable?", typeof plugin.onEnable === 'function');
} catch (err) {
  console.error("Require failed!", err);
}

// Try requiring the handlers
try {
  const handlers = require('./REPLAY/src/handlers.js');
  console.log("Handlers require successful!");
} catch (err) {
  console.error("Handlers require failed!", err);
}
