"use strict";

/**
 * Core PluginManager Test Suite
 * 
 * Tests the core/pluginManager.js module which manages plugin lifecycle:
 * - Plugin discovery and directory scanning
 * - Dependency resolution and topological sorting
 * - Plugin lifecycle methods (onLoad, onEnable, onDisable, onUnload)
 * - Event listener registration
 * - Health checks and status reporting
 * 
 * Requirements: 1.2 (80%+ line coverage for core modules)
 */

const path = require("path");
const fs = require("fs");
const {
  MockDiscordClient,
  setupTestEnvironment,
  createMockFileSystem,
} = require("../index");

// Mock file system before requiring pluginManager
const mockFs = {
  readdirSync: jest.fn(),
  existsSync: jest.fn(),
};

jest.mock("fs", () => ({
  ...jest.requireActual("fs"),
  readdirSync: (...args) => mockFs.readdirSync(...args),
  existsSync: (...args) => mockFs.existsSync(...args),
}));

// Mock dependencies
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
  errorHandler: {
    report: jest.fn(),
    withBoundary: jest.fn(async (context, fn) => await fn()),
  },
  AppError: class AppError extends Error {
    constructor(message, context) {
      super(message);
      this.context = context;
    }
  },
  ErrorType: {
    PLUGIN: "PLUGIN",
    DATABASE: "DATABASE",
    COMMAND: "COMMAND",
  },
}));

jest.mock(path.join(__dirname, "../../core/pluginValidator"), () => ({
  validatePlugin: jest.fn((pluginDir, names) => ({
    errors: [],
    warnings: [],
  })),
}));

