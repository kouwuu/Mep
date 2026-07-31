#!/usr/bin/env node
"use strict";

/**
 * tools/runApiValidation.js
 * CLI runner for API contract validation.
 * Usage: node tools/runApiValidation.js [--quiet] [--json]
 */

const path = require("path");
const fs   = require("fs");
const { generateCompatibilityReport, formatCompatibilityReport } = require("./apiContractValidator");

const ROOT       = path.join(__dirname, "..");
const REPORT_DIR = path.join(ROOT, ".kiro", "specs", "codebase-modernization", "reports");

const args  = process.argv.slice(2);
const quiet = args.includes("--quiet");
const json  = args.includes("--json");

const report = generateCompatibilityReport({ rootDir: ROOT, verbose: !quiet });

fs.mkdirSync(REPORT_DIR, { recursive: true });
fs.writeFileSync(path.join(REPORT_DIR, "api-contracts.json"), JSON.stringify(report, null, 2), "utf8");
fs.writeFileSync(path.join(REPORT_DIR, "api-contracts.txt"), formatCompatibilityReport(report), "utf8");

if (json) {
  process.stdout.write(JSON.stringify(report, null, 2));
} else {
  console.log("\n" + formatCompatibilityReport(report));
  console.log(`\nReport written to ${REPORT_DIR}`);
}

process.exit(report.summary.violations > 0 ? 1 : 0);
