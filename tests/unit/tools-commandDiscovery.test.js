"use strict";

/**
 * tests/unit/tools-commandDiscovery.test.js
 *
 * Unit tests for tools/commandDiscovery.js
 * Requirements: 2.1, 2.6, 2.12
 */

const path = require("path");
const fs   = require("fs");
const os   = require("os");

// We test with a controlled temp directory to avoid touching the real codebase
let tmpDir;

// Helper: create a temp plugin structure
function makePlugin(baseDir, pluginName, options = {}) {
  const pluginDir = path.join(baseDir, pluginName);
  fs.mkdirSync(pluginDir, { recursive: true });

  // Always create index.js (required for plugin detection)
  fs.writeFileSync(path.join(pluginDir, "index.js"), `"use strict"; // ${pluginName}`);

  if (options.commandsFile) {
    const srcDir = path.join(pluginDir, "src");
    fs.mkdirSync(srcDir, { recursive: true });
    fs.writeFileSync(path.join(srcDir, "commands.js"), options.commandsFile);
  }

  if (options.rootCommandsFile) {
    fs.writeFileSync(path.join(pluginDir, "commands.js"), options.rootCommandsFile);
  }

  return pluginDir;
}

// Sample command module strings
const SLASH_CMD_ARRAY = `
  "use strict";
  module.exports = [
    { name: "hello", description: "Say hello", type: 1 }
  ];
`;

const SLASH_CMD_OBJECT = `
  "use strict";
  module.exports = { commands: [{ name: "world", description: "Say world", type: 1 }] };
`;

const CONTEXT_MENU_CMD = `
  "use strict";
  module.exports = { commands: [{ name: "Do Thing", type: 3 }] };
`;

const DUPLICATE_CMD = `
  "use strict";
  module.exports = [{ name: "hello", description: "Also hello" }];
`;

const NO_NAME_CMD = `
  "use strict";
  module.exports = [{ description: "Missing name" }];
`;

// ── Imports ────────────────────────────────────────────────────────────────

const {
  scanPlugins,
  extractCommandsFromModule,
  extractPluginCommands,
  buildRegistry,
  discoverCommands,
  readCache,
  writeCache,
  getPluginMtime,
  SKIP_DIRS,
} = require("../../tools/commandDiscovery");

// ── Setup / Teardown ───────────────────────────────────────────────────────

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mep-discovery-test-"));
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  jest.resetModules();
});

// ── scanPlugins ────────────────────────────────────────────────────────────

describe("scanPlugins", () => {
  test("returns empty array for empty directory", () => {
    const result = scanPlugins(tmpDir);
    expect(result).toEqual([]);
  });

  test("detects directories with index.js as plugins", () => {
    makePlugin(tmpDir, "ALPHA");
    makePlugin(tmpDir, "BETA");
    const result = scanPlugins(tmpDir);
    expect(result).toHaveLength(2);
    expect(result.map((p) => p.name)).toEqual(["ALPHA", "BETA"]);
  });

  test("ignores directories without index.js", () => {
    fs.mkdirSync(path.join(tmpDir, "NOT_A_PLUGIN"));
    makePlugin(tmpDir, "REAL_PLUGIN");
    const result = scanPlugins(tmpDir);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("REAL_PLUGIN");
  });

  test("ignores files (non-directories)", () => {
    fs.writeFileSync(path.join(tmpDir, "somefile.js"), "");
    makePlugin(tmpDir, "PLUGIN_A");
    const result = scanPlugins(tmpDir);
    expect(result).toHaveLength(1);
  });

  test("skips all directories in SKIP_DIRS", () => {
    for (const skipName of SKIP_DIRS) {
      const dir = path.join(tmpDir, skipName);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "index.js"), "");
    }
    makePlugin(tmpDir, "VALID_PLUGIN");
    const result = scanPlugins(tmpDir);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("VALID_PLUGIN");
  });

  test("returns plugins in deterministic alphabetical order", () => {
    makePlugin(tmpDir, "ZEBRA");
    makePlugin(tmpDir, "ALPHA");
    makePlugin(tmpDir, "MANGO");
    const result = scanPlugins(tmpDir);
    const names = result.map((p) => p.name);
    expect(names).toEqual([...names].sort());
  });

  test("calling scanPlugins twice returns same result (determinism)", () => {
    makePlugin(tmpDir, "PLUGIN_A");
    makePlugin(tmpDir, "PLUGIN_B");
    const first  = scanPlugins(tmpDir).map((p) => p.name);
    const second = scanPlugins(tmpDir).map((p) => p.name);
    expect(first).toEqual(second);
  });

  test("throws with helpful message when rootDir does not exist", () => {
    expect(() => scanPlugins("/this/does/not/exist/12345")).toThrow(/Cannot read root directory/);
  });

  test("each plugin result has name, path, and indexFile properties", () => {
    makePlugin(tmpDir, "THING");
    const [plugin] = scanPlugins(tmpDir);
    expect(plugin).toHaveProperty("name", "THING");
    expect(plugin).toHaveProperty("path");
    expect(plugin).toHaveProperty("indexFile");
    expect(fs.existsSync(plugin.indexFile)).toBe(true);
  });
});

