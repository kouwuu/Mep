const path = require("path");
const fs = require("fs");
const { monitoring } = require("./monitoring");

const ROOT_DATA_DIR = path.join(__dirname, "..", "data");

// Registry of db paths → PluginDatabase instances.
// Prevents two instances from opening the same .db file and creating separate
// better-sqlite3 handles with diverging in-memory statement caches.
const _instanceRegistry = new Map();

/**
 * Unified database management for plugins.
 * Handles initialization, versioned migrations, WAL mode, and health checks.
 *
 * Usage:
 *   const db = new PluginDatabase("MyPlugin");
 *   db.registerMigrations([{ version: 1, sql: "CREATE TABLE ..." }]);
 *   await db.initialize();          // call in onLoad()
 *   const raw = db.get();           // use in handlers
 *   db.close();                     // call in onUnload()
 */
class PluginDatabase {
  constructor(pluginName, options = {}) {
    if (!pluginName || typeof pluginName !== "string") {
      throw new Error("[PluginDatabase] pluginName must be a non-empty string");
    }

    this.pluginName = pluginName;
    this.options = {
      walMode: true,
      foreignKeys: true,
      ...options,
    };

    // All plugin DBs live under the top-level data/ directory, not inside plugin folders.
    const dataDir = path.join(ROOT_DATA_DIR, "plugins");
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const safeName = pluginName.toLowerCase().replace(/\s+/g, "_");
    this.dbPath = path.join(dataDir, `${safeName}.db`);
    
    // Security assertion: ensure the path is within the expected data directory
    const normalizedDbPath = path.normalize(this.dbPath);
    const normalizedDataDir = path.normalize(dataDir);
    if (!normalizedDbPath.startsWith(normalizedDataDir)) {
      throw new Error(
        `[PluginDatabase:${pluginName}] Security violation: database path must be within ${normalizedDataDir}. Got: ${normalizedDbPath}`
      );
    }
    
    this.db = null;
    this._migrations = [];
    this._initialized = false;

    // Return the existing instance if this path was already opened.
    // Two separate PluginDatabase objects for the same file = two independent
    // better-sqlite3 handles = diverging prepared-statement caches + potential
    // "cannot start a transaction within a transaction" crashes on hot-reload.
    const normalizedKey = path.normalize(this.dbPath);
    if (_instanceRegistry.has(normalizedKey)) {
      return _instanceRegistry.get(normalizedKey);
    }
    _instanceRegistry.set(normalizedKey, this);
  }

  /**
   * Register migrations. Must be called before initialize().
   * @param {Array<{version: number, sql: string}>} migrations
   */
  registerMigrations(migrations) {
    if (this._initialized) {
      throw new Error(
        `[PluginDatabase:${this.pluginName}] registerMigrations() must be called before initialize().`
      );
    }
    this._migrations = migrations;
  }

  /**
   * Convenience method: register migrations, initialize, and optionally run init callback.
   * Reduces plugin boilerplate from 4 lines to 1.
   * 
   * @param {Array<{version: number, sql: string}>} migrations
   * @param {Function} [initCallback] - Optional callback to run after init (e.g., init(db))
   * @returns {Promise<import("better-sqlite3").Database>}
   * 
   * @example
   * // Before:
   * db.registerMigrations([...]);
   * await db.initialize();
   * init(db);
   * console.log("[MyPlugin] 🗄️ Database ready.");
   * 
   * // After:
   * await db.autoInit([...], init);
   */
  async autoInit(migrations, initCallback = null) {
    this.registerMigrations(migrations);
    await this.initialize();
    if (initCallback) initCallback(this);
    monitoring.info(`[${this.pluginName}] 🗄️ Database ready.`);
    return this.db;
  }

  /**
   * Open the database and run any pending migrations.
   * Idempotent — safe to call multiple times (returns existing instance).
   */
  async initialize() {
    if (this._initialized) return this.db;

    try {
      const Database = require("better-sqlite3");
      this.db = new Database(this.dbPath);

      if (this.options.walMode) this.db.pragma("journal_mode = WAL");
      if (this.options.foreignKeys) this.db.pragma("foreign_keys = ON");

      this._runMigrations();
      this._initialized = true;

      monitoring.info(`[PluginDatabase] Initialized`, {
        plugin: this.pluginName,
        path: this.dbPath,
      });

      return this.db;
    } catch (err) {
      monitoring.error(`[PluginDatabase] Initialization failed`, {
        plugin: this.pluginName,
        error: err.message,
      });
      throw err;
    }
  }

  /**
   * Get the raw better-sqlite3 instance.
   * Throws if initialize() has not been called.
   */
  get() {
    if (!this._initialized || !this.db) {
      throw new Error(
        `[PluginDatabase:${this.pluginName}] Database not initialized. Call initialize() first.`
      );
    }
    return this.db;
  }

  /** Close the database connection. Call in onUnload(). */
  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
      this._initialized = false;
      _instanceRegistry.delete(path.normalize(this.dbPath));
      monitoring.info(`[PluginDatabase] Closed`, { plugin: this.pluginName });
    }
  }

  // ---------------------------------------------------------------------------
  // Internal helpers
  // ---------------------------------------------------------------------------

  _runMigrations() {
    // Ensure the migrations tracking table exists.
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS _migrations (
        version    INTEGER PRIMARY KEY,
        applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const { version: currentVersion = 0 } =
      this.db.prepare("SELECT MAX(version) AS version FROM _migrations").get() ?? {};

    const pending = this._migrations
      .filter((m) => m.version > (currentVersion ?? 0))
      .sort((a, b) => a.version - b.version);

    for (const migration of pending) {
      // Each migration runs inside a transaction so partial failures are rolled back.
      // Supports either `sql` (string) or `fn` (function receiving the db instance).
      const apply = this.db.transaction(() => {
        if (typeof migration.fn === "function") {
          migration.fn(this.db);
        } else {
          this.db.exec(migration.sql);
        }
        this.db.prepare("INSERT INTO _migrations (version) VALUES (?)").run(migration.version);
      });

      try {
        apply();
        monitoring.info(`[PluginDatabase] Migration v${migration.version} applied`, {
          plugin: this.pluginName,
        });
      } catch (err) {
        monitoring.error(`[PluginDatabase] Migration v${migration.version} failed — rolled back`, {
          plugin: this.pluginName,
          error: err.message,
        });
        throw err;
      }
    }
  }

  /** Basic liveness check. */
  healthCheck() {
    if (!this._initialized || !this.db) {
      return { ok: false, error: "Database not initialized" };
    }
    try {
      this.db.prepare("SELECT 1").get();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }
}

module.exports = { PluginDatabase };