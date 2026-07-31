"use strict";
/**
 * Checks all local require() paths for case mismatches.
 * On Linux, a require("./Handler") when the file is "handler.js" will fail.
 * This script resolves each path segment case-sensitively against the real filesystem.
 */
const fs   = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SKIP = new Set([".kilo", ".git", "node_modules", "dist", ".kiro", ".idea", ".cursor", "tools"]);

function walk(dir, results = []) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return results; }
  for (const entry of entries) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, results);
    else if (entry.name.endsWith(".js") || entry.name.endsWith(".ts")) results.push(full);
  }
  return results;
}

/**
 * Resolve a path case-sensitively, returning the real path or null if not found.
 * On Windows the filesystem is case-insensitive so we manually check each segment.
 */
function resolveExact(fromDir, reqPath) {
  // Strip trailing .js if present for cleaner segment walking
  const parts = reqPath.split(/[/\\]/).filter(Boolean);
  let current = fromDir;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    let entries;
    try { entries = fs.readdirSync(current, { withFileTypes: true }); } catch { return null; }

    // Exact match first
    const exact = entries.find(e => e.name === part);
    if (exact) {
      current = path.join(current, exact.name);
      continue;
    }

    // Try with .js extension (last segment only)
    if (i === parts.length - 1) {
      const withJs  = entries.find(e => e.name === part + ".js");
      const withTs  = entries.find(e => e.name === part + ".ts");
      if (withJs) { current = path.join(current, withJs.name); continue; }
      if (withTs) { current = path.join(current, withTs.name); continue; }

      // Try index.js inside a directory
      const asDir = entries.find(e => e.isDirectory() && e.name === part);
      if (asDir) {
        const idx = path.join(current, asDir.name, "index.js");
        if (fs.existsSync(idx)) { current = idx; continue; }
      }
    }

    // Not found at all — check if a case-insensitive match exists
    const ciMatch = entries.find(e => e.name.toLowerCase() === part.toLowerCase());
    const ciMatchJs = entries.find(e => e.name.toLowerCase() === (part + ".js").toLowerCase());
    const ciMatchTs = entries.find(e => e.name.toLowerCase() === (part + ".ts").toLowerCase());
    const ciAny = ciMatch || ciMatchJs || ciMatchTs;

    if (ciAny) {
      // Found via case-insensitive — this is a case mismatch
      return { caseMismatch: true, required: part, actual: ciAny.name, resolvedSoFar: current };
    }
    return null; // truly missing
  }
  return current; // string = resolved OK
}

const files = walk(ROOT);
const caseIssues = [];
const missing = [];

for (const file of files) {
  const content = fs.readFileSync(file, "utf8");
  const dir = path.dirname(file);
  const re = /require\(["'](\.[./][^"'\s]+)["']\)/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    const req = m[1];
    const result = resolveExact(dir, req);
    if (result === null) {
      missing.push({ file: path.relative(ROOT, file), require: req });
    } else if (result && result.caseMismatch) {
      caseIssues.push({
        file: path.relative(ROOT, file),
        require: req,
        segment: result.required,
        actual: result.actual,
        inDir: path.relative(ROOT, result.resolvedSoFar),
      });
    }
  }
}

if (caseIssues.length === 0 && missing.length === 0) {
  console.log("✅ No case mismatches or missing require() paths found.");
} else {
  if (caseIssues.length > 0) {
    console.log(`\n🔴 CASE MISMATCHES (will break on Linux) — ${caseIssues.length} found:\n`);
    for (const i of caseIssues) {
      console.log(`  ${i.file}`);
      console.log(`    require('${i.require}')`);
      console.log(`    segment '${i.segment}' should be '${i.actual}' (in ${i.inDir || "root"})`);
      console.log();
    }
  }
  if (missing.length > 0) {
    console.log(`\n🟡 MISSING (not found even case-insensitively) — ${missing.length} found:\n`);
    for (const i of missing) {
      console.log(`  ${i.file}  =>  ${i.require}`);
    }
  }
}
