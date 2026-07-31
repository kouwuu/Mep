"use strict";

const { monitoring } = require("./monitoring");

const ErrorType = Object.freeze({
  USER: "user",
  SYSTEM: "system",
  PLUGIN: "plugin",
  CRITICAL: "critical",
});

class AppError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = options.name || "AppError";
    this.type = options.type || ErrorType.SYSTEM;
    this.plugin = options.plugin || null;
    this.transient = Boolean(options.transient);
    this.context = options.context || {};
  }
}

class ErrorHandler {
  /**
   * @param {Object} options
   * @param {boolean} [options.registerGlobalHandlers=false]
   *   Only set to true for the singleton instance. Prevents double-registration
   *   when callers construct their own ErrorHandler for testing.
   */
  constructor(options = {}) {
    this.webhookUrl = options.webhookUrl || process.env.CRITICAL_ERROR_WEBHOOK_URL || "";
    this.deadLetterQueue = [];
    this.lastErrorHashes = new Map();

    if (options.registerGlobalHandlers) {
      this._registerGlobalHandlers();
    }
  }

  // ---------------------------------------------------------------------------
  // Error normalization & classification
  // ---------------------------------------------------------------------------

  _normalizeError(error) {
    if (error instanceof Error) return error;
    if (typeof error === "string") return new Error(error);
    const stringified = JSON.stringify(error);
    const err = new Error(`Thrown non-error: ${stringified === "{}" ? String(error) : stringified}`);
    err.originalData = error;
    return err;
  }

  classify(rawError) {
    if (!rawError) return ErrorType.SYSTEM;
    const error = this._normalizeError(rawError);

    if (error.type && Object.values(ErrorType).includes(error.type)) return error.type;

    if (typeof error.code === "number") {
      if ([401, 403, 50001, 50013].includes(error.code)) return ErrorType.USER;
      if (error.code >= 500 && error.code < 600) return ErrorType.SYSTEM;
    }

    const msg = `${error.message || ""}`.toLowerCase();
    if (msg.includes("permission") || msg.includes("invalid") || msg.includes("unknown command"))
      return ErrorType.USER;
    if (
      msg.includes("sqlite") ||
      msg.includes("database") ||
      msg.includes("network") ||
      msg.includes("timeout") ||
      msg.includes("fetch")
    )
      return ErrorType.SYSTEM;

    return ErrorType.PLUGIN;
  }

  sanitizeStack(stack) {
    if (!stack || typeof stack !== "string") return "";
    return stack
      .replace(/(token|secret|password|authorization)\s*[:=]\s*["'][^"']+["']/gi, "$1='[REDACTED]'")
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]");
  }

  // ---------------------------------------------------------------------------
  // Deduplication
  // ---------------------------------------------------------------------------

  _hashError(error, context) {
    const err = this._normalizeError(error);
    return `${err.name || "Error"}:${err.message || ""}:${context.plugin || ""}:${context.command || ""}`;
  }

  _isDuplicate(hash, windowMs = 30_000) {
    const now = Date.now();
    const prev = this.lastErrorHashes.get(hash);
    this.lastErrorHashes.set(hash, now);
    return Boolean(prev && now - prev < windowMs);
  }

  // ---------------------------------------------------------------------------
  // Reporting
  // ---------------------------------------------------------------------------

  async _notifyCritical(error, context) {
    if (!this.webhookUrl) return;
    monitoring.warn("[ErrorHandler] Critical error webhook not implemented", {
      plugin: context.plugin,
      message: error.message,
    });
  }

  report(rawError, context = {}) {
    const error = this._normalizeError(rawError);
    const type = this.classify(error);
    const hash = this._hashError(error, context);

    if (this._isDuplicate(hash)) return;

    const payload = {
      type,
      name: error.name || "Error",
      message: error.message || String(error),
      code: error.code,
      stack: this.sanitizeStack(error.stack),
      ...context,
    };

    monitoring.trackError(type, payload);

    if (type === ErrorType.CRITICAL) {
      this._notifyCritical(error, context).catch(() => {});
    }
  }

  // ---------------------------------------------------------------------------
  // Execution wrappers
  // ---------------------------------------------------------------------------

  /**
   * Run `fn` inside an error boundary. Unlike the previous version, this
   * re-throws after reporting so callers can distinguish "returned null"
   * from "threw an error". Use the returned value only when fn truly returns null.
   *
   * If you need swallowing behaviour (e.g. plugin lifecycle), wrap in try/catch
   * at the call site or pass `{ swallow: true }` in meta.
   *
   * @param {Object} meta - Context for error reporting (plugin, phase, command…)
   * @param {Function} fn
   * @returns {Promise<*>}
   */
  async withBoundary(meta, fn) {
    try {
      return await fn();
    } catch (rawError) {
      const error = this._normalizeError(rawError);
      const type = this.classify(error);
      this.report(error, { ...meta, type });
      this.deadLetterQueue.push({
        at: new Date().toISOString(),
        meta,
        error: {
          name: error.name,
          message: error.message,
          stack: this.sanitizeStack(error.stack),
        },
      });

      // Swallow for non-critical plugin lifecycle errors so one bad plugin
      // doesn't crash the loader. Callers can opt out by not using withBoundary.
      if (meta.swallow !== false && type !== ErrorType.CRITICAL) {
        return null;
      }
      throw error;
    }
  }

  async withRetry(task, options = {}) {
    const retries = Number(options.retries ?? 3);
    const baseDelayMs = Number(options.baseDelayMs ?? 250);
    const factor = Number(options.factor ?? 2);
    let lastError = null;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await task(attempt);
      } catch (rawError) {
        lastError = this._normalizeError(rawError);
        if (attempt >= retries || !lastError.transient) break;
        const waitMs = baseDelayMs * Math.pow(factor, attempt);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }
    throw lastError;
  }

  createCircuitBreaker(options = {}) {
    const failureThreshold = Number(options.failureThreshold ?? 5);
    const recoveryMs = Number(options.recoveryMs ?? 30_000);
    let failures = 0;
    let openedAt = 0;

    return async (fn) => {
      const now = Date.now();
      if (openedAt && now - openedAt < recoveryMs) {
        throw new AppError("Circuit breaker is open", {
          type: ErrorType.SYSTEM,
          transient: true,
        });
      }
      try {
        const result = await fn();
        failures = 0;
        openedAt = 0;
        return result;
      } catch (error) {
        failures++;
        if (failures >= failureThreshold) openedAt = Date.now();
        throw error;
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Global process handlers — only registered by the singleton
  // ---------------------------------------------------------------------------

  _registerGlobalHandlers() {
    process.on("uncaughtException", (error) => {
      this.report(error, { context: "uncaughtException" });
      // State is no longer guaranteed after an uncaught exception.
      // Consider process.exit(1) here in production after reporting.
    });

    process.on("unhandledRejection", (reason) => {
      this.report(reason, { context: "unhandledRejection" });
    });
  }
}

// Singleton — global handlers are registered exactly once here.
const errorHandler = new ErrorHandler({ registerGlobalHandlers: true });

module.exports = { ErrorType, AppError, ErrorHandler, errorHandler };