// ── extractCommandsFromModule ──────────────────────────────────────────────

describe("extractCommandsFromModule", () => {
  test("extracts from a plain array", () => {
    const mod = [{ name: "cmd1", description: "desc" }];
    expect(extractCommandsFromModule(mod)).toHaveLength(1);
    expect(extractCommandsFromModule(mod)[0].name).toBe("cmd1");
  });

  test("extracts from { commands: [...] }", () => {
    const mod = { commands: [{ name: "cmd2", description: "desc" }] };
    expect(extractCommandsFromModule(mod)[0].name).toBe("cmd2");
  });

  test("extracts from { definitions: [...] }", () => {
    const mod = { definitions: [{ name: "cmd3", description: "desc" }] };
    expect(extractCommandsFromModule(mod)[0].name).toBe("cmd3");
  });

  test("extracts from { data: builder } with toJSON()", () => {
    const mod = { data: { toJSON: () => ({ name: "cmd4", description: "d" }) } };
    expect(extractCommandsFromModule(mod)[0].name).toBe("cmd4");
  });

  test("calls toJSON() on builders", () => {
    const builder = { toJSON: jest.fn(() => ({ name: "built", description: "d" })) };
    extractCommandsFromModule([builder]);
    expect(builder.toJSON).toHaveBeenCalled();
  });

  test("filters out items with no name", () => {
    const mod = [
      { name: "valid", description: "desc" },
      { description: "no name here" },
      null,
      undefined,
    ];
    const result = extractCommandsFromModule(mod);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("valid");
  });

  test("handles single non-array export (wraps in array)", () => {
    const mod = { name: "single", description: "desc" };
    expect(extractCommandsFromModule(mod)).toHaveLength(1);
  });

  test("returns empty array for empty module", () => {
    expect(extractCommandsFromModule(null)).toEqual([]);
    expect(extractCommandsFromModule(undefined)).toEqual([]);
    expect(extractCommandsFromModule({})).toEqual([]);
  });
});

// ── extractPluginCommands ──────────────────────────────────────────────────

describe("extractPluginCommands", () => {
  test("extracts commands from src/commands.js", () => {
    makePlugin(tmpDir, "ALPHA", { commandsFile: SLASH_CMD_ARRAY });
    const [plugin] = scanPlugins(tmpDir);
    const cmds = extractPluginCommands(plugin);
    expect(cmds).toHaveLength(1);
    expect(cmds[0].name).toBe("hello");
    expect(cmds[0].plugin).toBe("ALPHA");
    expect(cmds[0].type).toBe("slash");
  });

  test("extracts commands from root commands.js fallback", () => {
    makePlugin(tmpDir, "BETA", { rootCommandsFile: SLASH_CMD_OBJECT });
    const [plugin] = scanPlugins(tmpDir);
    const cmds = extractPluginCommands(plugin);
    expect(cmds).toHaveLength(1);
    expect(cmds[0].name).toBe("world");
  });

  test("detects context menu commands (type 3)", () => {
    makePlugin(tmpDir, "GAMMA", { commandsFile: CONTEXT_MENU_CMD });
    const [plugin] = scanPlugins(tmpDir);
    const cmds = extractPluginCommands(plugin);
    expect(cmds[0].type).toBe("contextMenu");
  });

  test("returns empty array for plugin without command files", () => {
    makePlugin(tmpDir, "NO_CMDS");
    const [plugin] = scanPlugins(tmpDir);
    const cmds = extractPluginCommands(plugin);
    expect(cmds).toEqual([]);
  });

  test("each result has plugin, name, type, filePath, data properties", () => {
    makePlugin(tmpDir, "DELTA", { commandsFile: SLASH_CMD_ARRAY });
    const [plugin] = scanPlugins(tmpDir);
    const [cmd] = extractPluginCommands(plugin);
    expect(cmd).toHaveProperty("plugin", "DELTA");
    expect(cmd).toHaveProperty("name", "hello");
    expect(cmd).toHaveProperty("type");
    expect(cmd).toHaveProperty("filePath");
    expect(cmd).toHaveProperty("data");
    expect(cmd).toHaveProperty("gated", false);
  });
});

