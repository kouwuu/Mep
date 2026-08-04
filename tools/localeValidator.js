"use strict";

/**
 * tools/localeValidator.js
 *
 * Locale Validation System for the Mep Discord bot.
 *
 * Scans all plugin locales/ directories, compares translations against the
 * English reference, detects missing/unused keys, and validates that
 * {placeholder} variables are consistent across languages.
 *
 * Requirements: 7.1 – 7.12
 */

const fs   = require("fs");
const path = require("path");

// ── Constants ──────────────────────────────────────────────────────────────

const LANGUAGES   = ["en", "vi", "de", "es"];
const REFERENCE   = "en";
const PLACEHOLDER_RE = /\{([a-zA-Z0-9_]+)\}/g;

/** Directories that are never plugins */
const SKIP_DIRS = new Set([
  "node_modules", ".git", ".github", ".idea", ".kiro", ".cursor",
  "core", "tests", "tools", "docs", "data", "logs", "coverage",
  "dist", ".cache", ".backups",
]);

// ── Key Flattening (Task 10.1 / 10.2) ─────────────────────────────────────

/**
 * Recursively flatten a nested locale object into dot-separated keys.
 *
 * Example:
 *   { a: { b: "hello {name}" } }  →  { "a.b": "hello {name}" }
 *
 * @param {object} obj
 * @param {string} [prefix]
 * @returns {Record<string, string>}
 */
function flattenKeys(obj, prefix = "") {
  const result = {};

  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      Object.assign(result, flattenKeys(value, fullKey));
    } else {
      result[fullKey] = String(value ?? "");
    }
  }

  return result;
}

// ── Placeholder Extraction (Task 10.3) ────────────────────────────────────

/**
 * Extract all {placeholder} names from a translation string.
 *
 * @param {string} str
 * @returns {Set<string>}
 */
function extractPlaceholders(str) {
  const vars = new Set();
  let match;
  PLACEHOLDER_RE.lastIndex = 0;
  while ((match = PLACEHOLDER_RE.exec(str)) !== null) {
    vars.add(match[1]);
  }
  return vars;
}

// ── Locale File Scanner (Task 10.1) ───────────────────────────────────────

/**
 * Load a single locale file safely.
 * Returns null if the file doesn't exist or can't be parsed.
 *
 * @param {string} filePath
 * @returns {object | null}
 */
function loadLocaleFile(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    // Clear require cache so repeated calls pick up file changes
    delete require.cache[require.resolve(filePath)];
    const mod = require(filePath);
    return typeof mod === "object" && mod !== null ? mod : null;
  } catch (err) {
    return { _loadError: err.message };
  }
}

/**
 * Find all plugin directories that contain a locales/ folder.
 *
 * @param {string} rootDir
 * @returns {Array<{ name: string, path: string, localesDir: string }>}
 */
function scanPluginsWithLocales(rootDir) {
  const results = [];

  let entries;
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch (err) {
    throw new Error(`[LocaleValidator] Cannot read root directory "${rootDir}": ${err.message}`);
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (SKIP_DIRS.has(entry.name)) continue;

    const pluginPath   = path.join(rootDir, entry.name);
    const localesDir   = path.join(pluginPath, "locales");

    if (!fs.existsSync(localesDir)) continue;

    results.push({
      name:      entry.name,
      path:      pluginPath,
      localesDir,
    });
  }

  results.sort((a, b) => a.name.localeCompare(b.name));
  return results;
}

// ── Key Comparison (Task 10.2) ─────────────────────────────────────────────

/**
 * Compare a non-English locale against the English reference.
 *
 * @param {Record<string, string>} refKeys   - Flattened English keys
 * @param {Record<string, string>} langKeys  - Flattened target language keys
 * @returns {{ missing: string[], unused: string[] }}
 */
function compareKeys(refKeys, langKeys) {
  const refSet  = new Set(Object.keys(refKeys));
  const langSet = new Set(Object.keys(langKeys));

  const missing = [...refSet].filter((k) => !langSet.has(k));
  const unused  = [...langSet].filter((k) => !refSet.has(k));

  return { missing, unused };
}

// ── Variable Placeholder Validation (Task 10.3) ───────────────────────────

