"use strict";

/**
 * tools/commandDiscovery.js
 *
 * Command Auto-Discovery System for the Mep Discord bot.
 *
 * Scans all plugin directories, extracts slash/context-menu/user command
 * definitions, validates them, detects duplicates, and caches results for
 * incremental re-scans.
 *
 * Requirements: 2.1 – 2.12
 */

const fs   = require("fs");
const path = require("path");

// ── Constants ──────────────────────────────────────────────────────────────

/** Directories that are never plugins */
const SKIP_DIRS = new Set([
  "node_modules", ".git", ".github", ".idea", ".kiro", ".cursor",
  "core", "tests", "tools", "docs", "data", "logs", "coverage",
  "dist", ".cache", ".backups",
]);

/** Standard locations to check for command files inside a plugin dir */
const COMMAND_FILE_CANDIDATES = [
  path.join("src", "commands.js"),
  path.join("src", "commands.ts"),
  "commands.js",
  path.join("src", "commands", "index.js"),
];

const CACHE_DIR  = path.join(__dirname, "..", ".cache");
const CACHE_FILE = path.join(CACHE_DIR, "plugin-metadata.json");

// ── Plugin Scanner (Task 7.1) ──────────────────────────────────────────────

/**
 * Scan rootDir for plugin directories.
 * A directory is a plugin if it contains an index.js at its root.
 *
 * @param {string} rootDir - Absolute path to the workspace root
 * @returns {Array<{name: string, path: string, indexFile: string}>}
 */
function scanPlugins(rootDir) {
  const plugins = [];

  let entries;
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch (err) {
    throw new Error(`[CommandDiscovery] Cannot read root directory "${rootDir}": ${err.message}`);
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (SKIP_DIRS.has(entry.name)) continue;

    const pluginPath = path.join(rootDir, entry.name);
    const indexFile  = path.join(pluginPath, "index.js");

    if (!fs.existsSync(indexFile)) continue;

    plugins.push({
      name:      entry.name,
      path:      pluginPath,
      indexFile,
    });
  }

  // Deterministic order
  plugins.sort((a, b) => a.name.localeCompare(b.name));
  return plugins;
}

// ── Command Extractor (Task 7.2) ───────────────────────────────────────────

/**
 * Given a resolved require()'d module, extract all command JSON objects.
 * Handles all export shapes used in this codebase:
 *   - Array of builders/plain JSON             → [ builder, ... ]
 *   - { commands: [...] }
 *   - { definitions: [...] }
 *   - { data: builder }
 *   - Single builder / plain object
 *
 * @param {*} mod - The required module
 * @returns {object[]} Array of plain JSON command payloads
 */
function extractCommandsFromModule(mod) {
  const raw = mod?.commands ?? mod?.definitions ?? mod?.data ?? mod;
  const items = Array.isArray(raw) ? raw : [raw];

  return items
    .filter(Boolean)
    .map((item) => (typeof item.toJSON === "function" ? item.toJSON() : item))
    .filter((item) => item && typeof item.name === "string" && item.name.length > 0);
}

/**
 * Attempt to load a command file and extract its commands.
 * Returns null if the file cannot be loaded.
 *
 * @param {string} filePath - Absolute path to the command file
 * @param {string} pluginName
 * @returns {{ filePath: string, commands: object[] } | null}
 */
function loadCommandFile(filePath, pluginName) {
  try {
    // Always get a fresh copy (important if modules mutate state)
    delete require.cache[require.resolve(filePath)];
    const mod = require(filePath);
    const commands = extractCommandsFromModule(mod);
    return { filePath, commands };
  } catch (err) {
    console.warn(`[CommandDiscovery] ✗ Could not load "${path.relative(process.cwd(), filePath)}" for plugin "${pluginName}": ${err.message}`);
    return null;
  }
}

/**
 * Find and extract commands from a single plugin directory.
 *
 * @param {{ name: string, path: string }} plugin
 * @returns {CommandDefinition[]}
 */
function extractPluginCommands(plugin) {
  const found = [];

  for (const candidate of COMMAND_FILE_CANDIDATES) {
    const filePath = path.join(plugin.path, candidate);
    if (!fs.existsSync(filePath)) continue;

    const result = loadCommandFile(filePath, plugin.name);
    if (!result || result.commands.length === 0) continue;

    for (const cmd of result.commands) {
      // Determine command type
      // type 2 = User, type 3 = Message (context menu), absent/1 = Slash
      let type = "slash";
      if (cmd.type === 2) type = "userCommand";
      else if (cmd.type === 3) type = "contextMenu";

      found.push({
        plugin:   plugin.name,
        name:     cmd.name,
        type,
        gated:    false, // gated commands come through PluginCommandRegistry
        filePath: result.filePath,
        data:     cmd,
      });
    }

    // Only use the first candidate that succeeds
    break;
  }

  return found;
}

// ── Command Registry & Validation (Task 7.3) ──────────────────────────────

/**
 * @typedef {Object} CommandDefinition
 * @property {string} plugin   - Plugin name
 * @property {string} name     - Command name
 * @property {string} type     - "slash" | "contextMenu" | "userCommand"
 * @property {boolean} gated   - Whether this is a per-guild gated command
 * @property {string} filePath - Source file
 * @property {object} data     - Raw JSON payload
 */

/**
 * @typedef {Object} CommandRegistry
 * @property {CommandDefinition[]} commands   - All discovered commands
 * @property {string[]}            warnings   - Non-fatal issues
 * @property {string[]}            errors     - Fatal issues (duplicates, missing names)
 * @property {boolean}             valid      - True if no errors
 */