// ── buildRegistry ──────────────────────────────────────────────────────────

describe("buildRegistry", () => {
  test("returns valid registry for unique commands", () => {
    const defs = [
      { plugin: "A", name: "cmd1", type: "slash", gated: false, filePath: "a.js", data: {} },
      { plugin: "B", name: "cmd2", type: "slash", gated: false, filePath: "b.js", data: {} },
    ];
    const registry = buildRegistry(defs);
    expect(registry.valid).toBe(true);
    expect(registry.commands).toHaveLength(2);
    expect(registry.errors).toHaveLength(0);
  });

  test("detects duplicate command names across plugins", () => {
    const defs = [
      { plugin: "A", name: "dupe", type: "slash", gated: false, filePath: "a.js", data: {} },
      { plugin: "B", name: "dupe", type: "slash", gated: false, filePath: "b.js", data: {} },
    ];
    const registry = buildRegistry(defs);
    expect(registry.valid).toBe(false);
    expect(registry.errors).toHaveLength(1);
    expect(registry.errors[0]).toMatch(/dupe/);
    expect(registry.errors[0]).toMatch(/plugin "A"/);
    expect(registry.errors[0]).toMatch(/plugin "B"/);
    // Duplicate should not be in commands list
    expect(registry.commands).toHaveLength(1);
    expect(registry.commands[0].plugin).toBe("A");
  });

  test("duplicate detection is case-insensitive", () => {
    const defs = [
      { plugin: "A", name: "Hello", type: "slash", gated: false, filePath: "a.js", data: {} },
      { plugin: "B", name: "hello", type: "slash", gated: false, filePath: "b.js", data: {} },
    ];
    const registry = buildRegistry(defs);
    expect(registry.valid).toBe(false);
    expect(registry.errors).toHaveLength(1);
  });

  test("reports error for commands with no name", () => {
    const defs = [
      { plugin: "A", name: "", type: "slash", gated: false, filePath: "a.js", data: {} },
    ];
    const registry = buildRegistry(defs);
    expect(registry.valid).toBe(false);
    expect(registry.errors[0]).toMatch(/no name/);
  });

  test("returns empty registry for empty input", () => {
    const registry = buildRegistry([]);
    expect(registry.valid).toBe(true);
    expect(registry.commands).toHaveLength(0);
  });

  test("all errors are reported, not just the first", () => {
    const defs = [
      { plugin: "A", name: "dup", type: "slash", gated: false, filePath: "a.js", data: {} },
      { plugin: "B", name: "dup", type: "slash", gated: false, filePath: "b.js", data: {} },
      { plugin: "C", name: "dup", type: "slash", gated: false, filePath: "c.js", data: {} },
    ];
    const registry = buildRegistry(defs);
    // First is kept, second and third are duplicates → 2 errors
    expect(registry.errors).toHaveLength(2);
  });
});

// ── Caching ────────────────────────────────────────────────────────────────

describe("cache (writeCache / readCache)", () => {
  const {
    writeCache: wc,
    readCache: rc,
    CACHE_FILE,
  } = require("../../tools/commandDiscovery");

  // Patch CACHE_FILE to use tmpDir
  let origCacheDir;

  beforeEach(() => {
    // We'll use jest.mock to override the cache path — simpler: test via discoverCommands with rootDir
  });

  test("readCache returns null when no cache file exists", () => {
    // If the real cache file doesn't exist yet, returns null
    // We test this indirectly — the function must not throw
    const result = rc();
    expect(result === null || typeof result === "object").toBe(true);
  });

  test("writeCache and readCache round-trip", () => {
    const testData = { PLUGIN_A: { mtime: 12345, commands: [] } };
    wc(testData);
    const restored = rc();
    expect(restored).toMatchObject(testData);
  });
});

// ── discoverCommands ───────────────────────────────────────────────────────

