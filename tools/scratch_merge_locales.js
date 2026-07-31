const fs = require('fs');
const path = require('path');

const rootDir = 'd:\\Dev Projects\\Mep';
const locales = ['en', 'de', 'vi'];

const pluginMap = {
  persona: 'ASSISTANT',
  confess: 'CONFESS',
  decree: 'DECREE',
  locket: 'LOCKET',
  reminder: 'REMINDER',
  profile: 'PROFILE',
  lore: 'PERSONAL LORE'
};

function deepMerge(target, source) {
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      target[key] = deepMerge(target[key] || {}, source[key]);
    } else if (target[key] === undefined) {
      target[key] = source[key];
    }
  }
  return target;
}

locales.forEach(lang => {
  const corePath = path.join(rootDir, 'core', 'locales', `${lang}.js`);
  if (!fs.existsSync(corePath)) return;
  
  let coreData;
  try {
    coreData = require(corePath);
  } catch(e) {
    console.error('Error requiring', corePath, e);
    return;
  }
  
  let modifiedCore = false;
  
  for (const [coreKey, pluginFolder] of Object.entries(pluginMap)) {
    if (coreData[coreKey]) {
      const pluginLocalePath = path.join(rootDir, pluginFolder, 'locales', `${lang}.js`);
      
      let pluginData = {};
      if (fs.existsSync(pluginLocalePath)) {
        try {
          pluginData = require(pluginLocalePath);
        } catch(e) {
          console.error('Error requiring plugin locale', pluginLocalePath, e);
        }
      }
      
      // Ensure the root key exists in pluginData
      if (!pluginData[coreKey]) {
        pluginData[coreKey] = {};
      }
      
      // Merge coreData[coreKey] into pluginData[coreKey], keeping pluginData's existing values if any
      // Actually we want to fill in MISSING entries in the plugin locales from the core locales
      deepMerge(pluginData[coreKey], coreData[coreKey]);
      
      // Write back to plugin
      const pluginDir = path.dirname(pluginLocalePath);
      if (!fs.existsSync(pluginDir)) {
        fs.mkdirSync(pluginDir, { recursive: true });
      }
      fs.writeFileSync(pluginLocalePath, `module.exports = ${JSON.stringify(pluginData, null, 2)};\n`);
      console.log(`Merged ${coreKey} into ${pluginFolder} for ${lang}`);
      
      // Remove from core
      delete coreData[coreKey];
      modifiedCore = true;
    }
  }
  
  if (modifiedCore) {
    fs.writeFileSync(corePath, `module.exports = ${JSON.stringify(coreData, null, 2)};\n`);
    console.log(`Updated core ${lang}`);
  }
});

console.log("Migration complete.");
