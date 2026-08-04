const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  EmbedBuilder,
  PermissionFlagsBits,
} = require("discord.js");
const { t } = require("../../core/i18n");
const { isExempt, isBotDeveloper } = require("../../core/permissions");
const dbApi = require("./database");
const C = require("../constants");

// ---------- helpers ----------

function isAdmin(interaction) {
  return (
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
    isBotDeveloper(interaction.user.id) ||
    isExempt(interaction.member)
  );
}

function denyNotAdmin(interaction, guildId) {
  return interaction.reply({
    content: t(guildId, "responder.error.admin_only"),
    ephemeral: true,
  });
}

function getMaxResponders(guildOwnerId) {
  // TODO: Add premium membership check here when implemented
  // For now: Free = 3, Premium = 15, Dev = 50
  if (isBotDeveloper(guildOwnerId)) {
    return C.MAX_RESPONDERS_DEV;
  }
  // When premium system is added:
  // if (isPremiumGuild(guildId)) return C.MAX_RESPONDERS_PREMIUM;
  return C.MAX_RESPONDERS_FREE;
}

function getUpgradeMessage(guildId, guildOwnerId) {
  // Not needed anymore - message is merged into max_reached locale string
  return "";
}

function matchModeLabel(mode) {
  return { exact: "exact", contains: "contains", startswith: "startswith" }[mode] || mode;
}

function buildResponderSelect(customId, responders, placeholder) {
  return new StringSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(placeholder)
    .addOptions(
      responders.slice(0, 25).map((r) => ({
        label: r.trigger.slice(0, 90),
        description: `${matchModeLabel(r.matchmode)} · ${r.reply.slice(0, 50)}`,
        value: String(r.id),
      }))
    );
}

function configEmbed(guildId, responder) {
  return new EmbedBuilder()
    .setColor(C.EMBED_COLOR)
    .setTitle(t(guildId, "responder.config.title", { trigger: responder.trigger }))
    .addFields(
      { name: t(guildId, "responder.field.trigger"), value: responder.trigger },
      { name: t(guildId, "responder.field.reply"), value: responder.reply.slice(0, 1024) },
      { name: t(guildId, "responder.field.matchmode"), value: matchModeLabel(responder.matchmode) }
    );
}

