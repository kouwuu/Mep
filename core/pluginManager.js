"use strict";

const fs = require("fs");
const path = require("path");
const { monitoring } = require("./monitoring");
const { errorHandler, AppError, ErrorType } = require("./errorHandler");
const { validatePlugin } = require("./pluginValidator");
const { migrationManager } = require("./migrations");
const { scheduler } = require("./Scheduler");
const { reloadLocales } = require("./i18n");

// Lazy-require commandDiscovery so PluginManager can be used without the
// tools/ directory present (e.g. in stripped-down test environments).
function getCommandDiscovery() {
  try {
    return require(path.join(__dirname, "..", "tools", "commandDiscovery"));
  } catch {
    return null;
  }
}

const SKIP = new Set(["core", "node_modules", ".git", "data", ".env", "docs", "tests", "tools"]);

// ---------------------------------------------------------------------------
// Semver helpers
// ---------------------------------------------------------------------------

function toSemverParts(version) {
  const [major = 0, minor = 0, patch = 0] = String(version || "0.0.0")
    .replace(/-.+$/, "")
    .split(".")
    .map(Number);
  return { major, minor, patch };
}

function isSemverGte(left, right) {
  const a = toSemverParts(left);
  const b = toSemverParts(right);
  if (a.major !== b.major) return a.major > b.major;
  if (a.minor !== b.minor) return a.minor > b.minor;
  return a.patch >= b.patch;
}

// ---------------------------------------------------------------------------
// PluginManager
// ---------------------------------------------------------------------------

class PluginManager {
  constructor(options = {}) {
    this.rootDir = options.rootDir || path.join(__dirname, "..");
    this.botVersion = options.botVersion || "0.0.0";
    this.plugins = new Map();
    this.loadOrder = [];

    /**
     * When true, commandDiscovery.discoverCommands() is run during initialize()
     * and the result is stored in this._commandRegistry for use by the deploy step.
     * Defaults to false to maintain full backward compatibility.
     * Requirements: 2.9, 17.1, 17.2, 17.3
     */
    this.autoDiscoverCommands = options.autoDiscoverCommands === true;

    /** @type {import('../tools/commandDiscovery').CommandRegistry | null} */
    this._commandRegistry = null;
  }

  /**
   * Return the last command registry built by auto-discovery.
   * Returns null if autoDiscoverCommands was false or initialize() hasn't run.
   *
   * @returns {import('../tools/commandDiscovery').CommandRegistry | null}
   */
  getDiscoveredCommands() {
    return this._commandRegistry;
  }

  discoverPluginDirs() {
    return fs
      .readdirSync(this.rootDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !SKIP.has(entry.name))
      .map((entry) => path.join(this.rootDir, entry.name))
      .filter((dir) => fs.existsSync(path.join(dir, "index.js")));
  }

  _normalizeContract(rawPlugin, fallbackName) {
    return {
      name: rawPlugin.name || fallbackName,
      version: rawPlugin.version || "0.0.0",
      minBotVersion: rawPlugin.minBotVersion || "0.0.0",
      dependencies: {
        required: rawPlugin.dependencies?.required || [],
        optional: rawPlugin.dependencies?.optional || [],
      },
      run: rawPlugin.run,
      onLoad: rawPlugin.onLoad,
      onEnable: rawPlugin.onEnable,
      onDisable: rawPlugin.onDisable,
      onReload: rawPlugin.onReload,
      onUnload: rawPlugin.onUnload,
      healthCheck: rawPlugin.healthCheck,
      // Declarative scheduled jobs (see Scheduler.registerJobs)
      scheduledJobs: Array.isArray(rawPlugin.scheduledJobs) ? rawPlugin.scheduledJobs : [],
      _registeredJobIds: [], // populated during initialize()
      _raw: rawPlugin,
    };
  }

  _buildGraph(contracts) {
    const nodeByName = new Map(contracts.map((c) => [c.name, c]));
    const inDegree = new Map(contracts.map((c) => [c.name, 0]));
    const edges = new Map(contracts.map((c) => [c.name, []]));

    for (const contract of contracts) {
      for (const dep of contract.dependencies.required) {
        if (!nodeByName.has(dep)) {
          throw new AppError(`Missing required dependency "${dep}" for plugin "${contract.name}".`, {
            type: ErrorType.PLUGIN,
            plugin: contract.name,
          });
        }
        edges.get(dep).push(contract.name);
        inDegree.set(contract.name, inDegree.get(contract.name) + 1);
      }
      for (const dep of contract.dependencies.optional) {
        if (nodeByName.has(dep)) {
          edges.get(dep).push(contract.name);
          inDegree.set(contract.name, inDegree.get(contract.name) + 1);
        }
      }
    }

    return { inDegree, edges };
  }

