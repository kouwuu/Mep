"use strict";

module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  
  // Test match patterns
  testMatch: [
    "**/tests/unit/**/*.test.js",
    "**/tests/integration/**/*.test.js",
    "**/tests/e2e/**/*.test.js",
    "**/{CONFESS,ERASER,REMINDER,ACTIVITY}/tests/unit/**/*.test.js", // Plugin-level tests
  ],

  // Coverage collection
  collectCoverageFrom: [
    "core/**/*.js",
    "**/src/**/*.js",
    "!**/node_modules/**",
    "!**/tests/**",
    "!**/dist/**",
    "!**/coverage/**",
  ],

  // Coverage thresholds aligned with requirements (Task 5.1)
  coverageThreshold: {
    global: {
      branches: 60,
      functions: 70,
      lines: 80,  // Global threshold for all code (Requirements 1.6, 1.7)
      statements: 80,
    },
    // Core modules: 80% coverage (Requirements 1.6, 1.7)
    "./core/loader.js": {
      lines: 80,
      functions: 80,
      branches: 70,
      statements: 80,
    },
    "./core/pluginManager.js": {
      lines: 80,
      functions: 80,
      branches: 70,
      statements: 80,
    },
    "./core/eventBus.js": {
      lines: 80,
      functions: 80,
      branches: 70,
      statements: 80,
    },
    // Plugin modules: 75% coverage for command handlers and core logic (Requirements 1.6, 1.7)
    "./ACTIVITY/src/**/*.js": {
      lines: 75,
      functions: 75,
    },
    "./CONFESS/src/**/*.js": {
      lines: 75,
      functions: 75,
    },
    "./REMINDER/src/**/*.js": {
      lines: 75,
      functions: 75,
    },
    "./ERASER/src/**/*.js": {
      lines: 75,
      functions: 75,
    },
    "./SHOP/src/**/*.js": {
      lines: 75,
      functions: 75,
    },
    "./BANK/src/**/*.js": {
      lines: 75,
      functions: 75,
    },
    "./PROFILE/src/**/*.js": {
      lines: 75,
      functions: 75,
    },
    "./DECREE/src/**/*.js": {
      lines: 75,
      functions: 75,
    },
    "./STASH/src/**/*.js": {
      lines: 75,
      functions: 75,
    },
    "./WELCOMER/src/**/*.js": {
      lines: 75,
      functions: 75,
    },
    "./LOCKET/src/**/*.js": {
      lines: 75,
      functions: 75,
    },
  },

  // Coverage reporting - multiple formats for different use cases (Requirements 1.6, 1.7)
  // - text: Console output for quick feedback during development
  // - lcov: Machine-readable format for CI/CD integration (Codecov, Coveralls)
  // - html: Detailed HTML reports for manual inspection
  coverageReporters: ["text", "lcov", "html"],
  coverageDirectory: "<rootDir>/coverage",

  // Test timeouts
  testTimeout: 10000,

  // Setup files
  setupFilesAfterEnv: ["<rootDir>/tests/setup.js"],

  // Module paths
  moduleDirectories: ["node_modules", "<rootDir>"],

  // Clear mocks between tests
  clearMocks: true,
  resetMocks: false,
  restoreMocks: true,

  // Verbose output for better debugging
  verbose: true,

  // Detect open handles (helps find async issues)
  detectOpenHandles: false,
  forceExit: false,

  // Watch mode settings
  watchPathIgnorePatterns: [
    "/node_modules/",
    "/coverage/",
    "/dist/",
    "\\.log$",
  ],
};