function configButtons(id) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${C.CUSTOM_ID.CONFIG_EDIT_TRIGGER}:${id}`)
      .setLabel("edit trigger")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${C.CUSTOM_ID.CONFIG_EDIT_REPLY}:${id}`)
      .setLabel("edit reply")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${C.CUSTOM_ID.CONFIG_EDIT_MATCHMODE}:${id}`)
      .setLabel("edit matchmode")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(C.CUSTOM_ID.CONFIG_BACK)
      .setLabel("back")
      .setStyle(ButtonStyle.Primary)
  );
}

// ---------- slash command ----------

async function handleSlashCommand(interaction) {
  if (interaction.commandName !== "responder") return;
  const guildId = interaction.guildId;
  const sub = interaction.options.getSubcommand();

  if (!isAdmin(interaction)) return denyNotAdmin(interaction, guildId);

  if (sub === "add") return handleAdd(interaction, guildId);
  if (sub === "remove") return handleRemoveList(interaction, guildId);
  if (sub === "config") return handleConfigList(interaction, guildId);
  if (sub === "reset") return handleResetPrompt(interaction, guildId);
}

async function handleAdd(interaction, guildId) {
  const trigger = interaction.options.getString("trigger").trim();
  const matchmode = interaction.options.getString("matchmode");

  const maxResponders = getMaxResponders(interaction.guild.ownerId);
  if (dbApi.countResponders(guildId) >= maxResponders) {
    return interaction.reply({
      content: t(guildId, "responder.error.max_reached", { max: maxResponders, premium: C.MAX_RESPONDERS_PREMIUM }),
      ephemeral: true,
    });
  }

  const modal = new ModalBuilder()
    .setCustomId(`${C.CUSTOM_ID.ADD_MODAL}:${matchmode}:${encodeURIComponent(trigger)}`)
    .setTitle("new responder");

  const replyInput = new TextInputBuilder()
    .setCustomId("reply")
    .setLabel("reply")
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(C.MAX_REPLY_LENGTH)
    .setRequired(true);

  modal.addComponents(new ActionRowBuilder().addComponents(replyInput));
  await interaction.showModal(modal);
}

async function handleRemoveList(interaction, guildId) {
  const responders = dbApi.listResponders(guildId);
  if (responders.length === 0) {
    return interaction.reply({ content: t(guildId, "responder.error.none"), ephemeral: true });
  }

  const select = buildResponderSelect(
    C.CUSTOM_ID.REMOVE_SELECT,
    responders,
    "pick one to remove"
  );

  await interaction.reply({
    content: t(guildId, "responder.remove.prompt"),
    components: [new ActionRowBuilder().addComponents(select)],
    ephemeral: true,
  });
}

async function handleConfigList(interaction, guildId) {
  const responders = dbApi.listResponders(guildId);
  if (responders.length === 0) {
    return interaction.reply({ content: t(guildId, "responder.error.none"), ephemeral: true });
  }

  const select = buildResponderSelect(
    C.CUSTOM_ID.CONFIG_SELECT,
    responders,
    "pick one to configure"
  );

  await interaction.reply({
    content: t(guildId, "responder.config.prompt"),
    components: [new ActionRowBuilder().addComponents(select)],
    ephemeral: true,
  });
}

async function handleResetPrompt(interaction, guildId) {
  const count = dbApi.countResponders(guildId);
  if (count === 0) {
    return interaction.reply({ content: t(guildId, "responder.error.none"), ephemeral: true });
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(C.CUSTOM_ID.RESET_CONFIRM)
      .setLabel(`yes, delete all ${count}`)
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(C.CUSTOM_ID.RESET_CANCEL)
      .setLabel("nevermind")
      .setStyle(ButtonStyle.Secondary)
  );

  await interaction.reply({
    content: t(guildId, "responder.reset.confirm", { count }),
    components: [row],
    ephemeral: true,
  });
}

// ---------- select menus ----------

async function handleSelectMenu(interaction) {
  const guildId = interaction.guildId;
  if (!isAdmin(interaction)) return denyNotAdmin(interaction, guildId);

  const id = parseInt(interaction.values[0], 10);

  if (interaction.customId === C.CUSTOM_ID.REMOVE_SELECT) {
    const responder = dbApi.getResponderById(guildId, id);
    if (!responder) {
      return interaction.update({ content: t(guildId, "responder.error.gone"), components: [] });
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${C.CUSTOM_ID.REMOVE_CONFIRM}:${id}`)
        .setLabel(`delete "${responder.trigger.slice(0, 60)}"`)
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(C.CUSTOM_ID.REMOVE_CANCEL)
        .setLabel("nevermind")
        .setStyle(ButtonStyle.Secondary)
    );

    return interaction.update({
      content: t(guildId, "responder.remove.confirm", { trigger: responder.trigger }),
      components: [row],
    });
  }

  if (interaction.customId === C.CUSTOM_ID.CONFIG_SELECT) {
    return renderConfigView(interaction, guildId, id);
  }

  if (interaction.customId.startsWith(C.CUSTOM_ID.CONFIG_MATCHMODE_SELECT)) {
    const targetId = parseInt(interaction.customId.split(":")[2], 10);
    const newMode = interaction.values[0];
    dbApi.updateMatchmode(guildId, targetId, newMode);
    return renderConfigView(interaction, guildId, targetId);
  }
}

async function renderConfigView(interaction, guildId, id) {
  const responder = dbApi.getResponderById(guildId, id);
  if (!responder) {
    return interaction.update({ content: t(guildId, "responder.error.gone"), embeds: [], components: [] });
  }

  await interaction.update({
    content: "",
    embeds: [configEmbed(guildId, responder)],
    components: [configButtons(id)],
  });
}

// ---------- buttons ----------

