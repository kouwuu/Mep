# Mep Bot Test Suite

This directory contains the comprehensive test infrastructure for the Mep Discord bot.

## Directory Structure

```
tests/
├── unit/              # Unit tests for individual modules and functions
├── integration/       # Integration tests for plugin interactions
├── fixtures/          # Test fixtures and mocks
│   ├── MockDiscordClient.js    # Mock Discord.js client
│   ├── MockInteraction.js      # Mock Discord interactions
│   └── MockDatabase.js         # Mock database utilities
├── testUtils.js       # Common test utilities and helpers
├── setup.js           # Jest global setup and custom matchers
└── README.md          # This file
```

## Test Categories

### Unit Tests (`tests/unit/`)
Unit tests verify individual modules, functions, and classes in isolation. They should:
- Test one component at a time
- Mock all external dependencies
- Run quickly (< 100ms per test)
- Focus on edge cases and error handling

**Location**: Place unit tests next to the code they test:
- Core module tests: `tests/unit/core/`
- Plugin tests: `tests/unit/plugins/<PLUGIN_NAME>/`

### Integration Tests (`tests/integration/`)
Integration tests verify how multiple components work together. They should:
- Test interactions between plugins
- Test event bus communication
- Test database operations with real SQLite
- Mock only external services (Discord API, external APIs)

### E2E Tests (`tests/e2e/`)
End-to-end tests verify complete user workflows. They should:
- Simulate complete Discord interactions
- Test full plugin lifecycle (load → enable → interaction → disable)
- Use realistic test data
- Run less frequently (CI/CD only)

## Test Fixtures

### MockDiscordClient
Simulates Discord.js Client for testing:
```javascript
const { MockDiscordClient } = require("../fixtures/MockDiscordClient");

const client = new MockDiscordClient();
const guild = client.addGuild({ id: "123", name: "Test Guild" });
const user = client.addUser({ id: "456", username: "TestUser" });
const member = client.addMember(guild.id, { userId: user.id });

// Verify events
client.simulateReady();
expect(client.wasEventEmitted("ready")).toBe(true);
```

### MockInteraction
Creates mock Discord interactions:
```javascript
const { createMockInteraction } = require("../fixtures/MockInteraction");

// Command interaction
const interaction = createMockInteraction("command", {
  commandName: "test",
  commandOptions: { name: "value" },
  user: { id: "123", username: "TestUser" },
});

await interaction.reply("Hello!");
expect(interaction.reply).toHaveBeenCalled();
expect(interaction).toHaveReplied();
```

### MockDatabase
In-memory SQLite database for testing:
```javascript
const { createMockDatabase } = require("../fixtures/MockDatabase");

const db = createMockDatabase();
db.createTable("users", "CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT)");
db.insert("users", { id: "123", name: "Test" });

expect(db.count("users")).toBe(1);
expect(db.exists("users", { id: "123" })).toBe(true);

db.close();
```

## Test Utilities

The `testUtils.js` module provides common helpers:

### setupTestEnvironment()
Creates a complete test environment:
```javascript
const { setupTestEnvironment } = require("../testUtils");

describe("My Plugin", () => {
  let env;

  beforeEach(() => {
    env = setupTestEnvironment({ createDb: true });
  });

  afterEach(() => {
    env.cleanup();
  });

  it("should work", () => {
    const interaction = env.createInteraction("command");
    // ... test code
  });
});
```

### waitFor()
Wait for async conditions:
```javascript
const { waitFor } = require("../testUtils");

await waitFor(() => someCondition === true, { timeout: 5000 });
```

### waitForEvent()
Wait for event emission:
```javascript
const { waitForEvent } = require("../testUtils");

const promise = waitForEvent(eventBus, "bank.transfer", 1000);
// ... trigger event
const data = await promise;
```

## Custom Jest Matchers

### toHaveBeenCalledWithArgs(expectedArgs)
Check if a mock was called with specific arguments:
```javascript
expect(mockFunction).toHaveBeenCalledWithArgs("arg1", "arg2");
```

### toHaveReplied()
Check if an interaction was replied to:
```javascript
expect(interaction).toHaveReplied();
```

