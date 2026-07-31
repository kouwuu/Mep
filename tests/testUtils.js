"use strict";

/**
 * Test Utilities - Common helpers for test setup, assertions, and cleanup
 * 
 * Provides:
 * - Test environment setup/teardown
 * - Assertion helpers
 * - Async testing utilities
 * - Mock cleanup automation
 * 
 * @module testUtils
 */

const { MockDiscordClient } = require("./fixtures/MockDiscordClient");
const { createMockInteraction } = require("./fixtures/MockInteraction");
const { createMockDatabase } = require("./fixtures/MockDatabase");

/**
 * Setup a complete test environment with client, database, and mocks
 * @param {Object} options - Configuration options
 * @returns {Object} Test environment with client, db, and cleanup function
 */
function setupTestEnvironment(options = {}) {
  const client = new MockDiscordClient(options.client);
  const db = options.createDb ? createMockDatabase(options.db) : null;
  const mocks = [];

  const env = {
    client,
    db,
    
    /**
     * Create a mock interaction
     * @param {string} type - Interaction type
     * @param {Object} opts - Interaction options
     * @returns {Object} Mock interaction
     */
    createInteraction(type = "command", opts = {}) {
      return createMockInteraction(type, {
        guildId: client.guilds.cache.values().next().value?.id,
        ...opts,
      });
    },

    /**
     * Register a mock for cleanup
     * @param {*} mock - Mock object to clean up
     */
    registerMock(mock) {
      mocks.push(mock);
    },

    /**
     * Clean up all test resources
     */
    cleanup() {
      client.cleanup();
      if (db) db.close();
      mocks.forEach((mock) => {
        if (typeof mock.mockClear === "function") mock.mockClear();
        if (typeof mock.mockReset === "function") mock.mockReset();
        if (typeof mock.cleanup === "function") mock.cleanup();
      });
      mocks.length = 0;
    },
  };

  // Auto-cleanup on test completion
  if (typeof afterEach === "function") {
    afterEach(() => env.cleanup());
  }

  return env;
}

/**
 * Wait for an async operation with timeout
 * @param {Function} condition - Condition function to wait for
 * @param {Object} options - Timeout and interval options
 * @returns {Promise<void>}
 */
async function waitFor(condition, options = {}) {
  const timeout = options.timeout || 5000;
  const interval = options.interval || 50;
  const startTime = Date.now();

  while (Date.now() - startTime < timeout) {
    if (await condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, interval));
  }

  throw new Error(`waitFor timeout after ${timeout}ms`);
}

/**
 * Wait for an event to be emitted
 * @param {EventEmitter} emitter - Event emitter
 * @param {string} event - Event name
 * @param {number} timeout - Timeout in ms
 * @returns {Promise<*>} Event data
 */
function waitForEvent(emitter, event, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      emitter.off(event, handler);
      reject(new Error(`Event "${event}" not emitted within ${timeout}ms`));
    }, timeout);

    const handler = (data) => {
      clearTimeout(timer);
      resolve(data);
    };

    emitter.once(event, handler);
  });
}

/**
 * Create a spy on a module function
 * @param {Object} module - Module object
 * @param {string} functionName - Function name to spy on
 * @returns {jest.Mock} Jest mock
 */
function spyOn(module, functionName) {
  const original = module[functionName];
  const spy = jest.fn((...args) => original.apply(module, args));
  module[functionName] = spy;
  spy.mockRestore = () => {
    module[functionName] = original;
  };
  return spy;
}

/**
 * Create a mock logger that captures log messages
 * @returns {Object} Mock logger with captured messages
 */
function createMockLogger() {
  const messages = {
    debug: [],
    info: [],
    warn: [],
    error: [],
  };

  return {
    debug: jest.fn((msg, meta) => messages.debug.push({ msg, meta })),
    info: jest.fn((msg, meta) => messages.info.push({ msg, meta })),
    warn: jest.fn((msg, meta) => messages.warn.push({ msg, meta })),
    error: jest.fn((msg, meta) => messages.error.push({ msg, meta })),
    getMessages: () => messages,
    clear: () => {
      messages.debug = [];
      messages.info = [];
      messages.warn = [];
      messages.error = [];
    },
  };
}

/**
 * Suppress console output during tests
 * @returns {Function} Restore function
 */
