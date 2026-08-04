/**
 * tools/generateNewLocales.js
 * ────────────────────────────────────────────────────────────────────────────
 * Generates locale files for new languages based on English source files.
 * Creates placeholder translations that need to be filled in by translators.
 */

const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.join(__dirname, "..");
const NEW_LANGUAGES = ["es", "pt-BR", "fr"];
const LANGUAGE_NAMES = {
  es: "Spanish",
  "pt-BR": "Brazilian Portuguese",
  fr: "French"
};

const SKIP_DIRS = new Set(["core", "node_modules", ".git", "data", "tools", "tests", "docs", "refs", ".kiro", ".github", ".idea", ".cursor"]);

function discoverPluginFolders() {
  const folders = [];
  
  for (const entry of fs.readdirSync(ROOT_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue;
    
    const localesPath = path.join(ROOT_DIR, entry.name, "locales");
    if (fs.existsSync(localesPath) && fs.statSync(localesPath).isDirectory()) {
      folders.push({
        name: entry.name,
        path: path.join(ROOT_DIR, entry.name)
      });
    }
  }
  
  return folders;
}

function generateTranslationPlaceholder(value, depth = 0) {
  if (typeof value === "string") {
    return value; // Keep English as placeholder for now
  } else if (Array.isArray(value)) {
    return value;
  } else if (typeof value === "object" && value !== null) {
    const result = {};
    for (const [key, val] of Object.entries(value)) {
      result[key] = generateTranslationPlaceholder(val, depth + 1);
    }
    return result;
  }
  return value;
}

function createLocaleFile(pluginName, lang, englishContent) {
  const langName = LANGUAGE_NAMES[lang];
  const header = `/**
 * ${pluginName}/locales/${lang}.js
 * ─────────────────────────────────────────────────────────────────────────────
 * ${langName} translations for ${pluginName} plugin.
 * TODO: Translate all strings from English
 */

"use strict";

`;

  const content = generateTranslationPlaceholder(englishContent);
  
  // Properly format the module export
  const moduleExport = `module.exports = ${formatObject(content, 0)};\n`;
  
  return header + moduleExport;
}

function formatObject(obj, indent) {
  const spaces = "  ".repeat(indent);
  const innerSpaces = "  ".repeat(indent + 1);
  
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) {
    return JSON.stringify(obj);
  }
  
  const entries = Object.entries(obj);
  if (entries.length === 0) return "{}";
  
  const lines = entries.map(([key, value]) => {
    const formattedKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      return `${innerSpaces}${formattedKey}: ${formatObject(value, indent + 1)}`;
    } else {
      return `${innerSpaces}${formattedKey}: ${JSON.stringify(value)}`;
    }
  });
  
  return `{\n${lines.join(",\n")}\n${spaces}}`;
}

function main() {
  console.log("[GenerateLocales] Starting locale file generation...\n");
  
  const forceRegenerate = process.argv.includes("--force");
  
  const plugins = discoverPluginFolders();
  
  // Add core manually
  plugins.unshift({
    name: "core",
    path: path.join(ROOT_DIR, "core")
  });
  
  let created = 0;
  let skipped = 0;
  let updated = 0;
  
  for (const plugin of plugins) {
    const localesDir = path.join(plugin.path, "locales");
    const enFile = path.join(localesDir, "en.js");
    
    if (!fs.existsSync(enFile)) {
      console.log(`⚠️  ${plugin.name}: No en.js found, skipping`);
      skipped++;
      continue;
    }
    
    // Clear require cache
    delete require.cache[enFile];
    const englishContent = require(enFile);
    
    console.log(`📦 ${plugin.name}`);
    
    for (const lang of NEW_LANGUAGES) {
      const targetFile = path.join(localesDir, `${lang}.js`);
      
      if (fs.existsSync(targetFile) && !forceRegenerate) {
        console.log(`   ↪ ${lang}.js already exists, skipping`);
        skipped++;
        continue;
      }
      
      const fileContent = createLocaleFile(plugin.name, lang, englishContent);
      fs.writeFileSync(targetFile, fileContent, "utf8");
      
      if (fs.existsSync(targetFile) && forceRegenerate) {
        console.log(`   ↻ ${lang}.js regenerated`);
        updated++;
      } else {
        console.log(`   ✓ ${lang}.js created`);
        created++;
      }
    }
  }
  
  console.log(`\n[GenerateLocales] Complete!`);
  console.log(`  Created: ${created}`);
  console.log(`  Updated: ${updated}`);
  console.log(`  Skipped: ${skipped}`);
  console.log(`\n⚠️  NOTE: All new locale files contain English text as placeholders.`);
  console.log(`   These need to be translated by native speakers.`);
  if (!forceRegenerate) {
    console.log(`\n   Use --force to regenerate existing files.`);
  }
}

main();