/**
 * Find keys where placeholders differ between the reference and target language.
 *
 * @param {Record<string, string>} refKeys
 * @param {Record<string, string>} langKeys
 * @returns {Array<{ key: string, reference: string[], target: string[], diff: string[] }>}
 */
function checkPlaceholders(refKeys, langKeys) {
  const inconsistencies = [];

  for (const [key, refValue] of Object.entries(refKeys)) {
    if (!(key in langKeys)) continue; // Missing key is reported separately

    const refVars  = extractPlaceholders(refValue);
    const langVars = extractPlaceholders(langKeys[key]);

    const missingInTarget = [...refVars].filter((v) => !langVars.has(v));
    const extraInTarget   = [...langVars].filter((v) => !refVars.has(v));

    if (missingInTarget.length > 0 || extraInTarget.length > 0) {
      inconsistencies.push({
        key,
        reference:       [...refVars],
        target:          [...langVars],
        missingInTarget,
        extraInTarget,
      });
    }
  }

  return inconsistencies;
}

// ── Single-plugin Validation ───────────────────────────────────────────────

/**
 * @typedef {Object} LocaleValidationResult
 * @property {string}   plugin
 * @property {string[]} languages       - Languages found
 * @property {string[]} missingFiles    - Languages with no locale file
 * @property {Object.<string, string[]>}  missingKeys   - lang → missing key paths
 * @property {Object.<string, string[]>}  unusedKeys    - lang → unused key paths
 * @property {Object.<string, Array>}     placeholderIssues - lang → inconsistencies
 * @property {string[]} loadErrors      - Files that couldn't be loaded
 * @property {boolean}  valid           - True if no errors
 */

/**
 * Validate locale files for a single plugin.
 *
 * @param {{ name: string, localesDir: string }} plugin
 * @returns {LocaleValidationResult}
 */
function validatePlugin(plugin) {
  const missingFiles     = [];
  const loadErrors       = [];
  const localeData       = {};

  // Load all language files
  for (const lang of LANGUAGES) {
    const filePath = path.join(plugin.localesDir, `${lang}.js`);
    const data     = loadLocaleFile(filePath);

    if (data === null) {
      missingFiles.push(lang);
    } else if (data._loadError) {
      loadErrors.push(`${lang}.js: ${data._loadError}`);
    } else {
      localeData[lang] = data;
    }
  }

  // English is the reference — if missing, we can't validate
  if (!localeData[REFERENCE]) {
    return {
      plugin:           plugin.name,
      languages:        Object.keys(localeData),
      missingFiles,
      missingKeys:      {},
      unusedKeys:       {},
      placeholderIssues:{},
      loadErrors,
      valid:            false,
      error:            `English locale missing or unloadable`,
    };
  }

  const refFlat    = flattenKeys(localeData[REFERENCE]);
  const missingKeys      = {};
  const unusedKeys       = {};
  const placeholderIssues= {};

  for (const lang of LANGUAGES) {
    if (lang === REFERENCE) continue;
    if (!localeData[lang]) continue;

    const langFlat = flattenKeys(localeData[lang]);
    const { missing, unused } = compareKeys(refFlat, langFlat);

    if (missing.length > 0) missingKeys[lang]       = missing;
    if (unused.length > 0)  unusedKeys[lang]        = unused;

    const phIssues = checkPlaceholders(refFlat, langFlat);
    if (phIssues.length > 0) placeholderIssues[lang] = phIssues;
  }

  const hasErrors =
    loadErrors.length > 0 ||
    Object.keys(missingKeys).length > 0 ||
    Object.keys(placeholderIssues).length > 0;

  return {
    plugin:           plugin.name,
    languages:        Object.keys(localeData),
    missingFiles,
    missingKeys,
    unusedKeys,
    placeholderIssues,
    loadErrors,
    valid:            !hasErrors,
  };
}

// ── Full Validation Run (Task 10.5) ────────────────────────────────────────

/**
 * @typedef {Object} ValidationReport
 * @property {number}   timestamp
 * @property {number}   durationMs
 * @property {LocaleValidationResult[]} results
 * @property {{ total: number, passed: number, failed: number, warnings: number }} summary
 */

/**
 * Validate locale files across all plugins in rootDir.
 *
 * @param {object} [options]
 * @param {string}  [options.rootDir]   - Workspace root (defaults to repo root)
 * @param {boolean} [options.verbose]   - Print progress
 * @returns {ValidationReport}
 */