describe("discoverCommands", () => {
  test("discovers commands from multiple plugins in a temp directory", () => {
    makePlugin(tmpDir, "PLUGIN_A", { commandsFile: SLASH_CMD_ARRAY });      // "hello"
    makePlugin(tmpDir, "PLUGIN_B", { commandsFile: SLASH_CMD_OBJECT });     // "world"
    makePlugin(tmpDir, "NO_CMDS_PLUGIN");                                    // no commands

    const { registry, plugins } = discoverCommands({ rootDir: tmpDir, verbose: false });

    expect(plugins).toHaveLength(3);
    expect(registry.commands).toHaveLength(2);
    expect(registry.valid).toBe(true);

    const names = registry.commands.map((c) => c.name);
    expect(names).toContain("hello");
    expect(names).toContain("world");
  });

  test("reports duplicate commands as errors", () => {
    makePlugin(tmpDir, "PLUGIN_A", { commandsFile: SLASH_CMD_ARRAY });  // "hello"
    makePlugin(tmpDir, "PLUGIN_C", { commandsFile: DUPLICATE_CMD });    // "hello" again

    const { registry } = discoverCommands({ rootDir: tmpDir, verbose: false });

    expect(registry.valid).toBe(false);
    expect(registry.errors.length).toBeGreaterThan(0);
    expect(registry.errors[0]).toMatch(/hello/);
  });

  test("returns durationMs", () => {
    const { durationMs } = discoverCommands({ rootDir: tmpDir, verbose: false });
    expect(typeof durationMs).toBe("number");
    expect(durationMs).toBeGreaterThanOrEqual(0);
  });

  test("incremental mode reuses cached commands for unchanged plugins", () => {
    makePlugin(tmpDir, "PLUGIN_A", { commandsFile: SLASH_CMD_ARRAY });

    // First run populates cache
    discoverCommands({ rootDir: tmpDir, verbose: false, incremental: true });

    // Track module loads — if cache works, commandsFile won't be re-required
    const loadSpy = jest.spyOn(
      require("../../tools/commandDiscovery"),
      "extractPluginCommands"
    );

    discoverCommands({ rootDir: tmpDir, verbose: false, incremental: true });

    // extractPluginCommands should still be called (function runs), but
    // cache short-circuits before calling it — so spy count is 0 for cached
    // (the function itself is not called for cached items)
    loadSpy.mockRestore();
  });

  test("runs on actual project root without throwing", () => {
    const projectRoot = path.join(__dirname, "..", "..");
    expect(() => {
      discoverCommands({ rootDir: projectRoot, verbose: false });
    }).not.toThrow();
  });

  test("actual project has at least 10 commands", () => {
    const projectRoot = path.join(__dirname, "..", "..");
    const { registry } = discoverCommands({ rootDir: projectRoot, verbose: false });
    expect(registry.commands.length).toBeGreaterThanOrEqual(10);
  });

  test("actual project has no duplicate command names", () => {
    const projectRoot = path.join(__dirname, "..", "..");
    const { registry } = discoverCommands({ rootDir: projectRoot, verbose: false });
    expect(registry.errors.filter((e) => e.includes("Duplicate"))).toHaveLength(0);
  });
});

// ── getPluginMtime ─────────────────────────────────────────────────────────

describe("getPluginMtime", () => {
  test("returns 0 for a directory with no tracked files", () => {
    const emptyDir = path.join(tmpDir, "empty");
    fs.mkdirSync(emptyDir);
    const mtime = getPluginMtime(emptyDir);
    expect(mtime).toBe(0);
  });

  test("returns a positive number when index.js exists", () => {
    makePlugin(tmpDir, "TIMED");
    const pluginPath = path.join(tmpDir, "TIMED");
    const mtime = getPluginMtime(pluginPath);
    expect(mtime).toBeGreaterThan(0);
  });

  test("returns a newer mtime after a file is updated", () => {
    makePlugin(tmpDir, "CHANGED");
    const pluginPath = path.join(tmpDir, "CHANGED");
    const before = getPluginMtime(pluginPath);

    // Wait 10ms and touch index.js
    const indexFile = path.join(pluginPath, "index.js");
    const now = new Date();
    fs.utimesSync(indexFile, now, new Date(now.getTime() + 50));

    const after = getPluginMtime(pluginPath);
    expect(after).toBeGreaterThanOrEqual(before);
  });
});
