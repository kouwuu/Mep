"use strict";

/**
 * tests/unit/tools-dbInitMigrator.test.js
 *
 * Unit tests for tools/dbInitMigrator.js
 * Requirements: 3.6, 3.7, 3.8
 */

const path = require("path");
const fs   = require("fs");
const os   = require("os");

const {
  hasOldPattern,
  hasNewPattern,
  detectDbVarName,
  transformSource,
  validateSyntax,
  createBackup,
  restoreBackup,
  BACKUPS_DIR,
} = require("../../tools/dbInitMigrator");

// ── Fixtures ───────────────────────────────────────────────────────────────

// Old-style with inline array and init callback + log
const OLD_INLINE_FULL = `
"use strict";
const { PluginDatabase } = require("../core/PluginDatabase");
const dbApi = require("./src/database");
const db = new PluginDatabase("Test");

module.exports = {
  async onLoad(client) {
    db.registerMigrations([
      { version: 1, sql: "CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY);" }
    ]);
    await db.initialize();
    dbApi.init(db);
    console.log("[Test] 🗄️ Database ready.");
  }
};
`;

// Old-style with external migrations var
const OLD_EXTERNAL_MIGRATIONS = `
"use strict";
const { PluginDatabase } = require("../core/PluginDatabase");
const db = require("./src/db");
const pluginDb = new PluginDatabase("Test");

module.exports = {
  async onLoad(client) {
    pluginDb.registerMigrations(db.MIGRATIONS);
    await pluginDb.initialize();
    db.init(pluginDb);
    console.log("[Test] 🗄️ Database ready.");
  }
};
`;

// Old-style without init callback
const OLD_NO_CALLBACK = `
"use strict";
const { PluginDatabase } = require("../core/PluginDatabase");
const db = new PluginDatabase("Test");

module.exports = {
  async onLoad(client) {
    db.registerMigrations([
      { version: 1, sql: "CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY);" }
    ]);
    await db.initialize();
    console.log("[Test] 🗄️ Database ready.");
  }
};
`;

// Already migrated — should be idempotent
const ALREADY_MIGRATED = `
"use strict";
const { PluginDatabase } = require("../core/PluginDatabase");
const dbApi = require("./src/database");
const db = new PluginDatabase("Test");

module.exports = {
  async onLoad(client) {
    await db.autoInit([
      { version: 1, sql: "CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY);" }
    ], dbApi.init);
  }
};
`;

// No pattern at all
const NO_DB_PATTERN = `
"use strict";
module.exports = {
  name: "Simple",
  async onLoad(client) {
    console.log("no db here");
  }
};
`;

// Multiline migrations with nested brackets
const OLD_MULTILINE = `
"use strict";
const { PluginDatabase } = require("../core/PluginDatabase");
const db = new PluginDatabase("Test");
const handlers = require("./src/handlers");

module.exports = {
  async onLoad(client) {
    db.registerMigrations([
      {
        version: 1,
        sql: \`
          CREATE TABLE IF NOT EXISTS items (
            id   INTEGER PRIMARY KEY,
            name TEXT NOT NULL
          );
        \`,
      },
      {
        version: 2,
        sql: \`ALTER TABLE items ADD COLUMN value INTEGER DEFAULT 0;\`,
      }
    ]);
    await db.initialize();
    handlers.init(db);
  }
};
`;

// ── hasOldPattern ─────────────────────────────────────────────────────────

describe("hasOldPattern", () => {
  test("returns true for code with registerMigrations", () => {
    expect(hasOldPattern(OLD_INLINE_FULL)).toBe(true);
  });

  test("returns false for already-migrated code", () => {
    expect(hasOldPattern(ALREADY_MIGRATED)).toBe(false);
  });

  test("returns false for code with no db pattern", () => {
    expect(hasOldPattern(NO_DB_PATTERN)).toBe(false);
  });
});

// ── hasNewPattern ─────────────────────────────────────────────────────────

describe("hasNewPattern", () => {
  test("returns true for code with autoInit", () => {
    expect(hasNewPattern(ALREADY_MIGRATED)).toBe(true);
  });

  test("returns false for old-style code", () => {
    expect(hasNewPattern(OLD_INLINE_FULL)).toBe(false);
  });

  test("returns false for code with no db pattern", () => {
    expect(hasNewPattern(NO_DB_PATTERN)).toBe(false);
  });
});

