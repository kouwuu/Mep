"use strict";

/**
 * tests/unit/tools-schemaValidator.test.js
 *
 * Unit tests for tools/schemaValidator.js
 * Requirements: 8.3, 8.4, 8.10
 */

const {
  parseMigrationsSchema,
  compareSchemas,
  generateCorrectiveSQL,
  validateMigrationOrder,
  extractMigrationsFromSource,
  formatSchemaReport,
} = require("../../tools/schemaValidator");

const path = require("path");
const fs   = require("fs");
const os   = require("os");

// ── parseMigrationsSchema ─────────────────────────────────────────────────

describe("parseMigrationsSchema", () => {
  test("extracts table and columns from a single CREATE TABLE", () => {
    const migrations = [
      {
        version: 1,
        sql: `CREATE TABLE IF NOT EXISTS users (
          id   INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          age  INTEGER DEFAULT 0
        );`,
      },
    ];
    const schema = parseMigrationsSchema(migrations);
    expect(schema.has("users")).toBe(true);
    expect(schema.get("users").columns.has("id")).toBe(true);
    expect(schema.get("users").columns.has("name")).toBe(true);
    expect(schema.get("users").columns.has("age")).toBe(true);
  });

  test("handles multiple CREATE TABLE statements in one migration", () => {
    const migrations = [
      {
        version: 1,
        sql: `
          CREATE TABLE IF NOT EXISTS alpha (id INTEGER PRIMARY KEY, val TEXT);
          CREATE TABLE IF NOT EXISTS beta  (id INTEGER PRIMARY KEY, num INTEGER);
        `,
      },
    ];
    const schema = parseMigrationsSchema(migrations);
    expect(schema.has("alpha")).toBe(true);
    expect(schema.has("beta")).toBe(true);
  });

  test("handles ALTER TABLE ADD COLUMN across migrations", () => {
    const migrations = [
      {
        version: 1,
        sql: `CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, name TEXT);`,
      },
      {
        version: 2,
        sql: `ALTER TABLE items ADD COLUMN value INTEGER DEFAULT 0;`,
      },
    ];
    const schema = parseMigrationsSchema(migrations);
    expect(schema.get("items").columns.has("value")).toBe(true);
  });

  test("skips the _migrations internal table", () => {
    const migrations = [
      {
        version: 1,
        sql: `
          CREATE TABLE IF NOT EXISTS _migrations (version INTEGER PRIMARY KEY);
          CREATE TABLE IF NOT EXISTS real_table (id INTEGER PRIMARY KEY);
        `,
      },
    ];
    const schema = parseMigrationsSchema(migrations);
    expect(schema.has("_migrations")).toBe(false);
    expect(schema.has("real_table")).toBe(true);
  });

  test("returns empty map for empty migrations", () => {
    const schema = parseMigrationsSchema([]);
    expect(schema.size).toBe(0);
  });

  test("does not include CONSTRAINT/INDEX/FOREIGN/PRIMARY keywords as columns", () => {
    const migrations = [
      {
        version: 1,
        sql: `CREATE TABLE IF NOT EXISTS t (
          id      INTEGER PRIMARY KEY,
          user_id TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES users(id),
          UNIQUE (user_id)
        );`,
      },
    ];
    const schema = parseMigrationsSchema(migrations);
    const cols   = schema.get("t").columns;
    expect(cols.has("foreign")).toBe(false);
    expect(cols.has("unique")).toBe(false);
    expect(cols.has("id")).toBe(true);
    expect(cols.has("user_id")).toBe(true);
  });
});

// ── compareSchemas ────────────────────────────────────────────────────────

