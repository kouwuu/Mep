/**
 * tools/removeLanguages.js
 * ────────────────────────────────────────────────────────────────────────────
 * Remove French and Portuguese locale files
 */

const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.join(__dirname, "..");
const SKIP_DIRS = new Set(["node_modules", ".git", "data", "tests", "tools", "docs", "refs", ".kiro", ".github", ".idea", ".cursor"]);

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
  
  folders.unshift({ name: "core", path: path.join(ROOT_DIR, "core", "locales") });
  
  return folders;
}

const plugins = discoverPluginFolders();
const langsToRemove = ["pt-BR", "fr"];

let removed = 0;

console.log("[RemoveLanguages] Removing French and Portuguese locale files...\n");

for (const plugin of plugins) {
  for (const lang of langsToRemove) {
    const filePath = path.join(plugin.path, `${lang}.js`);
    
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`✓ Removed: ${plugin.name}/locales/${lang}.js`);
      removed++;
    }
  }
}

console.log(`\n[RemoveLanguages] Complete!`);
console.log(`  Removed: ${removed} files`);
console.log(`\nSupported languages: English, Vietnamese, German, Spanish`);
