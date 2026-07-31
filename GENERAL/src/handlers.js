"use strict";

const {
  EmbedBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ActionRowBuilder,
  MessageFlags,
  ComponentType,
} = require("discord.js");
const { t, tRaw } = require("../../core/i18n");
const {
  getLanguage, setLanguage,
  getTimezone, setTimezone,
} = require("../../core/guildSettings");
const { isAdmin } = require("../../core/permissions");
const { TOPICS } = require("./helpData");

// ── /mep config ──────────────────────────────────────────────────────────────

async function handleConfig(interaction) {
  if (!isAdmin(interaction.member)) {
    return interaction.reply({
      content: t(interaction.guildId, "general.config.noPermission"),
      flags: MessageFlags.Ephemeral,
    });
  }

  const guildId  = interaction.guildId;
  const language = interaction.options.getString("language");
  const timezone = interaction.options.getString("timezone");

  if (language) setLanguage(guildId, language);
  if (timezone) setTimezone(guildId, timezone);

  const currentLang = getLanguage(guildId);
  const currentTz   = getTimezone(guildId);

  const langLabels = {
    en: "🇬🇧 English",
    vi: "🇻🇳 Vietnamese",
    de: "🇩🇪 German",
  };

  const embed = new EmbedBuilder()
    .setColor("#99AAB5")
    .setTitle(t(guildId, "general.config.title"))
    .setDescription(t(guildId, "general.config.description"))
    .addFields(
      {
        name: t(guildId, "general.config.fields.language"),
        value: langLabels[currentLang] ?? currentLang,
        inline: true,
      },
      {
        name: t(guildId, "general.config.fields.timezone"),
        value: currentTz,
        inline: true,
      }
    )
    .setFooter({ text: t(guildId, "general.config.footer") });

  await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

// ── /mep help ────────────────────────────────────────────────────────────────

function buildSelectMenu(guildId) {
  const options = TOPICS.map((topic) =>
    new StringSelectMenuOptionBuilder()
      .setValue(topic.id)
      .setLabel(t(guildId, topic.labelKey))
      .setDescription(t(guildId, topic.descKey))
      .setEmoji(t(guildId, topic.emojiKey))
  );

  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("general:help:select")
      .setPlaceholder(t(guildId, "general.help.placeholder"))
      .addOptions(options)
  );
}

function buildTopicEmbed(guildId, topicId) {
  const topic = TOPICS.find((t) => t.id === topicId);
  if (!topic) return null;

  const emoji = t(guildId, topic.emojiKey);
  const label = t(guildId, topic.labelKey);
  const content = t(guildId, topic.contentKey);

  const embed = new EmbedBuilder()
    .setColor(topic.color)
    .setTitle(`${emoji}  ${label}`)
    .setDescription(content)
    .setFooter({ text: t(guildId, "general.help.footer") });

  return embed;
}

async function handleHelp(interaction) {
  const guildId = interaction.guildId;

  const introEmbed = new EmbedBuilder()
    .setColor("#99AAB5")
    .setTitle(t(guildId, "general.help.title"))
    .setDescription(t(guildId, "general.help.intro"));

  const row = buildSelectMenu(guildId);

  const reply = await interaction.reply({
    embeds: [introEmbed],
    components: [row],
  });

  // Collect select-menu interactions for this message (3 min window)
  const collector = reply.createMessageComponentCollector({
    componentType: ComponentType.StringSelect,
    time: 180_000,
  });

  collector.on("collect", async (selectInteraction) => {
    if (selectInteraction.customId !== "general:help:select") return;

    const chosen = selectInteraction.values[0];
    const detailEmbed = buildTopicEmbed(guildId, chosen);

    if (!detailEmbed) {
      return selectInteraction.update({
        content: t(guildId, "general.help.notFound"),
        embeds: [],
        components: [row],
      });
    }

    await selectInteraction.update({
      embeds: [detailEmbed],
      components: [row], // keep the menu so user can switch topics
    });
  });

  collector.on("end", async () => {
    try {
      const disabledRow = new ActionRowBuilder().addComponents(
        StringSelectMenuBuilder.from(row.components[0]).setDisabled(true)
      );
      await reply.edit({ components: [disabledRow] });
    } catch {
      // Message already gone — ignore
    }
  });
}

// ── Router ───────────────────────────────────────────────────────────────────

async function handleInteraction(interaction) {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== "mep") return;

  const sub = interaction.options.getSubcommand(false);
  if (sub === "config") return handleConfig(interaction);
  if (sub === "help")   return handleHelp(interaction);
}

module.exports = { handleInteraction };
