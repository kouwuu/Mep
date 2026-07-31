"use strict";

/**
 * MockInteraction - Factory for creating test Discord.js interaction objects
 * 
 * Supports all interaction types:
 * - Slash commands (ChatInputCommandInteraction)
 * - Buttons (ButtonInteraction)
 * - Select menus (SelectMenuInteraction)
 * - Context menus (ContextMenuInteraction)
 * - Modals (ModalSubmitInteraction)
 * 
 * All reply methods are mocked with jest.fn() for verification
 * 
 * @module MockInteraction
 */

/**
 * Create a mock ChatInputCommandInteraction (slash command)
 * @param {Object} options - Override options
 * @returns {Object} Mock interaction object
 */
function createMockCommandInteraction(options = {}) {
  const interaction = {
    type: 2, // APPLICATION_COMMAND
    commandName: options.commandName || "test",
    commandType: options.commandType || 1, // CHAT_INPUT
    id: options.id || `interaction-${Date.now()}`,
    applicationId: options.applicationId || "app-123",
    channelId: options.channelId || "channel-123",
    guildId: options.guildId || "guild-123",
    
    user: options.user || {
      id: "user-123",
      username: "TestUser",
      discriminator: "0000",
      tag: "TestUser#0000",
      bot: false,
    },

    member: options.member || {
      id: options.user?.id || "user-123",
      user: options.user || {
        id: "user-123",
        username: "TestUser",
        discriminator: "0000",
        tag: "TestUser#0000",
      },
      roles: {
        cache: new Map(),
      },
      permissions: options.permissions || {
        has: jest.fn(() => false),
      },
      nickname: null,
    },

    guild: options.guild || {
      id: options.guildId || "guild-123",
      name: "Test Guild",
      ownerId: "owner-123",
    },

    channel: options.channel || {
      id: options.channelId || "channel-123",
      type: 0, // GUILD_TEXT
      name: "test-channel",
    },

    options: {
      getString: jest.fn((name) => options.commandOptions?.[name] || null),
      getInteger: jest.fn((name) => options.commandOptions?.[name] || null),
      getNumber: jest.fn((name) => options.commandOptions?.[name] || null),
      getBoolean: jest.fn((name) => options.commandOptions?.[name] || false),
      getUser: jest.fn((name) => options.commandOptions?.[name] || null),
      getMember: jest.fn((name) => options.commandOptions?.[name] || null),
      getChannel: jest.fn((name) => options.commandOptions?.[name] || null),
      getRole: jest.fn((name) => options.commandOptions?.[name] || null),
      getMentionable: jest.fn((name) => options.commandOptions?.[name] || null),
      getAttachment: jest.fn((name) => options.commandOptions?.[name] || null),
      getSubcommand: jest.fn(() => options.subcommand || null),
      getSubcommandGroup: jest.fn(() => options.subcommandGroup || null),
      get: jest.fn((name) => options.commandOptions?.[name] || null),
      data: options.commandOptions || {},
    },

    // Reply methods
    replied: false,
    deferred: false,
    ephemeral: false,

    reply: jest.fn(async (content) => {
      interaction.replied = true;
      if (typeof content === "object" && content.ephemeral) {
        interaction.ephemeral = true;
      }
      return {
        id: `message-${Date.now()}`,
        content: typeof content === "string" ? content : content.content,
        embeds: content.embeds || [],
        components: content.components || [],
      };
    }),

    deferReply: jest.fn(async (options = {}) => {
      interaction.deferred = true;
      if (options.ephemeral) {
        interaction.ephemeral = true;
      }
      return;
    }),

    editReply: jest.fn(async (content) => {
      if (!interaction.deferred && !interaction.replied) {
        throw new Error("Interaction not deferred or replied to");
      }
      return {
        id: `message-${Date.now()}`,
        content: typeof content === "string" ? content : content.content,
        embeds: content.embeds || [],
        components: content.components || [],
      };
    }),

    followUp: jest.fn(async (content) => {
      if (!interaction.replied && !interaction.deferred) {
        throw new Error("Interaction not replied or deferred");
      }
      return {
        id: `message-${Date.now()}`,
        content: typeof content === "string" ? content : content.content,
        embeds: content.embeds || [],
        components: content.components || [],
      };
    }),

    deleteReply: jest.fn(async () => {
      return;
    }),

    fetchReply: jest.fn(async () => {
      return {
        id: `message-${Date.now()}`,
        content: "Mocked reply",
      };
    }),

    // Utility
    isCommand: () => true,
    isChatInputCommand: () => true,
    isButton: () => false,
    isSelectMenu: () => false,
    isModalSubmit: () => false,
    isContextMenuCommand: () => false,

    ...options.overrides,
  };

  return interaction;
}