// ── detectDbVarName ───────────────────────────────────────────────────────

describe("detectDbVarName", () => {
  test("detects 'db' from registerMigrations call", () => {
    expect(detectDbVarName(OLD_INLINE_FULL)).toBe("db");
  });

  test("detects 'pluginDb' from registerMigrations call", () => {
    expect(detectDbVarName(OLD_EXTERNAL_MIGRATIONS)).toBe("pluginDb");
  });

  test("falls back to 'db' when no pattern found", () => {
    expect(detectDbVarName(NO_DB_PATTERN)).toBe("db");
  });
});

// ── transformSource ───────────────────────────────────────────────────────

describe("transformSource", () => {
  test("transforms old inline pattern → autoInit with callback", () => {
    const { transformed, changed } = transformSource(OLD_INLINE_FULL);
    expect(changed).toBe(true);
    expect(transformed).toContain("autoInit(");
    expect(transformed).not.toContain("registerMigrations");
    expect(transformed).not.toContain("db.initialize()");
  });

  test("transformed code no longer has the console.log db ready message", () => {
    const { transformed } = transformSource(OLD_INLINE_FULL);
    expect(transformed).not.toContain("🗄️ Database ready");
  });

  test("transformed code contains the callback function reference", () => {
    const { transformed } = transformSource(OLD_INLINE_FULL);
    expect(transformed).toContain("dbApi.init");
  });

  test("transforms old pattern with external migrations variable", () => {
    const { transformed, changed } = transformSource(OLD_EXTERNAL_MIGRATIONS);
    expect(changed).toBe(true);
    expect(transformed).toContain("autoInit(");
    expect(transformed).not.toContain("registerMigrations");
  });

  test("transforms old pattern with no callback", () => {
    const { transformed, changed } = transformSource(OLD_NO_CALLBACK);
    expect(changed).toBe(true);
    expect(transformed).toContain("autoInit(");
    expect(transformed).not.toContain("registerMigrations");
  });

  test("is idempotent — already migrated code is unchanged", () => {
    const { transformed, changed } = transformSource(ALREADY_MIGRATED);
    expect(changed).toBe(false);
    expect(transformed).toBe(ALREADY_MIGRATED);
  });

  test("does not change code with no db pattern", () => {
    const { transformed, changed } = transformSource(NO_DB_PATTERN);
    expect(changed).toBe(false);
    expect(transformed).toBe(NO_DB_PATTERN);
  });

  test("transformed result is valid JavaScript", () => {
    const { transformed } = transformSource(OLD_INLINE_FULL);
    const { valid } = validateSyntax(transformed);
    expect(valid).toBe(true);
  });

  test("handles multiline migrations with nested brackets", () => {
    const { transformed, changed } = transformSource(OLD_MULTILINE);
    expect(changed).toBe(true);
    expect(transformed).toContain("autoInit(");
    expect(transformed).not.toContain("registerMigrations");
    const { valid } = validateSyntax(transformed);
    expect(valid).toBe(true);
  });

  test("applying transformation twice yields same result (idempotent property)", () => {
    const { transformed: once }  = transformSource(OLD_INLINE_FULL);
    const { transformed: twice, changed: secondChanged } = transformSource(once);
    expect(secondChanged).toBe(false);
    expect(twice).toBe(once);
  });

  test("preserves surrounding code (imports, other methods)", () => {
    const { transformed } = transformSource(OLD_INLINE_FULL);
    expect(transformed).toContain('require("../core/PluginDatabase")');
    expect(transformed).toContain('require("./src/database")');
    expect(transformed).toContain("new PluginDatabase");
    expect(transformed).toContain("module.exports");
  });
});

// ── validateSyntax ────────────────────────────────────────────────────────

describe("validateSyntax", () => {
  test("returns valid: true for syntactically correct JS", () => {
    const { valid } = validateSyntax(`"use strict"; const x = 1; module.exports = { x };`);
    expect(valid).toBe(true);
  });

  test("returns valid: false for broken JS", () => {
    const { valid, error } = validateSyntax(`const x = { unclosed`);
    expect(valid).toBe(false);
    expect(error).toBeTruthy();
  });

  test("handles async functions", () => {
    const { valid } = validateSyntax(`
      module.exports = {
        async onLoad(client) {
          await db.autoInit([{ version: 1, sql: "CREATE TABLE t (id INTEGER);" }], init);
        }
      };
    `);
    expect(valid).toBe(true);
  });

  test("handles template literals", () => {
    const { valid } = validateSyntax(`
      const sql = \`
        CREATE TABLE IF NOT EXISTS t (
          id INTEGER PRIMARY KEY
        );
      \`;
    `);
    expect(valid).toBe(true);
  });
});

