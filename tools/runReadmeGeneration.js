#!/usr/bin/env node
"use strict";

/**
 * tools/runReadmeGeneration.js
 * CLI runner for README generation.
 * Usage: node tools/runReadmeGeneration.js [--overwrite] [--dry-run] [--quiet]
 */

const path = require("path");
const { generateAllReadmes } = require("./readmeGenerator");

const ROOT    = path.join(__dirname, "..");
const args    = process.argv.slice(2);
const overwrite = args.includes("--overwrite");
const dryRun    = args.includes("--dry-run");
const quiet     = args.includes("--quiet");

const results = generateAllReadmes({ rootDir: ROOT, overwrite, dryRun, verbose: !quiet });

const created = results.filter((r) => r.action === "created").length;
const skipped = results.filter((r) => r.action === "skipped").length;
const dryRuns = results.filter((r) => r.action === "dry-run").length;

if (!quiet) {
  console.log(`\nREADME Generation complete:`);
  console.log(`  Created:  ${created}`);
  console.log(`  Skipped:  ${skipped}`);
  if (dryRun) console.log(`  Dry-run:  ${dryRuns}`);
}
