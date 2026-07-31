#!/usr/bin/env node
"use strict";

/**
 * tools/runSchemaValidation.js
 * CLI runner for schema validation.
 * Usage: node tools/runSchemaValidation.js [--quiet] [--json]
 */

const path = require("path");
const fs   = require("fs");
const { validateAllSchemas, formatSchemaReport } = require("./schemaValidator");

const ROOT       = path.join(__dirname, "..");
const REPORT_DIR = path.join(ROOT, ".kiro", "specs", "codebase-modernization", "reports");

const args  = process.argv.slice(2);
const quiet = args.includes("--quiet");
const json  = args.includes("--json");

const report = validateAllSchemas({ rootDir: ROOT, verbose: !quiet });

fs.mkdirSync(REPORT_DIR, { recursive: true });
fs.writeFileSync(path.join(REPORT_DIR, "schema-validation.json"), JSON.stringify(report, null, 2), "utf8");
fs.writeFileSync(path.join(REPORT_DIR, "schema-validation.txt"), formatSchemaReport(report), "utf8");

if (json) {
  process.stdout.write(JSON.stringify(report, null, 2));
} else {
  console.log("\n" + formatSchemaReport(report));
}

process.exit(report.summary.failed > 0 ? 1 : 0);