/**
 * Create a mock ButtonInteraction
 * @param {Object} options - Override options
 * @returns {Object} Mock interaction object
 */
function createMockButtonInteraction(options = {}) {
  const interaction = createMockCommandInteraction({
    ...options,
    commandName: undefined,
  });

  interaction.type = 3; // MESSAGE_COMPONENT
  interaction.componentType = 2; // BUTTON
  interaction.customId = options.customId || "test-button";
  interaction.message = options.message || {
    id: "message-123",
    content: "Test message",
  };

  interaction.isCommand = () => false;
  interaction.isChatInputCommand = () => false;
  interaction.isButton = () => true;

  interaction.update = jest.fn(async (content) => {
    return {
      id: interaction.message.id,
      content: typeof content === "string" ? content : content.content,
      embeds: content.embeds || [],
      components: content.components || [],
    };
  });

  return interaction;
}

/**
 * Create a mock SelectMenuInteraction
 * @param {Object} options - Override options
 * @returns {Object} Mock interaction object
 */
function createMockSelectMenuInteraction(options = {}) {
  const interaction = createMockCommandInteraction({
    ...options,
    commandName: undefined,
  });

  interaction.type = 3; // MESSAGE_COMPONENT
  interaction.componentType = 3; // SELECT_MENU
  interaction.customId = options.customId || "test-select";
  interaction.values = options.values || [];
  interaction.message = options.message || {
    id: "message-123",
    content: "Test message",
  };

  interaction.isCommand = () => false;
  interaction.isChatInputCommand = () => false;
  interaction.isSelectMenu = () => true;

  interaction.update = jest.fn(async (content) => {
    return {
      id: interaction.message.id,
      content: typeof content === "string" ? content : content.content,
      embeds: content.embeds || [],
      components: content.components || [],
    };
  });

  return interaction;
}

/**
 * Create a mock ContextMenuInteraction
 * @param {Object} options - Override options
 * @returns {Object} Mock interaction object
 */
function createMockContextMenuInteraction(options = {}) {
  const interaction = createMockCommandInteraction(options);
  
  interaction.commandType = options.commandType || 2; // USER command (2) or MESSAGE command (3)
  interaction.isContextMenuCommand = () => true;
  interaction.isChatInputCommand = () => false;

  if (interaction.commandType === 2) {
    // USER context menu
    interaction.targetUser = options.targetUser || interaction.user;
    interaction.targetMember = options.targetMember || interaction.member;
  } else if (interaction.commandType === 3) {
    // MESSAGE context menu
    interaction.targetMessage = options.targetMessage || {
      id: "message-123",
      content: "Target message",
      author: interaction.user,
    };
  }

  return interaction;
}

/**
 * Create a mock ModalSubmitInteraction
 * @param {Object} options - Override options
 * @returns {Object} Mock interaction object
 */
function createMockModalSubmitInteraction(options = {}) {
  const interaction = createMockCommandInteraction({
    ...options,
    commandName: undefined,
  });

  interaction.type = 5; // MODAL_SUBMIT
  interaction.customId = options.customId || "test-modal";
  interaction.fields = {
    getTextInputValue: jest.fn((customId) => options.modalFields?.[customId] || ""),
    fields: new Map(Object.entries(options.modalFields || {})),
  };

  interaction.isCommand = () => false;
  interaction.isChatInputCommand = () => false;
  interaction.isModalSubmit = () => true;

  return interaction;
}

/**
 * Main factory function - creates the appropriate interaction type
 * @param {string} type - Type of interaction: 'command', 'button', 'select', 'context', 'modal'
 * @param {Object} options - Override options
 * @returns {Object} Mock interaction object
 */
function createMockInteraction(type = "command", options = {}) {
  switch (type) {
    case "command":
      return createMockCommandInteraction(options);
    case "button":
      return createMockButtonInteraction(options);
    case "select":
      return createMockSelectMenuInteraction(options);
    case "context":
      return createMockContextMenuInteraction(options);
    case "modal":
      return createMockModalSubmitInteraction(options);
    default:
      throw new Error(`Unknown interaction type: ${type}`);
  }
}

module.exports = {
  createMockInteraction,
  createMockCommandInteraction,
  createMockButtonInteraction,
  createMockSelectMenuInteraction,
  createMockContextMenuInteraction,
  createMockModalSubmitInteraction,
};
