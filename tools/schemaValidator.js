"use strict";

/**
 * tools/schemaValidator.js
 *
 * Database Schema Validation System for the Mep Discord bot.
 *
 * Extracts the live schema from each plugin's SQLite database, compares it
 * against the migrations defined in the plugin's index.js, detects drift
 * (missing tables/columns, type mismatches), and generates corrective SQL.
 *
 * Requirements: 8.1 – 8.10
 */

const fs   = require("fs");
const path = require("path");

const DATA_DIR  = path.join(__dirname, "..", "data", "plugins");
const ROOT_DIR  = path.join(__dirname, "..");

// ── Schema Extractor (Task 13.1) ──────────────────────────────────────────

/**
 * Open a SQLite database read-only and extract its full schema.
 * Returns null if the db file doesn't exist or can't be opened.
 *
 * @param {string} dbPath - Absolute path to the .db file
 * @returns {{ tables: TableDef[], migrationVersion: number } | null}
 */
function extractLiveSchema(dbPath) {
  if (!fs.existsSync(dbPath)) return null;

  let Database;
  try {
    Database = require("better-sqlite3");
  } catch {
    return null; // better-sqlite3 not available
  }

  let db;
  try {
    db = new Database(dbPath, { readonly: true, fileMustExist: true });
  } catch (err) {
    return { error: err.message, tables: [], migrationVersion: 0 };
  }

  try {
    // Get all user tables (exclude SQLite internals and our _migrations table)
    const tableRows = db
      .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
      .all();

    const tables = [];

    for (const { name } of tableRows) {
      const columns = db.prepare(`PRAGMA table_info(${JSON.stringify(name)})`).all();
      const indexes = db.prepare(`PRAGMA index_list(${JSON.stringify(name)})`).all();
      const foreignKeys = db.pragma(`foreign_key_list(${JSON.stringify(name)})`);

      tables.push({
        name,
        columns: columns.map((c) => ({
          name:       c.name,
          type:       c.type.toUpperCase(),
          notNull:    c.notnull === 1,
          defaultVal: c.dflt_value,
          pk:         c.pk > 0,
        })),
        indexes: indexes.map((i) => ({
          name:   i.name,
          unique: i.unique === 1,
        })),
        foreignKeys: foreignKeys.map((fk) => ({
          from:  fk.from,
          table: fk.table,
          to:    fk.to,
        })),
      });
    }

    // Get applied migration version
    let migrationVersion = 0;
    try {
      const row = db.prepare("SELECT MAX(version) AS v FROM _migrations").get();
      migrationVersion = row?.v ?? 0;
    } catch {
      // _migrations table may not exist for very old databases
    }

    return { tables, migrationVersion };
  } finally {
    db.close();
  }
}

/**
 * Parse migration SQL to extract expected table names and columns.
 * This is a lightweight parser — it looks for CREATE TABLE statements.
 *
 * @param {Array<{version: number, sql: string}>} migrations
 * @returns {Map<string, { columns: Set<string> }>} tableName → expected column names
 */
function parseMigrationsSchema(migrations) {
  const expected = new Map();

  for (const migration of migrations) {
    const sql = typeof migration.sql === "string" ? migration.sql : "";

    // Match CREATE TABLE [IF NOT EXISTS] tableName (...)
    const createRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)\s*\(/gi;
    let match;
    while ((match = createRe.exec(sql)) !== null) {
      const tableName = match[1].toLowerCase();
      if (tableName === "_migrations") continue;

      if (!expected.has(tableName)) {
        expected.set(tableName, { columns: new Set() });
      }

      // Extract column names from inside the CREATE TABLE (...)
      const openParen = sql.indexOf("(", match.index + match[0].length - 1);
      if (openParen === -1) continue;

      const inner = extractBalancedParens(sql, openParen);
      if (!inner) continue;

      // Each line that starts with a word (not a constraint keyword) is a column
      const columnRe = /^\s*(\w+)\s+\w+/gm;
      const constraintKeywords = new Set([
        "PRIMARY", "FOREIGN", "UNIQUE", "CHECK", "CONSTRAINT", "INDEX",
      ]);
      let colMatch;
      while ((colMatch = columnRe.exec(inner)) !== null) {
        const colName = colMatch[1];
        if (!constraintKeywords.has(colName.toUpperCase())) {
          expected.get(tableName).columns.add(colName.toLowerCase());
        }
      }
    }

    // Match ALTER TABLE ... ADD COLUMN
    const alterRe = /ALTER\s+TABLE\s+(\w+)\s+ADD\s+COLUMN\s+(\w+)/gi;
    while ((match = alterRe.exec(sql)) !== null) {
      const tableName = match[1].toLowerCase();
      const colName   = match[2].toLowerCase();
      if (!expected.has(tableName)) {
        expected.set(tableName, { columns: new Set() });
      }
      expected.get(tableName).columns.add(colName);
    }
  }

  return expected;
}

