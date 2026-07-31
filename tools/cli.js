"use strict";

const fs = require("fs");
const path = require("path");

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function scaffoldPlugin(rootDir, pluginName) {
  const pluginDir = path.join(rootDir, pluginName);
  ensureDir(path.join(pluginDir, "src"));
  ensureDir(path.join(pluginDir, "locales"));
  ensureDir(path.join(pluginDir, "migrations"));

  const indexFile = path.join(pluginDir, "index.js");
  if (!fs.existsSync(indexFile)) {
    fs.writeFileSync(
      indexFile,
      `module.exports = {
  name: "${pluginName}",
  version: "1.0.0",
  dependencies: { required: [], optional: [] },
  async onEnable(client) {
    // Register handlers here.
  },
  async healthCheck() {
    return { ok: true, details: "healthy" };
  }
};
`
    );
  }
  console.log(`Scaffolded plugin: ${pluginName}`);
}

function createMigration(rootDir, pluginName, migrationName) {
  const migrationsDir = path.join(rootDir, pluginName, "migrations");
  ensureDir(migrationsDir);
  const existing = fs
    .readdirSync(migrationsDir)
    .filter((f) => /^\d+_.+\.js$/.test(f))
    .sort((a, b) => a.localeCompare(b));
  const next = String(existing.length + 1).padStart(3, "0");
  const file = path.join(migrationsDir, `${next}_${migrationName}.js`);
  fs.writeFileSync(
    file,
    `module.exports = {
  version: ${existing.length + 1},
  async up(db) {
    // apply changes
  },
  async down(db) {
    // rollback changes
  }
};
`
  );
  console.log(`Created migration: ${file}`);
}

function main() {
  const [, , cmd, arg1, arg2] = process.argv;
  const rootDir = path.join(__dirname, "..");
  if (cmd === "scaffold-plugin" && arg1) return scaffoldPlugin(rootDir, arg1);
  if (cmd === "make-migration" && arg1 && arg2) return createMigration(rootDir, arg1, arg2);
  console.log("Usage:");
  console.log("  node tools/cli.js scaffold-plugin <PluginName>");
  console.log("  node tools/cli.js make-migration <PluginName> <migration_name>");
}

main();
