"use strict";

/**
 * tools/apiContractValidator.js
 *
 * Plugin API Contract Validation System for the Mep Discord bot.
 *
 * Extracts public API contracts from plugins that expose an `api:` object,
 * scans dependent plugins for calls via getPluginAPI(), validates usage
 * against documented contracts, and generates a compatibility report.
 *
 * Requirements: 9.1 – 9.10
 */

const fs   = require("fs");
const path = require("path");

const ROOT_DIR = path.join(__dirname, "..");

const SKIP_DIRS = new Set([
  "node_modules", ".git", ".github", ".idea", ".kiro", ".cursor",
  "core", "tests", "tools", "docs", "data", "logs", "coverage",
  "dist", ".cache", ".backups",
]);

// ── API Contract Extractor (Task 14.1) ────────────────────────────────────

/**
 * Extract the public API method names from a plugin's index.js source.
 * Looks for the `api: { ... }` object literal in module.exports.
 *
 * @param {string} source
 * @returns {string[]} Array of exported method names
 */
function extractAPIFromSource(source) {
  // Find the api: { ... } block
  const apiRe = /\bapi\s*:\s*\{/;
  const match = apiRe.exec(source);
  if (!match) return [];

  const openBrace = source.indexOf("{", match.index + match[0].length - 1);
  if (openBrace === -1) return [];

  const inner = extractBalancedBraces(source, openBrace);
  if (!inner) return [];

  // Extract method/property names — lines like `methodName:` or `methodName(`
  const methodRe = /^\s*(\w+)\s*[:(]/gm;
  const methods  = [];
  let m;
  while ((m = methodRe.exec(inner)) !== null) {
    const name = m[1];
    // Skip JS keywords and common non-method tokens
    if (!["async", "function", "return", "const", "let", "var", "if", "else"].includes(name)) {
      methods.push(name);
    }
  }

  return [...new Set(methods)]; // deduplicate
}

/**
 * @param {string} str
 * @param {number} pos - Position of opening '{'
 * @returns {string | null}
 */
function extractBalancedBraces(str, pos) {
  if (str[pos] !== "{") return null;
  let depth  = 0;
  let inStr  = false;
  let strCh  = "";

  for (let i = pos; i < str.length; i++) {
    const ch = str[i];
    if (inStr) {
      if (ch === "\\" ) { i++; continue; }
      if (ch === strCh) inStr = false;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") { inStr = true; strCh = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return str.slice(pos + 1, i);
    }
  }
  return null;
}

// ── API Usage Analyzer (Task 14.2) ────────────────────────────────────────

/**
 * Scan a source file for getPluginAPI() calls and extract:
 * - Which plugin API is being accessed
 * - Which methods are called on the result
 *
 * @param {string} source
 * @param {string} pluginName - The plugin being scanned (for reporting)
 * @returns {Array<{ provider: string, method: string, line: number }>}
 */
function extractAPIUsages(source, pluginName) {
  const usages = [];

  // Match: getPluginAPI('Bank') or getPluginAPI("Profile") → captures provider name
  const getAPIRe = /getPluginAPI\s*\(\s*['"](\w[\w\s]*)['"].*?\)/g;
  let match;

  while ((match = getAPIRe.exec(source)) !== null) {
    const provider = match[1];

    // Find variable assigned to this call (e.g. const bankAPI = getPluginAPI('Bank'))
    const lineStart  = source.lastIndexOf("\n", match.index) + 1;
    const lineEnd    = source.indexOf("\n", match.index);
    const line       = source.slice(lineStart, lineEnd === -1 ? undefined : lineEnd).trim();
    const varMatch   = /(?:const|let|var)\s+(\w+)\s*=/.exec(line);
    const varName    = varMatch ? varMatch[1] : null;

    // If we have a variable name, scan for method calls on it
    if (varName) {
      const methodCallRe = new RegExp(`\\b${varName}\\s*\\.\\s*(\\w+)\\s*\\(`, "g");
      let methodMatch;
      while ((methodMatch = methodCallRe.exec(source)) !== null) {
        const methodLine = source.slice(0, methodMatch.index).split("\n").length;
        usages.push({ provider, method: methodMatch[1], line: methodLine });
      }
    }

    // Record the direct access itself
    const accessLine = source.slice(0, match.index).split("\n").length;
    usages.push({ provider, method: "_accessed", line: accessLine });
  }

  return usages;
}

// ── Breaking Change Detector (Task 14.3) ─────────────────────────────────

/**
 * Detect which methods are called on a plugin's API but not in its contract.
 *
 * @param {string[]} contractMethods - Methods the provider exposes
 * @param {Array<{provider: string, method: string, line: number}>} usages
 * @param {string} provider - Provider plugin name
 * @returns {Array<{method: string, line: number, message: string}>}
 */
function detectContractViolations(contractMethods, usages, provider) {
  const contractSet = new Set(contractMethods);
  const violations  = [];

  for (const usage of usages) {
    if (usage.provider !== provider) continue;
    if (usage.method === "_accessed") continue; // just a getPluginAPI call

    if (!contractSet.has(usage.method)) {
      violations.push({
        method:  usage.method,
        line:    usage.line,
        message: `Method "${usage.method}" is called on ${provider} API but not in its documented contract`,
      });
    }
  }

  return violations;
}

// ── Plugin Scanner ────────────────────────────────────────────────────────

/**
 * Scan all plugins and collect their API contracts + usages.
 *
 * @param {string} rootDir
 * @returns {{ contracts: Map<string, string[]>, usages: Map<string, Array> }}
 */
function scanAllPlugins(rootDir) {
  const contracts = new Map(); // provider plugin name → exported method names
  const usages    = new Map(); // dependent plugin name → usages array

  let entries;
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return { contracts, usages };
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (SKIP_DIRS.has(entry.name)) continue;

    const pluginDir  = path.join(rootDir, entry.name);
    const indexPath  = path.join(pluginDir, "index.js");
    if (!fs.existsSync(indexPath)) continue;

    const source = fs.readFileSync(indexPath, "utf8");

    // Extract this plugin's own API contract
    const methods = extractAPIFromSource(source);
    if (methods.length > 0) {
      contracts.set(entry.name, methods);
    }

    // Extract this plugin's usage of other plugins' APIs
    const pluginUsages = extractAPIUsages(source, entry.name);
    if (pluginUsages.length > 0) {
      usages.set(entry.name, pluginUsages);
    }

    // Also scan src/ files for API usage
    const srcDir = path.join(pluginDir, "src");
    if (fs.existsSync(srcDir)) {
      for (const f of fs.readdirSync(srcDir)) {
        if (!f.endsWith(".js") && !f.endsWith(".ts")) continue;
        try {
          const srcSource   = fs.readFileSync(path.join(srcDir, f), "utf8");
          const srcUsages   = extractAPIUsages(srcSource, entry.name);
          if (srcUsages.length > 0) {
            const existing = usages.get(entry.name) || [];
            usages.set(entry.name, [...existing, ...srcUsages]);
          }
        } catch { /* skip unreadable files */ }
      }
    }
  }

  return { contracts, usages };
}

// ── Compatibility Report Generator (Task 14.4) ───────────────────────────

/**
 * @typedef {Object} APICompatibilityReport
 * @property {number}  timestamp
 * @property {number}  durationMs
 * @property {Array}   contracts    - Documented API contracts per plugin
 * @property {Array}   violations   - Undocumented method calls
 * @property {Array}   dependencies - Inter-plugin dependency graph edges
 * @property {object}  summary
 */

/**
 * Generate a full API compatibility report.
 *
 * @param {object} [options]
 * @param {string}  [options.rootDir]
 * @param {boolean} [options.verbose]
 * @returns {APICompatibilityReport}
 */
function generateCompatibilityReport(options = {}) {
  const start   = Date.now();
  const rootDir = options.rootDir || ROOT_DIR;
  const verbose = options.verbose !== false;

  const { contracts, usages } = scanAllPlugins(rootDir);

  if (verbose) {
    console.log(`[APIValidator] Found ${contracts.size} plugin(s) with public APIs`);
    for (const [name, methods] of contracts) {
      console.log(`[APIValidator]   ${name}: ${methods.join(", ")}`);
    }
  }

  // Build dependency edges
  const dependencies = [];
  for (const [consumer, consumerUsages] of usages) {
    const providers = new Set(consumerUsages.map((u) => u.provider));
    for (const provider of providers) {
      dependencies.push({ consumer, provider });
    }
  }

  // Detect violations
  const violations = [];
  for (const [consumer, consumerUsages] of usages) {
    for (const [provider, methods] of contracts) {
      const v = detectContractViolations(methods, consumerUsages, provider);
      if (v.length > 0) {
        violations.push({ consumer, provider, violations: v });
      }
    }
  }

  if (verbose && violations.length > 0) {
    console.log(`[APIValidator] ⚠ ${violations.length} contract violation(s) found`);
  }

  const contractList = [];
  for (const [plugin, methods] of contracts) {
    contractList.push({ plugin, methods });
  }

  return {
    timestamp:    Date.now(),
    durationMs:   Date.now() - start,
    contracts:    contractList,
    violations,
    dependencies,
    summary: {
      pluginsWithAPIs:   contracts.size,
      pluginsUsingAPIs:  usages.size,
      violations:        violations.reduce((n, v) => n + v.violations.length, 0),
      dependencies:      dependencies.length,
    },
  };
}

/**
 * Format compatibility report as human-readable text.
 *
 * @param {APICompatibilityReport} report
 * @returns {string}
 */
function formatCompatibilityReport(report) {
  const lines = [
    "API Contract Compatibility Report",
    `Generated: ${new Date(report.timestamp).toISOString()}`,
    `Duration:  ${report.durationMs}ms`,
    "",
    `── API Contracts (${report.contracts.length} plugin(s)) ──────────────`,
  ];

  for (const { plugin, methods } of report.contracts) {
    lines.push(`  ${plugin}: ${methods.join(", ")}`);
  }

  lines.push("", `── Dependencies (${report.dependencies.length} edge(s)) ─────────────`);
  for (const { consumer, provider } of report.dependencies) {
    lines.push(`  ${consumer} → ${provider}`);
  }

  if (report.violations.length > 0) {
    lines.push("", `── Violations (${report.summary.violations}) ─────────────────────`);
    for (const { consumer, provider, violations } of report.violations) {
      for (const v of violations) {
        lines.push(`  ${consumer} calls ${provider}.${v.method}() — not in contract (line ~${v.line})`);
      }
    }
  } else {
    lines.push("", "── No violations found ✓ ───────────────────────────────");
  }

  return lines.join("\n");
}

// ── Exports ────────────────────────────────────────────────────────────────

module.exports = {
  extractAPIFromSource,
  extractAPIUsages,
  detectContractViolations,
  scanAllPlugins,
  generateCompatibilityReport,
  formatCompatibilityReport,
};
