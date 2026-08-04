/**
 * tools/fixPlaceholders.js
 * ────────────────────────────────────────────────────────────────────────────
 * Fix incorrectly translated placeholder names
 * Placeholders MUST stay in English regardless of the translation language
 */

const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.join(__dirname, "..");
const SKIP_DIRS = new Set(["node_modules", ".git", "data", "tests", "tools", "docs", "refs", ".kiro", ".github", ".idea", ".cursor"]);

// Mapping of incorrectly translated placeholders to correct English ones
const PLACEHOLDER_FIXES = {
  // Spanish
  "{canal}": "{channel}",
  "{modo}": "{mode}",
  "{estado}": "{mood}",
  "{icono}": "{icon}",
  "{probabilidad}": "{chance}",
  "{presencia}": "{presence}",
  "{idioma}": "{lang}",
  "{{canal}}": "{{channel}}",
  "{{modo}}": "{{mode}}",
  "{ícone}": "{icon}",
  
  // Portuguese
  "{humor}": "{mood}",
  
  // French
  "{salon}": "{channel}",
  "{humeur}": "{mood}",
  "{langue}": "{lang}",
  "{{salon}}": "{{channel}}",
};

// Remove unwanted suffixes
const REMOVE_SUFFIXES = [
  " (miau)",
  " (miado)",
  " (miaou)"
];

function discoverPluginFolders() {
  const folders = [];
  
  for (const entry of fs.readdirSync(ROOT_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue;
    
    const localesPath = path.join(ROOT_DIR, entry.name, "locales");
    if (fs.existsSync(localesPath) && fs.statSync(localesPath).isDirectory()) {
      folders.push({
        name: entry.name,
        path: localesPath
      });
    }
  }
  
  // Add core
  folders.unshift({ name: "core", path: path.join(ROOT_DIR, "core", "locales") });
  
  return folders;
}

function fixFile(filePath) {
  if (!fs.existsSync(filePath)) return false;
  
  let content = fs.readFileSync(filePath, "utf8");
  let changed = false;
  
  // Fix placeholders
  for (const [wrong, correct] of Object.entries(PLACEHOLDER_FIXES)) {
    if (content.includes(wrong)) {
      content = content.replaceAll(wrong, correct);
      changed = true;
    }
  }
  
  // Remove suffixes
  for (const suffix of REMOVE_SUFFIXES) {
    if (content.includes(suffix)) {
      content = content.replaceAll(suffix, "");
      changed = true;
    }
  }
  
  if (changed) {
    fs.writeFileSync(filePath, content, "utf8");
    return true;
  }
  
  return false;
}

const plugins = discoverPluginFolders();
const langs = ["es", "pt-BR", "fr"];

let fixed = 0;
let total = 0;

console.log("[FixPlaceholders] Scanning for placeholder issues...\n");

for (const plugin of plugins) {
  for (const lang of langs) {
    const filePath = path.join(plugin.path, `${lang}.js`);
    total++;
    
    if (fixFile(filePath)) {
      console.log(`✓ Fixed: ${plugin.name}/locales/${lang}.js`);
      fixed++;
    }
  }
}

console.log(`\n[FixPlaceholders] Complete!`);
console.log(`  Fixed: ${fixed}/${total} files`);
console.log(`\nRun validation: node tools/runLocaleValidation.js`);

