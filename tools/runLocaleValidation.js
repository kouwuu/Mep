#!/usr/bin/env node
"use strict";

/**
 * tools/runLocaleValidation.js
 *
 * CLI runner: validates all locale files and writes a report.
 * Usage: node tools/runLocaleValidation.js [--quiet] [--json]
 *
 * Requirements: 7.1, 7.12
 */

const path = require("path");
const fs   = require("fs");
const { validateAllLocales, formatReport, exportReportJSON } = require("./localeValidator");

const ROOT       = path.join(__dirname, "..");
const REPORT_DIR = path.join(ROOT, ".kiro", "specs", "codebase-modernization", "reports");
const REPORT_JSON = path.join(REPORT_DIR, "locale-validation.json");
const REPORT_TEXT = path.join(REPORT_DIR, "locale-validation.txt");

const args   = process.argv.slice(2);
const quiet  = args.includes("--quiet");
const json   = args.includes("--json");

const report = validateAllLocales({ rootDir: ROOT, verbose: !quiet });

// Always write to reports directory
fs.mkdirSync(REPORT_DIR, { recursive: true });
exportReportJSON(report, REPORT_JSON);
fs.writeFileSync(REPORT_TEXT, formatReport(report), "utf8");

if (json) {
  process.stdout.write(JSON.stringify(report, null, 2));
} else {
  console.log("\n" + formatReport(report));
  console.log(`Reports written to:\n  ${REPORT_JSON}\n  ${REPORT_TEXT}`);
}

process.exit(report.summary.failed > 0 ? 1 : 0);
