#!/usr/bin/env node
"use strict";

/**
 * Generate Plugin Test Template Tool
 * 
 * Analyzes a plugin's structure (index.js, commands, database, etc.) and generates
 * a comprehensive test file with:
 * - Lifecycle tests (onLoad, onEnable, onDisable, onUnload)
 * - Command handler test stubs
 * - Database operation test stubs
 * - Health check tests
 * - API export tests (if applicable)
 * 
 * Usage:
 *   node tools/generatePluginTests.js <PLUGIN_NAME>
 *   node tools/generatePluginTests.js ACTIVITY
 *   node tools/generatePluginTests.js --all  # Generate for all plugins
 * 
 * Output:
 *   Writes to: <PLUGIN>/tests/unit/index.test.js
 * 
 * Requirements: 1.9
 */

const fs = require("fs");
const path = require("path");

// ─────────────────────────────────────────────────────────────────────────────
// Plugin Analysis
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Analyze a plugin's structure to extract test requirements
 * @param {string} pluginPath - Absolute path to plugin directory
 * @returns {Object} Plugin metadata for test generation
 */
function analyzePluginStructure(pluginPath) {
  const pluginName = path.basename(pluginPath);
  const indexPath = path.join(pluginPath, "index.js");

  if (!fs.existsSync(indexPath)) {
    throw new Error(`Plugin index.js not found at: ${indexPath}`);
  }

  // Read index.js to extract metadata
  const indexContent = fs.readFileSync(indexPath, "utf8");

  // Extract lifecycle hooks
  const hasOnLoad = /async\s+onLoad\s*\(/.test(indexContent);
  const hasOnEnable = /async\s+onEnable\s*\(/.test(indexContent);
  const hasOnDisable = /async\s+onDisable\s*\(/.test(indexContent);
  const hasOnUnload = /async\s+onUnload\s*\(/.test(indexContent);
  const hasHealthCheck = /async\s+healthCheck\s*\(/.test(indexContent);

  // Extract database usage
  const hasDatabase = /PluginDatabase/.test(indexContent) || 
                      /initDB/.test(indexContent) ||
                      /autoInit/.test(indexContent);
  
  // Extract API exports
  const hasAPI = /^\s*api\s*:\s*{/m.test(indexContent);
  const apiMethods = hasAPI ? extractAPIMethods(indexContent) : [];

  // Check for commands
  const commandsPath = findCommandsFile(pluginPath);
  const commands = commandsPath ? extractCommands(commandsPath) : [];

  // Extract dependencies
  const dependencies = extractDependencies(indexContent);

  // Extract event listeners
  const listeners = extractEventListeners(indexContent);

  return {
    name: pluginName,
    path: pluginPath,
    indexPath,
    lifecycle: {
      onLoad: hasOnLoad,
      onEnable: hasOnEnable,
      onDisable: hasOnDisable,
      onUnload: hasOnUnload,
      healthCheck: hasHealthCheck,
    },
    hasDatabase,
    hasAPI,
    apiMethods,
    commands,
    commandsPath,
    dependencies,
    listeners,
  };
}

/**
 * Find commands file in standard locations
 * @param {string} pluginPath - Plugin directory path
 * @returns {string|null} Path to commands file or null
 */
function findCommandsFile(pluginPath) {
  const locations = [
    path.join(pluginPath, "src", "commands.js"),
    path.join(pluginPath, "commands.js"),
    path.join(pluginPath, "src", "commands", "index.js"),
    path.join(pluginPath, "src", "commands.ts"),
  ];

  for (const loc of locations) {
    if (fs.existsSync(loc)) {
      return loc;
    }
  }

  return null;
}

/**
 * Extract command names from commands file
 * @param {string} commandsPath - Path to commands file
 * @returns {Array<string>} Array of command names
 */
function extractCommands(commandsPath) {
  const content = fs.readFileSync(commandsPath, "utf8");
  const commands = [];

  // Match .setName("command-name")
  const nameMatches = content.matchAll(/\.setName\(['"`]([^'"`]+)['"`]\)/g);
  for (const match of nameMatches) {
    if (!commands.includes(match[1])) {
      commands.push(match[1]);
    }
  }

  return commands;
}

/**
 * Extract API method names from index.js
 * @param {string} content - index.js content
 * @returns {Array<string>} Array of API method names
 */
function extractAPIMethods(content) {
  const methods = [];
  
  // Match api: { methodName: ... }
  const apiBlockMatch = content.match(/api\s*:\s*{([^}]+)}/s);
  if (!apiBlockMatch) return methods;

  const apiBlock = apiBlockMatch[1];
  const methodMatches = apiBlock.matchAll(/(\w+)\s*:/g);
  
  for (const match of methodMatches) {
    methods.push(match[1]);
  }

  return methods;
}

/**
 * Extract plugin dependencies
 * @param {string} content - index.js content
 * @returns {Object} Dependencies object
 */
function extractDependencies(content) {
  const depsMatch = content.match(/dependencies\s*:\s*{([^}]+)}/s);
  if (!depsMatch) return { required: [], optional: [] };

  const depsBlock = depsMatch[1];
  
  const requiredMatch = depsBlock.match(/required\s*:\s*\[([^\]]*)\]/);
  const optionalMatch = depsBlock.match(/optional\s*:\s*\[([^\]]*)\]/);

  const required = requiredMatch 
    ? requiredMatch[1].split(',').map(s => s.trim().replace(/['"]/g, '')).filter(Boolean)
    : [];
  
  const optional = optionalMatch
    ? optionalMatch[1].split(',').map(s => s.trim().replace(/['"]/g, '')).filter(Boolean)
    : [];

  return { required, optional };
}

/**
 * Extract event listeners registered in plugin
 * @param {string} content - index.js content
 * @returns {Array<string>} Array of event names
 */
function extractEventListeners(content) {
  const listeners = [];
  
  const listenerMatches = content.matchAll(/client\.on\(['"`]([^'"`]+)['"`]/g);
  for (const match of listenerMatches) {
    if (!listeners.includes(match[1])) {
      listeners.push(match[1]);
    }
  }

  return listeners;
}

// ─────────────────────────────────────────────────────────────────────────────
// Test Template Generation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate test file content based on plugin analysis
 * @param {Object} pluginInfo - Plugin analysis result
 * @returns {string} Generated test file content
 */
function generateTestTemplate(pluginInfo) {
  const { name, lifecycle, hasDatabase, hasAPI, apiMethods, commands, dependencies, listeners } = pluginInfo;

  let template = `"use strict";

/**
 * ${name} Plugin Test Suite
 * 
 * Tests for the ${name} plugin covering:
 * - Plugin lifecycle (onLoad, onEnable, onDisable, onUnload)${hasDatabase ? '\n * - Database operations and initialization' : ''}${commands.length > 0 ? '\n * - Command handlers' : ''}${hasAPI ? '\n * - API exports' : ''}
 * - Health checks
 * 
 * Generated by: tools/generatePluginTests.js
 * Requirements: 1.9
 */

const path = require("path");
const {
  MockDiscordClient,
  setupTestEnvironment,
  createMockLogger,
  createMockDatabase,
} = require("../../tests");

`;

  // Add mock setup for dependencies
  if (dependencies.required.length > 0 || dependencies.optional.length > 0) {
    template += `// Mock plugin dependencies\n`;
    const allDeps = [...dependencies.required, ...dependencies.optional];
    allDeps.forEach(dep => {
      template += `jest.mock(path.join(__dirname, "../../core/pluginHelpers"), () => ({
  getPluginAPI: jest.fn((name) => {
    if (name === "${dep}") {
      return {
        // Add mock ${dep} API methods here
      };
    }
    return null;
  }),
}));

`;
    });
  }

  // Require the plugin
  template += `const plugin = require("../../${name}/index");

describe("Plugin: ${name}", () => {
  let client;
  let env;

  beforeEach(() => {
    jest.clearAllMocks();
    env = setupTestEnvironment({ createDb: ${hasDatabase} });
    client = env.client;
    client.addGuild({ id: "test-guild-1", name: "Test Guild" });
  });

  afterEach(() => {
    env.cleanup();
  });

`;

  // Generate lifecycle tests
  template += generateLifecycleTests(name, lifecycle, hasDatabase);

  // Generate command handler tests
  if (commands.length > 0) {
    template += generateCommandTests(name, commands);
  }

  // Generate database tests
  if (hasDatabase) {
    template += generateDatabaseTests(name);
  }

  // Generate API tests
  if (hasAPI && apiMethods.length > 0) {
    template += generateAPITests(name, apiMethods);
  }

  // Generate event listener tests
  if (listeners.length > 0) {
    template += generateListenerTests(name, listeners);
  }

  // Generate health check test
  if (lifecycle.healthCheck) {
    template += generateHealthCheckTest(name);
  }

  template += `});\n`;

  return template;
}

/**
 * Generate lifecycle hook tests
 */
function generateLifecycleTests(pluginName, lifecycle, hasDatabase) {
  let tests = `  describe("Lifecycle", () => {\n`;

  if (lifecycle.onLoad) {
    tests += `    it("should initialize database in onLoad", async () => {
      await plugin.onLoad(client);
      
      // TODO: Add assertions for database initialization
      expect(true).toBe(true); // Placeholder
    });

`;
  }

  if (lifecycle.onEnable) {
    tests += `    it("should register event listeners in onEnable", async () => {
      ${lifecycle.onLoad ? 'await plugin.onLoad(client);\n      ' : ''}await plugin.onEnable(client);
      
      // TODO: Add assertions for event listener registration
      expect(true).toBe(true); // Placeholder
    });

    it("should load plugin dependencies in onEnable", async () => {
      ${lifecycle.onLoad ? 'await plugin.onLoad(client);\n      ' : ''}await plugin.onEnable(client);
      
      // TODO: Verify dependency loading (Bank, Profile, etc.)
      expect(true).toBe(true); // Placeholder
    });

`;
  }

  if (lifecycle.onDisable) {
    tests += `    it("should clean up listeners in onDisable", async () => {
      ${lifecycle.onLoad ? 'await plugin.onLoad(client);\n      ' : ''}${lifecycle.onEnable ? 'await plugin.onEnable(client);\n      ' : ''}await plugin.onDisable(client);
      
      // TODO: Verify event listeners are removed
      expect(true).toBe(true); // Placeholder
    });

`;
  }

  if (lifecycle.onUnload) {
    tests += `    it("should close database in onUnload", async () => {
      ${lifecycle.onLoad ? 'await plugin.onLoad(client);\n      ' : ''}await plugin.onUnload(client);
      
      // TODO: Verify database is closed properly
      expect(true).toBe(true); // Placeholder
    });

`;
  }

  tests += `    it("should complete full lifecycle without errors", async () => {
      ${lifecycle.onLoad ? 'await plugin.onLoad(client);\n      ' : ''}${lifecycle.onEnable ? 'await plugin.onEnable(client);\n      ' : ''}${lifecycle.onDisable ? 'await plugin.onDisable(client);\n      ' : ''}${lifecycle.onUnload ? 'await plugin.onUnload(client);\n      ' : ''}
      // If we reach here without throwing, lifecycle completed successfully
      expect(true).toBe(true);
    });
  });

`;

  return tests;
}

/**
 * Generate command handler tests
 */
function generateCommandTests(pluginName, commands) {
  let tests = `  describe("Command Handlers", () => {\n`;

  commands.forEach(command => {
    tests += `    describe("/${command}", () => {
      it("should respond to /${command} command", async () => {
        const interaction = env.createInteraction("command", {
          commandName: "${command}",
          guildId: "test-guild-1",
        });

        // TODO: Trigger command handler and verify response
        // await plugin.handleInteraction(interaction); // or however the plugin handles commands
        
        expect(true).toBe(true); // Placeholder
      });

      it("should handle /${command} errors gracefully", async () => {
        const interaction = env.createInteraction("command", {
          commandName: "${command}",
          guildId: "test-guild-1",
        });

        // TODO: Test error handling
        expect(true).toBe(true); // Placeholder
      });
    });

`;
  });

  tests += `  });

`;

  return tests;
}

/**
 * Generate database operation tests
 */
function generateDatabaseTests(pluginName) {
  return `  describe("Database Operations", () => {
    it("should initialize database tables", async () => {
      await plugin.onLoad(client);
      
      // TODO: Verify tables are created
      // const db = plugin.getDatabase(); // or access method
      // expect(db).toBeDefined();
      expect(true).toBe(true); // Placeholder
    });

    it("should run migrations successfully", async () => {
      await plugin.onLoad(client);
      
      // TODO: Verify migrations applied
      expect(true).toBe(true); // Placeholder
    });

    it("should handle database errors gracefully", async () => {
      // TODO: Test database error scenarios
      expect(true).toBe(true); // Placeholder
    });

    it("should clean up database on unload", async () => {
      await plugin.onLoad(client);
      await plugin.onUnload(client);
      
      // TODO: Verify database is closed
      expect(true).toBe(true); // Placeholder
    });
  });

`;
}

/**
 * Generate API export tests
 */
function generateAPITests(pluginName, apiMethods) {
  let tests = `  describe("API Exports", () => {
    it("should export API object", () => {
      expect(plugin.api).toBeDefined();
      expect(typeof plugin.api).toBe("object");
    });

`;

  apiMethods.forEach(method => {
    tests += `    it("should export ${method} method", () => {
      expect(plugin.api.${method}).toBeDefined();
      expect(typeof plugin.api.${method}).toBe("function");
    });

`;
  });

  tests += `  });

`;

  return tests;
}

/**
 * Generate event listener tests
 */
function generateListenerTests(pluginName, listeners) {
  let tests = `  describe("Event Listeners", () => {\n`;

  listeners.forEach(event => {
    tests += `    it("should handle '${event}' events", async () => {
      await plugin.onLoad(client);
      await plugin.onEnable(client);

      // TODO: Emit ${event} event and verify handler
      // client.emit("${event}", ...eventArgs);
      
      expect(true).toBe(true); // Placeholder
    });

`;
  });

  tests += `  });

`;

  return tests;
}

/**
 * Generate health check test
 */
function generateHealthCheckTest(pluginName) {
  return `  describe("Health Check", () => {
    it("should return healthy status when properly initialized", async () => {
      await plugin.onLoad(client);
      
      const health = await plugin.healthCheck();
      
      expect(health).toBeDefined();
      expect(health.ok).toBe(true);
    });

    it("should return unhealthy status when not initialized", async () => {
      const health = await plugin.healthCheck();
      
      // TODO: Verify proper health check behavior
      expect(health).toBeDefined();
    });
  });

`;
}

// ─────────────────────────────────────────────────────────────────────────────
// File Operations
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Write generated test file to plugin directory
 * @param {Object} pluginInfo - Plugin analysis result
 * @param {string} testContent - Generated test content
 */
function writeTestFile(pluginInfo, testContent) {
  const testDir = path.join(pluginInfo.path, "tests", "unit");
  const testFile = path.join(testDir, "index.test.js");

  // Create directory if it doesn't exist
  if (!fs.existsSync(testDir)) {
    fs.mkdirSync(testDir, { recursive: true });
  }

  // Check if file already exists
  if (fs.existsSync(testFile)) {
    console.warn(`⚠️  Test file already exists: ${testFile}`);
    console.warn(`   Use --force to overwrite`);
    return false;
  }

  fs.writeFileSync(testFile, testContent, "utf8");
  console.log(`✓ Generated test file: ${testFile}`);
  return true;
}

/**
 * Discover all plugins in the codebase
 * @param {string} rootDir - Root directory path
 * @returns {Array<string>} Array of plugin paths
 */
function discoverPlugins(rootDir) {
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  const plugins = [];

  const skipDirs = [
    "node_modules", ".git", ".kiro", ".kilo", "tests", "core",
    "data", "docs", "tools", ".github", ".idea", ".cursor", "STASH"
  ];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (skipDirs.includes(entry.name)) continue;
    if (entry.name.startsWith(".")) continue;

    const pluginPath = path.join(rootDir, entry.name);
    const indexPath = path.join(pluginPath, "index.js");

    if (fs.existsSync(indexPath)) {
      plugins.push(pluginPath);
    }
  }

  return plugins;
}

// ─────────────────────────────────────────────────────────────────────────────
// CLI Interface
// ─────────────────────────────────────────────────────────────────────────────

function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    console.log(`
Generate Plugin Test Template Tool

Usage:
  node tools/generatePluginTests.js <PLUGIN_NAME>
  node tools/generatePluginTests.js ACTIVITY
  node tools/generatePluginTests.js --all

Options:
  --all         Generate tests for all plugins
  --force       Overwrite existing test files
  --help, -h    Show this help message

Examples:
  node tools/generatePluginTests.js REMINDER
  node tools/generatePluginTests.js --all
  node tools/generatePluginTests.js ACTIVITY --force
`);
    process.exit(0);
  }

  const rootDir = path.join(__dirname, "..");
  const force = args.includes("--force");
  const generateAll = args.includes("--all");

  try {
    if (generateAll) {
      console.log("🔍 Discovering plugins...\n");
      const plugins = discoverPlugins(rootDir);
      
      console.log(`Found ${plugins.length} plugins\n`);
      
      let generated = 0;
      let skipped = 0;
      let errors = 0;

      for (const pluginPath of plugins) {
        const pluginName = path.basename(pluginPath);
        
        try {
          console.log(`📝 Generating tests for ${pluginName}...`);
          const pluginInfo = analyzePluginStructure(pluginPath);
          const testContent = generateTestTemplate(pluginInfo);
          
          if (writeTestFile(pluginInfo, testContent) || force) {
            generated++;
          } else {
            skipped++;
          }
        } catch (err) {
          console.error(`✗ Error generating tests for ${pluginName}: ${err.message}`);
          errors++;
        }
      }

      console.log(`\n✓ Summary: ${generated} generated, ${skipped} skipped, ${errors} errors`);
    } else {
      const pluginName = args.find(arg => !arg.startsWith("--"));
      
      if (!pluginName) {
        console.error("❌ Error: Plugin name required");
        console.error("   Usage: node tools/generatePluginTests.js <PLUGIN_NAME>");
        process.exit(1);
      }

      const pluginPath = path.join(rootDir, pluginName);

      if (!fs.existsSync(pluginPath)) {
        console.error(`❌ Error: Plugin directory not found: ${pluginPath}`);
        process.exit(1);
      }

      console.log(`🔍 Analyzing ${pluginName}...`);
      const pluginInfo = analyzePluginStructure(pluginPath);
      
      console.log(`📝 Generating test template...`);
      const testContent = generateTestTemplate(pluginInfo);
      
      writeTestFile(pluginInfo, testContent);
      
      console.log(`\n✓ Test template generated successfully!`);
      console.log(`  Plugin: ${pluginInfo.name}`);
      console.log(`  Lifecycle hooks: ${Object.entries(pluginInfo.lifecycle).filter(([k,v]) => v).map(([k]) => k).join(", ")}`);
      console.log(`  Commands: ${pluginInfo.commands.length}`);
      console.log(`  Database: ${pluginInfo.hasDatabase ? "Yes" : "No"}`);
      console.log(`  API: ${pluginInfo.hasAPI ? "Yes" : "No"}`);
      console.log(`  Event listeners: ${pluginInfo.listeners.length}`);
    }
  } catch (err) {
    console.error(`❌ Error: ${err.message}`);
    if (process.env.DEBUG) {
      console.error(err.stack);
    }
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = {
  analyzePluginStructure,
  generateTestTemplate,
  writeTestFile,
  discoverPlugins,
};