function validateAllLocales(options = {}) {
  const start   = Date.now();
  const rootDir = options.rootDir || path.join(__dirname, "..");
  const verbose = options.verbose !== false;

  const plugins = scanPluginsWithLocales(rootDir);

  if (verbose) {
    console.log(`[LocaleValidator] Scanning ${plugins.length} plugin(s) with locales`);
  }

  const results = [];

  for (const plugin of plugins) {
    const result = validatePlugin(plugin);
    results.push(result);

    if (verbose) {
      const status = result.valid ? "✓" : "✗";
      const issues = [];
      for (const [lang, keys] of Object.entries(result.missingKeys)) {
        issues.push(`${lang}: ${keys.length} missing`);
      }
      const issueStr = issues.length ? ` (${issues.join(", ")})` : "";
      console.log(`[LocaleValidator]   ${status} ${plugin.name}${issueStr}`);
    }
  }

  const passed   = results.filter((r) => r.valid).length;
  const failed   = results.filter((r) => !r.valid).length;
  const warnings = results.filter((r) =>
    Object.keys(r.unusedKeys).length > 0
  ).length;

  const report = {
    timestamp:  Date.now(),
    durationMs: Date.now() - start,
    results,
    summary: {
      total:    plugins.length,
      passed,
      failed,
      warnings,
    },
  };

  if (verbose) {
    console.log(`[LocaleValidator] Done in ${report.durationMs}ms — ${passed}/${plugins.length} passed`);
  }

  return report;
}

// ── Report Generator (Task 10.4) ──────────────────────────────────────────

/**
 * Generate a human-readable text report from a ValidationReport.
 *
 * @param {ValidationReport} report
 * @returns {string}
 */
function formatReport(report) {
  const lines = [
    `Locale Validation Report`,
    `Generated: ${new Date(report.timestamp).toISOString()}`,
    `Duration:  ${report.durationMs}ms`,
    `Results:   ${report.summary.passed}/${report.summary.total} passed`,
    "",
  ];

  for (const result of report.results) {
    if (result.valid && Object.keys(result.unusedKeys).length === 0) continue;

    lines.push(`── ${result.plugin} ────────────────────`);

    if (result.error) {
      lines.push(`  ERROR: ${result.error}`);
    }

    if (result.missingFiles.length > 0) {
      lines.push(`  Missing locale files: ${result.missingFiles.join(", ")}`);
    }

    for (const [lang, keys] of Object.entries(result.missingKeys)) {
      lines.push(`  [${lang}] ${keys.length} missing key(s):`);
      keys.forEach((k) => lines.push(`    - ${k}`));
    }

    for (const [lang, keys] of Object.entries(result.unusedKeys)) {
      lines.push(`  [${lang}] ${keys.length} unused key(s) (not in English):`);
      keys.forEach((k) => lines.push(`    ~ ${k}`));
    }

    for (const [lang, issues] of Object.entries(result.placeholderIssues)) {
      lines.push(`  [${lang}] ${issues.length} placeholder inconsistency/ies:`);
      for (const issue of issues) {
        lines.push(`    key: ${issue.key}`);
        if (issue.missingInTarget.length)
          lines.push(`      missing in ${lang}: {${issue.missingInTarget.join("}, {")}}`);
        if (issue.extraInTarget.length)
          lines.push(`      extra in ${lang}:   {${issue.extraInTarget.join("}, {")}}`);
      }
    }

    for (const err of result.loadErrors) {
      lines.push(`  LOAD ERROR: ${err}`);
    }

    lines.push("");
  }

  return lines.join("\n");
}

/**
 * Export a ValidationReport as JSON to a file.
 *
 * @param {ValidationReport} report
 * @param {string} outputPath
 */
function exportReportJSON(report, outputPath) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(report, null, 2), "utf8");
}

// ── Exports ────────────────────────────────────────────────────────────────

module.exports = {
  // Core API
  validateAllLocales,
  validatePlugin,
  scanPluginsWithLocales,
  // Utilities (also used by tests)
  flattenKeys,
  compareKeys,
  checkPlaceholders,
  extractPlaceholders,
  loadLocaleFile,
  // Reporting
  formatReport,
  exportReportJSON,
  // Constants
  LANGUAGES,
  REFERENCE,
};