function suppressConsole() {
  const originalConsole = {
    log: console.log,
    error: console.error,
    warn: console.warn,
    info: console.info,
  };

  console.log = jest.fn();
  console.error = jest.fn();
  console.warn = jest.fn();
  console.info = jest.fn();

  return () => {
    console.log = originalConsole.log;
    console.error = originalConsole.error;
    console.warn = originalConsole.warn;
    console.info = originalConsole.info;
  };
}

/**
 * Assert that a function throws an error with a specific message
 * @param {Function} fn - Function to test
 * @param {string|RegExp} expectedMessage - Expected error message
 */
async function expectToThrow(fn, expectedMessage) {
  let error = null;
  try {
    await fn();
  } catch (err) {
    error = err;
  }

  if (!error) {
    throw new Error("Expected function to throw an error, but it did not");
  }

  if (typeof expectedMessage === "string") {
    if (!error.message.includes(expectedMessage)) {
      throw new Error(
        `Expected error message to include "${expectedMessage}", but got "${error.message}"`
      );
    }
  } else if (expectedMessage instanceof RegExp) {
    if (!expectedMessage.test(error.message)) {
      throw new Error(
        `Expected error message to match ${expectedMessage}, but got "${error.message}"`
      );
    }
  }
}

/**
 * Create a deferred promise (promise with external resolve/reject)
 * @returns {Object} Deferred object with promise, resolve, and reject
 */
function createDeferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * Flush all pending promises
 * @returns {Promise<void>}
 */
async function flushPromises() {
  return new Promise((resolve) => setImmediate(resolve));
}

/**
 * Create a mock file system for testing
 * @returns {Object} Mock fs module
 */
function createMockFileSystem() {
  const files = new Map();

  return {
    files,
    readFileSync: jest.fn((path) => {
      if (!files.has(path)) throw new Error(`File not found: ${path}`);
      return files.get(path);
    }),
    writeFileSync: jest.fn((path, content) => {
      files.set(path, content);
    }),
    existsSync: jest.fn((path) => files.has(path)),
    readdirSync: jest.fn((path, options) => {
      const prefix = path.endsWith("/") ? path : path + "/";
      const entries = [];
      for (const [filePath] of files) {
        if (filePath.startsWith(prefix)) {
          const relative = filePath.slice(prefix.length);
          const name = relative.split("/")[0];
          if (name && !entries.some((e) => e.name === name)) {
            entries.push({
              name,
              isDirectory: () => files.has(prefix + name + "/index.js"),
            });
          }
        }
      }
      return options?.withFileTypes ? entries : entries.map((e) => e.name);
    }),
    clear: () => files.clear(),
  };
}

/**
 * Assertion helpers
 */
const assertions = {
  /**
   * Assert that a mock was called with specific arguments
   * @param {jest.Mock} mock - Jest mock
   * @param {Array} expectedArgs - Expected arguments
   */
  toHaveBeenCalledWithArgs(mock, expectedArgs) {
    const calls = mock.mock.calls;
    const found = calls.some((callArgs) =>
      expectedArgs.every((expected, i) => callArgs[i] === expected)
    );
    if (!found) {
      throw new Error(
        `Expected mock to be called with ${JSON.stringify(expectedArgs)}, but it was not`
      );
    }
  },

  /**
   * Assert that an interaction was replied to
   * @param {Object} interaction - Mock interaction
   */
  toHaveReplied(interaction) {
    if (!interaction.reply.mock.calls.length && !interaction.editReply.mock.calls.length) {
      throw new Error("Expected interaction to have replied, but it did not");
    }
  },

  /**
   * Assert that an interaction reply contains text
   * @param {Object} interaction - Mock interaction
   * @param {string} expectedText - Expected text in reply
   */
  replyToContain(interaction, expectedText) {
    const replyCalls = [
      ...interaction.reply.mock.calls,
      ...interaction.editReply.mock.calls,
    ];
    const found = replyCalls.some((call) => {
      const content = typeof call[0] === "string" ? call[0] : call[0]?.content;
      return content && content.includes(expectedText);
    });
    if (!found) {
      throw new Error(
        `Expected interaction reply to contain "${expectedText}", but it did not`
      );
    }
  },
};

module.exports = {
  setupTestEnvironment,
  waitFor,
  waitForEvent,
  spyOn,
  createMockLogger,
  suppressConsole,
  expectToThrow,
  createDeferred,
  flushPromises,
  createMockFileSystem,
  assertions,
  // Re-export fixtures for convenience
  MockDiscordClient,
  createMockInteraction,
  createMockDatabase,
};
