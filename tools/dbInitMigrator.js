"use strict";

/**
 * tools/dbInitMigrator.js
 *
 * Database Initialization Pattern Migrator
 *
 * Transforms the old 3-line boilerplate:
 *   db.registerMigrations([...]);
 *   await db.initialize();
 *   init(db);                    // optional
 *   console.log("[X] 🗄️ ...");   // optional
 *
 * Into the concise autoInit() pattern:
 *   await db.autoInit([...], init);
 *
 * The transformer is purely text-based (regex + structural replacement),
 * which keeps the dependency tree zero (no @babel/parser needed).
 *
 * Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.12
 */

const fs   = require("fs");
const path = require("path");

// ── Backup / Restore (Task 11.1) ──────────────────────────────────────────

const BACKUPS_DIR = path.join(__dirname, "..", ".backups");

/**
 * Create a timestamped backup of a file before transforming it.
 *
 * @param {string} filePath - Absolute path to file being backed up
 * @returns {string} Path to the created backup file
 */
function createBackup(filePath) {
  const ts        = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
  const rel       = path.relative(path.join(__dirname, ".."), filePath);
  const safeName  = rel.replace(/[/\\]/g, "__");
  const backupPath= path.join(BACKUPS_DIR, `${ts}__${safeName}`);

  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  fs.copyFileSync(filePath, backupPath);
  return backupPath;
}

/**
 * Restore a file from a backup.
 *
 * @param {string} backupPath
 * @param {string} targetPath
 */
function restoreBackup(backupPath, targetPath) {
  if (!fs.existsSync(backupPath)) {
    throw new Error(`[Migrator] Backup not found: ${backupPath}`);
  }
  fs.copyFileSync(backupPath, targetPath);
}

/**
 * Delete backups older than retentionDays (default: 30).
 *
 * @param {number} retentionDays
 */
function cleanOldBackups(retentionDays = 30) {
  if (!fs.existsSync(BACKUPS_DIR)) return;

  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  for (const entry of fs.readdirSync(BACKUPS_DIR)) {
    const full = path.join(BACKUPS_DIR, entry);
    try {
      const stat = fs.statSync(full);
      if (stat.mtimeMs < cutoff) {
        fs.unlinkSync(full);
      }
    } catch { /* ignore */ }
  }
}

// ── Pattern Detection (Task 11.2) ─────────────────────────────────────────

/**
 * Check whether a source file uses the old registerMigrations pattern.
 *
 * @param {string} source
 * @returns {boolean}
 */
function hasOldPattern(source) {
  return source.includes("registerMigrations(");
}

/**
 * Check whether a source file already uses autoInit.
 *
 * @param {string} source
 * @returns {boolean}
 */
function hasNewPattern(source) {
  return source.includes(".autoInit(");
}

// ── Transformer (Task 11.2) ────────────────────────────────────────────────

/**
 * Detect the db variable name used in a plugin's onLoad.
 * Looks for patterns like:
 *   const db = new PluginDatabase(...)
 *   pluginDb.registerMigrations(...)
 *
 * @param {string} source
 * @returns {string} variable name (e.g. "db", "pluginDb", "_pluginDb")
 */