describe("compareSchemas", () => {
  const makeExpected = (tableMap) => {
    const m = new Map();
    for (const [t, cols] of Object.entries(tableMap)) {
      m.set(t, { columns: new Set(cols) });
    }
    return m;
  };

  const makeLive = (tableNames) => ({
    tables: tableNames.map((name) => ({
      name,
      columns: [{ name: "id", type: "INTEGER", notNull: false, defaultVal: null, pk: true }],
      indexes: [],
      foreignKeys: [],
    })),
    migrationVersion: 1,
  });

  test("returns no issues when live schema matches expected", () => {
    const live     = makeLive(["users"]);
    // Add the 'id' column to live
    live.tables[0].columns.push({ name: "name", type: "TEXT", notNull: false, defaultVal: null, pk: false });

    const expected = makeExpected({ users: ["id", "name"] });
    const issues   = compareSchemas(live, expected);
    expect(issues).toHaveLength(0);
  });

  test("detects a missing table", () => {
    const live     = makeLive([]);          // empty db
    const expected = makeExpected({ users: ["id"] });
    const issues   = compareSchemas(live, expected);
    expect(issues.some((i) => i.type === "missing_table" && i.table === "users")).toBe(true);
  });

  test("detects a missing column", () => {
    const live = {
      tables: [{
        name: "users",
        columns: [{ name: "id", type: "INTEGER", notNull: false, defaultVal: null, pk: true }],
        indexes: [],
        foreignKeys: [],
      }],
      migrationVersion: 1,
    };
    const expected = makeExpected({ users: ["id", "email"] }); // email missing in live
    const issues   = compareSchemas(live, expected);
    expect(issues.some((i) => i.type === "missing_column" && i.column === "email")).toBe(true);
  });

  test("does not report extra tables (schema drift is only tracked one direction)", () => {
    const live     = makeLive(["users", "extra_table"]);
    const expected = makeExpected({ users: ["id"] });
    const issues   = compareSchemas(live, expected);
    // Extra tables in live that aren't in migrations are not flagged as errors
    expect(issues.filter((i) => i.type === "extra_table")).toHaveLength(0);
  });

  test("comparison is case-insensitive for table and column names", () => {
    const live = {
      tables: [{
        name: "Users",  // uppercase in live
        columns: [{ name: "ID", type: "INTEGER", notNull: false, defaultVal: null, pk: true }],
        indexes: [],
        foreignKeys: [],
      }],
      migrationVersion: 1,
    };
    const expected = makeExpected({ users: ["id"] }); // lowercase in expected
    const issues   = compareSchemas(live, expected);
    expect(issues).toHaveLength(0);
  });

  test("ignores _migrations table in live schema", () => {
    const live = {
      tables: [
        { name: "_migrations", columns: [{ name: "version", type: "INTEGER", notNull: false, defaultVal: null, pk: true }], indexes: [], foreignKeys: [] },
        { name: "items",       columns: [{ name: "id",      type: "INTEGER", notNull: false, defaultVal: null, pk: true }], indexes: [], foreignKeys: [] },
      ],
      migrationVersion: 1,
    };
    const expected = makeExpected({ items: ["id"] });
    const issues   = compareSchemas(live, expected);
    expect(issues).toHaveLength(0);
  });
});

// ── generateCorrectiveSQL ─────────────────────────────────────────────────

describe("generateCorrectiveSQL", () => {
  test("generates ALTER TABLE for missing column", () => {
    const issues = [
      { type: "missing_column", table: "users", column: "email", message: "..." },
    ];
    const sql = generateCorrectiveSQL(issues, new Map());
    expect(sql.some((s) => s.includes("ALTER TABLE users ADD COLUMN email"))).toBe(true);
  });

  test("generates comment for missing table", () => {
    const issues = [
      { type: "missing_table", table: "logs", message: "..." },
    ];
    const sql = generateCorrectiveSQL(issues, new Map());
    expect(sql.some((s) => s.includes("logs"))).toBe(true);
  });

  test("returns empty array when no issues", () => {
    expect(generateCorrectiveSQL([], new Map())).toHaveLength(0);
  });
});

// ── validateMigrationOrder ────────────────────────────────────────────────

