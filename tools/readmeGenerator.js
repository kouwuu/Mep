"use strict";

/**
 * tools/readmeGenerator.js
 *
 * Plugin README Generation System for the Mep Discord bot.
 *
 * Scans plugin directories, extracts metadata (name, commands, dependencies,
 * locale support, APIs), and generates standardized README.md files for
 * plugins that are missing documentation.
 *
 * Requirements: 11.1 – 11.12
 */

const fs   = require("fs");
const path = require("path");

const ROOT_DIR = path.join(__dirname, "..");
const LANGUAGES = ["en", "vi", "de"];

const SKIP_DIRS = new Set([
  "node_modules", ".git", ".github", ".idea", ".kiro", ".cursor",
  "core", "tests", "tools", "docs", "data", "logs", "coverage",
  "dist", ".cache", ".backups",
]);

// ── Metadata Extractor (Task 15.2) ────────────────────────────────────────

/**
 * Extract plugin metadata from index.js source.
 *
 * @param {string} source
 * @returns {{ name: string, version: string, dependencies: object, hasAPI: boolean }}
 */
function extractPluginMeta(source) {
  const nameMatch    = /name\s*:\s*["']([^"']+)["']/.exec(source);
  const versionMatch = /version\s*:\s*["']([^"']+)["']/.exec(source);
  const hasAPI       = /\bapi\s*:/.test(source);

  // Extract required/optional dependencies
  const reqMatch = /required\s*:\s*\[([\s\S]*?)\]/.exec(source);
  const optMatch = /optional\s*:\s*\[([\s\S]*?)\]/.exec(source);

  const parseList = (raw) => {
    if (!raw) return [];
    return [...raw.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
  };

  return {
    name:         nameMatch?.[1] || null,
    version:      versionMatch?.[1] || "1.0.0",
    dependencies: {
      required: parseList(reqMatch?.[1]),
      optional: parseList(optMatch?.[1]),
    },
    hasAPI,
  };
}

/**
 * Extract slash command names from a plugin's commands file.
 *
 * @param {string} pluginDir
 * @returns {Array<{ name: string, description: string, type: string }>}
 */
function extractCommands(pluginDir) {
  const COMMAND_CANDIDATES = [
    path.join(pluginDir, "src", "commands.js"),
    path.join(pluginDir, "commands.js"),
    path.join(pluginDir, "src", "commands.ts"),
  ];

  for (const candidate of COMMAND_CANDIDATES) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const src = fs.readFileSync(candidate, "utf8");
      const commands = [];

      // Match .setName('...') and .setDescription('...')
      const names  = [...src.matchAll(/\.setName\s*\(\s*["']([^"']+)["']/g)].map((m) => m[1]);
      const descs  = [...src.matchAll(/\.setDescription\s*\(\s*["']([^"']+)["']/g)].map((m) => m[1]);
      const isCtx  = src.includes("ContextMenuCommandBuilder");

      // First name/desc pair = the top-level command
      if (names.length > 0) {
        commands.push({
          name:        names[0],
          description: descs[0] || "(no description)",
          type:        isCtx ? "context-menu" : "slash",
        });
      }

      return commands;
    } catch { /* skip */ }
  }

  return [];
}

/**
 * Detect which locale files exist for a plugin.
 *
 * @param {string} pluginDir
 * @returns {string[]} Language codes available
 */
function detectLocales(pluginDir) {
  const localesDir = path.join(pluginDir, "locales");
  if (!fs.existsSync(localesDir)) return [];
  return LANGUAGES.filter((lang) => fs.existsSync(path.join(localesDir, `${lang}.js`)));
}

/**
 * Extract exported API method names from index.js.
 *
 * @param {string} source
 * @returns {string[]}
 */
function extractAPIMethods(source) {
  const apiBlock = /\bapi\s*:\s*\{([\s\S]*?)\n\s*\}/.exec(source);
  if (!apiBlock) return [];

  return [...apiBlock[1].matchAll(/^\s*(\w+)\s*[:(]/gm)]
    .map((m) => m[1])
    .filter((n) => !["async", "function", "return", "const", "let", "var"].includes(n));
}

/**
 * Extract environment variable references from source.
 *
 * @param {string} source
 * @returns {string[]}
 */
function extractEnvVars(source) {
  return [...new Set(
    [...source.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1])
  )];
}

// ── README Template System (Task 15.1) ────────────────────────────────────

/**
 * Generate a README.md string from extracted plugin metadata.
 *
 * @param {object} meta
 * @returns {string}
 */
function renderReadme(meta) {
  const {
    name,
    version,
    description,
    commands,
    dependencies,
    locales,
    apiMethods,
    envVars,
    pluginDir,
  } = meta;

  const lines = [];

  // Header
  lines.push(`# ${name}`);
  lines.push("");
  lines.push(description || `${name} plugin for Mep.`);
  lines.push("");
  lines.push("---");
  lines.push("");

  // Commands section
  if (commands.length > 0) {
    lines.push("## Commands");
    lines.push("");
    lines.push("| Command | Type | Description |");
    lines.push("|---------|------|-------------|");
    for (const cmd of commands) {
      lines.push(`| \`/${cmd.name}\` | ${cmd.type} | ${cmd.description} |`);
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  // Dependencies
  if (dependencies.required.length > 0 || dependencies.optional.length > 0) {
    lines.push("## Dependencies");
    lines.push("");
    if (dependencies.required.length > 0) {
      lines.push(`**Required:** ${dependencies.required.join(", ")}`);
    }
    if (dependencies.optional.length > 0) {
      lines.push(`**Optional:** ${dependencies.optional.join(", ")}`);
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  // Locale support
  if (locales.length > 0) {
    const localeNames = { en: "🇬🇧 English", vi: "🇻🇳 Vietnamese", de: "🇩🇪 German" };
    lines.push("## Localization");
    lines.push("");
    lines.push(locales.map((l) => localeNames[l] || l).join(" · "));
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  // Public API
  if (apiMethods.length > 0) {
    lines.push("## Public API");
    lines.push("");
    lines.push(`Access via \`getPluginAPI('${name}')\`:`);
    lines.push("");
    for (const method of apiMethods) {
      lines.push(`- \`${method}()\``);
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  // Environment variables
  if (envVars.length > 0) {
    lines.push("## Environment Variables");
    lines.push("");
    lines.push("| Variable | Required | Description |");
    lines.push("|----------|----------|-------------|");
    for (const v of envVars) {
      lines.push(`| \`${v}\` | — | — |`);
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  // Footer
  lines.push(`_Generated by Mep readmeGenerator · v${version}_`);
  lines.push("");

  return lines.join("\n");
}

// ── README Generator (Task 15.3) ──────────────────────────────────────────

/**
 * Generate (or update) README for a single plugin.
 *
 * @param {string} pluginDir
 * @param {object} [options]
 * @param {boolean} [options.overwrite] - Overwrite existing READMEs (default: false)
 * @param {boolean} [options.dryRun]
 * @returns {{ plugin: string, action: 'created'|'skipped'|'dry-run', path: string }}
 */
function generatePluginReadme(pluginDir, options = {}) {
  const { overwrite = false, dryRun = false } = options;
  const pluginName = path.basename(pluginDir);
  const readmePath = path.join(pluginDir, "README.md");

  // Skip if README exists and we're not overwriting
  if (fs.existsSync(readmePath) && !overwrite) {
    return { plugin: pluginName, action: "skipped", path: readmePath };
  }

  const indexPath = path.join(pluginDir, "index.js");
  if (!fs.existsSync(indexPath)) {
    return { plugin: pluginName, action: "skipped", path: readmePath, reason: "No index.js" };
  }

  const source    = fs.readFileSync(indexPath, "utf8");
  const pluginMeta = extractPluginMeta(source);
  const commands  = extractCommands(pluginDir);
  const locales   = detectLocales(pluginDir);
  const apiMethods= extractAPIMethods(source);
  const envVars   = extractEnvVars(source);

  const meta = {
    name:         pluginMeta.name || pluginName,
    version:      pluginMeta.version,
    description:  null, // let template use default
    commands,
    dependencies: pluginMeta.dependencies,
    locales,
    apiMethods,
    envVars,
    pluginDir,
  };

  const content = renderReadme(meta);

  if (dryRun) {
    return { plugin: pluginName, action: "dry-run", path: readmePath, preview: content };
  }

  fs.writeFileSync(readmePath, content, "utf8");
  return { plugin: pluginName, action: "created", path: readmePath };
}

/**
 * Generate READMEs for all plugins missing documentation.
 *
 * @param {object} [options]
 * @param {string}  [options.rootDir]
 * @param {boolean} [options.overwrite]
 * @param {boolean} [options.dryRun]
 * @param {boolean} [options.verbose]
 * @returns {Array<{plugin: string, action: string, path: string}>}
 */
function generateAllReadmes(options = {}) {
  const { rootDir = ROOT_DIR, overwrite = false, dryRun = false, verbose = true } = options;

  const results = [];

  let entries;
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (SKIP_DIRS.has(entry.name)) continue;

    const pluginDir = path.join(rootDir, entry.name);
    if (!fs.existsSync(path.join(pluginDir, "index.js"))) continue;

    const result = generatePluginReadme(pluginDir, { overwrite, dryRun });
    results.push(result);

    if (verbose) {
      const icon = result.action === "created"  ? "✓" :
                   result.action === "dry-run"   ? "~" : "↩";
      console.log(`[ReadmeGen] ${icon} ${entry.name}: ${result.action}`);
    }
  }

  return results;
}

// ── Exports ────────────────────────────────────────────────────────────────

module.exports = {
  extractPluginMeta,
  extractCommands,
  detectLocales,
  extractAPIMethods,
  extractEnvVars,
  renderReadme,
  generatePluginReadme,
  generateAllReadmes,
};
