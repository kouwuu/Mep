"use strict";

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  AttachmentBuilder,
} = require("discord.js");
const { t } = require("./i18n");
const { render } = require("./renderer");
const {
  PLUGIN_ID,
  STYLE_OPTIONS,
  BG_OPTIONS,
  FONT_OPTIONS,
  FONT_SIZE_OPTIONS,
  TEXT_COLOR_OPTIONS,
  EFFECT_OPTIONS,
  DEFAULT_OPTIONS,
  SESSION_TTL_MS,
} = require("../constants");

// sessionId -> { userId, guildId, text, author, sourceImageBuffer, opts, expiresAt }
const sessions = new Map();

const CATEGORY_META = {
  style: { options: STYLE_OPTIONS, labelKey: "quote.cat.style" },
  bg: { options: BG_OPTIONS, labelKey: "quote.cat.bg" },
  font: { options: FONT_OPTIONS, labelKey: "quote.cat.font" },
  size: { options: FONT_SIZE_OPTIONS, labelKey: "quote.cat.size" },
  color: { options: TEXT_COLOR_OPTIONS, labelKey: "quote.cat.color" },
  effect: { options: EFFECT_OPTIONS, labelKey: "quote.cat.effect" },
};
const OPT_FIELD = { style: "style", bg: "bg", font: "font", size: "fontSize", color: "textColor", effect: "effect" };

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (s.expiresAt < now) sessions.delete(id);
  }
}

function labelFor(category, value) {
  const found = CATEGORY_META[category].options.find((o) => o.value === value);
  return found ? `${found.emoji ?? ""} ${found.label}`.trim() : value;
}

// -- image source resolution --------------------------------------------
function findMessageImageUrl(message) {
  const attachment = message.attachments.find((a) => (a.contentType || "").startsWith("image/"));
  if (attachment) return attachment.url;
  const embedImg = message.embeds.find((e) => e.image || e.thumbnail);
  if (embedImg) return embedImg.image?.url ?? embedImg.thumbnail?.url;
  return null;
}

async function fetchBuffer(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch failed: ${res.status}`);
  const arrayBuf = await res.arrayBuffer();
  return Buffer.from(arrayBuf);
}

// -- component builders ---------------------------------------------------
function buildMainRows(guildId, opts) {
  const catButtons = (keys) =>
    new ActionRowBuilder().addComponents(
      keys.map((k) =>
        new ButtonBuilder()
          .setCustomId(`${PLUGIN_ID}:cat:${k}`)
          .setLabel(labelFor(k, opts[OPT_FIELD[k]]))
          .setStyle(ButtonStyle.Secondary)
      )
    );

  const row1 = catButtons(["style", "bg", "font"]);
  const row2 = catButtons(["size", "color", "effect"]);
  const row3 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${PLUGIN_ID}:post`)
      .setLabel(t(guildId || "en", "quote.btn.post"))
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`${PLUGIN_ID}:reset`)
      .setLabel(t(guildId || "en", "quote.btn.reset"))
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${PLUGIN_ID}:cancel`)
      .setLabel(t(guildId || "en", "quote.btn.cancel"))
      .setStyle(ButtonStyle.Danger)
  );

  return [row1, row2, row3];
}

function buildDetailRows(guildId, category, currentValue) {
  const meta = CATEGORY_META[category];
  const select = new StringSelectMenuBuilder()
    .setCustomId(`${PLUGIN_ID}:sel:${category}`)
    .setPlaceholder(t(guildId || "en", meta.labelKey))
    .addOptions(
      meta.options.map((o) => ({
        label: o.label,
        value: o.value,
        description: o.description,
        emoji: o.emoji,
        default: o.value === currentValue,
      }))
    );
  const back = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${PLUGIN_ID}:back`)
      .setLabel(t(guildId || "en", "quote.btn.back"))
      .setStyle(ButtonStyle.Secondary)
  );
  return [new ActionRowBuilder().addComponents(select), back];
}

