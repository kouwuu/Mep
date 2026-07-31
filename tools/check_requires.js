"use strict";
const fs   = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SKIP = new Set([".kilo", ".git", "node_modules", "dist", ".kiro", ".idea", ".cursor"]);

function walk(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, results);
    else if (entry.name.endsWith(".js") || entry.name.endsWith(".ts")) results.push(full);
  }
  return results;
}

function resolves(from, req) {
  const base = path.resolve(from, req);
  return (
    fs.existsSync(base) ||
    fs.existsSync(base + ".js") ||
    fs.existsSync(base + ".ts") ||
    fs.existsSync(path.join(base, "index.js")) ||
    fs.existsSync(path.join(base, "index.ts"))
  );
}

const files = walk(ROOT);
const issues = [];

for (const file of files) {
  const content = fs.readFileSync(file, "utf8");
  const dir = path.dirname(file);
  // Match require("./...") and require("../...") — skip regex literals
  const re = /require\(["'](\.[./][^"'\s]+)["']\)/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    const req = m[1];
    if (!resolves(dir, req)) {
      issues.push({
        file: path.relative(ROOT, file),
        require: req,
        resolved: path.relative(ROOT, path.resolve(dir, req)),
      });
    }
  }
}

if (issues.length === 0) {
  console.log("✅ All require() paths resolve correctly.");
} else {
  console.log(`❌ ${issues.length} broken require() path(s):\n`);
  for (const i of issues) {
    console.log(`  ${i.file}`);
    console.log(`    require('${i.require}')`);
    console.log(`    -> ${i.resolved}`);
    console.log();
  }
}
