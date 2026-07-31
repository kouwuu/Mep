"use strict";

const fs = require("fs");
const path = require("path");
const { monitoring } = require("./monitoring");

function ensureDir(targetPath) {
  if (!fs.existsSync(targetPath)) fs.mkdirSync(targetPath, { recursive: true });
}

class MigrationManager {
  constructor(options = {}) {
    this.rootDir = options.rootDir || path.join(__dirname, "..");
    this.migrationStateDir = options.migrationStateDir || path.join(this.rootDir, "data", "migration-state");
    ensureDir(this.migrationStateDir);
  }

  _stateFile(pluginName) {
    return path.join(this.migrationStateDir, `${pluginName}.json`);
  }

  _lockFile(pluginName) {
    return path.join(this.migrationStateDir, `${pluginName}.lock`);
  }

  _readState(pluginName) {
    const file = this._stateFile(pluginName);
    if (!fs.existsSync(file)) return { version: 0, history: [] };
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      return { version: 0, history: [] };
    }
  }

  _writeState(pluginName, state) {
    fs.writeFileSync(this._stateFile(pluginName), JSON.stringify(state, null, 2), "utf8");
  }

  _acquireLock(pluginName) {
    const lockPath = this._lockFile(pluginName);
    if (fs.existsSync(lockPath)) {
      throw new Error(`Migration lock exists for ${pluginName}.`);
    }
    fs.writeFileSync(lockPath, `${Date.now()}`);
    return () => {
      if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
    };
  }

  _loadMigrations(pluginDir) {
    const migrationsDir = path.join(pluginDir, "migrations");
    if (!fs.existsSync(migrationsDir)) return [];
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => /^\d+_.+\.js$/.test(f))
      .sort((a, b) => a.localeCompare(b));

    return files.map((file) => {
      const migrationPath = path.join(migrationsDir, file);
      const migration = require(migrationPath);
      return { file, ...migration };
    });
  }

  backupPluginData(pluginName) {
    const backupDir = path.join(this.rootDir, "data", "backups", pluginName);
    ensureDir(backupDir);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backupFile = path.join(backupDir, `${stamp}.json`);
    fs.writeFileSync(backupFile, JSON.stringify({ pluginName, createdAt: new Date().toISOString() }, null, 2));
    return backupFile;
  }

  async runPendingMigrations({ pluginName, pluginDir, db = null }) {
    const release = this._acquireLock(pluginName);
    const state = this._readState(pluginName);
    const migrations = this._loadMigrations(pluginDir);

    try {
      if (!migrations.length) return state.version;

      const backupFile = this.backupPluginData(pluginName);
      monitoring.info("Migration backup created", { plugin: pluginName, backupFile });

      const pending = migrations.filter((m) => Number(m.version) > Number(state.version));
      for (const migration of pending) {
        if (typeof migration.up !== "function") {
          throw new Error(`Migration ${migration.file} is missing up().`);
        }
        await migration.up(db);
        state.version = Number(migration.version);
        state.history.push({ version: state.version, file: migration.file, appliedAt: new Date().toISOString() });
        this._writeState(pluginName, state);
        monitoring.info("Migration applied", { plugin: pluginName, version: state.version, file: migration.file });
      }

      return state.version;
    } finally {
      release();
    }
  }
}

const migrationManager = new MigrationManager();
module.exports = { MigrationManager, migrationManager };
