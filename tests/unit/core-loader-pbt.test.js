"use strict";

/**
 * Property-Based Tests: Loader — Discovery Determinism
 *
 * **Property 1: Discovery Determinism**
 * Scanning the same directory multiple times must always return the same
 * plugins in the same order.
 *
 * **Validates: Requirements 1.2**
 * (Core module tests achieve at least 80% line coverage for loader module,
 * and the loader's plugin-discovery behaviour is deterministic.)
 */

const path = require("path");
const fs = require("fs");

// ---------------------------------------------------------------------------
// We test PluginManager.discoverPluginDirs() directly — it is the function
// in core/loader.js that discovers plugins (loader delegates to PluginManager).
// We mock only the heavy I/O-dependent peers so that discoverPluginDirs()
// itself stays real.
// ---------------------------------------------------------------------------

jest.mock(path.join(__dirname, "../../core/monitoring"), () => ({
  monitoring: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
    trackPluginLoadTime: jest.fn(),
    setPluginHealth: jest.fn(),
    pluginHealth: new Map(),
  },
}));

jest.mock(path.join(__dirname, "../../core/errorHandler"), () => ({
  errorHandler: { report: jest.fn(), withBoundary: jest.fn(async (_, fn) => fn()) },
  AppError: class AppError extends Error {
    constructor(msg, meta) {
      super(msg);
      this.meta = meta;
    }
  },
  ErrorType: { PLUGIN: "PLUGIN" },
}));

jest.mock(path.join(__dirname, "../../core/pluginValidator"), () => ({
  validatePlugin: jest.fn(() => ({ errors: [], warnings: [] })),
}));

