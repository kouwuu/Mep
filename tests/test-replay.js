const path = require('path');
const { validatePlugin } = require('./core/pluginValidator');
const pluginDir = path.join(__dirname, 'REPLAY');
console.log('Validation:', validatePlugin(pluginDir, new Set()));
try {
  const plugin = require(path.join(pluginDir, 'index.js'));
  console.log('Require success:', Object.keys(plugin));
} catch (e) {
  console.error('Require error:', e);
}