### toHaveRepliedWith(text)
Check if an interaction reply contains text:
```javascript
expect(interaction).toHaveRepliedWith("Success");
```

### toHaveBeenDeferred()
Check if an interaction was deferred:
```javascript
expect(interaction).toHaveBeenDeferred();
```

### toHaveTable(tableName)
Check if a database has a table:
```javascript
expect(db).toHaveTable("users");
```

### toHaveRows(tableName, count)
Check if a table has rows:
```javascript
expect(db).toHaveRows("users", 5);
expect(db).toHaveRows("users"); // Any rows
```

## Running Tests

### All tests
```bash
npm test
```

### Unit tests only
```bash
npm run test:unit
```

### Integration tests only
```bash
npm run test:integration
```

### E2E tests only
```bash
npm run test:e2e
```

### Watch mode
```bash
npm test -- --watch
```

### With coverage
```bash
npm test -- --coverage
```

### Specific file
```bash
npm test -- tests/unit/core/loader.test.js
```

### Verbose output
```bash
TEST_VERBOSE=1 npm test
```

## Writing Tests

### Test Structure
Follow the AAA pattern: Arrange, Act, Assert
```javascript
describe("PluginManager", () => {
  describe("initialize", () => {
    it("should load plugins in dependency order", async () => {
      // Arrange
      const manager = new PluginManager({ rootDir: "./test-plugins" });
      const client = new MockDiscordClient();

      // Act
      await manager.initialize(client);

      // Assert
      expect(manager.plugins.size).toBe(3);
      expect(manager.loadOrder[0]).toBe("BANK");
    });
  });
});
```

### Test Naming
- Describe blocks: Component or module name
- It blocks: "should [behavior] when [condition]"
- Be descriptive and specific

### Best Practices
1. **Isolation**: Each test should be independent
2. **Fast**: Unit tests should run in milliseconds
3. **Deterministic**: Tests should always produce the same result
4. **Focused**: Test one thing per test
5. **Readable**: Tests are documentation
6. **Cleanup**: Always clean up resources (use afterEach)

### Mocking
Mock external dependencies, not internal logic:
```javascript
// ✓ Good: Mock external Discord API
const mockClient = new MockDiscordClient();

// ✗ Bad: Mock the function you're testing
const myFunction = jest.fn();
```

### Async Testing
Always await async operations:
```javascript
// ✓ Good
it("should load plugin", async () => {
  await manager.initialize(client);
  expect(manager.plugins.size).toBe(1);
});

// ✗ Bad
it("should load plugin", () => {
  manager.initialize(client); // Missing await!
  expect(manager.plugins.size).toBe(1); // Will fail
});
```

## Coverage Requirements

According to requirements:
- **Core modules** (loader, pluginManager, eventBus): **80%+ line coverage**
- **Plugin command handlers**: **75%+ coverage**
- **Plugin database operations**: **90%+ coverage**
- **Global coverage**: **80%+ lines, 70%+ functions, 60%+ branches**

Coverage thresholds are enforced in `jest.config.js`.

## CI/CD Integration

Tests run automatically on:
- Every push to main branch
- Every pull request
- Scheduled nightly builds

Coverage reports are uploaded to Codecov.

## Troubleshooting

### Tests hang
- Check for missing `await` on async functions
- Verify all event listeners are cleaned up
- Use `jest --detectOpenHandles` to find leaks

### Tests fail intermittently
- Check for race conditions in async code
- Ensure proper test isolation (no shared state)
- Use `waitFor` instead of fixed timeouts

### Coverage not updating
- Clear coverage cache: `rm -rf coverage`
- Ensure test files match patterns in jest.config.js
- Check that files aren't in coverage ignore list

## Contributing

When adding new tests:
1. Follow existing test structure
2. Add appropriate mocks if needed
3. Ensure tests are isolated and fast
4. Update this README if adding new utilities
5. Verify coverage meets thresholds

## Support

For questions about testing:
- See `docs/DEVELOPER_GUIDE.md`
- Check existing tests for examples
- Ask in the development Discord channel
