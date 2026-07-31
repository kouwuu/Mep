"use strict";

/**
 * Test Infrastructure Validation
 * 
 * Verifies that the test infrastructure itself is working correctly.
 * This test ensures all fixtures, mocks, and utilities are functional.
 */

const {
  MockDiscordClient,
  createMockInteraction,
  createMockDatabase,
  setupTestEnvironment,
  waitFor,
  createMockLogger,
} = require("../index");

describe("Test Infrastructure", () => {
  describe("MockDiscordClient", () => {
    let client;

    beforeEach(() => {
      client = new MockDiscordClient();
    });

    afterEach(() => {
      client.cleanup();
    });

    it("should create a mock Discord client", () => {
      expect(client).toBeDefined();
      expect(client.user).toBeDefined();
      expect(client.user.id).toBe("123456789012345678");
      expect(client.guilds.cache).toBeInstanceOf(Map);
    });

    it("should add guilds to the client", () => {
      const guild = client.addGuild({ id: "test-guild", name: "Test Guild" });
      
      expect(guild.id).toBe("test-guild");
      expect(guild.name).toBe("Test Guild");
      expect(client.guilds.cache.get("test-guild")).toBe(guild);
    });

    it("should add users to the client", () => {
      const user = client.addUser({ id: "test-user", username: "TestUser" });
      
      expect(user.id).toBe("test-user");
      expect(user.username).toBe("TestUser");
      expect(client.users.cache.get("test-user")).toBe(user);
    });

    it("should track emitted events", () => {
      client.emit("ready");
      client.emit("messageCreate", { content: "test" });
      
      expect(client.wasEventEmitted("ready")).toBe(true);
      expect(client.wasEventEmitted("messageCreate")).toBe(true);
      expect(client.wasEventEmitted("notEmitted")).toBe(false);
      
      const readyEvents = client.getEmittedEventsByName("ready");
      expect(readyEvents).toHaveLength(1);
    });

    it("should clear emitted events", () => {
      client.emit("ready");
      expect(client.getEmittedEvents()).toHaveLength(1);
      
      client.clearEmittedEvents();
      expect(client.getEmittedEvents()).toHaveLength(0);
    });
  });

  describe("MockInteraction", () => {
    it("should create a command interaction", () => {
      const interaction = createMockInteraction("command", {
        commandName: "test",
        user: { id: "123", username: "TestUser" },
      });

      expect(interaction.commandName).toBe("test");
      expect(interaction.user.id).toBe("123");
      expect(interaction.isChatInputCommand()).toBe(true);
      expect(interaction.isButton()).toBe(false);
    });

    it("should create a button interaction", () => {
      const interaction = createMockInteraction("button", {
        customId: "test-button",
      });

      expect(interaction.customId).toBe("test-button");
      expect(interaction.isButton()).toBe(true);
      expect(interaction.isChatInputCommand()).toBe(false);
    });

    it("should mock reply methods", async () => {
      const interaction = createMockInteraction("command");

      await interaction.reply("Test message");
      expect(interaction.reply).toHaveBeenCalled();
      expect(interaction.replied).toBe(true);
    });

    it("should mock deferReply", async () => {
      const interaction = createMockInteraction("command");

      await interaction.deferReply({ ephemeral: true });
      expect(interaction.deferReply).toHaveBeenCalled();
      expect(interaction.deferred).toBe(true);
      expect(interaction.ephemeral).toBe(true);
    });

    it("should support command options", () => {
      const interaction = createMockInteraction("command", {
        commandOptions: {
          name: "value",
          amount: 100,
        },
      });

      expect(interaction.options.getString("name")).toBe("value");
      expect(interaction.options.getInteger("amount")).toBe(100);
    });
  });

  describe("MockDatabase", () => {
    let db;

    beforeEach(() => {
      db = createMockDatabase({ name: "test-db" });
    });

    afterEach(() => {
      db.close();
    });

    it("should create an in-memory database", () => {
      expect(db).toBeDefined();
      expect(db.name).toBe("test-db");
    });

    it("should create tables", () => {
      db.createTable(
        "users",
        "CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT)"
      );

      const tables = db.getTables();
      expect(tables).toContain("users");
    });

    it("should insert data", () => {
      db.createTable(
        "users",
        "CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT)"
      );
      
      db.insert("users", { id: "1", name: "Test User" });
      
      const count = db.count("users");
      expect(count).toBe(1);
    });

    it("should query data", () => {
      db.createTable(
        "users",
        "CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT)"
      );
      db.insert("users", { id: "1", name: "Test User" });

      const user = db.get("SELECT * FROM users WHERE id = ?", ["1"]);
      expect(user).toBeDefined();
      expect(user.name).toBe("Test User");
    });

    it("should check if rows exist", () => {
      db.createTable(
        "users",
        "CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT)"
      );
      db.insert("users", { id: "1", name: "Test User" });

      expect(db.exists("users", { id: "1" })).toBe(true);
      expect(db.exists("users", { id: "2" })).toBe(false);
    });

    it("should truncate tables", () => {
      db.createTable(
        "users",
        "CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT)"
      );
      db.insert("users", [
        { id: "1", name: "User 1" },
        { id: "2", name: "User 2" },
      ]);

      expect(db.count("users")).toBe(2);
      
      db.truncate("users");
      expect(db.count("users")).toBe(0);
    });
  });

  describe("setupTestEnvironment", () => {
    it("should create a complete test environment", () => {
      const env = setupTestEnvironment({ createDb: true });

      expect(env.client).toBeInstanceOf(MockDiscordClient);
      expect(env.db).toBeDefined();
      expect(typeof env.createInteraction).toBe("function");
      expect(typeof env.cleanup).toBe("function");

      env.cleanup();
    });

    it("should create interactions with guild context", () => {
      const env = setupTestEnvironment();
      env.client.addGuild({ id: "test-guild" });

      const interaction = env.createInteraction("command");
      expect(interaction).toBeDefined();

      env.cleanup();
    });
  });

  describe("waitFor utility", () => {
    it("should wait for condition to be true", async () => {
      let value = false;
      setTimeout(() => { value = true; }, 100);

      await waitFor(() => value === true, { timeout: 1000 });
      expect(value).toBe(true);
    });

    it("should timeout if condition not met", async () => {
      await expect(
        waitFor(() => false, { timeout: 100 })
      ).rejects.toThrow("waitFor timeout");
    });
  });

  describe("createMockLogger", () => {
    it("should create a mock logger", () => {
      const logger = createMockLogger();

      logger.info("Test message", { meta: "data" });
      logger.error("Error message");

      expect(logger.info).toHaveBeenCalled();
      expect(logger.error).toHaveBeenCalled();

      const messages = logger.getMessages();
      expect(messages.info).toHaveLength(1);
      expect(messages.error).toHaveLength(1);
      expect(messages.info[0].msg).toBe("Test message");
    });

    it("should clear messages", () => {
      const logger = createMockLogger();

      logger.info("Test");
      expect(logger.getMessages().info).toHaveLength(1);

      logger.clear();
      expect(logger.getMessages().info).toHaveLength(0);
    });
  });

  describe("Custom Jest Matchers", () => {
    it("should use toHaveReplied matcher", async () => {
      const interaction = createMockInteraction("command");
      
      await interaction.reply("Test");
      expect(interaction).toHaveReplied();
    });

    it("should use toHaveRepliedWith matcher", async () => {
      const interaction = createMockInteraction("command");
      
      await interaction.reply("Success message");
      expect(interaction).toHaveRepliedWith("Success");
    });

    it("should use toHaveBeenDeferred matcher", async () => {
      const interaction = createMockInteraction("command");
      
      await interaction.deferReply();
      expect(interaction).toHaveBeenDeferred();
    });

    it("should use toHaveTable matcher", () => {
      const db = createMockDatabase();
      db.createTable("users", "CREATE TABLE users (id TEXT)");
      
      expect(db).toHaveTable("users");
      
      db.close();
    });

    it("should use toHaveRows matcher", () => {
      const db = createMockDatabase();
      db.createTable("users", "CREATE TABLE users (id TEXT)");
      db.insert("users", [{ id: "1" }, { id: "2" }]);
      
      expect(db).toHaveRows("users", 2);
      expect(db).toHaveRows("users"); // Any rows
      
      db.close();
    });
  });
});