  _topologicalSort(contracts) {
    const { inDegree, edges } = this._buildGraph(contracts);
    const queue = [];
    for (const [name, degree] of inDegree.entries()) {
      if (degree === 0) queue.push(name);
    }

    const order = [];
    while (queue.length) {
      const current = queue.shift();
      order.push(current);
      for (const next of edges.get(current) || []) {
        const deg = inDegree.get(next) - 1;
        inDegree.set(next, deg);
        if (deg === 0) queue.push(next);
      }
    }

    if (order.length !== contracts.length) {
      throw new AppError("Circular dependency detected across plugins.", { type: ErrorType.PLUGIN });
    }
    return order;
  }

  async initialize(client) {
    // ── Optional: auto-discover commands before loading plugins ───────────
    if (this.autoDiscoverCommands) {
      const discovery = getCommandDiscovery();
      if (discovery) {
        try {
          const { registry, durationMs } = discovery.discoverCommands({
            rootDir: this.rootDir,
            incremental: true,
            verbose: false,
          });
          this._commandRegistry = registry;

          if (registry.errors.length > 0) {
            registry.errors.forEach((e) =>
              monitoring.warn("Command discovery error", { error: e })
            );
          }
          monitoring.info("Command auto-discovery complete", {
            commands: registry.commands.length,
            errors: registry.errors.length,
            durationMs,
          });
        } catch (err) {
          monitoring.warn("Command auto-discovery failed — continuing without it", {
            error: err.message,
          });
        }
      } else {
        monitoring.warn("autoDiscoverCommands enabled but tools/commandDiscovery.js not found");
      }
    }
    // ──────────────────────────────────────────────────────────────────────

    const pluginDirs = this.discoverPluginDirs();
    const contracts = [];
    const names = new Set();

    for (const pluginDir of pluginDirs) {
      const folderName = path.basename(pluginDir);
      const validation = validatePlugin(pluginDir, names);

      if (validation.errors.length) {
        monitoring.error("Plugin validation failed", validation);
        continue;
      }
      validation.warnings.forEach((w) =>
        monitoring.warn("Plugin warning", { plugin: folderName, warning: w })
      );

      const modulePath = path.join(pluginDir, "index.js");
      delete require.cache[require.resolve(modulePath)];
      const rawPlugin = require(modulePath);
      const contract = this._normalizeContract(rawPlugin, folderName);

      if (!isSemverGte(this.botVersion, contract.minBotVersion)) {
        monitoring.warn("Plugin skipped — minBotVersion not met", {
          plugin: contract.name,
          required: contract.minBotVersion,
          current: this.botVersion,
        });
        continue;
      }

      names.add(contract.name);
      contracts.push({ ...contract, pluginDir, modulePath });
    }

    const orderedNames = this._topologicalSort(contracts);
    const byName = new Map(contracts.map((c) => [c.name, c]));
    this.loadOrder = orderedNames;

    for (const pluginName of orderedNames) {
      const contract = byName.get(pluginName);
      const started = Date.now();

      try {
        await migrationManager.runPendingMigrations({
          pluginName,
          pluginDir: contract.pluginDir,
          db: null,
        });

        if (typeof contract.onLoad === "function") await contract.onLoad(client);

        // Register with "loading" state so that getPluginAPI() can find the
        // plugin during onEnable() of dependents.
        // NOTE: onLoad runs with `this` bound to `contract`, so plugins that
        // set `this.api` inside onLoad() (e.g. Bank replaces `api: {}` with
        // the real BankAPI instance) update `contract.api`. Sync that back
        // to `_raw` so other code referencing the original module sees it too.
        if (contract.api != null) {
          contract._raw.api = contract.api;
        }
        this.plugins.set(pluginName, { ...contract, state: "loading" });

        if (typeof contract.onEnable === "function") await contract.onEnable(client);
        else if (typeof contract.run === "function") await contract.run(client);

        // Register declarative scheduled jobs after the plugin is enabled
        if (contract.scheduledJobs.length > 0) {
          contract._registeredJobIds = scheduler.registerJobs(contract.scheduledJobs);
          monitoring.info("Plugin jobs registered", {
            plugin: pluginName,
            jobs: contract._registeredJobIds,
          });
        }

        // Only mark enabled after both hooks succeed.
        this.plugins.get(pluginName).state = "enabled";

        monitoring.trackPluginLoadTime(pluginName, Date.now() - started);
        monitoring.info("Plugin loaded", { plugin: pluginName, version: contract.version });
      } catch (err) {
        // Remove the broken registration so the plugin isn't left in "loading".
        this.plugins.delete(pluginName);
        monitoring.error("Plugin failed to load — skipped", {
          plugin: pluginName,
          error: err.message,
        });
        errorHandler.report(err, { phase: "load", plugin: pluginName });
      }
    }
  }