// ── createBackup / restoreBackup ──────────────────────────────────────────

describe("createBackup / restoreBackup", () => {
  let tmpFile;

  beforeEach(() => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mep-migrator-test-"));
    tmpFile = path.join(tmpDir, "index.js");
    fs.writeFileSync(tmpFile, `"use strict"; module.exports = { original: true };`);
  });

  test("createBackup creates a file in BACKUPS_DIR", () => {
    const backupPath = createBackup(tmpFile);
    expect(fs.existsSync(backupPath)).toBe(true);
    // Clean up
    try { fs.unlinkSync(backupPath); } catch {}
  });

  test("backup file contains original content", () => {
    const backupPath = createBackup(tmpFile);
    const content = fs.readFileSync(backupPath, "utf8");
    expect(content).toContain("original: true");
    try { fs.unlinkSync(backupPath); } catch {}
  });

  test("restoreBackup restores content after file is modified", () => {
    const original = fs.readFileSync(tmpFile, "utf8");
    const backupPath = createBackup(tmpFile);

    // Modify the file
    fs.writeFileSync(tmpFile, `"use strict"; module.exports = { modified: true };`);
    expect(fs.readFileSync(tmpFile, "utf8")).toContain("modified: true");

    // Restore
    restoreBackup(backupPath, tmpFile);
    expect(fs.readFileSync(tmpFile, "utf8")).toBe(original);

    try { fs.unlinkSync(backupPath); } catch {}
  });

  test("restoreBackup throws if backup file does not exist", () => {
    expect(() => restoreBackup("/nonexistent/backup.js", tmpFile)).toThrow(/Backup not found/);
  });

  test("backup path includes a timestamp-like prefix", () => {
    const backupPath = createBackup(tmpFile);
    const filename = path.basename(backupPath);
    // Timestamp format: 2025-06-15_12-00-00
    expect(filename).toMatch(/^\d{4}-\d{2}-\d{2}/);
    try { fs.unlinkSync(backupPath); } catch {}
  });
});

// ── Real-world fixture test ────────────────────────────────────────────────

describe("transformSource — real-world patterns from this codebase", () => {
  // These patterns match what was in the actual plugin files before migration
  const VIBE_STYLE = `
"use strict";
const { PluginDatabase } = require("../core/PluginDatabase");
const db = new PluginDatabase("Vibe");
const database = require("./src/database");

module.exports = {
  async onLoad(client) {
    db.registerMigrations([
      {
        version: 1,
        sql: \`
          CREATE TABLE IF NOT EXISTS vibe_posts (
            id INTEGER PRIMARY KEY AUTOINCREMENT
          );
        \`,
      },
    ]);
    await db.initialize();
    database.init(db);
    console.log("[Vibe] 🗄️ Database ready.");
  },
};
`;

  const STASH_STYLE = `
"use strict";
const { PluginDatabase } = require("../core/PluginDatabase");
const db = require("./src/database");
const { migrations } = require("./src/migrations");
const pluginDb = new PluginDatabase("Stash");

module.exports = {
  async onLoad(client) {
    pluginDb.registerMigrations(migrations);
    await pluginDb.initialize();
    db.init(pluginDb);
    console.log("[Stash] 🗄️ Database ready.");
  },
};
`;

  test("transforms vibe-style (single migration, init callback)", () => {
    const { transformed, changed } = transformSource(VIBE_STYLE);
    expect(changed).toBe(true);
    expect(transformed).toContain("db.autoInit(");
    expect(transformed).toContain("database.init");
    expect(validateSyntax(transformed).valid).toBe(true);
  });

  test("transforms stash-style (external migrations var)", () => {
    const { transformed, changed } = transformSource(STASH_STYLE);
    expect(changed).toBe(true);
    expect(transformed).toContain("pluginDb.autoInit(");
    expect(transformed).toContain("migrations");
    expect(validateSyntax(transformed).valid).toBe(true);
  });

  test("vibe-style transformation is idempotent", () => {
    const { transformed: once } = transformSource(VIBE_STYLE);
    const { changed: secondChange } = transformSource(once);
    expect(secondChange).toBe(false);
  });
});