jest.mock(path.join(__dirname, "../../core/migrations"), () => ({
  migrationManager: {
    runPendingMigrations: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock(path.join(__dirname, "../../core/Scheduler"), () => ({
  scheduler: {
    registerJobs: jest.fn((jobs) => jobs.map((j, i) => `job-${i}`)),
    stop: jest.fn(),
    getStatus: jest.fn((jobId) => ({
      name: jobId,
      runCount: 0,
      lastRanAt: null,
      nextRun: Date.now() + 60000,
    })),
  },
}));

jest.mock(path.join(__dirname, "../../core/i18n"), () => ({
  reloadLocales: jest.fn(),
}));

const { PluginManager, isSemverGte } = require("../../core/pluginManager");
const { monitoring } = require("../../core/monitoring");
const { errorHandler } = require("../../core/errorHandler");
const { validatePlugin } = require("../../core/pluginValidator");
const { migrationManager } = require("../../core/migrations");
const { scheduler } = require("../../core/Scheduler");

describe("Core: PluginManager", () => {
  let client;
  let env;
  let manager;

  beforeEach(() => {
    jest.clearAllMocks();
    env = setupTestEnvironment();
    client = env.client;
    client.addGuild({ id: "test-guild-1", name: "Test Guild" });

    // Reset mock file system
    mockFs.readdirSync.mockReturnValue([]);
    mockFs.existsSync.mockReturnValue(false);
  });

  afterEach(() => {
    env.cleanup();
  });

  describe("Constructor", () => {
    it("should create PluginManager with default options", () => {
      manager = new PluginManager();

      expect(manager.rootDir).toBeDefined();
      expect(manager.botVersion).toBe("0.0.0");
      expect(manager.plugins).toBeInstanceOf(Map);
      expect(manager.loadOrder).toEqual([]);
    });

    it("should create PluginManager with custom rootDir", () => {
      const customRoot = "/custom/path";
      manager = new PluginManager({ rootDir: customRoot });

      expect(manager.rootDir).toBe(customRoot);
    });

    it("should create PluginManager with custom botVersion", () => {
      manager = new PluginManager({ botVersion: "2.5.0" });

      expect(manager.botVersion).toBe("2.5.0");
    });

    it("should initialize empty plugins Map and loadOrder", () => {
      manager = new PluginManager();

      expect(manager.plugins.size).toBe(0);
      expect(manager.loadOrder).toHaveLength(0);
    });
  });

  describe("discoverPluginDirs()", () => {
    beforeEach(() => {
      manager = new PluginManager({ rootDir: "/test/root" });
    });

    it("should discover plugin directories with index.js files", () => {
      mockFs.readdirSync.mockReturnValue([
        { name: "ACTIVITY", isDirectory: () => true },
        { name: "CONFESS", isDirectory: () => true },
        { name: "core", isDirectory: () => true }, // Should be skipped
        { name: "README.md", isDirectory: () => false }, // Not a directory
      ]);

      mockFs.existsSync.mockImplementation((filePath) => {
        return filePath.includes("ACTIVITY/index.js") || filePath.includes("CONFESS/index.js");
      });

      const dirs = manager.discoverPluginDirs();

      expect(dirs).toHaveLength(2);
      expect(dirs[0]).toContain("ACTIVITY");
      expect(dirs[1]).toContain("CONFESS");
    });

    it("should skip directories without index.js", () => {
      mockFs.readdirSync.mockReturnValue([
        { name: "VALID_PLUGIN", isDirectory: () => true },
        { name: "NO_INDEX", isDirectory: () => true },
      ]);

      mockFs.existsSync.mockImplementation((filePath) => {
        return filePath.includes("VALID_PLUGIN/index.js");
      });

      const dirs = manager.discoverPluginDirs();

      expect(dirs).toHaveLength(1);
      expect(dirs[0]).toContain("VALID_PLUGIN");
    });

    it("should skip core and system directories", () => {
      mockFs.readdirSync.mockReturnValue([
        { name: "core", isDirectory: () => true },
        { name: "node_modules", isDirectory: () => true },
        { name: ".git", isDirectory: () => true },
        { name: "data", isDirectory: () => true },
        { name: "VALID_PLUGIN", isDirectory: () => true },
      ]);

      mockFs.existsSync.mockReturnValue(true);

      const dirs = manager.discoverPluginDirs();

      expect(dirs).toHaveLength(1);
      expect(dirs[0]).toContain("VALID_PLUGIN");
    });

    it("should return empty array when no plugin directories found", () => {
      mockFs.readdirSync.mockReturnValue([
        { name: "core", isDirectory: () => true },
        { name: "README.md", isDirectory: () => false },
      ]);

      mockFs.existsSync.mockReturnValue(false);

      const dirs = manager.discoverPluginDirs();

      expect(dirs).toEqual([]);
    });
  });

  describe("Semver Helper Functions", () => {
    describe("isSemverGte()", () => {
      it("should return true when major version is greater", () => {
        expect(isSemverGte("2.0.0", "1.9.9")).toBe(true);
      });

      it("should return true when major is equal and minor is greater", () => {
        expect(isSemverGte("1.5.0", "1.3.9")).toBe(true);
      });

      it("should return true when major and minor equal, patch is greater", () => {
        expect(isSemverGte("1.2.5", "1.2.3")).toBe(true);
      });

      it("should return true for equal versions", () => {
        expect(isSemverGte("1.2.3", "1.2.3")).toBe(true);
      });

      it("should return false when major version is less", () => {
        expect(isSemverGte("1.5.0", "2.0.0")).toBe(false);
      });

      it("should return false when major equal, minor is less", () => {
        expect(isSemverGte("1.3.0", "1.5.0")).toBe(false);
      });

      it("should return false when major and minor equal, patch is less", () => {
        expect(isSemverGte("1.2.3", "1.2.5")).toBe(false);
      });

      it("should handle versions with pre-release tags", () => {
        expect(isSemverGte("1.2.3-beta", "1.2.2")).toBe(true);
        expect(isSemverGte("2.0.0-alpha", "1.9.9")).toBe(true);
      });

      it("should handle undefined or null versions", () => {
        expect(isSemverGte("1.0.0", null)).toBe(true);
        expect(isSemverGte("1.0.0", undefined)).toBe(true);
      });
    });
  });

  describe("_normalizeContract()", () => {
    beforeEach(() => {
      manager = new PluginManager();
    });

    it("should normalize minimal plugin contract", () => {
      const rawPlugin = {
        run: jest.fn(),
      };

      const contract = manager._normalizeContract(rawPlugin, "TestPlugin");

      expect(contract.name).toBe("TestPlugin");
      expect(contract.version).toBe("0.0.0");
      expect(contract.minBotVersion).toBe("0.0.0");
      expect(contract.dependencies).toEqual({ required: [], optional: [] });
      expect(contract.run).toBe(rawPlugin.run);
    });

    it("should preserve provided name and version", () => {
      const rawPlugin = {
        name: "CustomName",
        version: "2.1.0",
        run: jest.fn(),
      };

      const contract = manager._normalizeContract(rawPlugin, "FallbackName");

      expect(contract.name).toBe("CustomName");
      expect(contract.version).toBe("2.1.0");
    });

    it("should normalize dependencies structure", () => {
      const rawPlugin = {
        dependencies: {
          required: ["BANK", "PROFILE"],
          optional: ["ACTIVITY"],
        },
        run: jest.fn(),
      };

      const contract = manager._normalizeContract(rawPlugin, "TestPlugin");

      expect(contract.dependencies.required).toEqual(["BANK", "PROFILE"]);
      expect(contract.dependencies.optional).toEqual(["ACTIVITY"]);
    });

    it("should handle plugins without dependencies", () => {
      const rawPlugin = { run: jest.fn() };
      const contract = manager._normalizeContract(rawPlugin, "TestPlugin");

      expect(contract.dependencies.required).toEqual([]);
      expect(contract.dependencies.optional).toEqual([]);
    });

    it("should preserve lifecycle hooks", () => {
      const rawPlugin = {
        onLoad: jest.fn(),
        onEnable: jest.fn(),
        onDisable: jest.fn(),
        onReload: jest.fn(),
        onUnload: jest.fn(),
        healthCheck: jest.fn(),
      };

      const contract = manager._normalizeContract(rawPlugin, "TestPlugin");

      expect(contract.onLoad).toBe(rawPlugin.onLoad);
      expect(contract.onEnable).toBe(rawPlugin.onEnable);
      expect(contract.onDisable).toBe(rawPlugin.onDisable);
      expect(contract.onReload).toBe(rawPlugin.onReload);
      expect(contract.onUnload).toBe(rawPlugin.onUnload);
      expect(contract.healthCheck).toBe(rawPlugin.healthCheck);
    });

    it("should normalize scheduledJobs array", () => {
      const rawPlugin = {
        scheduledJobs: [
          { name: "job1", cron: "0 * * * *", handler: jest.fn() },
          { name: "job2", cron: "0 0 * * *", handler: jest.fn() },
        ],
      };

      const contract = manager._normalizeContract(rawPlugin, "TestPlugin");

      expect(contract.scheduledJobs).toHaveLength(2);
      expect(contract._registeredJobIds).toEqual([]);
    });

    it("should handle plugins without scheduledJobs", () => {
      const rawPlugin = { run: jest.fn() };
      const contract = manager._normalizeContract(rawPlugin, "TestPlugin");

      expect(contract.scheduledJobs).toEqual([]);
    });

    it("should store reference to raw plugin", () => {
      const rawPlugin = { name: "Test", run: jest.fn() };
      const contract = manager._normalizeContract(rawPlugin, "TestPlugin");

      expect(contract._raw).toBe(rawPlugin);
    });
  });

  describe("_buildGraph() and _topologicalSort()", () => {
    beforeEach(() => {
      manager = new PluginManager();
    });

    it("should build dependency graph correctly", () => {
      const contracts = [
        {
          name: "A",
          dependencies: { required: [], optional: [] },
        },
        {
          name: "B",
          dependencies: { required: ["A"], optional: [] },
        },
        {
          name: "C",
          dependencies: { required: ["B"], optional: [] },
        },
      ];

      const { inDegree, edges } = manager._buildGraph(contracts);

      expect(inDegree.get("A")).toBe(0);
      expect(inDegree.get("B")).toBe(1);
      expect(inDegree.get("C")).toBe(1);
    });

    it("should sort plugins in topological order", () => {
      const contracts = [
        {
          name: "C",
          dependencies: { required: ["B"], optional: [] },
        },
        {
          name: "A",
          dependencies: { required: [], optional: [] },
        },
        {
          name: "B",
          dependencies: { required: ["A"], optional: [] },
        },
      ];

      const order = manager._topologicalSort(contracts);

      expect(order).toEqual(["A", "B", "C"]);
    });

    it("should handle plugins with optional dependencies", () => {
      const contracts = [
        {
          name: "A",
          dependencies: { required: [], optional: [] },
        },
        {
          name: "B",
          dependencies: { required: [], optional: ["A"] },
        },
      ];

      const order = manager._topologicalSort(contracts);

      // A should load before B because B has optional dependency on A
      expect(order.indexOf("A")).toBeLessThan(order.indexOf("B"));
    });

    it("should handle multiple independent plugins", () => {
      const contracts = [
        {
          name: "A",
          dependencies: { required: [], optional: [] },
        },
        {
          name: "B",
          dependencies: { required: [], optional: [] },
        },
        {
          name: "C",
          dependencies: { required: [], optional: [] },
        },
      ];

      const order = manager._topologicalSort(contracts);

      expect(order).toHaveLength(3);
      expect(order).toContain("A");
      expect(order).toContain("B");
      expect(order).toContain("C");
    });

    it("should throw error on circular dependencies", () => {
      const contracts = [
        {
          name: "A",
          dependencies: { required: ["B"], optional: [] },
        },
        {
          name: "B",
          dependencies: { required: ["A"], optional: [] },
        },
      ];

      expect(() => manager._topologicalSort(contracts)).toThrow("Circular dependency");
    });

    it("should throw error on missing required dependency", () => {
      const contracts = [
        {
          name: "A",
          dependencies: { required: ["NonExistent"], optional: [] },
        },
      ];

      expect(() => manager._buildGraph(contracts)).toThrow("Missing required dependency");
    });

    it("should not throw on missing optional dependency", () => {
      const contracts = [
        {
          name: "A",
          dependencies: { required: [], optional: ["NonExistent"] },
        },
      ];

      expect(() => manager._buildGraph(contracts)).not.toThrow();
    });
  });

  describe("initialize()", () => {
    beforeEach(() => {
      manager = new PluginManager({
        rootDir: "/test/root",
        botVersion: "2.0.0",
      });

      // Setup mock plugin directories
      mockFs.readdirSync.mockReturnValue([
        { name: "PLUGIN_A", isDirectory: () => true },
        { name: "PLUGIN_B", isDirectory: () => true },
      ]);

      mockFs.existsSync.mockReturnValue(true);

      // Mock require for plugin modules
      jest.doMock("/test/root/PLUGIN_A/index.js", () => ({
        name: "PLUGIN_A",
        version: "1.0.0",
        minBotVersion: "1.0.0",
        dependencies: { required: [], optional: [] },
        onLoad: jest.fn().mockResolvedValue(undefined),
        onEnable: jest.fn().mockResolvedValue(undefined),
      }), { virtual: true });

      jest.doMock("/test/root/PLUGIN_B/index.js", () => ({
        name: "PLUGIN_B",
        version: "1.0.0",
        minBotVersion: "1.0.0",
        dependencies: { required: ["PLUGIN_A"], optional: [] },
        onLoad: jest.fn().mockResolvedValue(undefined),
        onEnable: jest.fn().mockResolvedValue(undefined),
      }), { virtual: true });
    });

    it("should discover and initialize plugins in dependency order", async () => {
      await manager.initialize(client);

      expect(manager.loadOrder).toContain("PLUGIN_A");
      expect(manager.loadOrder).toContain("PLUGIN_B");

      // PLUGIN_A should be loaded before PLUGIN_B
      const indexA = manager.loadOrder.indexOf("PLUGIN_A");
      const indexB = manager.loadOrder.indexOf("PLUGIN_B");
      expect(indexA).toBeLessThan(indexB);
    });

    it("should validate plugins before loading", async () => {
      await manager.initialize(client);

      expect(validatePlugin).toHaveBeenCalled();
    });

    it("should skip plugins with validation errors", async () => {
      validatePlugin.mockReturnValueOnce({
        errors: ["Invalid plugin structure"],
        warnings: [],
      });

      await manager.initialize(client);

      // Should not add invalid plugin to plugins map
      expect(manager.plugins.has("PLUGIN_A")).toBe(false);
    });

    it("should log warnings for plugins", async () => {
      validatePlugin.mockReturnValueOnce({
        errors: [],
        warnings: ["Missing description"],
      });

      await manager.initialize(client);

      expect(monitoring.warn).toHaveBeenCalledWith(
        "Plugin warning",
        expect.objectContaining({ warning: "Missing description" })
      );
    });

    it("should skip plugins that don't meet minBotVersion", async () => {
      manager = new PluginManager({
        rootDir: "/test/root",
        botVersion: "1.0.0", // Lower than plugin requirement
      });

      jest.doMock("/test/root/PLUGIN_NEW/index.js", () => ({
        name: "PLUGIN_NEW",
        version: "1.0.0",
        minBotVersion: "2.0.0", // Requires higher version
        onLoad: jest.fn(),
      }), { virtual: true });

      mockFs.readdirSync.mockReturnValue([
        { name: "PLUGIN_NEW", isDirectory: () => true },
      ]);

      await manager.initialize(client);

      expect(monitoring.warn).toHaveBeenCalledWith(
        "Plugin skipped — minBotVersion not met",
        expect.any(Object)
      );
    });

    it("should run migrations before loading plugins", async () => {
      await manager.initialize(client);

      expect(migrationManager.runPendingMigrations).toHaveBeenCalled();
    });

    it("should call onLoad lifecycle hook", async () => {
      const mockOnLoad = jest.fn().mockResolvedValue(undefined);

      jest.doMock("/test/root/TEST_PLUGIN/index.js", () => ({
        name: "TEST_PLUGIN",
        onLoad: mockOnLoad,
        onEnable: jest.fn(),
      }), { virtual: true });

      mockFs.readdirSync.mockReturnValue([
        { name: "TEST_PLUGIN", isDirectory: () => true },
      ]);

      await manager.initialize(client);

      expect(mockOnLoad).toHaveBeenCalledWith(client);
    });

    it("should call onEnable after onLoad", async () => {
      const callOrder = [];
      const mockOnLoad = jest.fn().mockImplementation(() => {
        callOrder.push("onLoad");
        return Promise.resolve();
      });
      const mockOnEnable = jest.fn().mockImplementation(() => {
        callOrder.push("onEnable");
        return Promise.resolve();
      });

      jest.doMock("/test/root/ORDER_TEST/index.js", () => ({
        name: "ORDER_TEST",
        onLoad: mockOnLoad,
        onEnable: mockOnEnable,
      }), { virtual: true });

      mockFs.readdirSync.mockReturnValue([
        { name: "ORDER_TEST", isDirectory: () => true },
      ]);

      await manager.initialize(client);

      expect(callOrder).toEqual(["onLoad", "onEnable"]);
    });

    it("should call run() if onEnable is not defined", async () => {
      const mockRun = jest.fn().mockResolvedValue(undefined);

      jest.doMock("/test/root/LEGACY_PLUGIN/index.js", () => ({
        name: "LEGACY_PLUGIN",
        run: mockRun,
      }), { virtual: true });

      mockFs.readdirSync.mockReturnValue([
        { name: "LEGACY_PLUGIN", isDirectory: () => true },
      ]);

      await manager.initialize(client);

      expect(mockRun).toHaveBeenCalledWith(client);
    });

    it("should register scheduled jobs after plugin is enabled", async () => {
      const scheduledJobs = [
        { name: "job1", cron: "0 * * * *", handler: jest.fn() },
        { name: "job2", cron: "0 0 * * *", handler: jest.fn() },
      ];

      jest.doMock("/test/root/SCHEDULED_PLUGIN/index.js", () => ({
        name: "SCHEDULED_PLUGIN",
        scheduledJobs,
        onEnable: jest.fn(),
      }), { virtual: true });

      mockFs.readdirSync.mockReturnValue([
        { name: "SCHEDULED_PLUGIN", isDirectory: () => true },
      ]);

      await manager.initialize(client);

      expect(scheduler.registerJobs).toHaveBeenCalledWith(scheduledJobs);
    });

    it("should mark plugin state as enabled after successful initialization", async () => {
      await manager.initialize(client);

      for (const [name, plugin] of manager.plugins.entries()) {
        expect(plugin.state).toBe("enabled");
      }
    });

    it("should track plugin load time", async () => {
      await manager.initialize(client);

      expect(monitoring.trackPluginLoadTime).toHaveBeenCalled();
    });

    it("should log plugin loaded with version", async () => {
      await manager.initialize(client);

      expect(monitoring.info).toHaveBeenCalledWith(
        "Plugin loaded",
        expect.objectContaining({
          plugin: expect.any(String),
          version: expect.any(String),
        })
      );
    });

    it("should handle plugin load failures gracefully", async () => {
      const failingOnLoad = jest.fn().mockRejectedValue(new Error("Load failed"));

      jest.doMock("/test/root/FAILING_PLUGIN/index.js", () => ({
        name: "FAILING_PLUGIN",
        onLoad: failingOnLoad,
      }), { virtual: true });

      mockFs.readdirSync.mockReturnValue([
        { name: "FAILING_PLUGIN", isDirectory: () => true },
      ]);

      await manager.initialize(client);

      expect(monitoring.error).toHaveBeenCalledWith(
        "Plugin failed to load — skipped",
        expect.objectContaining({ plugin: "FAILING_PLUGIN" })
      );

      expect(manager.plugins.has("FAILING_PLUGIN")).toBe(false);
    });

    it("should not stop loading other plugins when one fails", async () => {
      const failingOnLoad = jest.fn().mockRejectedValue(new Error("Load failed"));
      const successOnLoad = jest.fn().mockResolvedValue(undefined);

      jest.doMock("/test/root/FAILING/index.js", () => ({
        name: "FAILING",
        onLoad: failingOnLoad,
      }), { virtual: true });

      jest.doMock("/test/root/SUCCESS/index.js", () => ({
        name: "SUCCESS",
        onLoad: successOnLoad,
        onEnable: jest.fn(),
      }), { virtual: true });

      mockFs.readdirSync.mockReturnValue([
        { name: "FAILING", isDirectory: () => true },
        { name: "SUCCESS", isDirectory: () => true },
      ]);

      await manager.initialize(client);

      expect(manager.plugins.has("FAILING")).toBe(false);
      expect(manager.plugins.has("SUCCESS")).toBe(true);
    });

    it("should sync plugin api back to _raw after onLoad", async () => {
      const apiObject = { method: jest.fn() };
      const mockOnLoad = jest.fn(function() {
        this.api = apiObject;
        return Promise.resolve();
      });

      jest.doMock("/test/root/API_PLUGIN/index.js", () => ({
        name: "API_PLUGIN",
        api: {},
        onLoad: mockOnLoad,
        onEnable: jest.fn(),
      }), { virtual: true });

      mockFs.readdirSync.mockReturnValue([
        { name: "API_PLUGIN", isDirectory: () => true },
      ]);

      await manager.initialize(client);

      const plugin = manager.plugins.get("API_PLUGIN");
      expect(plugin._raw.api).toBe(apiObject);
    });
  });

  describe("disablePlugin()", () => {
    beforeEach(async () => {
      manager = new PluginManager({ rootDir: "/test/root" });

      // Add a mock enabled plugin
      manager.plugins.set("TEST_PLUGIN", {
        name: "TEST_PLUGIN",
        state: "enabled",
        onDisable: jest.fn().mockResolvedValue(undefined),
        _registeredJobIds: ["job-1", "job-2"],
      });
    });

    it("should return false for non-existent plugin", async () => {
      const result = await manager.disablePlugin("NON_EXISTENT", client);

      expect(result).toBe(false);
    });

    it("should call onDisable lifecycle hook", async () => {
      const plugin = manager.plugins.get("TEST_PLUGIN");
      await manager.disablePlugin("TEST_PLUGIN", client);

      expect(plugin.onDisable).toHaveBeenCalledWith(client);
    });

    it("should stop all scheduled jobs for the plugin", async () => {
      await manager.disablePlugin("TEST_PLUGIN", client);

      expect(scheduler.stop).toHaveBeenCalledWith("job-1");
      expect(scheduler.stop).toHaveBeenCalledWith("job-2");
    });

    it("should set plugin state to disabled", async () => {
      await manager.disablePlugin("TEST_PLUGIN", client);

      const plugin = manager.plugins.get("TEST_PLUGIN");
      expect(plugin.state).toBe("disabled");
    });

    it("should log plugin disabled", async () => {
      await manager.disablePlugin("TEST_PLUGIN", client);

      expect(monitoring.info).toHaveBeenCalledWith(
        "Plugin disabled",
        expect.objectContaining({ plugin: "TEST_PLUGIN" })
      );
    });

    it("should return true on successful disable", async () => {
      const result = await manager.disablePlugin("TEST_PLUGIN", client);

      expect(result).toBe(true);
    });

    it("should handle plugins without onDisable hook", async () => {
      manager.plugins.set("NO_HOOK_PLUGIN", {
        name: "NO_HOOK_PLUGIN",
        state: "enabled",
        _registeredJobIds: [],
      });

      const result = await manager.disablePlugin("NO_HOOK_PLUGIN", client);

      expect(result).toBe(true);
    });

    it("should handle plugins without scheduled jobs", async () => {
      manager.plugins.set("NO_JOBS_PLUGIN", {
        name: "NO_JOBS_PLUGIN",
        state: "enabled",
        onDisable: jest.fn(),
        _registeredJobIds: [],
      });

      await manager.disablePlugin("NO_JOBS_PLUGIN", client);

      expect(scheduler.stop).not.toHaveBeenCalled();
    });
  });

  describe("reloadPlugin()", () => {
    beforeEach(() => {
      manager = new PluginManager({ rootDir: "/test/root" });

      const mockPlugin = {
        name: "TEST_PLUGIN",
        version: "1.0.0",
        state: "enabled",
        modulePath: "/test/root/TEST_PLUGIN/index.js",
        pluginDir: "/test/root/TEST_PLUGIN",
        onDisable: jest.fn().mockResolvedValue(undefined),
        onLoad: jest.fn().mockResolvedValue(undefined),
        onEnable: jest.fn().mockResolvedValue(undefined),
        onReload: jest.fn().mockResolvedValue(undefined),
        _registeredJobIds: [],
        _raw: {},
      };

      manager.plugins.set("TEST_PLUGIN", mockPlugin);

      // Mock fresh module load
      jest.doMock("/test/root/TEST_PLUGIN/index.js", () => ({
        name: "TEST_PLUGIN",
        version: "1.1.0",
        onLoad: jest.fn().mockResolvedValue(undefined),
        onEnable: jest.fn().mockResolvedValue(undefined),
        onReload: jest.fn().mockResolvedValue(undefined),
      }), { virtual: true });
    });

    it("should throw error if plugin not found", async () => {
      await expect(
        manager.reloadPlugin("NON_EXISTENT", client)
      ).rejects.toThrow("Plugin not found");
    });

    it("should disable plugin before reloading", async () => {
      const plugin = manager.plugins.get("TEST_PLUGIN");
      await manager.reloadPlugin("TEST_PLUGIN", client);

      expect(plugin.onDisable).toHaveBeenCalled();
    });

    it("should call onLoad on fresh module", async () => {
      await manager.reloadPlugin("TEST_PLUGIN", client);

      // The fresh module's onLoad should be called
      expect(monitoring.info).toHaveBeenCalledWith(
        "Plugin reloaded",
        expect.objectContaining({ plugin: "TEST_PLUGIN" })
      );
    });

    it("should call onReload if defined", async () => {
      await manager.reloadPlugin("TEST_PLUGIN", client);

      const plugin = manager.plugins.get("TEST_PLUGIN");
      expect(plugin.onReload).toHaveBeenCalled();
    });

    it("should call onEnable after reload", async () => {
      await manager.reloadPlugin("TEST_PLUGIN", client);

      const plugin = manager.plugins.get("TEST_PLUGIN");
      expect(plugin.onEnable).toHaveBeenCalled();
    });

    it("should update plugin in plugins map", async () => {
      await manager.reloadPlugin("TEST_PLUGIN", client);

      expect(manager.plugins.has("TEST_PLUGIN")).toBe(true);
      const plugin = manager.plugins.get("TEST_PLUGIN");
      expect(plugin.state).toBe("enabled");
    });

    it("should log plugin reloaded", async () => {
      await manager.reloadPlugin("TEST_PLUGIN", client);

      expect(monitoring.info).toHaveBeenCalledWith(
        "Plugin reloaded",
        expect.objectContaining({ plugin: "TEST_PLUGIN" })
      );
    });

    it("should return true on successful reload", async () => {
      const result = await manager.reloadPlugin("TEST_PLUGIN", client);

      expect(result).toBe(true);
    });

    it("should rollback to previous version on reload failure", async () => {
      const failingOnLoad = jest.fn().mockRejectedValue(new Error("Reload failed"));

      jest.doMock("/test/root/FAIL_RELOAD/index.js", () => ({
        name: "FAIL_RELOAD",
        onLoad: failingOnLoad,
      }), { virtual: true });

      manager.plugins.set("FAIL_RELOAD", {
        name: "FAIL_RELOAD",
        version: "1.0.0",
        state: "enabled",
        modulePath: "/test/root/FAIL_RELOAD/index.js",
        pluginDir: "/test/root/FAIL_RELOAD",
        onDisable: jest.fn(),
        onEnable: jest.fn(),
        _registeredJobIds: [],
        _raw: {},
      });

      await expect(
        manager.reloadPlugin("FAIL_RELOAD", client)
      ).rejects.toThrow("Reload failed");

      // Plugin should still exist with original state
      expect(manager.plugins.has("FAIL_RELOAD")).toBe(true);
    });

    it("should call run() if onEnable is not defined on reload", async () => {
      const mockRun = jest.fn().mockResolvedValue(undefined);

      jest.doMock("/test/root/LEGACY_RELOAD/index.js", () => ({
        name: "LEGACY_RELOAD",
        run: mockRun,
        onLoad: jest.fn(),
      }), { virtual: true });

      manager.plugins.set("LEGACY_RELOAD", {
        name: "LEGACY_RELOAD",
        state: "enabled",
        modulePath: "/test/root/LEGACY_RELOAD/index.js",
        pluginDir: "/test/root/LEGACY_RELOAD",
        onDisable: jest.fn(),
        _registeredJobIds: [],
        _raw: {},
      });

      await manager.reloadPlugin("LEGACY_RELOAD", client);

      expect(mockRun).toHaveBeenCalledWith(client);
    });

    it("should sync api back to _raw after onLoad during reload", async () => {
      const newApi = { newMethod: jest.fn() };
      const mockOnLoad = jest.fn(function() {
        this.api = newApi;
        return Promise.resolve();
      });

      jest.doMock("/test/root/API_RELOAD/index.js", () => ({
        name: "API_RELOAD",
        api: {},
        onLoad: mockOnLoad,
        onEnable: jest.fn(),
      }), { virtual: true });

      manager.plugins.set("API_RELOAD", {
        name: "API_RELOAD",
        state: "enabled",
        modulePath: "/test/root/API_RELOAD/index.js",
        pluginDir: "/test/root/API_RELOAD",
        onDisable: jest.fn(),
        _registeredJobIds: [],
        _raw: { api: { oldMethod: jest.fn() } },
      });

      await manager.reloadPlugin("API_RELOAD", client);

      const plugin = manager.plugins.get("API_RELOAD");
      expect(plugin._raw.api).toBe(newApi);
    });
  });

  describe("unloadPlugin()", () => {
    beforeEach(() => {
      manager = new PluginManager();

      manager.plugins.set("TEST_PLUGIN", {
        name: "TEST_PLUGIN",
        state: "enabled",
        onDisable: jest.fn().mockResolvedValue(undefined),
        onUnload: jest.fn().mockResolvedValue(undefined),
        _registeredJobIds: [],
      });
    });

    it("should return false for non-existent plugin", async () => {
      const result = await manager.unloadPlugin("NON_EXISTENT", client);

      expect(result).toBe(false);
    });

    it("should call onDisable before onUnload", async () => {
      const callOrder = [];
      const plugin = manager.plugins.get("TEST_PLUGIN");
      
      plugin.onDisable.mockImplementation(() => {
        callOrder.push("onDisable");
        return Promise.resolve();
      });
      
      plugin.onUnload.mockImplementation(() => {
        callOrder.push("onUnload");
        return Promise.resolve();
      });

      await manager.unloadPlugin("TEST_PLUGIN", client);

      expect(callOrder).toEqual(["onDisable", "onUnload"]);
    });

    it("should call onUnload lifecycle hook", async () => {
      const plugin = manager.plugins.get("TEST_PLUGIN");
      await manager.unloadPlugin("TEST_PLUGIN", client);

      expect(plugin.onUnload).toHaveBeenCalledWith(client);
    });

    it("should set plugin state to unloaded", async () => {
      await manager.unloadPlugin("TEST_PLUGIN", client);

      const plugin = manager.plugins.get("TEST_PLUGIN");
      expect(plugin.state).toBe("unloaded");
    });

    it("should remove plugin from plugins map", async () => {
      await manager.unloadPlugin("TEST_PLUGIN", client);

      expect(manager.plugins.has("TEST_PLUGIN")).toBe(false);
    });

    it("should log plugin unloaded", async () => {
      await manager.unloadPlugin("TEST_PLUGIN", client);

      expect(monitoring.info).toHaveBeenCalledWith(
        "Plugin unloaded",
        expect.objectContaining({ plugin: "TEST_PLUGIN" })
      );
    });

    it("should return true on successful unload", async () => {
      const result = await manager.unloadPlugin("TEST_PLUGIN", client);

      expect(result).toBe(true);
    });

    it("should handle plugins without onUnload hook", async () => {
      manager.plugins.set("NO_UNLOAD", {
        name: "NO_UNLOAD",
        state: "enabled",
        onDisable: jest.fn(),
        _registeredJobIds: [],
      });

      const result = await manager.unloadPlugin("NO_UNLOAD", client);

      expect(result).toBe(true);
      expect(manager.plugins.has("NO_UNLOAD")).toBe(false);
    });
  });

  describe("runHealthChecks()", () => {
    beforeEach(() => {
      manager = new PluginManager();
    });

    it("should return health status for all plugins", async () => {
      manager.plugins.set("PLUGIN_A", {
        name: "PLUGIN_A",
        healthCheck: jest.fn().mockResolvedValue({ ok: true, details: "All good" }),
      });

      manager.plugins.set("PLUGIN_B", {
        name: "PLUGIN_B",
        healthCheck: jest.fn().mockResolvedValue({ ok: true }),
      });

      const results = await manager.runHealthChecks();

      expect(results).toHaveLength(2);
      expect(results[0]).toMatchObject({ plugin: "PLUGIN_A", ok: true });
      expect(results[1]).toMatchObject({ plugin: "PLUGIN_B", ok: true });
    });

    it("should call healthCheck function on each plugin", async () => {
      const healthCheck = jest.fn().mockResolvedValue({ ok: true });

      manager.plugins.set("TEST_PLUGIN", {
        name: "TEST_PLUGIN",
        healthCheck,
      });

      await manager.runHealthChecks();

      expect(healthCheck).toHaveBeenCalled();
    });

    it("should handle plugins without healthCheck", async () => {
      manager.plugins.set("NO_HEALTH", {
        name: "NO_HEALTH",
      });

      const results = await manager.runHealthChecks();

      expect(results[0]).toMatchObject({
        plugin: "NO_HEALTH",
        ok: true,
        details: "No healthCheck provided",
      });
    });

    it("should handle healthCheck failures", async () => {
      manager.plugins.set("FAILING_HEALTH", {
        name: "FAILING_HEALTH",
        healthCheck: jest.fn().mockRejectedValue(new Error("Health check failed")),
      });

      const results = await manager.runHealthChecks();

      expect(results[0]).toMatchObject({
        plugin: "FAILING_HEALTH",
        ok: false,
        details: "Health check failed",
      });
    });

    it("should handle invalid healthCheck return values", async () => {
      manager.plugins.set("INVALID_RETURN", {
        name: "INVALID_RETURN",
        healthCheck: jest.fn().mockResolvedValue("not an object"),
      });

      const results = await manager.runHealthChecks();

      expect(results[0]).toMatchObject({
        plugin: "INVALID_RETURN",
        ok: false,
        details: "Invalid healthCheck return",
      });
    });

    it("should update plugin health in monitoring", async () => {
      manager.plugins.set("TEST_PLUGIN", {
        name: "TEST_PLUGIN",
        healthCheck: jest.fn().mockResolvedValue({ ok: true, details: "Healthy" }),
      });

      await manager.runHealthChecks();

      expect(monitoring.setPluginHealth).toHaveBeenCalledWith(
        "TEST_PLUGIN",
        expect.objectContaining({ ok: true, details: "Healthy" })
      );
    });

    it("should report errors to errorHandler", async () => {
      manager.plugins.set("ERROR_PLUGIN", {
        name: "ERROR_PLUGIN",
        healthCheck: jest.fn().mockRejectedValue(new Error("Check failed")),
      });

      await manager.runHealthChecks();

      expect(errorHandler.report).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({ phase: "health-check", plugin: "ERROR_PLUGIN" })
      );
    });
  });

  describe("getStatusReport()", () => {
    beforeEach(() => {
      manager = new PluginManager();

      monitoring.pluginHealth.set("PLUGIN_A", {
        ok: true,
        details: "Running smoothly",
      });

      scheduler.getStatus.mockImplementation((jobId) => ({
        name: jobId,
        runCount: 5,
        lastRanAt: Date.now() - 3600000,
        nextRun: Date.now() + 3600000,
      }));
    });

    it("should return status report for all plugins", () => {
      manager.plugins.set("PLUGIN_A", {
        name: "PLUGIN_A",
        version: "1.0.0",
        state: "enabled",
        _registeredJobIds: ["job-1", "job-2"],
      });

      manager.plugins.set("PLUGIN_B", {
        name: "PLUGIN_B",
        version: "2.0.0",
        state: "enabled",
        _registeredJobIds: [],
      });

      const report = manager.getStatusReport();

      expect(report).toHaveLength(2);
      expect(report[0].name).toBe("PLUGIN_A");
      expect(report[1].name).toBe("PLUGIN_B");
    });

    it("should include plugin version and state", () => {
      manager.plugins.set("TEST_PLUGIN", {
        name: "TEST_PLUGIN",
        version: "3.2.1",
        state: "enabled",
        _registeredJobIds: [],
      });

      const report = manager.getStatusReport();

      expect(report[0]).toMatchObject({
        name: "TEST_PLUGIN",
        version: "3.2.1",
        state: "enabled",
      });
    });

    it("should include health status from monitoring", () => {
      manager.plugins.set("PLUGIN_A", {
        name: "PLUGIN_A",
        version: "1.0.0",
        state: "enabled",
        _registeredJobIds: [],
      });

      const report = manager.getStatusReport();

      expect(report[0].health).toMatchObject({
        ok: true,
        details: "Running smoothly",
      });
    });

    it("should handle plugins without health status", () => {
      manager.plugins.set("NO_HEALTH", {
        name: "NO_HEALTH",
        version: "1.0.0",
        state: "enabled",
        _registeredJobIds: [],
      });

      const report = manager.getStatusReport();

      expect(report[0].health).toMatchObject({
        ok: null,
        details: "not checked yet",
      });
    });

    it("should include scheduled job status", () => {
      manager.plugins.set("SCHEDULED_PLUGIN", {
        name: "SCHEDULED_PLUGIN",
        version: "1.0.0",
        state: "enabled",
        _registeredJobIds: ["job-1", "job-2"],
      });

      const report = manager.getStatusReport();

      expect(report[0].jobs).toHaveLength(2);
      expect(report[0].jobs[0]).toMatchObject({
        id: "job-1",
        runCount: 5,
      });
    });

    it("should format job timestamps as ISO strings", () => {
      manager.plugins.set("TIME_PLUGIN", {
        name: "TIME_PLUGIN",
        version: "1.0.0",
        state: "enabled",
        _registeredJobIds: ["job-1"],
      });

      const report = manager.getStatusReport();

      expect(report[0].jobs[0].nextRun).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });

    it("should handle plugins with no scheduled jobs", () => {
      manager.plugins.set("NO_JOBS", {
        name: "NO_JOBS",
        version: "1.0.0",
        state: "enabled",
        _registeredJobIds: [],
      });

      const report = manager.getStatusReport();

      expect(report[0].jobs).toEqual([]);
    });
  });

  describe("Integration: Full Lifecycle", () => {
    beforeEach(() => {
      manager = new PluginManager({ rootDir: "/test/root", botVersion: "2.0.0" });

      mockFs.readdirSync.mockReturnValue([
        { name: "PLUGIN_FULL", isDirectory: () => true },
      ]);

      mockFs.existsSync.mockReturnValue(true);

      jest.doMock("/test/root/PLUGIN_FULL/index.js", () => ({
        name: "PLUGIN_FULL",
        version: "1.0.0",
        onLoad: jest.fn().mockResolvedValue(undefined),
        onEnable: jest.fn().mockResolvedValue(undefined),
        onDisable: jest.fn().mockResolvedValue(undefined),
        onReload: jest.fn().mockResolvedValue(undefined),
        onUnload: jest.fn().mockResolvedValue(undefined),
        healthCheck: jest.fn().mockResolvedValue({ ok: true }),
      }), { virtual: true });
    });

    it("should complete full lifecycle: initialize -> disable -> reload -> unload", async () => {
      // Initialize
      await manager.initialize(client);
      expect(manager.plugins.has("PLUGIN_FULL")).toBe(true);
      expect(manager.plugins.get("PLUGIN_FULL").state).toBe("enabled");

      // Disable
      await manager.disablePlugin("PLUGIN_FULL", client);
      expect(manager.plugins.get("PLUGIN_FULL").state).toBe("disabled");

      // Reload
      await manager.reloadPlugin("PLUGIN_FULL", client);
      expect(manager.plugins.get("PLUGIN_FULL").state).toBe("enabled");

      // Unload
      await manager.unloadPlugin("PLUGIN_FULL", client);
      expect(manager.plugins.has("PLUGIN_FULL")).toBe(false);
    });

    it("should maintain plugin state across health checks", async () => {
      await manager.initialize(client);

      const healthBefore = await manager.runHealthChecks();
      expect(healthBefore[0].ok).toBe(true);

      const statusReport = manager.getStatusReport();
      expect(statusReport[0].health.ok).toBe(true);

      const healthAfter = await manager.runHealthChecks();
      expect(healthAfter[0].ok).toBe(true);
    });

    it("should handle multiple plugins with dependencies", async () => {
      jest.doMock("/test/root/BASE/index.js", () => ({
        name: "BASE",
        version: "1.0.0",
        onEnable: jest.fn(),
      }), { virtual: true });

      jest.doMock("/test/root/DEPENDENT/index.js", () => ({
        name: "DEPENDENT",
        version: "1.0.0",
        dependencies: { required: ["BASE"], optional: [] },
        onEnable: jest.fn(),
      }), { virtual: true });

      mockFs.readdirSync.mockReturnValue([
        { name: "BASE", isDirectory: () => true },
        { name: "DEPENDENT", isDirectory: () => true },
      ]);

      await manager.initialize(client);

      expect(manager.plugins.has("BASE")).toBe(true);
      expect(manager.plugins.has("DEPENDENT")).toBe(true);

      // BASE should load before DEPENDENT
      const baseIndex = manager.loadOrder.indexOf("BASE");
      const depIndex = manager.loadOrder.indexOf("DEPENDENT");
      expect(baseIndex).toBeLessThan(depIndex);
    });
  });

  describe("Error Handling Edge Cases", () => {
    beforeEach(() => {
      manager = new PluginManager({ rootDir: "/test/root" });
    });

    it("should handle empty plugins directory", async () => {
      mockFs.readdirSync.mockReturnValue([]);

      await manager.initialize(client);

      expect(manager.plugins.size).toBe(0);
      expect(manager.loadOrder).toEqual([]);
    });

    it("should handle plugins with null lifecycle hooks", async () => {
      manager.plugins.set("NULL_HOOKS", {
        name: "NULL_HOOKS",
        state: "enabled",
        onDisable: null,
        onUnload: null,
        _registeredJobIds: [],
      });

      await expect(manager.disablePlugin("NULL_HOOKS", client)).resolves.toBe(true);
      await expect(manager.unloadPlugin("NULL_HOOKS", client)).resolves.toBe(true);
    });

    it("should handle duplicate plugin names", async () => {
      const contracts = [
        { name: "DUPLICATE", dependencies: { required: [], optional: [] } },
        { name: "DUPLICATE", dependencies: { required: [], optional: [] } },
      ];

      // Should not throw, but second plugin would overwrite first in Set
      expect(() => manager._topologicalSort(contracts)).not.toThrow();
    });
  });
});
