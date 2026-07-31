"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const EventEmitter = require("events");

const LOG_LEVELS = ["error", "warn", "info", "debug", "trace"];
const LOG_PRIORITIES = { error: 0, warn: 1, info: 2, debug: 3, trace: 4 };

function safeStringify(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return JSON.stringify({ message: "Unserializable payload" });
  }
}

class Monitoring extends EventEmitter {
  constructor(options = {}) {
    super();
    this.level = options.level || process.env.LOG_LEVEL || "info";
    this.retentionDays = Number(options.retentionDays || process.env.LOG_RETENTION_DAYS || 14);
    this.logsDir = options.logsDir || path.join(__dirname, "..", "logs");
    this.metrics = {
      commands: new Map(),
      latencies: new Map(),
      errors: new Map(),
      pluginLoadTimes: new Map(),
      dbQueries: [],
      processSamples: [],
    };
    this.pluginHealth = new Map();
    this.startedAt = Date.now();

    this._ensureLogsDir();
    this._logFile = path.join(this.logsDir, `bot-${new Date().toISOString().slice(0, 10)}.log`);
  }

  _ensureLogsDir() {
    if (!fs.existsSync(this.logsDir)) fs.mkdirSync(this.logsDir, { recursive: true });
  }

  _shouldLog(level) {
    return LOG_PRIORITIES[level] <= LOG_PRIORITIES[this.level];
  }

  _redact(data) {
    const secretPattern = /(token|secret|password|authorization|cookie|api[_-]?key)/i;
    if (data == null) return data;
    if (typeof data === "string") return data.length > 1500 ? `${data.slice(0, 1500)}...` : data;
    if (Array.isArray(data)) return data.map((item) => this._redact(item));
    if (typeof data !== "object") return data;

    const out = {};
    for (const [key, value] of Object.entries(data)) {
      out[key] = secretPattern.test(key) ? "[REDACTED]" : this._redact(value);
    }
    return out;
  }

  log(level, message, context = {}) {
    if (!LOG_LEVELS.includes(level)) level = "info";
    if (!this._shouldLog(level)) return;

    const entry = {
      ts: new Date().toISOString(),
      level,
      message,
      context: this._redact(context),
    };
    const serialized = safeStringify(entry);

    if (level === "error") console.error(serialized);
    else if (level === "warn") console.warn(serialized);
    else console.log(serialized);

    fs.appendFile(this._logFile, `${serialized}\n`, () => {});
  }

  error(message, context) { this.log("error", message, context); }
  warn(message, context) { this.log("warn", message, context); }
  info(message, context) { this.log("info", message, context); }
  debug(message, context) { this.log("debug", message, context); }
  trace(message, context) { this.log("trace", message, context); }

  cleanupOldLogs() {
    const files = fs.readdirSync(this.logsDir);
    const now = Date.now();
    for (const file of files) {
      const fullPath = path.join(this.logsDir, file);
      const stats = fs.statSync(fullPath);
      const ageDays = (now - stats.mtimeMs) / (24 * 60 * 60 * 1000);
      if (ageDays > this.retentionDays) fs.unlinkSync(fullPath);
    }
  }

  trackCommand({ plugin, command, guildId, userId, latencyMs }) {
    const key = `${plugin || "unknown"}:${command || "unknown"}`;
    this.metrics.commands.set(key, (this.metrics.commands.get(key) || 0) + 1);
    if (latencyMs != null) {
      const existing = this.metrics.latencies.get(key) || [];
      existing.push(latencyMs);
      if (existing.length > 1000) existing.shift();
      this.metrics.latencies.set(key, existing);
    }
    this.trace("Command tracked", { plugin, command, guildId, userId, latencyMs });
  }

  trackError(type, details = {}) {
    this.metrics.errors.set(type, (this.metrics.errors.get(type) || 0) + 1);
    this.error("Error tracked", { type, ...details });
  }

  trackPluginLoadTime(pluginName, loadTimeMs) {
    this.metrics.pluginLoadTimes.set(pluginName, loadTimeMs);
    this.debug("Plugin load time tracked", { pluginName, loadTimeMs });
  }

  trackDbQuery(queryName, durationMs) {
    this.metrics.dbQueries.push({ queryName, durationMs, at: Date.now() });
    if (this.metrics.dbQueries.length > 1000) this.metrics.dbQueries.shift();
  }

  sampleProcessUsage() {
    const sample = {
      at: Date.now(),
      rss: process.memoryUsage().rss,
      heapUsed: process.memoryUsage().heapUsed,
      heapTotal: process.memoryUsage().heapTotal,
      cpuLoad: os.loadavg?.()[0] ?? 0,
      uptimeSec: process.uptime(),
    };
    this.metrics.processSamples.push(sample);
    if (this.metrics.processSamples.length > 720) this.metrics.processSamples.shift();
    return sample;
  }

  setPluginHealth(pluginName, status) {
    this.pluginHealth.set(pluginName, { ...status, updatedAt: new Date().toISOString() });
  }

  getHealthSnapshot() {
    return {
      overall: "ok",
      uptimeSec: process.uptime(),
      startedAt: new Date(this.startedAt).toISOString(),
      process: this.sampleProcessUsage(),
      plugins: Object.fromEntries(this.pluginHealth.entries()),
      metrics: {
        commandsTracked: this.metrics.commands.size,
        totalErrors: [...this.metrics.errors.values()].reduce((a, b) => a + b, 0),
      },
    };
  }
}

const monitoring = new Monitoring();
module.exports = { monitoring, Monitoring };
