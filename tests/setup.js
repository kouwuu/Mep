"use strict";

/**
 * Jest global setup
 * Runs before all test files
 */

// Set test environment variables
process.env.NODE_ENV = "test";
process.env.BOT_VERSION = "1.0.0-test";

// Suppress console output during tests unless explicitly needed
const originalConsole = {
  log: console.log,
  error: console.error,
  warn: console.warn,
  info: console.info,
  debug: console.debug,
};

// Only show console output if TEST_VERBOSE is set
if (!process.env.TEST_VERBOSE) {
  console.log = jest.fn();
  console.info = jest.fn();
  console.debug = jest.fn();
  // Keep error and warn for debugging test failures
  console.error = (...args) => {
    if (process.env.TEST_SHOW_ERRORS) {
      originalConsole.error(...args);
    }
  };
  console.warn = (...args) => {
    if (process.env.TEST_SHOW_WARNINGS) {
      originalConsole.warn(...args);
    }
  };
}

// Global test utilities
global.testUtils = require("./testUtils");

// Custom Jest matchers
expect.extend({
  /**
   * Check if a mock was called with specific arguments
   */
  toHaveBeenCalledWithArgs(received, ...expectedArgs) {
    const calls = received.mock.calls;
    const found = calls.some((callArgs) =>
      expectedArgs.every((expected, i) => {
        if (typeof expected === "object" && expected !== null) {
          return JSON.stringify(callArgs[i]) === JSON.stringify(expected);
        }
        return callArgs[i] === expected;
      })
    );

    return {
      pass: found,
      message: () =>
        found
          ? `Expected mock not to be called with ${JSON.stringify(expectedArgs)}`
          : `Expected mock to be called with ${JSON.stringify(expectedArgs)}, but it was not. Calls: ${JSON.stringify(calls)}`,
    };
  },

  /**
   * Check if an interaction was replied to
   */
  toHaveReplied(received) {
    const replied =
      received.reply?.mock?.calls?.length > 0 ||
      received.editReply?.mock?.calls?.length > 0 ||
      received.replied === true;

    return {
      pass: replied,
      message: () =>
        replied
          ? "Expected interaction not to have replied"
          : "Expected interaction to have replied, but it did not",
    };
  },

  /**
   * Check if an interaction reply contains specific text
   */
  toHaveRepliedWith(received, expectedText) {
    const replyCalls = [
      ...(received.reply?.mock?.calls || []),
      ...(received.editReply?.mock?.calls || []),
      ...(received.followUp?.mock?.calls || []),
    ];

    const found = replyCalls.some((call) => {
      const content = typeof call[0] === "string" ? call[0] : call[0]?.content || "";
      return content.includes(expectedText);
    });

    return {
      pass: found,
      message: () =>
        found
          ? `Expected interaction reply not to contain "${expectedText}"`
          : `Expected interaction reply to contain "${expectedText}", but it did not. Replies: ${JSON.stringify(replyCalls)}`,
    };
  },

  /**
   * Check if an interaction was deferred
   */
  toHaveBeenDeferred(received) {
    const deferred =
      received.deferReply?.mock?.calls?.length > 0 || received.deferred === true;

    return {
      pass: deferred,
      message: () =>
        deferred
          ? "Expected interaction not to be deferred"
          : "Expected interaction to be deferred, but it was not",
    };
  },

  /**
   * Check if a database table exists
   */
  toHaveTable(received, tableName) {
    const tables = received.getTables();
    const found = tables.includes(tableName);

    return {
      pass: found,
      message: () =>
        found
          ? `Expected database not to have table "${tableName}"`
          : `Expected database to have table "${tableName}", but it does not. Tables: ${JSON.stringify(tables)}`,
    };
  },

  /**
   * Check if a database has rows matching conditions
   */
  toHaveRows(received, tableName, expectedCount) {
    const count = received.count(tableName);
    const pass = expectedCount === undefined ? count > 0 : count === expectedCount;

    return {
      pass,
      message: () =>
        pass
          ? `Expected table "${tableName}" not to have ${expectedCount || "any"} rows`
          : `Expected table "${tableName}" to have ${expectedCount || "some"} rows, but found ${count}`,
    };
  },
});

// Global beforeEach - runs before each test
beforeEach(() => {
  // Clear all module caches to ensure isolation
  jest.clearAllMocks();
});

// Global afterEach - runs after each test
afterEach(() => {
  // Cleanup any remaining timers
  jest.clearAllTimers();
});

// Handle unhandled promise rejections in tests
process.on("unhandledRejection", (error) => {
  console.error("Unhandled promise rejection in test:", error);
  throw error;
});