jest.mock(path.join(__dirname, "../../core/migrations"), () => ({
  migrationManager: { runPendingMigrations: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock(path.join(__dirname, "../../core/Scheduler"), () => ({
  scheduler: {
    registerJobs: jest.fn(() => []),
    stop: jest.fn(),
    getStatus: jest.fn(),
  },
}));

jest.mock(path.join(__dirname, "../../core/i18n"), () => ({
  reloadLocales: jest.fn(),
}));

const { PluginManager } = require("../../core/pluginManager");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Run discoverPluginDirs `times` times on a fresh PluginManager pointing at
 * `rootDir` and return the array of result arrays.
 */
function runDiscovery(rootDir, times = 5) {
  const results = [];
  for (let i = 0; i < times; i++) {
    const pm = new PluginManager({ rootDir, botVersion: "1.0.0" });
    results.push(pm.discoverPluginDirs());
  }
  return results;
}

/**
 * Assert that every array in `runs` is deeply equal to the first one.
 * Returns true when the property holds, throws with a descriptive message
 * if it does not.
 */
function assertDeterministic(runs, label) {
  const first = runs[0];
  for (let i = 1; i < runs.length; i++) {
    expect(runs[i]).toEqual(first);
  }
}

// ---------------------------------------------------------------------------
// Test data: small in-memory directory trees written to a temp folder
// ---------------------------------------------------------------------------

const os = require("os");

/**
 * Create a temporary directory that looks like a Mep root with the given
 * plugin folder names.  Each plugin gets an `index.js` so discoverPluginDirs()
 * picks it up.  Returns the temp root path.
 */
function createTempRoot(pluginNames, extraDirs = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mep-pbt-"));

  // Create plugin folders with index.js
  for (const name of pluginNames) {
    const dir = path.join(root, name);
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, "index.js"), `module.exports = { name: "${name}" };\n`);
  }

  // Create extra dirs WITHOUT index.js (should be filtered out)
  for (const name of extraDirs) {
    fs.mkdirSync(path.join(root, name));
  }

  return root;
}

/**
 * Recursively remove a directory (sync).
 */
function removeTempRoot(dir) {
  if (fs.existsSync(dir)) {
    fs.readdirSync(dir).forEach((entry) => {
      const full = path.join(dir, entry);
      if (fs.lstatSync(full).isDirectory()) {
        removeTempRoot(full);
      } else {
        fs.unlinkSync(full);
      }
    });
    fs.rmdirSync(dir);
  }
}

// ---------------------------------------------------------------------------
// Property 1 — Discovery Determinism
// ---------------------------------------------------------------------------

describe("Property 1: Discovery Determinism (Validates: Requirements 1.2)", () => {
  /**
   * Core claim: ∀ rootDir, ∀ i, j:
   *   discoverPluginDirs(rootDir)[i] === discoverPluginDirs(rootDir)[j]
   *
   * We exercise this with several representative inputs (the "test vectors"):
   *   - Single plugin
   *   - Multiple plugins
   *   - Mix of plugin dirs and non-plugin dirs
   *   - Directories that match the SKIP list
   *   - Empty root
   *   - The real project root (the strongest smoke test)
   *
   * Each test vector calls discoverPluginDirs 10 times and asserts all results
   * are identical — covering both order-stability and content-stability.
   */

  const RUNS = 10; // number of repeated scans per input
  const temps = []; // cleanup tracking

  afterAll(() => {
    temps.forEach(removeTempRoot);
  });

  // -------------------------------------------------------------------------
  // Vector 1 — single plugin directory
  // -------------------------------------------------------------------------
  it("returns the same result on every call for a root with a single plugin", () => {
    const root = createTempRoot(["ALPHA"]);
    temps.push(root);

    const runs = runDiscovery(root, RUNS);

    // All runs must match the first
    assertDeterministic(runs, "single plugin");

    // Sanity: exactly one plugin is discovered
    expect(runs[0]).toHaveLength(1);
    expect(runs[0][0]).toEqual(path.join(root, "ALPHA"));
  });

  // -------------------------------------------------------------------------
  // Vector 2 — multiple plugins (order must be stable)
  // -------------------------------------------------------------------------
  it("returns plugins in the same order on every call for a multi-plugin root", () => {
    // Note: readdirSync order is filesystem-dependent, but it is deterministic
    // for a given directory on repeated calls on the same OS.
    const plugins = ["ALPHA", "BETA", "GAMMA", "DELTA", "EPSILON"];
    const root = createTempRoot(plugins);
    temps.push(root);

    const runs = runDiscovery(root, RUNS);

    assertDeterministic(runs, "multiple plugins — order");
    expect(runs[0]).toHaveLength(plugins.length);
  });

  // -------------------------------------------------------------------------
  // Vector 3 — mix of plugin dirs and non-plugin dirs
  // -------------------------------------------------------------------------
  it("consistently excludes directories that lack index.js", () => {
    const root = createTempRoot(
      ["PLUGIN_A", "PLUGIN_B"],        // has index.js — should appear
      ["NOT_A_PLUGIN", "ALSO_NOT"]     // no index.js — should be filtered
    );
    temps.push(root);

    const runs = runDiscovery(root, RUNS);

    assertDeterministic(runs, "mixed dirs");
    // Only the two real plugins survive
    expect(runs[0]).toHaveLength(2);
    const names = runs[0].map((p) => path.basename(p));
    expect(names).toContain("PLUGIN_A");
    expect(names).toContain("PLUGIN_B");
  });

  // -------------------------------------------------------------------------
  // Vector 4 — SKIP-list directories are always excluded
  // -------------------------------------------------------------------------
  it("consistently excludes directories in the SKIP list", () => {
    const root = createTempRoot(["REAL_PLUGIN"]);
    temps.push(root);

    // Manually create SKIP-listed dirs with index.js (they should still be
    // excluded because they are in the SKIP set, not because of missing index.js)
    const skipDirs = ["core", "node_modules", ".git", "data", "docs", "tests", "tools"];
    for (const dir of skipDirs) {
      const d = path.join(root, dir);
      if (!fs.existsSync(d)) fs.mkdirSync(d);
      fs.writeFileSync(path.join(d, "index.js"), `module.exports = {};\n`);
    }

    const runs = runDiscovery(root, RUNS);

    assertDeterministic(runs, "SKIP list exclusion");
    // Only the non-skipped plugin survives
    expect(runs[0]).toHaveLength(1);
    expect(path.basename(runs[0][0])).toBe("REAL_PLUGIN");
  });

  // -------------------------------------------------------------------------
  // Vector 5 — empty root directory
  // -------------------------------------------------------------------------
  it("consistently returns an empty array for a root with no plugins", () => {
    const root = createTempRoot([]);
    temps.push(root);

    const runs = runDiscovery(root, RUNS);

    assertDeterministic(runs, "empty root");
    expect(runs[0]).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // Vector 6 — large number of plugins (stress: order stability)
  // -------------------------------------------------------------------------
  it("order remains stable across runs when many plugin dirs exist", () => {
    // 20 plugins — enough to surface any non-deterministic sorting
    const plugins = Array.from({ length: 20 }, (_, i) => `PLUGIN_${String(i).padStart(2, "0")}`);
    const root = createTempRoot(plugins);
    temps.push(root);

    const runs = runDiscovery(root, RUNS);

    assertDeterministic(runs, "large plugin count — order stability");
    expect(runs[0]).toHaveLength(plugins.length);
  });

  // -------------------------------------------------------------------------
  // Vector 7 — the real project root (integration-level smoke test)
  // -------------------------------------------------------------------------
  it("returns consistent results when scanning the actual project root", () => {
    const projectRoot = path.join(__dirname, "../../");

    const runs = runDiscovery(projectRoot, RUNS);

    assertDeterministic(runs, "real project root");

    // We know the project has at least a handful of plugins
    expect(runs[0].length).toBeGreaterThan(0);

    // Every discovered path must be an absolute path that exists
    for (const pluginPath of runs[0]) {
      expect(path.isAbsolute(pluginPath)).toBe(true);
      expect(fs.existsSync(pluginPath)).toBe(true);
      expect(fs.existsSync(path.join(pluginPath, "index.js"))).toBe(true);
    }
  });

  // -------------------------------------------------------------------------
  // Vector 8 — discovered paths are always absolute
  // -------------------------------------------------------------------------
  it("always returns absolute paths regardless of how many times it is called", () => {
    const plugins = ["FOO", "BAR", "BAZ"];
    const root = createTempRoot(plugins);
    temps.push(root);

    const runs = runDiscovery(root, RUNS);

    assertDeterministic(runs, "absolute paths");

    for (const run of runs) {
      for (const p of run) {
        expect(path.isAbsolute(p)).toBe(true);
      }
    }
  });

  // -------------------------------------------------------------------------
  // Vector 9 — interleaved discovery calls on different roots do not
  //            interfere with each other
  // -------------------------------------------------------------------------
  it("concurrent instances scanning different roots do not affect each other", () => {
    const rootA = createTempRoot(["PLUGIN_A1", "PLUGIN_A2"]);
    const rootB = createTempRoot(["PLUGIN_B1", "PLUGIN_B2", "PLUGIN_B3"]);
    temps.push(rootA, rootB);

    const pmA = new PluginManager({ rootDir: rootA, botVersion: "1.0.0" });
    const pmB = new PluginManager({ rootDir: rootB, botVersion: "1.0.0" });

    // Interleave calls
    const results = [];
    for (let i = 0; i < RUNS; i++) {
      const a = pmA.discoverPluginDirs();
      const b = pmB.discoverPluginDirs();
      results.push({ a, b });
    }

    // Each root's results must be stable across all interleaved runs
    const allA = results.map((r) => r.a);
    const allB = results.map((r) => r.b);

    assertDeterministic(allA, "concurrent — root A");
    assertDeterministic(allB, "concurrent — root B");

    // And the two roots must not contaminate each other
    expect(allA[0]).toHaveLength(2);
    expect(allB[0]).toHaveLength(3);
  });
});
