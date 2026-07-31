"use strict";

/**
 * Test Infrastructure Exports
 * 
 * Central export point for all test utilities, fixtures, and helpers.
 * Import everything from this file for convenience.
 * 
 * @example
 * const { setupTestEnvironment, MockDiscordClient, createMockInteraction } = require("./tests");
 */

// Fixtures
const { MockDiscordClient } = require("./fixtures/MockDiscordClient");
const {
  createMockInteraction,
  createMockCommandInteraction,
  createMockButtonInteraction,
  createMockSelectMenuInteraction,
  createMockContextMenuInteraction,
  createMockModalSubmitInteraction,
} = require("./fixtures/MockInteraction");
const {
  MockDatabase,
  createMockDatabase,
  createPluginDatabase,
} = require("./fixtures/MockDatabase");

// Test utilities
const {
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
} = require("./testUtils");

module.exports = {
  // Fixtures
  MockDiscordClient,
  createMockInteraction,
  createMockCommandInteraction,
  createMockButtonInteraction,
  createMockSelectMenuInteraction,
  createMockContextMenuInteraction,
  createMockModalSubmitInteraction,
  MockDatabase,
  createMockDatabase,
  createPluginDatabase,

  // Utilities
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
};