async function renderSession(session) {
  const buffer = await render({
    ...session.opts,
    text: session.text,
    author: session.author,
    sourceImageBuffer: session.sourceImageBuffer,
  });
  return new AttachmentBuilder(buffer, { name: "quote.png" });
}

// -- entry point: context menu --------------------------------------------
async function handleContextMenu(interaction) {
  const target = interaction.targetMessage;
  const text = target.content?.trim() || t(interaction.guildId || "en", "quote.empty_message");
  const author = target.member?.displayName || target.author.username;

  const imageUrl = findMessageImageUrl(target) || target.author.displayAvatarURL({ extension: "png", size: 256 });
  let sourceImageBuffer = null;
  try {
    sourceImageBuffer = await fetchBuffer(imageUrl);
  } catch {
    // no image, no crash — renderer falls back to a flat panel
  }

  const opts = { ...DEFAULT_OPTIONS };
  const session = {
    userId: interaction.user.id,
    guildId: interaction.guildId,
    text,
    author,
    sourceImageBuffer,
    opts,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };

  const attachment = await renderSession(session);
  const rows = buildMainRows(interaction.guildId, opts);

  await interaction.reply({
    content: t(interaction.guildId || "en", "quote.preview_intro"),
    files: [attachment],
    components: rows,
    ephemeral: true,
  });

  const reply = await interaction.fetchReply();
  session.messageId = reply.id;
  sessions.set(reply.id, session);
  cleanupExpiredSessions();
}

// -- component routing -----------------------------------------------------
async function handleComponent(interaction) {
  const [, action, data] = interaction.customId.split(":");
  const session = sessions.get(interaction.message.id);

  if (!session) {
    return interaction.reply({ content: t(interaction.guildId || "en", "quote.session_expired"), ephemeral: true });
  }
  if (interaction.user.id !== session.userId) {
    return interaction.reply({ content: t(interaction.guildId || "en", "quote.not_yours"), ephemeral: true });
  }
  session.expiresAt = Date.now() + SESSION_TTL_MS;

  if (action === "cat") {
    const field = OPT_FIELD[data];
    return interaction.update({
      content: t(interaction.guildId || "en", "quote.pick", { category: t(interaction.guildId || "en", CATEGORY_META[data].labelKey) }),
      components: buildDetailRows(interaction.guildId, data, session.opts[field]),
    });
  }

  if (action === "back") {
    return interaction.update({
      content: t(interaction.guildId || "en", "quote.preview_intro"),
      components: buildMainRows(interaction.guildId, session.opts),
    });
  }

  if (action === "sel") {
    const category = data;
    const field = OPT_FIELD[category];
    const value = interaction.values[0];
    session.opts[field] = value;

    const attachment = await renderSession(session);
    return interaction.update({
      content: t(interaction.guildId || "en", "quote.preview_intro"),
      files: [attachment],
      components: buildMainRows(interaction.guildId, session.opts),
    });
  }

  if (action === "reset") {
    session.opts = { ...DEFAULT_OPTIONS };
    const attachment = await renderSession(session);
    return interaction.update({
      content: t(interaction.guildId || "en", "quote.preview_intro"),
      files: [attachment],
      components: buildMainRows(interaction.guildId, session.opts),
    });
  }

  if (action === "post") {
    const attachment = await renderSession(session);
    await interaction.channel.send({ files: [attachment] });
    sessions.delete(interaction.message.id);
    return interaction.update({ content: t(interaction.guildId || "en", "quote.posted"), files: [], components: [] });
  }

  if (action === "cancel") {
    sessions.delete(interaction.message.id);
    return interaction.update({ content: t(interaction.guildId || "en", "quote.cancelled"), files: [], components: [] });
  }
}

module.exports = {
  handleContextMenu,
  handleComponent,
  cleanupExpiredSessions,
  _sessions: sessions, // exposed for healthCheck / tests only
};