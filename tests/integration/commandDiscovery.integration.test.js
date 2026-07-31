"use strict";

/**
 * tests/integration/commandDiscovery.integration.test.js
 *
 * Integration tests for the command auto-discovery system running against
 * the actual Mep codebase. Verifies that all expected commands are found,
 * there are no duplicates, and performance stays within requirements.
 *
 * Requirements: 2.11, 2.12, 16.1, 16.2
 */

const path = require("path");
const { discoverCommands } = require("../../tools/commandDiscovery");

const ROOT = path.join(__dirname, "..", "..");

// Known commands that must always be discovered — these are the commands
// currently hardcoded in the COMMAND_FILES array in index.js.
const EXPECTED_COMMANDS = [
  "mep",         // GENERAL
  "locket",      // LOCKET
  "reminder",    // REMINDER
  "confess",     // CONFESS
  "profile",     // PROFILE
  "erase",       // ERASER
  "bank",        // BANK
  "stash",       // STASH
  "shop",        // SHOP
  "bluesky",     // BLUESKY
  "welcomer",    // WELCOMER
  "decree",      // DECREE
];

describe("Command Discovery — Integration (full codebase)", () => {
  let result;

  beforeAll(() => {
    result = discoverCommands({ rootDir: ROOT, verbose: false });
  });

  test("completes full discovery in under 2000ms (Requirement 2.12)", () => {
    expect(result.durationMs).toBeLessThan(2000);
  });

  test("discovers at least 10 commands", () => {
    expect(result.registry.commands.length).toBeGreaterThanOrEqual(10);
  });

  test("registry is valid (no duplicate errors)", () => {
    const dupeErrors = result.registry.errors.filter((e) => e.includes("Duplicate"));
    if (dupeErrors.length > 0) {
      // Print for debugging
      dupeErrors.forEach((e) => console.error("[Discovery Test] Duplicate:", e));
    }
    expect(dupeErrors).toHaveLength(0);
  });

  test.each(EXPECTED_COMMANDS)(
    "command '%s' is discovered",
    (cmdName) => {
      const names = result.registry.commands.map((c) => c.name.toLowerCase());
      expect(names).toContain(cmdName.toLowerCase());
    }
  );

  test("each discovered command has required metadata fields", () => {
    for (const cmd of result.registry.commands) {
      expect(cmd).toHaveProperty("name");
      expect(cmd).toHaveProperty("plugin");
      expect(cmd).toHaveProperty("type");
      expect(cmd).toHaveProperty("filePath");
      expect(cmd).toHaveProperty("data");
      expect(typeof cmd.name).toBe("string");
      expect(cmd.name.length).toBeGreaterThan(0);
    }
  });

  test("all discovered commands have a known type", () => {
    const validTypes = new Set(["slash", "contextMenu", "userCommand"]);
    for (const cmd of result.registry.commands) {
      expect(validTypes.has(cmd.type)).toBe(true);
    }
  });

  test("no two commands share the same name", () => {
    const names = result.registry.commands.map((c) => c.name.toLowerCase());
    const unique = new Set(names);
    expect(unique.size).toBe(names.length);
  });
});

describe("Command Discovery — Incremental mode performance (Requirement 2.11)", () => {
  test("incremental discovery completes in under 500ms after initial scan", () => {
    // First run populates cache
    discoverCommands({ rootDir: ROOT, verbose: false, incremental: false });

    // Second run should be incremental
    const { durationMs } = discoverCommands({
      rootDir: ROOT,
      verbose: false,
      incremental: true,
    });

    expect(durationMs).toBeLessThan(500);
  });
});

describe("PluginManager.autoDiscoverCommands integration", () => {
  test("getDiscoveredCommands() returns null before initialize()", () => {
    const { PluginManager } = require("../../core/pluginManager");
    const mgr = new PluginManager({ rootDir: ROOT, autoDiscoverCommands: true });
    expect(mgr.getDiscoveredCommands()).toBeNull();
  });

  test("autoDiscoverCommands defaults to false", () => {
    const { PluginManager } = require("../../core/pluginManager");
    const mgr = new PluginManager({ rootDir: ROOT });
    expect(mgr.autoDiscoverCommands).toBe(false);
  });

  test("autoDiscoverCommands can be enabled via constructor option", () => {
    const { PluginManager } = require("../../core/pluginManager");
    const mgr = new PluginManager({ rootDir: ROOT, autoDiscoverCommands: true });
    expect(mgr.autoDiscoverCommands).toBe(true);
  });
});