  async disablePlugin(pluginName, client) {
    const plugin = this.plugins.get(pluginName);
    if (!plugin) return false;

    await errorHandler.withBoundary({ phase: "disable", plugin: pluginName }, async () => {
      // Stop all declarative scheduled jobs for this plugin
      if (plugin._registeredJobIds?.length > 0) {
        for (const jobId of plugin._registeredJobIds) scheduler.stop(jobId);
      }
      if (typeof plugin.onDisable === "function") await plugin.onDisable(client);
      plugin.state = "disabled";
      monitoring.info("Plugin disabled", { plugin: pluginName });
    });
    return true;
  }

  async reloadPlugin(pluginName, client) {
    const prev = this.plugins.get(pluginName);
    if (!prev) throw new Error(`Plugin not found: ${pluginName}`);

    const snapshot = { ...prev };
    await this.disablePlugin(pluginName, client);

    try {
      delete require.cache[require.resolve(prev.modulePath)];
      const freshRaw = require(prev.modulePath);
      const fresh = this._normalizeContract(freshRaw, pluginName);
      const nextPlugin = {
        ...fresh,
        pluginDir: prev.pluginDir,
        modulePath: prev.modulePath,
        state: "enabled",
      };

      if (typeof nextPlugin.onLoad === "function") await nextPlugin.onLoad(client);

      // Re-sync api TO _raw after onLoad — same as initialize() flow.
      // onLoad runs with `this` = nextPlugin, so nextPlugin.api is the
      // updated value. Push it back to _raw for consistency.
      if (nextPlugin.api != null) {
        nextPlugin._raw.api = nextPlugin.api;
      }

      if (typeof nextPlugin.onReload === "function")
        await nextPlugin.onReload(client, snapshot._raw || snapshot);
      if (typeof nextPlugin.onEnable === "function") await nextPlugin.onEnable(client);
      else if (typeof nextPlugin.run === "function") await nextPlugin.run(client);

      this.plugins.set(pluginName, nextPlugin);
      reloadLocales();
      monitoring.info("Plugin reloaded", { plugin: pluginName });
      return true;
    } catch (error) {
      // Roll back to the previous working version.
      this.plugins.set(pluginName, snapshot);
      await errorHandler.withBoundary(
        { phase: "reload-rollback", plugin: pluginName },
        async () => {
          if (typeof snapshot.onEnable === "function") await snapshot.onEnable(client);
          else if (typeof snapshot.run === "function") await snapshot.run(client);
        }
      );
      throw error;
    }
  }

  async unloadPlugin(pluginName, client) {
    const plugin = this.plugins.get(pluginName);
    if (!plugin) return false;

    await errorHandler.withBoundary({ phase: "unload", plugin: pluginName }, async () => {
      if (typeof plugin.onDisable === "function") await plugin.onDisable(client);
      if (typeof plugin.onUnload === "function") await plugin.onUnload(client);
      plugin.state = "unloaded";
      this.plugins.delete(pluginName);
      monitoring.info("Plugin unloaded", { plugin: pluginName });
    });
    return true;
  }

  async runHealthChecks() {
    const entries = [];
    for (const [name, plugin] of this.plugins.entries()) {
      let status = { ok: true, details: "No healthCheck provided" };

      if (typeof plugin.healthCheck === "function") {
        try {
          const result = await plugin.healthCheck();
          // healthCheck must return an object with at least { ok: boolean }.
          status = result && typeof result === "object" ? result : { ok: false, details: "Invalid healthCheck return" };
        } catch (err) {
          status = { ok: false, details: err.message };
          errorHandler.report(err, { phase: "health-check", plugin: name });
        }
      }

      monitoring.setPluginHealth(name, status);
      entries.push({ plugin: name, ...status });
    }
    return entries;
  }

  /**
   * Returns a structured status report for every loaded plugin.
   * Intended for the /mep status admin command — contains state, version,
   * health, and active scheduled jobs so admins can diagnose issues in-Discord.
   *
   * @returns {Array<Object>}
   */
  getStatusReport() {
    const report = [];
    for (const [name, plugin] of this.plugins.entries()) {
      const health = monitoring.pluginHealth.get(name);
      const jobs = (plugin._registeredJobIds || []).map(id => scheduler.getStatus(id)).filter(Boolean);
      report.push({
        name,
        version:   plugin.version,
        state:     plugin.state,
        health:    health ? { ok: health.ok, details: health.details } : { ok: null, details: "not checked yet" },
        jobs:      jobs.map(j => ({
          id:        j.name,
          runCount:  j.runCount,
          lastRanAt: j.lastRanAt ? new Date(j.lastRanAt).toISOString() : null,
          nextRun:   new Date(j.nextRun).toISOString(),
        })),
      });
    }
    return report;
  }
}

module.exports = { PluginManager, isSemverGte };