describe("validateMigrationOrder", () => {
  test("passes for sequential migrations 1,2,3", () => {
    const issues = validateMigrationOrder([
      { version: 1 }, { version: 2 }, { version: 3 },
    ]);
    expect(issues).toHaveLength(0);
  });

  test("detects a gap in versions", () => {
    const issues = validateMigrationOrder([
      { version: 1 }, { version: 3 }, // v2 missing
    ]);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0].message).toContain("v2");
  });

  test("detects duplicate version numbers", () => {
    const issues = validateMigrationOrder([
      { version: 1 }, { version: 1 },
    ]);
    expect(issues.length).toBeGreaterThan(0);
  });

  test("passes for single migration at v1", () => {
    const issues = validateMigrationOrder([{ version: 1 }]);
    expect(issues).toHaveLength(0);
  });

  test("returns empty array for empty migrations list", () => {
    expect(validateMigrationOrder([])).toHaveLength(0);
  });
});

// ── extractMigrationsFromSource ───────────────────────────────────────────

describe("extractMigrationsFromSource", () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mep-schema-test-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    jest.resetModules();
  });

  test("extracts migrations from autoInit pattern", () => {
    const source = `
      module.exports = {
        async onLoad() {
          await db.autoInit([
            { version: 1, sql: \`CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY);\` },
            { version: 2, sql: \`ALTER TABLE t ADD COLUMN name TEXT;\` }
          ]);
        }
      };
    `;
    fs.writeFileSync(path.join(tmpDir, "index.js"), source);
    const migrations = extractMigrationsFromSource(tmpDir);
    expect(migrations).not.toBeNull();
    expect(migrations.length).toBe(2);
    expect(migrations[0].version).toBe(1);
    expect(migrations[1].version).toBe(2);
  });

  test("returns null when index.js has no migrations", () => {
    fs.writeFileSync(path.join(tmpDir, "index.js"), `module.exports = { name: "NoDb" };`);
    const migrations = extractMigrationsFromSource(tmpDir);
    expect(migrations).toBeNull();
  });

  test("returns null when index.js does not exist", () => {
    const migrations = extractMigrationsFromSource(tmpDir);
    expect(migrations).toBeNull();
  });
});

// ── formatSchemaReport ────────────────────────────────────────────────────

describe("formatSchemaReport", () => {
  test("returns a string containing summary line", () => {
    const report = {
      results: [],
      summary: { total: 5, passed: 4, failed: 1 },
      durationMs: 42,
    };
    const text = formatSchemaReport(report);
    expect(typeof text).toBe("string");
    expect(text).toContain("4/5 passed");
  });

  test("includes plugin name for failed results", () => {
    const report = {
      results: [{
        plugin:  "BROKEN",
        valid:   false,
        issues:  [{ type: "missing_table", table: "foo", message: "Table foo missing" }],
        correctiveSQL: [],
      }],
      summary: { total: 1, passed: 0, failed: 1 },
      durationMs: 5,
    };
    const text = formatSchemaReport(report);
    expect(text).toContain("BROKEN");
    expect(text).toContain("missing_table");
  });
});

// ── Integration: run against real project ────────────────────────────────

describe("validateAllSchemas — project integration", () => {
  test("runs without throwing on the actual project", () => {
    const { validateAllSchemas } = require("../../tools/schemaValidator");
    const projectRoot = path.join(__dirname, "..", "..");
    expect(() => {
      validateAllSchemas({ rootDir: projectRoot, verbose: false });
    }).not.toThrow();
  });

  test("returns a report with results array", () => {
    const { validateAllSchemas } = require("../../tools/schemaValidator");
    const projectRoot = path.join(__dirname, "..", "..");
    const report = validateAllSchemas({ rootDir: projectRoot, verbose: false });
    expect(Array.isArray(report.results)).toBe(true);
    expect(report.summary).toHaveProperty("total");
    expect(report.summary).toHaveProperty("passed");
    expect(report.summary).toHaveProperty("failed");
  });
});