function detectDbVarName(source) {
  // Look for the variable that calls registerMigrations
  const match = source.match(/(\w+)\.registerMigrations\s*\(/);
  if (match) return match[1];

  // Fallback: look for PluginDatabase instantiation
  const instantiation = source.match(/(?:const|let|var)\s+(\w+)\s*=\s*new\s+PluginDatabase\s*\(/);
  if (instantiation) return instantiation[1];

  return "db";
}

/**
 * Transform old-style database initialization to autoInit().
 *
 * Handles these cases:
 *
 * Case A — inline migrations array:
 *   db.registerMigrations([...]);
 *   await db.initialize();
 *   init(db);                        // optional callback
 *   console.log("[X] 🗄️ ...");       // optional log
 *   → await db.autoInit([...], init);
 *
 * Case B — external migrations variable:
 *   db.registerMigrations(migrations);
 *   await db.initialize();
 *   db.init(pluginDb);               // optional
 *   → await db.autoInit(migrations, null); (or with callback)
 *
 * The transformation is idempotent: if autoInit is already present,
 * the source is returned unchanged.
 *
 * @param {string} source - Original file content
 * @param {string} [pluginName] - For logging
 * @returns {{ transformed: string, changed: boolean, details: string[] }}
 */
function transformSource(source, pluginName = "unknown") {
  const details = [];

  // Already migrated — idempotent
  if (hasNewPattern(source)) {
    details.push("Already uses autoInit() — skipping");
    return { transformed: source, changed: false, details };
  }

  if (!hasOldPattern(source)) {
    details.push("No registerMigrations() found — nothing to transform");
    return { transformed: source, changed: false, details };
  }

  const dbVar = detectDbVarName(source);
  details.push(`Detected db variable: ${dbVar}`);

  let result = source;
  let changed = false;

  // ── Step 1: Match the full old-style block ────────────────────────────
  // Patterns to replace (in onLoad body):
  //
  //   <dbVar>.registerMigrations(<MIGRATIONS_EXPR>);
  //   await <dbVar>.initialize();
  //   [optional: <initFn>(<dbVar>);]
  //   [optional: console.log(...🗄️...);]
  //
  // We handle two sub-cases:
  //   a) registerMigrations with an array literal [ ... ]
  //   b) registerMigrations with a variable reference

  // Build a flexible multi-line regex that captures the migrations expression
  // and optional init call and log line.
  //
  // We use [\s\S]*? with balancing for the migrations arg since it can be
  // multi-line with nested brackets. Instead, we'll do a manual extraction.

  const transformed = transformBlock(result, dbVar, details);
  if (transformed !== result) {
    result = transformed;
    changed = true;
  }

  if (!changed) {
    details.push("Pattern found but could not be automatically transformed — manual migration needed");
  }

  return { transformed: result, changed, details };
}

/**
 * Core transformation logic. Finds and replaces the registerMigrations block.
 *
 * @param {string} source
 * @param {string} dbVar
 * @param {string[]} details
 * @returns {string}
 */
function transformBlock(source, dbVar, details) {
  const escaped = dbVar.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // Find start of registerMigrations call
  const registerRegex = new RegExp(`(\\s*)${escaped}\\.registerMigrations\\s*\\(`, "m");
  const startMatch    = registerRegex.exec(source);
  if (!startMatch) return source;

  const indent  = startMatch[1];
  const callStart = startMatch.index;

  // Extract the migrations argument (balance parentheses)
  const argStart = startMatch.index + startMatch[0].length - 1; // position of opening (
  const migrationsArg = extractBalancedParens(source, argStart);
  if (!migrationsArg) {
    details.push("Could not balance parentheses for migrations arg — skipping");
    return source;
  }

  // After registerMigrations(...); find await db.initialize();
  const afterRegister = callStart + startMatch[0].length + migrationsArg.inner.length + 2; // +2 for );
  const initRegex     = new RegExp(`\\s*await\\s+${escaped}\\.initialize\\s*\\(\\s*\\);`, "m");
  const initMatch     = initRegex.exec(source.slice(afterRegister));
  if (!initMatch) {
    details.push(`Could not find "await ${dbVar}.initialize()" after registerMigrations — skipping`);
    return source;
  }

  const blockEnd = afterRegister + initMatch.index + initMatch[0].length;

  // Check for optional init callback and console.log after the block
  let afterBlock = source.slice(blockEnd);
  let callbackExpr = "null";
  let extraLines   = "";

  // Match: optional whitespace + initFn(dbVar); — look for a function call passing dbVar
  // Patterns: init(db); | db.init(pluginDb); | handler.init(db);
  const cbRegex = /^\s*(\w+(?:\.\w+)*)\s*\(\s*(\w+)\s*\)\s*;/m;
  const cbMatch = cbRegex.exec(afterBlock);

  if (cbMatch && cbMatch[2] === dbVar) {
    // It's passing the db instance — treat as callback
    const fnName = cbMatch[1];
    callbackExpr = fnName;
    extraLines   = cbMatch[0];
    details.push(`Found init callback: ${fnName}(${dbVar})`);
  } else if (cbMatch) {
    // Check if it's db.init(pluginDb) pattern
    const fn  = cbMatch[1];
    const arg = cbMatch[2];
    if (fn.startsWith(dbVar + ".") || arg === dbVar) {
      callbackExpr = fn;
      extraLines   = cbMatch[0];
      details.push(`Found init callback (db method): ${fn}(${arg})`);
    }
  }

  // Match: optional whitespace + console.log("... 🗄️ ...");
  const remaining = afterBlock.slice(extraLines.length);
  const logRegex  = /^\s*console\.log\s*\([^)]*(?:🗄️|Database ready)[^)]*\)\s*;/m;
  const logMatch  = logRegex.exec(remaining);
  if (logMatch) {
    extraLines += logMatch[0];
    details.push("Removed console.log database ready message (handled by autoInit)");
  }

  // Build the replacement
  const migsExpr = migrationsArg.inner;
  const cbStr    = callbackExpr !== "null" ? `, ${callbackExpr}` : "";
  const replacement = `${indent}await ${dbVar}.autoInit(${migsExpr}${cbStr});`;

  // Splice: replace from callStart to blockEnd+extraLines.length
  const totalEnd = blockEnd + extraLines.length;
  const newSource = source.slice(0, callStart) + replacement + source.slice(totalEnd);

  details.push(`Replaced registerMigrations + initialize → autoInit() at offset ${callStart}`);
  return newSource;
}

/**
 * Extract the content inside balanced parentheses starting at `pos`.
 * Returns the inner content (excluding the outer parens).
 *
 * @param {string} source
 * @param {number} pos - Position of the opening '('
 * @returns {{ inner: string } | null}
 */