/**
 * Build a CommandRegistry from a flat list of definitions.
 * Detects duplicates and validates each entry.
 *
 * @param {CommandDefinition[]} definitions
 * @returns {CommandRegistry}
 */
function buildRegistry(definitions) {
  const errors   = [];
  const warnings = [];
  const seen     = new Map(); // name → first plugin that registered it
  const unique   = [];

  for (const def of definitions) {
    // Basic validation
    if (!def.name || def.name.trim() === "") {
      errors.push(`Plugin "${def.plugin}" exported a command with no name in ${def.filePath}`);
      continue;
    }

    const key = def.name.toLowerCase();

    if (seen.has(key)) {
      const first = seen.get(key);
      errors.push(
        `Duplicate command name "${def.name}" — first registered by plugin "${first}", conflict with plugin "${def.plugin}" (${def.filePath})`
      );
      continue;
    }

    // Warn about commands that don't follow Discord naming rules
    if (def.type === "slash" && !/^[\w-]{1,32}$/.test(def.name)) {
      warnings.push(`Plugin "${def.plugin}" command "${def.name}" has an unusual name (Discord requires lowercase letters, numbers, hyphens, max 32 chars)`);
    }

    seen.set(key, def.plugin);
    unique.push(def);
  }

  return {
    commands: unique,
    warnings,
    errors,
    valid: errors.length === 0,
  };
}

// ── Caching & Incremental Discovery (Task 7.4) ────────────────────────────

/**
 * Read the on-disk metadata cache.
 * Returns null if the cache doesn't exist or can't be parsed.
 *
 * @returns {object | null}
 */
function readCache() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return null;
    return JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
  } catch {
    return null;
  }
}

/**
 * Write updated metadata cache to disk.
 *
 * @param {object} data
 */
function writeCache(data) {
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    fs.writeFileSync(CACHE_FILE, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.warn(`[CommandDiscovery] Could not write cache: ${err.message}`);
  }
}

/**
 * Get the latest mtime (ms) across all relevant files in a plugin directory.
 * Used to detect changes since last scan.
 *
 * @param {string} pluginPath
 * @returns {number}
 */
function getPluginMtime(pluginPath) {
  let newest = 0;

  const check = (filePath) => {
    try {
      const stat = fs.statSync(filePath);
      if (stat.mtimeMs > newest) newest = stat.mtimeMs;
    } catch { /* ignore */ }
  };

  check(path.join(pluginPath, "index.js"));
  for (const candidate of COMMAND_FILE_CANDIDATES) {
    check(path.join(pluginPath, candidate));
  }

  return newest;
}

// ── Main Discovery Entry Point ─────────────────────────────────────────────

/**
 * Discover all commands across all plugins.
 *
 * Pass `incremental: true` to skip plugins whose files haven't changed since
 * the last scan (uses .cache/plugin-metadata.json).
 *
 * @param {object} [options]
 * @param {string}  [options.rootDir]      - Override workspace root (defaults to repo root)
 * @param {boolean} [options.incremental]  - Use cached results for unchanged plugins
 * @param {boolean} [options.verbose]      - Print progress info
 * @returns {{ registry: CommandRegistry, plugins: object[], durationMs: number }}
 */
function discoverCommands(options = {}) {
  const start   = Date.now();
  const rootDir = options.rootDir || path.join(__dirname, "..");
  const verbose = options.verbose !== false; // default true

  // 1. Scan plugins
  const plugins = scanPlugins(rootDir);

  if (verbose) {
    console.log(`[CommandDiscovery] Found ${plugins.length} plugin(s)`);
  }

  // 2. Load cache if incremental mode
  const cache     = options.incremental ? (readCache() || {}) : {};
  const newCache  = {};
  const allDefs   = [];

  for (const plugin of plugins) {
    const mtime = getPluginMtime(plugin.path);
    newCache[plugin.name] = { mtime };

    // If incremental and nothing changed, reuse cached commands
    if (options.incremental && cache[plugin.name] && cache[plugin.name].mtime === mtime && cache[plugin.name].commands) {
      if (verbose) {
        console.log(`[CommandDiscovery]   ↩ ${plugin.name} (cached)`);
      }
      allDefs.push(...cache[plugin.name].commands);
      newCache[plugin.name].commands = cache[plugin.name].commands;
      continue;
    }

    // Extract fresh
    const cmds = extractPluginCommands(plugin);
    if (verbose) {
      const label = cmds.length > 0 ? `${cmds.length} command(s)` : "no commands";
      console.log(`[CommandDiscovery]   ✓ ${plugin.name} → ${label}`);
    }

    allDefs.push(...cmds);
    newCache[plugin.name].commands = cmds;
  }

  // 3. Persist updated cache
  writeCache(newCache);

  // 4. Build registry (validates + deduplicates)
  const registry = buildRegistry(allDefs);

  const durationMs = Date.now() - start;

  if (verbose) {
    console.log(`[CommandDiscovery] Done in ${durationMs}ms — ${registry.commands.length} command(s) registered`);
    if (registry.warnings.length) {
      registry.warnings.forEach((w) => console.warn(`[CommandDiscovery] ⚠ ${w}`));
    }
    if (registry.errors.length) {
      registry.errors.forEach((e) => console.error(`[CommandDiscovery] ✗ ${e}`));
    }
  }

  return { registry, plugins, durationMs };
}

// ── Exports ────────────────────────────────────────────────────────────────

module.exports = {
  scanPlugins,
  extractCommandsFromModule,
  extractPluginCommands,
  loadCommandFile,
  buildRegistry,
  discoverCommands,
  readCache,
  writeCache,
  getPluginMtime,
  // Exposed for testing
  SKIP_DIRS,
  COMMAND_FILE_CANDIDATES,
  CACHE_FILE,
};
