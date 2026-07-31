"use strict";

const { EventEmitter } = require("events");

/**
 * MockDiscordClient - A test fixture for simulating Discord.js Client behavior
 * 
 * Provides a minimal Discord client mock with:
 * - Event handling (on/emit methods)
 * - Guilds cache simulation
 * - User objects
 * - Test event emission and verification
 * 
 * @class MockDiscordClient
 * @extends {EventEmitter}
 */
class MockDiscordClient extends EventEmitter {
  constructor(options = {}) {
    super();
    
    this.user = options.user || {
      id: "123456789012345678",
      username: "TestBot",
      discriminator: "0000",
      bot: true,
      tag: "TestBot#0000",
    };

    this.guilds = {
      cache: new Map(),
      fetch: jest.fn(async (guildId) => {
        const guild = this.guilds.cache.get(guildId);
        if (!guild) throw new Error(`Guild ${guildId} not found`);
        return guild;
      }),
    };

    this.channels = {
      cache: new Map(),
      fetch: jest.fn(async (channelId) => {
        const channel = this.channels.cache.get(channelId);
        if (!channel) throw new Error(`Channel ${channelId} not found`);
        return channel;
      }),
    };

    this.users = {
      cache: new Map(),
      fetch: jest.fn(async (userId) => {
        const user = this.users.cache.get(userId);
        if (!user) throw new Error(`User ${userId} not found`);
        return user;
      }),
    };

    // Track emitted events for verification
    this._emittedEvents = [];
    
    // Wrap emit to track events
    const originalEmit = this.emit.bind(this);
    this.emit = (event, ...args) => {
      this._emittedEvents.push({ event, args, timestamp: Date.now() });
      return originalEmit(event, ...args);
    };
  }

  /**
   * Add a mock guild to the client
   * @param {Object} guildData - Guild data override
   * @returns {Object} The created guild object
   */
  addGuild(guildData = {}) {
    const guild = {
      id: guildData.id || `guild-${this.guilds.cache.size + 1}`,
      name: guildData.name || `Test Guild ${this.guilds.cache.size + 1}`,
      ownerId: guildData.ownerId || "owner-123",
      members: {
        cache: new Map(),
        fetch: jest.fn(async (userId) => {
          const member = guild.members.cache.get(userId);
          if (!member) throw new Error(`Member ${userId} not found in guild ${guild.id}`);
          return member;
        }),
      },
      channels: {
        cache: new Map(),
        fetch: jest.fn(async (channelId) => {
          const channel = guild.channels.cache.get(channelId);
          if (!channel) throw new Error(`Channel ${channelId} not found in guild ${guild.id}`);
          return channel;
        }),
      },
      roles: {
        cache: new Map(),
        fetch: jest.fn(async (roleId) => {
          const role = guild.roles.cache.get(roleId);
          if (!role) throw new Error(`Role ${roleId} not found`);
          return role;
        }),
      },
      ...guildData,
    };

    this.guilds.cache.set(guild.id, guild);
    return guild;
  }

  /**
   * Add a mock user to the client
   * @param {Object} userData - User data override
   * @returns {Object} The created user object
   */
  addUser(userData = {}) {
    const user = {
      id: userData.id || `user-${this.users.cache.size + 1}`,
      username: userData.username || `TestUser${this.users.cache.size + 1}`,
      discriminator: userData.discriminator || "0000",
      bot: userData.bot || false,
      tag: userData.tag || `TestUser${this.users.cache.size + 1}#0000`,
      ...userData,
    };

    this.users.cache.set(user.id, user);
    return user;
  }

  /**
   * Add a mock channel to a guild or client
   * @param {string} guildId - Guild ID (optional, null for DM channels)
   * @param {Object} channelData - Channel data override
   * @returns {Object} The created channel object
   */
  addChannel(guildId, channelData = {}) {
    const channel = {
      id: channelData.id || `channel-${this.channels.cache.size + 1}`,
      type: channelData.type || 0, // 0 = GUILD_TEXT
      name: channelData.name || `test-channel-${this.channels.cache.size + 1}`,
      guildId: guildId,
      send: jest.fn(async (content) => {
        return {
          id: `message-${Date.now()}`,
          content: typeof content === "string" ? content : content.content,
          embeds: content.embeds || [],
          channelId: channel.id,
        };
      }),
      ...channelData,
    };

    this.channels.cache.set(channel.id, channel);
    
    if (guildId) {
      const guild = this.guilds.cache.get(guildId);
      if (guild) {
        guild.channels.cache.set(channel.id, channel);
      }
    }

    return channel;
  }

  /**
   * Add a mock member to a guild
   * @param {string} guildId - Guild ID
   * @param {Object} memberData - Member data override
   * @returns {Object} The created member object
   */
  addMember(guildId, memberData = {}) {
    const guild = this.guilds.cache.get(guildId);
    if (!guild) {
      throw new Error(`Guild ${guildId} not found. Add the guild first.`);
    }

    const userId = memberData.userId || memberData.id || `user-${guild.members.cache.size + 1}`;
    const user = this.users.cache.get(userId) || this.addUser({ id: userId });

    const member = {
      id: userId,
      user: user,
      guild: guild,
      guildId: guildId,
      nickname: memberData.nickname || null,
      roles: {
        cache: new Map(),
        add: jest.fn(),
        remove: jest.fn(),
      },
      permissions: memberData.permissions || {
        has: jest.fn(() => false),
      },
      joinedAt: memberData.joinedAt || new Date(),
      ...memberData,
    };

    guild.members.cache.set(userId, member);
    return member;
  }

  /**
   * Get all events emitted during tests
   * @returns {Array} Array of emitted events with metadata
   */
  getEmittedEvents() {
    return this._emittedEvents;
  }

  /**
   * Get emitted events filtered by event name
   * @param {string} eventName - Name of the event to filter
   * @returns {Array} Array of matching events
   */
  getEmittedEventsByName(eventName) {
    return this._emittedEvents.filter((e) => e.event === eventName);
  }

  /**
   * Clear emitted events tracking
   */
  clearEmittedEvents() {
    this._emittedEvents = [];
  }

  /**
   * Verify that an event was emitted
   * @param {string} eventName - Name of the event
   * @returns {boolean} True if the event was emitted
   */
  wasEventEmitted(eventName) {
    return this._emittedEvents.some((e) => e.event === eventName);
  }

  /**
   * Simulate the client being ready
   */
  simulateReady() {
    this.emit("ready");
  }

  /**
   * Clean up - remove all listeners and caches
   */
  cleanup() {
    this.removeAllListeners();
    this.guilds.cache.clear();
    this.channels.cache.clear();
    this.users.cache.clear();
    this._emittedEvents = [];
  }
}

module.exports = { MockDiscordClient };
