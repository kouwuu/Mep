"use strict";

/**
 * Core EventBus Test Suite
 * 
 * Tests the core/eventBus.js module which manages system-wide event communication:
 * - Event registration and emission
 * - Listener management (add, remove, clear)
 * - Event isolation between plugins
 * - Event statistics tracking
 * - Error handling in listeners
 * 
 * Requirements: 1.2 (80%+ line coverage for core modules)
 */

const path = require("path");
const {
  setupTestEnvironment,
  waitForEvent,
  createMockLogger,
  flushPromises,
} = require("../index");

// Mock dependencies
const mockMonitoring = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

jest.mock(path.join(__dirname, "../../core/monitoring"), () => ({
  monitoring: mockMonitoring,
}));

// Import after mocking
const { eventBus, SystemEventBus, Events } = require("../../core/eventBus");

describe("Core: EventBus", () => {
  let env;
  let testBus;

  beforeEach(() => {
    jest.clearAllMocks();
    env = setupTestEnvironment();
    
    // Create fresh event bus instance for each test
    testBus = new SystemEventBus();
  });

  afterEach(() => {
    // Remove all listeners to prevent memory leaks
    testBus.removeAllListeners();
    env.cleanup();
  });

  describe("SystemEventBus Construction", () => {
    it("should create a SystemEventBus instance", () => {
      expect(testBus).toBeInstanceOf(SystemEventBus);
      expect(testBus.eventStats).toBeInstanceOf(Map);
    });

    it("should set max listeners to 100", () => {
      expect(testBus.getMaxListeners()).toBe(100);
    });

    it("should initialize with empty event stats", () => {
      expect(testBus.eventStats.size).toBe(0);
    });

    it("should extend EventEmitter", () => {
      expect(typeof testBus.emit).toBe("function");
      expect(typeof testBus.on).toBe("function");
      expect(typeof testBus.off).toBe("function");
      expect(typeof testBus.removeAllListeners).toBe("function");
    });
  });

  describe("Events Registry", () => {
    it("should export Events object", () => {
      expect(Events).toBeDefined();
      expect(typeof Events).toBe("object");
    });

    it("should be frozen (immutable)", () => {
      expect(Object.isFrozen(Events)).toBe(true);
    });

    it("should contain known event types", () => {
      expect(Events.BANK_TRANSFER).toBe("bank.transfer");
      expect(Events.BANK_REWARD).toBe("bank.reward");
      expect(Events.PROFILE_VIEWED).toBe("profile.viewed");
      expect(Events.BADGE_EARNED).toBe("profile.badge_earned");
    });

    it("should contain system events", () => {
      expect(Events.PLUGIN_READY).toBe("system.plugin_ready");
      expect(Events.PLUGIN_ERROR).toBe("system.plugin_error");
    });

    it("should contain locket events", () => {
      expect(Events.LOCKET_PHOTO_SYNCED).toBe("locket.photo_synced");
    });

    it("should contain assistant events", () => {
      expect(Events.SERVER_MOOD_CHANGED).toBe("assistant.mood_changed");
    });

    it("should not allow modification of event constants", () => {
      expect(() => {
        Events.BANK_TRANSFER = "modified";
      }).toThrow();
    });

    it("should not allow adding new events", () => {
      expect(() => {
        Events.NEW_EVENT = "new.event";
      }).toThrow();
    });
  });

  describe("emit() - Event Emission", () => {
    it("should emit events successfully", () => {
      const listener = jest.fn();
      testBus.on(Events.BANK_TRANSFER, listener);

      const result = testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(result).toBe(true);
      expect(listener).toHaveBeenCalledWith({ amount: 100 });
    });

    it("should emit events without data", () => {
      const listener = jest.fn();
      testBus.on(Events.PLUGIN_READY, listener);

      testBus.emit(Events.PLUGIN_READY);

      expect(listener).toHaveBeenCalledWith({});
    });

    it("should track event statistics", () => {
      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      const stats = testBus.eventStats.get(Events.BANK_TRANSFER);
      expect(stats).toBeDefined();
      expect(stats.count).toBe(1);
      expect(stats.lastEmitted).toBeDefined();
      expect(typeof stats.lastEmitted).toBe("string");
    });

    it("should increment event count on multiple emits", () => {
      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      testBus.emit(Events.BANK_TRANSFER, { amount: 200 });
      testBus.emit(Events.BANK_TRANSFER, { amount: 300 });

      const stats = testBus.eventStats.get(Events.BANK_TRANSFER);
      expect(stats.count).toBe(3);
    });

    it("should update lastEmitted timestamp", async () => {
      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      const firstTimestamp = testBus.eventStats.get(Events.BANK_TRANSFER).lastEmitted;

      await new Promise(resolve => setTimeout(resolve, 10));

      testBus.emit(Events.BANK_TRANSFER, { amount: 200 });
      const secondTimestamp = testBus.eventStats.get(Events.BANK_TRANSFER).lastEmitted;

      expect(secondTimestamp).not.toBe(firstTimestamp);
    });

    it("should log debug message on emit", () => {
      const listener = jest.fn();
      testBus.on(Events.BANK_TRANSFER, listener);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(mockMonitoring.debug).toHaveBeenCalledWith(
        `Event emitted: ${Events.BANK_TRANSFER}`,
        {
          event: Events.BANK_TRANSFER,
          hasData: true,
          listeners: 1,
        }
      );
    });

    it("should warn when emitting unknown event", () => {
      const unknownEvent = "unknown.event";
      testBus.emit(unknownEvent, { test: "data" });

      expect(mockMonitoring.warn).toHaveBeenCalledWith(
        `[EventBus] Unknown event emitted: "${unknownEvent}". Add it to Events in eventBus.js.`,
        { event: unknownEvent }
      );
    });

    it("should still emit unknown events", () => {
      const listener = jest.fn();
      const unknownEvent = "unknown.event";
      testBus.on(unknownEvent, listener);

      testBus.emit(unknownEvent, { test: "data" });

      expect(listener).toHaveBeenCalledWith({ test: "data" });
    });

    it("should track listener count in debug log", () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const listener3 = jest.fn();
      
      testBus.on(Events.BANK_TRANSFER, listener1);
      testBus.on(Events.BANK_TRANSFER, listener2);
      testBus.on(Events.BANK_TRANSFER, listener3);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(mockMonitoring.debug).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ listeners: 3 })
      );
    });

    it("should return false when no listeners are registered", () => {
      const result = testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(result).toBe(false);
    });

    it("should return true when at least one listener is registered", () => {
      testBus.on(Events.BANK_TRANSFER, jest.fn());

      const result = testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(result).toBe(true);
    });
  });

  describe("on() - Event Listener Registration", () => {
    it("should register event listeners", () => {
      const listener = jest.fn();
      testBus.on(Events.BANK_TRANSFER, listener);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(listener).toHaveBeenCalledWith({ amount: 100 });
    });

    it("should support multiple listeners for same event", () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const listener3 = jest.fn();

      testBus.on(Events.BANK_TRANSFER, listener1);
      testBus.on(Events.BANK_TRANSFER, listener2);
      testBus.on(Events.BANK_TRANSFER, listener3);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(listener1).toHaveBeenCalledWith({ amount: 100 });
      expect(listener2).toHaveBeenCalledWith({ amount: 100 });
      expect(listener3).toHaveBeenCalledWith({ amount: 100 });
    });

    it("should wrap listener with error handling", async () => {
      const failingListener = jest.fn().mockRejectedValue(new Error("Listener failed"));
      testBus.on(Events.BANK_TRANSFER, failingListener);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      await flushPromises();

      expect(mockMonitoring.error).toHaveBeenCalledWith(
        `Event listener failed for ${Events.BANK_TRANSFER}`,
        {
          event: Events.BANK_TRANSFER,
          error: "Listener failed",
        }
      );
    });

    it("should not stop other listeners when one fails", async () => {
      const failingListener = jest.fn().mockRejectedValue(new Error("Listener failed"));
      const successListener = jest.fn().mockResolvedValue(undefined);

      testBus.on(Events.BANK_TRANSFER, failingListener);
      testBus.on(Events.BANK_TRANSFER, successListener);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      await flushPromises();

      expect(failingListener).toHaveBeenCalled();
      expect(successListener).toHaveBeenCalled();
    });

    it("should support async listeners", async () => {
      const asyncListener = jest.fn(async (data) => {
        await new Promise(resolve => setTimeout(resolve, 10));
        return data.amount * 2;
      });

      testBus.on(Events.BANK_TRANSFER, asyncListener);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      await flushPromises();

      expect(asyncListener).toHaveBeenCalledWith({ amount: 100 });
    });

    it("should support sync listeners", () => {
      const syncListener = jest.fn((data) => {
        return data.amount + 50;
      });

      testBus.on(Events.BANK_TRANSFER, syncListener);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(syncListener).toHaveBeenCalledWith({ amount: 100 });
    });

    it("should return EventEmitter for chaining", () => {
      const result = testBus.on(Events.BANK_TRANSFER, jest.fn());

      expect(result).toBe(testBus);
    });

    it("should allow registering same listener multiple times", () => {
      const listener = jest.fn();

      testBus.on(Events.BANK_TRANSFER, listener);
      testBus.on(Events.BANK_TRANSFER, listener);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(listener).toHaveBeenCalledTimes(2);
    });
  });

  describe("off() - Event Listener Removal", () => {
    it("should remove specific listener", () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();

      testBus.on(Events.BANK_TRANSFER, listener1);
      testBus.on(Events.BANK_TRANSFER, listener2);

      testBus.off(Events.BANK_TRANSFER, listener1);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(listener1).not.toHaveBeenCalled();
      expect(listener2).toHaveBeenCalled();
    });

    it("should not affect other listeners when removing one", () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const listener3 = jest.fn();

      testBus.on(Events.BANK_TRANSFER, listener1);
      testBus.on(Events.BANK_TRANSFER, listener2);
      testBus.on(Events.BANK_TRANSFER, listener3);

      testBus.off(Events.BANK_TRANSFER, listener2);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(listener1).toHaveBeenCalled();
      expect(listener2).not.toHaveBeenCalled();
      expect(listener3).toHaveBeenCalled();
    });

    it("should do nothing when removing non-existent listener", () => {
      const listener = jest.fn();
      testBus.on(Events.BANK_TRANSFER, listener);

      const nonExistentListener = jest.fn();
      testBus.off(Events.BANK_TRANSFER, nonExistentListener);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(listener).toHaveBeenCalled();
    });

    it("should return EventEmitter for chaining", () => {
      const listener = jest.fn();
      testBus.on(Events.BANK_TRANSFER, listener);

      const result = testBus.off(Events.BANK_TRANSFER, listener);

      expect(result).toBe(testBus);
    });
  });

  describe("removeAllListeners() - Clear All Listeners", () => {
    it("should remove all listeners for specific event", () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();

      testBus.on(Events.BANK_TRANSFER, listener1);
      testBus.on(Events.BANK_TRANSFER, listener2);

      testBus.removeAllListeners(Events.BANK_TRANSFER);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(listener1).not.toHaveBeenCalled();
      expect(listener2).not.toHaveBeenCalled();
    });

    it("should not affect listeners for other events", () => {
      const bankListener = jest.fn();
      const profileListener = jest.fn();

      testBus.on(Events.BANK_TRANSFER, bankListener);
      testBus.on(Events.PROFILE_VIEWED, profileListener);

      testBus.removeAllListeners(Events.BANK_TRANSFER);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      testBus.emit(Events.PROFILE_VIEWED, { userId: "123" });

      expect(bankListener).not.toHaveBeenCalled();
      expect(profileListener).toHaveBeenCalled();
    });

    it("should remove all listeners for all events when no event specified", () => {
      const bankListener = jest.fn();
      const profileListener = jest.fn();

      testBus.on(Events.BANK_TRANSFER, bankListener);
      testBus.on(Events.PROFILE_VIEWED, profileListener);

      testBus.removeAllListeners();

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      testBus.emit(Events.PROFILE_VIEWED, { userId: "123" });

      expect(bankListener).not.toHaveBeenCalled();
      expect(profileListener).not.toHaveBeenCalled();
    });

    it("should return EventEmitter for chaining", () => {
      const result = testBus.removeAllListeners(Events.BANK_TRANSFER);

      expect(result).toBe(testBus);
    });
  });

  describe("getStats() - Event Statistics", () => {
    it("should return stats for specific event", () => {
      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      testBus.emit(Events.BANK_TRANSFER, { amount: 200 });

      const stats = testBus.getStats(Events.BANK_TRANSFER);

      expect(stats).toBeDefined();
      expect(stats.count).toBe(2);
      expect(stats.lastEmitted).toBeDefined();
    });

    it("should return undefined for events that have not been emitted", () => {
      const stats = testBus.getStats(Events.BANK_TRANSFER);

      expect(stats).toBeUndefined();
    });

    it("should return all stats when no event specified", () => {
      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      testBus.emit(Events.PROFILE_VIEWED, { userId: "123" });
      testBus.emit(Events.BANK_TRANSFER, { amount: 200 });

      const allStats = testBus.getStats();

      expect(allStats).toBeDefined();
      expect(allStats[Events.BANK_TRANSFER]).toBeDefined();
      expect(allStats[Events.BANK_TRANSFER].count).toBe(2);
      expect(allStats[Events.PROFILE_VIEWED]).toBeDefined();
      expect(allStats[Events.PROFILE_VIEWED].count).toBe(1);
    });

    it("should return empty object when no events have been emitted", () => {
      const allStats = testBus.getStats();

      expect(allStats).toEqual({});
    });

    it("should track timestamp in ISO format", () => {
      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      const stats = testBus.getStats(Events.BANK_TRANSFER);

      expect(stats.lastEmitted).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });
  });

  describe("getEventNames() - List Active Events", () => {
    it("should return empty array when no listeners registered", () => {
      const eventNames = testBus.getEventNames();

      expect(eventNames).toEqual([]);
    });

    it("should return array of event names with listeners", () => {
      testBus.on(Events.BANK_TRANSFER, jest.fn());
      testBus.on(Events.PROFILE_VIEWED, jest.fn());
      testBus.on(Events.BADGE_EARNED, jest.fn());

      const eventNames = testBus.getEventNames();

      expect(eventNames).toHaveLength(3);
      expect(eventNames).toContain(Events.BANK_TRANSFER);
      expect(eventNames).toContain(Events.PROFILE_VIEWED);
      expect(eventNames).toContain(Events.BADGE_EARNED);
    });

    it("should not include events after all listeners removed", () => {
      testBus.on(Events.BANK_TRANSFER, jest.fn());
      testBus.on(Events.PROFILE_VIEWED, jest.fn());

      testBus.removeAllListeners(Events.BANK_TRANSFER);

      const eventNames = testBus.getEventNames();

      expect(eventNames).not.toContain(Events.BANK_TRANSFER);
      expect(eventNames).toContain(Events.PROFILE_VIEWED);
    });

    it("should include event only once even with multiple listeners", () => {
      testBus.on(Events.BANK_TRANSFER, jest.fn());
      testBus.on(Events.BANK_TRANSFER, jest.fn());
      testBus.on(Events.BANK_TRANSFER, jest.fn());

      const eventNames = testBus.getEventNames();

      const bankTransferCount = eventNames.filter(e => e === Events.BANK_TRANSFER).length;
      expect(bankTransferCount).toBe(1);
    });
  });

  describe("Event Isolation Between Plugins", () => {
    it("should maintain separate listener sets for different events", () => {
      const bankListener = jest.fn();
      const profileListener = jest.fn();

      testBus.on(Events.BANK_TRANSFER, bankListener);
      testBus.on(Events.PROFILE_VIEWED, profileListener);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });

      expect(bankListener).toHaveBeenCalledWith({ amount: 100 });
      expect(profileListener).not.toHaveBeenCalled();
    });

    it("should allow independent listener management per event", () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const listener3 = jest.fn();

      testBus.on(Events.BANK_TRANSFER, listener1);
      testBus.on(Events.PROFILE_VIEWED, listener2);
      testBus.on(Events.BADGE_EARNED, listener3);

      testBus.removeAllListeners(Events.PROFILE_VIEWED);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      testBus.emit(Events.PROFILE_VIEWED, { userId: "123" });
      testBus.emit(Events.BADGE_EARNED, { badgeId: "abc" });

      expect(listener1).toHaveBeenCalled();
      expect(listener2).not.toHaveBeenCalled();
      expect(listener3).toHaveBeenCalled();
    });

    it("should track statistics independently per event", () => {
      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      testBus.emit(Events.BANK_TRANSFER, { amount: 200 });
      testBus.emit(Events.PROFILE_VIEWED, { userId: "123" });

      const bankStats = testBus.getStats(Events.BANK_TRANSFER);
      const profileStats = testBus.getStats(Events.PROFILE_VIEWED);

      expect(bankStats.count).toBe(2);
      expect(profileStats.count).toBe(1);
    });

    it("should not interfere with other event listeners when one fails", async () => {
      const failingListener = jest.fn().mockRejectedValue(new Error("Plugin A failed"));
      const successListener = jest.fn().mockResolvedValue(undefined);

      testBus.on(Events.BANK_TRANSFER, failingListener);
      testBus.on(Events.PROFILE_VIEWED, successListener);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      testBus.emit(Events.PROFILE_VIEWED, { userId: "123" });

      await flushPromises();

      expect(failingListener).toHaveBeenCalled();
      expect(successListener).toHaveBeenCalled();
      expect(mockMonitoring.error).toHaveBeenCalledTimes(1);
    });
  });

  describe("Integration: Real-World Event Flow", () => {
    it("should handle bank transfer event flow", () => {
      const bankTransferListener = jest.fn();
      const rewardListener = jest.fn();

      testBus.on(Events.BANK_TRANSFER, bankTransferListener);
      testBus.on(Events.BANK_REWARD, rewardListener);

      testBus.emit(Events.BANK_TRANSFER, {
        from: "user1",
        to: "user2",
        amount: 500,
        guildId: "guild1",
      });

      expect(bankTransferListener).toHaveBeenCalledWith({
        from: "user1",
        to: "user2",
        amount: 500,
        guildId: "guild1",
      });

      expect(rewardListener).not.toHaveBeenCalled();
    });

    it("should handle profile badge earned event", () => {
      const badgeListener = jest.fn();

      testBus.on(Events.BADGE_EARNED, badgeListener);

      testBus.emit(Events.BADGE_EARNED, {
        userId: "user123",
        guildId: "guild456",
        badgeId: "badge_001",
        label: "First Transfer",
        icon: "🎖️",
        source: "BANK",
      });

      expect(badgeListener).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "user123",
          badgeId: "badge_001",
          source: "BANK",
        })
      );
    });

    it("should handle system plugin lifecycle events", () => {
      const readyListener = jest.fn();
      const errorListener = jest.fn();

      testBus.on(Events.PLUGIN_READY, readyListener);
      testBus.on(Events.PLUGIN_ERROR, errorListener);

      testBus.emit(Events.PLUGIN_READY, { pluginName: "BANK" });
      testBus.emit(Events.PLUGIN_ERROR, {
        pluginName: "PROFILE",
        error: "Database connection failed",
      });

      expect(readyListener).toHaveBeenCalledWith({ pluginName: "BANK" });
      expect(errorListener).toHaveBeenCalledWith({
        pluginName: "PROFILE",
        error: "Database connection failed",
      });
    });

    it("should support chaining multiple listener registrations", () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const listener3 = jest.fn();

      testBus
        .on(Events.BANK_TRANSFER, listener1)
        .on(Events.PROFILE_VIEWED, listener2)
        .on(Events.BADGE_EARNED, listener3);

      testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      testBus.emit(Events.PROFILE_VIEWED, { userId: "123" });
      testBus.emit(Events.BADGE_EARNED, { badgeId: "abc" });

      expect(listener1).toHaveBeenCalled();
      expect(listener2).toHaveBeenCalled();
      expect(listener3).toHaveBeenCalled();
    });
  });

  describe("Singleton Export", () => {
    it("should export singleton eventBus instance", () => {
      expect(eventBus).toBeInstanceOf(SystemEventBus);
    });

    it("should export SystemEventBus constructor", () => {
      expect(typeof SystemEventBus).toBe("function");
      const instance = new SystemEventBus();
      expect(instance).toBeInstanceOf(SystemEventBus);
    });

    it("should export Events constants", () => {
      expect(Events).toBeDefined();
      expect(Object.isFrozen(Events)).toBe(true);
    });
  });

  describe("Error Handling Edge Cases", () => {
    it("should handle listener that throws synchronously", () => {
      const throwingListener = jest.fn(() => {
        throw new Error("Sync error");
      });

      testBus.on(Events.BANK_TRANSFER, throwingListener);

      expect(() => {
        testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      }).not.toThrow();
    });

    it("should handle listener with no return value", () => {
      const voidListener = jest.fn();

      testBus.on(Events.BANK_TRANSFER, voidListener);

      expect(() => {
        testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      }).not.toThrow();

      expect(voidListener).toHaveBeenCalled();
    });

    it("should handle emitting to event with no listeners", () => {
      expect(() => {
        testBus.emit(Events.BANK_TRANSFER, { amount: 100 });
      }).not.toThrow();

      const stats = testBus.getStats(Events.BANK_TRANSFER);
      expect(stats.count).toBe(1);
    });

    it("should handle removing listener that was never added", () => {
      const neverAddedListener = jest.fn();

      expect(() => {
        testBus.off(Events.BANK_TRANSFER, neverAddedListener);
      }).not.toThrow();
    });

    it("should handle getting stats for non-existent event", () => {
      const stats = testBus.getStats("non.existent.event");

      expect(stats).toBeUndefined();
    });

    it("should handle null/undefined data in emit", () => {
      const listener = jest.fn();
      testBus.on(Events.BANK_TRANSFER, listener);

      testBus.emit(Events.BANK_TRANSFER, null);
      testBus.emit(Events.BANK_TRANSFER, undefined);

      expect(listener).toHaveBeenNthCalledWith(1, {});
      expect(listener).toHaveBeenNthCalledWith(2, {});
    });
  });

  describe("Listener Count Management", () => {
    it("should track listener count correctly", () => {
      expect(testBus.listenerCount(Events.BANK_TRANSFER)).toBe(0);

      const listener1 = jest.fn();
      const listener2 = jest.fn();

      testBus.on(Events.BANK_TRANSFER, listener1);
      expect(testBus.listenerCount(Events.BANK_TRANSFER)).toBe(1);

      testBus.on(Events.BANK_TRANSFER, listener2);
      expect(testBus.listenerCount(Events.BANK_TRANSFER)).toBe(2);
    });

    it("should decrement listener count on removal", () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();

      testBus.on(Events.BANK_TRANSFER, listener1);
      testBus.on(Events.BANK_TRANSFER, listener2);

      testBus.off(Events.BANK_TRANSFER, listener1);

      expect(testBus.listenerCount(Events.BANK_TRANSFER)).toBe(1);
    });

    it("should set listener count to 0 after removeAllListeners", () => {
      testBus.on(Events.BANK_TRANSFER, jest.fn());
      testBus.on(Events.BANK_TRANSFER, jest.fn());
      testBus.on(Events.BANK_TRANSFER, jest.fn());

      testBus.removeAllListeners(Events.BANK_TRANSFER);

      expect(testBus.listenerCount(Events.BANK_TRANSFER)).toBe(0);
    });

    it("should allow up to max listeners (100)", () => {
      for (let i = 0; i < 100; i++) {
        testBus.on(Events.BANK_TRANSFER, jest.fn());
      }

      expect(testBus.listenerCount(Events.BANK_TRANSFER)).toBe(100);
    });
  });
});