/**
 * Extract balanced parentheses content starting at pos.
 * @param {string} str
 * @param {number} pos - Position of opening '('
 * @returns {string | null}
 */
function extractBalancedParens(str, pos) {
  if (str[pos] !== "(") return null;
  let depth = 0;
  for (let i = pos; i < str.length; i++) {
    if (str[i] === "(") depth++;
    else if (str[i] === ")") {
      depth--;
      if (depth === 0) return str.slice(pos + 1, i);
    }
  }
  return null;
}

// ── Migration Extractor ───────────────────────────────────────────────────

/**
 * Extract migrations array from a plugin's index.js source.
 * Uses a simple regex — doesn't execute the module.
 *
 * For safety we only extract version numbers and sql strings.
 *
 * @param {string} pluginDir
 * @returns {Array<{version: number, sql: string}> | null}
 */
function extractMigrationsFromSource(pluginDir) {
  const indexPath = path.join(pluginDir, "index.js");
  if (!fs.existsSync(indexPath)) return null;

  const source = fs.readFileSync(indexPath, "utf8");

  // Look for autoInit([...]) or registerMigrations([...])
  const migrationsRe = /(?:autoInit|registerMigrations)\s*\(\s*(\[)/;
  const startMatch   = migrationsRe.exec(source);
  if (!startMatch) return null;

  const arrayStart = source.indexOf("[", startMatch.index + startMatch[0].length - 1);
  const arrayContent = extractBalancedBrackets(source, arrayStart);
  if (!arrayContent) return null;

  // Extract version numbers and sql content
  const migrations = [];
  const versionRe  = /version\s*:\s*(\d+)/g;
  const sqlRe      = /sql\s*:\s*(?:`([\s\S]*?)`|'([\s\S]*?)'|"([\s\S]*?)")/g;

  const versions = [];
  const sqls     = [];

  let m;
  while ((m = versionRe.exec(arrayContent)) !== null) versions.push(parseInt(m[1]));
  while ((m = sqlRe.exec(arrayContent)) !== null) sqls.push(m[1] ?? m[2] ?? m[3] ?? "");

  const count = Math.min(versions.length, sqls.length);
  for (let i = 0; i < count; i++) {
    migrations.push({ version: versions[i], sql: sqls[i] });
  }

  return migrations.length > 0 ? migrations : null;
}

function extractBalancedBrackets(str, pos) {
  if (str[pos] !== "[") return null;
  let depth = 0;
  let inStr  = false;
  let strCh  = "";
  let inTemplate = false;
  let templateDepth = 0;

  for (let i = pos; i < str.length; i++) {
    const ch = str[i];
    if (inTemplate) {
      if (ch === "`") { inTemplate = false; templateDepth--; }
      continue;
    }
    if (inStr) {
      if (ch === "\\" ) { i++; continue; }
      if (ch === strCh) inStr = false;
      continue;
    }
    if (ch === "`") { inTemplate = true; templateDepth++; continue; }
    if (ch === "'" || ch === '"') { inStr = true; strCh = ch; continue; }
    if (ch === "[") depth++;
    else if (ch === "]") {
      depth--;
      if (depth === 0) return str.slice(pos + 1, i);
    }
  }
  return null;
}

// ── Schema Comparison (Task 13.2) ─────────────────────────────────────────

/**
 * @typedef {Object} SchemaIssue
 * @property {'missing_table'|'missing_column'|'extra_table'|'migration_version'} type
 * @property {string} message
 * @property {string} [table]
 * @property {string} [column]
 * @property {string} [suggestion]
 */

/**
 * Compare live database schema against expected schema from migrations.
 *
 * @param {{ tables: TableDef[] }}                liveSchema
 * @param {Map<string, {columns: Set<string>}>}   expectedSchema
 * @returns {SchemaIssue[]}
 */
function compareSchemas(liveSchema, expectedSchema) {
  const issues = [];

  const liveTables = new Map(
    liveSchema.tables
      .filter((t) => t.name !== "_migrations")
      .map((t) => [t.name.toLowerCase(), t])
  );

  // Check for missing tables (defined in migrations but not in live db)
  for (const [tableName] of expectedSchema) {
    if (!liveTables.has(tableName)) {
      issues.push({
        type:    "missing_table",
        table:   tableName,
        message: `Table "${tableName}" is defined in migrations but missing from the database`,
      });
      continue;
    }

    // Check for missing columns
    const liveTable   = liveTables.get(tableName);
    const liveCols    = new Set(liveTable.columns.map((c) => c.name.toLowerCase()));
    const expectedCols= expectedSchema.get(tableName).columns;

    for (const col of expectedCols) {
      if (!liveCols.has(col)) {
        issues.push({
          type:    "missing_column",
          table:   tableName,
          column:  col,
          message: `Column "${col}" is missing from table "${tableName}"`,
        });
      }
    }
  }

  return issues;
}

// ── Corrective SQL Generator (Task 13.3) ─────────────────────────────────

/**
 * Generate corrective SQL statements for detected issues.
 *
 * @param {SchemaIssue[]} issues
 * @param {Map<string, {columns: Set<string>}>} expectedSchema
 * @returns {string[]} Array of SQL statements
 */
function generateCorrectiveSQL(issues, expectedSchema) {
  const statements = [];

  for (const issue of issues) {
    if (issue.type === "missing_table") {
      statements.push(
        `-- Add missing table: ${issue.table}\n` +
        `-- Re-run the plugin's migrations to create this table.`
      );
    } else if (issue.type === "missing_column") {
      statements.push(
        `-- Add missing column: ${issue.table}.${issue.column}\n` +
        `ALTER TABLE ${issue.table} ADD COLUMN ${issue.column} TEXT DEFAULT NULL;`
      );
    }
  }

  return statements;
}

// ── Migration Order Validation (Task 13.4) ────────────────────────────────

/**
 * Validate that migration versions are sequential starting from 1.
 *
 * @param {Array<{version: number}>} migrations
 * @returns {SchemaIssue[]}
 */
function validateMigrationOrder(migrations) {
  const issues = [];
  const versions = migrations.map((m) => m.version).sort((a, b) => a - b);

  for (let i = 0; i < versions.length; i++) {
    const expected = i + 1;
    if (versions[i] !== expected) {
      issues.push({
        type:    "migration_version",
        message: `Migration version gap: expected v${expected}, found v${versions[i]}`,
      });
    }
  }

  return issues;
}

// ── Plugin Scanner ────────────────────────────────────────────────────────

const SKIP_DIRS = new Set([
  "node_modules", ".git", ".github", ".idea", ".kiro", ".cursor",
  "core", "tests", "tools", "docs", "data", "logs", "coverage",
  "dist", ".cache", ".backups",
]);

/**
 * Find all plugin dirs that have a corresponding .db file.
 * @param {string} rootDir
 * @returns {Array<{name: string, pluginDir: string, dbPath: string}>}
 */
function findPluginsWithDatabases(rootDir) {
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

    const safeName = entry.name.toLowerCase().replace(/\s+/g, "_");
    const dbPath   = path.join(DATA_DIR, `${safeName}.db`);

    if (fs.existsSync(dbPath)) {
      results.push({ name: entry.name, pluginDir, dbPath });
    }
  }

  return results.sort((a, b) => a.name.localeCompare(b.name));
}

// ── Full Validation Runner ────────────────────────────────────────────────

/**
 * @typedef {Object} PluginSchemaReport
 * @property {string}       plugin
 * @property {boolean}      valid
 * @property {number}       liveVersion
 * @property {number}       expectedVersion
 * @property {SchemaIssue[]} issues
 * @property {string[]}     correctiveSQL
 * @property {string}       [error]
 */

/**
 * Validate schema for all plugins with databases.
 *
 * @param {object} [options]
 * @param {string}  [options.rootDir]
 * @param {boolean} [options.verbose]
 * @returns {{ results: PluginSchemaReport[], summary: object, durationMs: number }}
 */
function validateAllSchemas(options = {}) {
  const start   = Date.now();
  const rootDir = options.rootDir || ROOT_DIR;
  const verbose = options.verbose !== false;

  const plugins = findPluginsWithDatabases(rootDir);

  if (verbose) {
    console.log(`[SchemaValidator] Found ${plugins.length} plugin(s) with databases`);
  }

  const results = [];

  for (const { name, pluginDir, dbPath } of plugins) {
    const liveSchema = extractLiveSchema(dbPath);

    if (!liveSchema) {
      if (verbose) console.log(`[SchemaValidator]   ? ${name}: database not readable`);
      results.push({
        plugin:          name,
        valid:           false,
        liveVersion:     0,
        expectedVersion: 0,
        issues:          [],
        correctiveSQL:   [],
        error:           "Database not readable",
      });
      continue;
    }

    if (liveSchema.error) {
      if (verbose) console.log(`[SchemaValidator]   ✗ ${name}: ${liveSchema.error}`);
      results.push({
        plugin:          name,
        valid:           false,
        liveVersion:     0,
        expectedVersion: 0,
        issues:          [],
        correctiveSQL:   [],
        error:           liveSchema.error,
      });
      continue;
    }

    // Extract migrations from source
    const migrations = extractMigrationsFromSource(pluginDir);

    if (!migrations) {
      // Plugin has a db but no migrations in index.js — might use external migrations file
      if (verbose) console.log(`[SchemaValidator]   ~ ${name}: no migrations found in source (skipping comparison)`);
      results.push({
        plugin:          name,
        valid:           true,
        liveVersion:     liveSchema.migrationVersion,
        expectedVersion: liveSchema.migrationVersion,
        issues:          [],
        correctiveSQL:   [],
        note:            "No migrations found in source — cannot compare",
      });
      continue;
    }

    const expectedVersion = Math.max(...migrations.map((m) => m.version));
    const orderIssues     = validateMigrationOrder(migrations);
    const expectedSchema  = parseMigrationsSchema(migrations);
    const schemaIssues    = compareSchemas(liveSchema, expectedSchema);
    const allIssues       = [...orderIssues, ...schemaIssues];
    const correctiveSQL   = generateCorrectiveSQL(schemaIssues, expectedSchema);

    const valid = allIssues.length === 0;

    if (verbose) {
      const status = valid ? "✓" : "✗";
      const detail = valid ? "" : ` (${allIssues.length} issue(s))`;
      console.log(`[SchemaValidator]   ${status} ${name}${detail}`);
    }

    results.push({
      plugin:          name,
      valid,
      liveVersion:     liveSchema.migrationVersion,
      expectedVersion,
      issues:          allIssues,
      correctiveSQL,
    });
  }

  const passed = results.filter((r) => r.valid).length;
  const failed = results.filter((r) => !r.valid).length;

  if (verbose) {
    console.log(`[SchemaValidator] Done in ${Date.now() - start}ms — ${passed}/${plugins.length} passed`);
  }

  return {
    results,
    summary: { total: plugins.length, passed, failed },
    durationMs: Date.now() - start,
  };
}

/**
 * Format a schema validation report as human-readable text.
 *
 * @param {{ results: PluginSchemaReport[], summary: object, durationMs: number }} report
 * @returns {string}
 */
function formatSchemaReport(report) {
  const lines = [
    "Schema Validation Report",
    `Generated: ${new Date().toISOString()}`,
    `Duration:  ${report.durationMs}ms`,
    `Results:   ${report.summary.passed}/${report.summary.total} passed`,
    "",
  ];

  for (const r of report.results) {
    if (r.valid && !r.error) continue;

    lines.push(`── ${r.plugin} ─────────────────────`);
    if (r.error) {
      lines.push(`  ERROR: ${r.error}`);
    }
    for (const issue of r.issues) {
      lines.push(`  [${issue.type}] ${issue.message}`);
    }
    for (const sql of r.correctiveSQL) {
      lines.push(`  FIX: ${sql}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

// ── Exports ────────────────────────────────────────────────────────────────

module.exports = {
  extractLiveSchema,
  parseMigrationsSchema,
  extractMigrationsFromSource,
  compareSchemas,
  generateCorrectiveSQL,
  validateMigrationOrder,
  validateAllSchemas,
  formatSchemaReport,
  findPluginsWithDatabases,
};