async function handleButton(interaction) {
  const guildId = interaction.guildId;
  // customId format: "responder:<action>:<id>" — split on last colon to get the numeric id
  const lastColon = interaction.customId.lastIndexOf(":");
  const base = interaction.customId.slice(0, lastColon);
  const idStr = interaction.customId.slice(lastColon + 1);
  const id = idStr && !isNaN(idStr) ? parseInt(idStr, 10) : null;

  if (!isAdmin(interaction)) return denyNotAdmin(interaction, guildId);

  if (interaction.customId === C.CUSTOM_ID.REMOVE_CANCEL) {
    return interaction.update({ content: t(guildId, "responder.remove.cancelled"), components: [] });
  }

  if (base === C.CUSTOM_ID.REMOVE_CONFIRM) {
    dbApi.removeResponder(guildId, id);
    return interaction.update({ content: t(guildId, "responder.remove.done"), components: [] });
  }

  if (interaction.customId === C.CUSTOM_ID.RESET_CANCEL) {
    return interaction.update({ content: t(guildId, "responder.reset.cancelled"), components: [] });
  }

  if (interaction.customId === C.CUSTOM_ID.RESET_CONFIRM) {
    dbApi.resetGuild(guildId);
    return interaction.update({ content: t(guildId, "responder.reset.done"), components: [] });
  }

  if (interaction.customId === C.CUSTOM_ID.CONFIG_BACK) {
    return handleConfigList(interaction, guildId);
  }

  if (base === C.CUSTOM_ID.CONFIG_EDIT_TRIGGER) {
    const responder = dbApi.getResponderById(guildId, id);
    const modal = new ModalBuilder()
      .setCustomId(`${C.CUSTOM_ID.EDIT_TRIGGER_MODAL}:${id}`)
      .setTitle("edit trigger");
    const input = new TextInputBuilder()
      .setCustomId("trigger")
      .setLabel("trigger")
      .setStyle(TextInputStyle.Short)
      .setMaxLength(C.MAX_TRIGGER_LENGTH)
      .setValue(responder.trigger)
      .setRequired(true);
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal);
  }

  if (base === C.CUSTOM_ID.CONFIG_EDIT_REPLY) {
    const responder = dbApi.getResponderById(guildId, id);
    const modal = new ModalBuilder()
      .setCustomId(`${C.CUSTOM_ID.EDIT_REPLY_MODAL}:${id}`)
      .setTitle("edit reply");
    const input = new TextInputBuilder()
      .setCustomId("reply")
      .setLabel("reply")
      .setStyle(TextInputStyle.Paragraph)
      .setMaxLength(C.MAX_REPLY_LENGTH)
      .setValue(responder.reply)
      .setRequired(true);
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal);
  }

  if (base === C.CUSTOM_ID.CONFIG_EDIT_MATCHMODE) {
    const select = new StringSelectMenuBuilder()
      .setCustomId(`${C.CUSTOM_ID.CONFIG_MATCHMODE_SELECT}:${id}`)
      .setPlaceholder("pick a matchmode")
      .addOptions(
        C.MATCH_MODES.map((m) => ({ label: matchModeLabel(m), value: m }))
      );
    return interaction.update({
      content: t(guildId, "responder.config.pick_matchmode"),
      embeds: [],
      components: [new ActionRowBuilder().addComponents(select)],
    });
  }
}

// ---------- modals ----------

async function handleModalSubmit(interaction) {
  const guildId = interaction.guildId;
  if (!isAdmin(interaction)) return denyNotAdmin(interaction, guildId);

  const parts = interaction.customId.split(":");
  const base = parts[0] + ":" + parts[1]; // "responder:add_modal" etc — customId uses single colon prefix actually
  // customId format: "responder:add_modal:<matchmode>:<trigger>" — re-split properly below
  const fullParts = interaction.customId.split(":");

  if (interaction.customId.startsWith(C.CUSTOM_ID.ADD_MODAL)) {
    const matchmode = fullParts[2];
    const trigger = decodeURIComponent(fullParts.slice(3).join(":"));
    const reply = interaction.fields.getTextInputValue("reply").trim();

    const maxResponders = getMaxResponders(interaction.guild.ownerId);
    if (dbApi.countResponders(guildId) >= maxResponders) {
      return interaction.reply({
        content: t(guildId, "responder.error.max_reached", { max: maxResponders, premium: C.MAX_RESPONDERS_PREMIUM }),
        ephemeral: true,
      });
    }

    dbApi.addResponder(guildId, trigger, reply, matchmode);
    return interaction.reply({
      content: t(guildId, "responder.add.done", { trigger }),
      ephemeral: true,
    });
  }

  if (interaction.customId.startsWith(C.CUSTOM_ID.EDIT_TRIGGER_MODAL)) {
    const id = parseInt(fullParts[2], 10);
    const trigger = interaction.fields.getTextInputValue("trigger").trim();
    dbApi.updateTrigger(guildId, id, trigger);
    return renderConfigView(interaction, guildId, id);
  }

  if (interaction.customId.startsWith(C.CUSTOM_ID.EDIT_REPLY_MODAL)) {
    const id = parseInt(fullParts[2], 10);
    const reply = interaction.fields.getTextInputValue("reply").trim();
    dbApi.updateReply(guildId, id, reply);
    return renderConfigView(interaction, guildId, id);
  }
}

// ---------- passive message matching ----------

async function handleMessage(message) {
  if (message.author.bot || !message.guildId) return;
  const match = dbApi.findMatch(message.guildId, message.content);
  if (!match) return;
  await message.reply({ content: match.reply, allowedMentions: { repliedUser: false } });
}

module.exports = {
  handleSlashCommand,
  handleSelectMenu,
  handleButton,
  handleModalSubmit,
  handleMessage,
};