function extractBalancedParens(source, pos) {
  if (source[pos] !== "(") return null;

  let depth  = 0;
  let start  = pos;
  let i      = pos;
  let inStr  = false;
  let strChar= "";

  while (i < source.length) {
    const ch = source[i];

    if (inStr) {
      if (ch === "\\" ) { i += 2; continue; }
      if (ch === strChar) inStr = false;
    } else {
      if (ch === "'" || ch === '"' || ch === "`") {
        inStr = true; strChar = ch;
      } else if (ch === "(") {
        depth++;
      } else if (ch === ")") {
        depth--;
        if (depth === 0) {
          return { inner: source.slice(start + 1, i) };
        }
      }
    }
    i++;
  }

  return null; // unbalanced
}

// ── Syntax Validation (Task 11.5 / 11.2) ─────────────────────────────────

/**
 * Validate that a JavaScript source string has balanced brackets/parens/braces
 * and no obvious syntax errors. This is a lightweight check — not a full parser.
 *
 * @param {string} source
 * @returns {{ valid: boolean, error?: string }}
 */
function validateSyntax(source) {
  try {
    // Use Node's vm module to parse without executing
    const vm = require("vm");
    new vm.Script(source);
    return { valid: true };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

// ── Apply Migration to a Single Plugin File ───────────────────────────────

/**
 * @typedef {Object} MigrationResult
 * @property {boolean} success
 * @property {boolean} changed     - Whether any transformation was applied
 * @property {string}  filePath
 * @property {string}  [backupPath]
 * @property {string[]} details
 * @property {string}  [error]
 */

/**
 * Apply the autoInit migration to a single plugin index.js.
 *
 * @param {string} filePath   - Absolute path to plugin's index.js
 * @param {object} [options]
 * @param {boolean} [options.dryRun]    - Don't write files, just report
 * @param {boolean} [options.verbose]   - Print progress
 * @returns {MigrationResult}
 */
function migrateFile(filePath, options = {}) {
  const { dryRun = false, verbose = true } = options;
  const pluginName = path.basename(path.dirname(filePath));

  if (!fs.existsSync(filePath)) {
    return { success: false, changed: false, filePath, details: [], error: `File not found: ${filePath}` };
  }

  const source = fs.readFileSync(filePath, "utf8");
  const { transformed, changed, details } = transformSource(source, pluginName);

  if (!changed) {
    if (verbose) console.log(`[Migrator] ↩ ${pluginName}: No changes needed`);
    return { success: true, changed: false, filePath, details };
  }

  // Validate syntax before writing
  const syntaxCheck = validateSyntax(transformed);
  if (!syntaxCheck.valid) {
    const error = `Syntax validation failed: ${syntaxCheck.error}`;
    if (verbose) console.error(`[Migrator] ✗ ${pluginName}: ${error}`);
    return { success: false, changed: false, filePath, details, error };
  }

  if (dryRun) {
    if (verbose) console.log(`[Migrator] (dry-run) ${pluginName}: Would apply ${details.length} transformation(s)`);
    return { success: true, changed: true, filePath, details };
  }

  // Create backup
  let backupPath;
  try {
    backupPath = createBackup(filePath);
    if (verbose) console.log(`[Migrator] 📦 ${pluginName}: Backup → ${path.relative(process.cwd(), backupPath)}`);
  } catch (err) {
    return { success: false, changed: false, filePath, details, error: `Backup failed: ${err.message}` };
  }

  // Write transformed file
  try {
    fs.writeFileSync(filePath, transformed, "utf8");
    if (verbose) console.log(`[Migrator] ✓ ${pluginName}: Migrated to autoInit()`);
    return { success: true, changed: true, filePath, backupPath, details };
  } catch (err) {
    // Restore on write failure
    try { restoreBackup(backupPath, filePath); } catch { /* ignore */ }
    return { success: false, changed: false, filePath, backupPath, details, error: `Write failed: ${err.message}` };
  }
}

// ── Batch Migration (Task 11.3) ────────────────────────────────────────────

/**
 * Migrate all plugins in the target list.
 *
 * @param {string[]} pluginNames - Plugin folder names
 * @param {object}   [options]
 * @param {string}   [options.rootDir]
 * @param {boolean}  [options.dryRun]
 * @param {boolean}  [options.verbose]
 * @returns {MigrationResult[]}
 */
function migratePlugins(pluginNames, options = {}) {
  const { rootDir = path.join(__dirname, ".."), dryRun = false, verbose = true } = options;
  const results = [];

  for (const name of pluginNames) {
    const indexPath = path.join(rootDir, name, "index.js");
    const result    = migrateFile(indexPath, { dryRun, verbose });
    results.push(result);
  }

  return results;
}

// ── Exports ────────────────────────────────────────────────────────────────

module.exports = {
  // Backup
  createBackup,
  restoreBackup,
  cleanOldBackups,
  BACKUPS_DIR,
  // Detection
  hasOldPattern,
  hasNewPattern,
  detectDbVarName,
  // Transformation
  transformSource,
  validateSyntax,
  // Migration runners
  migrateFile,
  migratePlugins,
};
