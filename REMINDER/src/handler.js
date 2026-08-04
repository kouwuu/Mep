const {
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  UserSelectMenuBuilder,
  ChannelSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
} = require("discord.js");
const { t } = require("../../core/i18n");

let db;

function init(pluginDb) {
  db = pluginDb;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const DEFAULT_TZ    = "Asia/Ho_Chi_Minh";
const MAX_REMINDERS = 25; // per user; also the select-menu option cap

// ── Database helpers ──────────────────────────────────────────────────────────

function countReminders(userId) {
  return db.get()
    .prepare(`SELECT COUNT(*) AS n FROM reminders WHERE user_id = ? AND sent = 0`)
    .get(userId).n;
}

function findByTitle(userId, title) {
  return db.get()
    .prepare(`SELECT id FROM reminders WHERE user_id = ? AND title = ?`)
    .get(userId, title);
}

const RECURRENCE_VALUES = ["none", "daily", "weekly", "monthly", "yearly"];

function insertReminder({ guildId, userId, channelId, targetUserId, title, content, remindAt, timezone, dm, recurrence }) {
  db.get()
    .prepare(
      `INSERT INTO reminders
         (guild_id, user_id, channel_id, target_user_id, title, content, remind_at, timezone, dm, recurrence, yearly)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(guildId, userId, channelId, targetUserId, title, content, remindAt, timezone, dm ? 1 : 0, recurrence, recurrence === "yearly" ? 1 : 0);
  return findByTitle(userId, title).id;
}

function upsertReminder({ guildId, userId, channelId, targetUserId, title, content, remindAt, timezone, dm, recurrence }) {
  const database = db.get();
  const existing = findByTitle(userId, title);

  if (existing) {
    database
      .prepare(
        `UPDATE reminders
            SET content=?, remind_at=?, timezone=?, dm=?, sent=0, channel_id=?, target_user_id=?, recurrence=?, yearly=?
          WHERE user_id=? AND title=?`
      )
      .run(content, remindAt, timezone, dm ? 1 : 0, channelId, targetUserId, recurrence, recurrence === "yearly" ? 1 : 0, userId, title);
  } else {
    insertReminder({ guildId, userId, channelId, targetUserId, title, content, remindAt, timezone, dm, recurrence });
  }
}

function removeReminder(userId, title) {
  const existing = findByTitle(userId, title);
  if (!existing) return false;
  db.get().prepare(`DELETE FROM reminders WHERE user_id = ? AND title = ?`).run(userId, title);
  return true;
}

function mapRow(r) {
  return {
    id:           r.id,
    guildId:      r.guild_id,
    userId:       r.user_id,
    title:        r.title,
    content:      r.content,
    remindAt:     r.remind_at,
    timezone:     r.timezone,
    dm:           !!r.dm,
    channelId:    r.channel_id,
    targetUserId: r.target_user_id,
    recurrence:   r.recurrence || "none",
  };
}

function listReminders(userId) {
  return db.get()
    .prepare(
      `SELECT id, guild_id, user_id, title, content, remind_at, timezone, dm, channel_id, target_user_id, recurrence
       FROM reminders
       WHERE user_id = ? AND sent = 0
       ORDER BY remind_at ASC`
    )
    .all(userId)
    .map(mapRow);
}

function getReminderById(id, userId) {
  const row = db.get()
    .prepare(
      `SELECT id, guild_id, user_id, title, content, remind_at, timezone, dm, channel_id, target_user_id, recurrence
       FROM reminders WHERE id = ? AND user_id = ?`
    )
    .get(id, userId);
  return row ? mapRow(row) : null;
}

function updateReminderCore(id, { title, content, remindAt, timezone }) {
  db.get()
    .prepare(`UPDATE reminders SET title=?, content=?, remind_at=?, timezone=?, sent=0 WHERE id=?`)
    .run(title, content, remindAt, timezone, id);
}

function setReminderTarget(id, targetUserId) {
  db.get().prepare(`UPDATE reminders SET target_user_id=? WHERE id=?`).run(targetUserId, id);
}

function setReminderChannel(id, channelId) {
  db.get().prepare(`UPDATE reminders SET channel_id=?, dm=0 WHERE id=?`).run(channelId, id);
}

function setReminderRecurrence(id, recurrence) {
  db.get()
    .prepare(`UPDATE reminders SET recurrence=?, yearly=? WHERE id=?`)
    .run(recurrence, recurrence === "yearly" ? 1 : 0, id);
}

function toggleReminderDm(id, dm) {
  db.get().prepare(`UPDATE reminders SET dm=? WHERE id=?`).run(dm ? 1 : 0, id);
}

function deleteReminderById(id) {
  db.get().prepare(`DELETE FROM reminders WHERE id=?`).run(id);
}

// ── Date helpers ──────────────────────────────────────────────────────────────

function parseDateTime(dateStr, timeStr, timezone) {
  const dateParts = dateStr.trim().split("/");
  const timeParts = timeStr.trim().split(":");
  if (dateParts.length !== 3 || timeParts.length !== 2) return null;

  let [day, month, year] = dateParts.map(Number);
  const [hour, minute]   = timeParts.map(Number);
  if (year < 100) year += 2000;

  if (
    isNaN(day) || isNaN(month) || isNaN(year) ||
    isNaN(hour) || isNaN(minute) ||
    month < 1 || month > 12 || day < 1 || day > 31 ||
    hour < 0 || hour > 23 || minute < 0 || minute > 59
  ) return null;

  try {
    // Helper: given a UTC ms value, return what wall-clock fields it shows in tz
    const wallParts = (utcMs) => {
      const f = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit",
        hour12: false,
      });
      const p = Object.fromEntries(
        f.formatToParts(new Date(utcMs)).map(({ type, value }) => [type, Number(value)])
      );
      if (p.hour === 24) p.hour = 0; // hour12:false returns 24 for midnight
      return p;
    };

    // Initial guess: treat the typed local time as if it were UTC
    const guessMs = Date.UTC(year, month - 1, day, hour, minute, 0);

    // Delta between desired wall clock and what that UTC guess looks like in tz
    const wall = wallParts(guessMs);
    const deltaMs =
      (year   - wall.year)   * 365.25 * 86_400_000 +
      (month  - wall.month)  * 30     * 86_400_000 +
      (day    - wall.day)    *          86_400_000 +
      (hour   - wall.hour)   *           3_600_000 +
      (minute - wall.minute) *              60_000;

    const correctedMs = guessMs + deltaMs;

    // Verify — exact for fixed-offset zones; catches most DST cases too
    const wall2 = wallParts(correctedMs);
    if (
      wall2.year === year && wall2.month === month && wall2.day === day &&
      wall2.hour === hour && wall2.minute === minute
    ) return correctedMs;

    // DST gap/fold fallback: try small adjustments around the corrected value
    for (const adj of [-3_600_000, 3_600_000, -7_200_000, 7_200_000]) {
      const candidate = correctedMs + adj;
      const w = wallParts(candidate);
      if (w.year === year && w.month === month && w.day === day &&
          w.hour === hour && w.minute === minute) return candidate;
    }

    return null;
  } catch {
    return null;
  }
}

// Advance a UTC timestamp to its next occurrence for a given recurrence
// ("daily" | "weekly" | "monthly" | "yearly"), preserving the wall-clock
// time in the reminder's own timezone (handles DST shifts, short months,
// and Feb 29 → Feb 28 for yearly).
function advanceRecurrence(ms, timezone, recurrence) {
  if (!RECURRENCE_VALUES.includes(recurrence) || recurrence === "none") return null;

  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
    hour12: false,
  });
  const p = Object.fromEntries(
    f.formatToParts(new Date(ms)).map(({ type, value }) => [type, Number(value)])
  );
  let { year, month, day } = p;
  const timeStr = `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1-indexed month

  if (recurrence === "daily" || recurrence === "weekly") {
    const step = recurrence === "daily" ? 1 : 7;
    const d = new Date(Date.UTC(year, month - 1, day));
    d.setUTCDate(d.getUTCDate() + step);
    year = d.getUTCFullYear();
    month = d.getUTCMonth() + 1;
    day = d.getUTCDate();
  } else if (recurrence === "monthly") {
    month += 1;
    if (month > 12) { month = 1; year += 1; }
    day = Math.min(day, daysInMonth(year, month)); // e.g. 31st → last day of shorter month
  } else if (recurrence === "yearly") {
    year += 1;
    if (month === 2 && day === 29 && daysInMonth(year, 2) < 29) day = 28;
  }

  const nextDateStr = `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${String(year).slice(-2)}`;
  return parseDateTime(nextDateStr, timeStr, timezone) ?? null;
}

function formatDateTime(ms, timezone) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: timezone, day: "2-digit", month: "2-digit",
    year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(ms));
}

// DD/M/YY string (for pre-filling edit modals) in the reminder's own timezone
function toDateInputValue(ms, timezone) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, day: "2-digit", month: "2-digit", year: "numeric", hour12: false,
  });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map(({ type, value }) => [type, value]));
  return `${p.day}/${p.month}/${p.year.slice(-2)}`;
}

function toTimeInputValue(ms, timezone) {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, hour: "2-digit", minute: "2-digit", hour12: false,
  });
  return f.format(new Date(ms));
}

function timeUntil(ms, guildId) {
  const diff  = ms - Date.now();
  if (diff <= 0) return t(guildId, "reminder.now");
  const days  = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const mins  = Math.floor((diff % 3_600_000)  / 60_000);
  const parts = [];
  if (days)  parts.push(t(guildId, "reminder.timeD", { val: days }));
  if (hours) parts.push(t(guildId, "reminder.timeH", { val: hours }));
  if (mins)  parts.push(t(guildId, "reminder.timeM", { val: mins }));
  return parts.join(" ") || "<1m";
}

// ── Shared: modal builders ──────────────────────────────────────────────────

function buildCoreModal({ customId, titleText, guildId, prefill }) {
  const modal = new ModalBuilder().setCustomId(customId).setTitle(titleText);

  const titleInput = new TextInputBuilder()
    .setCustomId("title")
    .setLabel(t(guildId, "reminder.fieldTitleLabel"))
    .setStyle(TextInputStyle.Short)
    .setMaxLength(80)
    .setRequired(true);

  const contentInput = new TextInputBuilder()
    .setCustomId("content")
    .setLabel(t(guildId, "reminder.fieldContentLabel"))
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(1000)
    .setRequired(true);

  const dateInput = new TextInputBuilder()
    .setCustomId("date")
    .setLabel(t(guildId, "reminder.fieldDateLabel"))
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("25/12/25")
    .setRequired(true);

  const timeInput = new TextInputBuilder()
    .setCustomId("time")
    .setLabel(t(guildId, "reminder.fieldTimeLabel"))
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("08:30")
    .setRequired(true);

  const tzInput = new TextInputBuilder()
    .setCustomId("timezone")
    .setLabel(t(guildId, "reminder.fieldTimezoneLabel"))
    .setStyle(TextInputStyle.Short)
    .setPlaceholder(DEFAULT_TZ)
    .setRequired(false);

  if (prefill) {
    titleInput.setValue(prefill.title);
    contentInput.setValue(prefill.content);
    dateInput.setValue(prefill.date);
    timeInput.setValue(prefill.time);
    tzInput.setValue(prefill.timezone);
  }

  modal.addComponents(
    new ActionRowBuilder().addComponents(titleInput),
    new ActionRowBuilder().addComponents(contentInput),
    new ActionRowBuilder().addComponents(dateInput),
    new ActionRowBuilder().addComponents(timeInput),
    new ActionRowBuilder().addComponents(tzInput),
  );

  return modal;
}

function readModalFields(interaction) {
  return {
    title:    interaction.fields.getTextInputValue("title").trim(),
    content:  interaction.fields.getTextInputValue("content").trim(),
    date:     interaction.fields.getTextInputValue("date").trim(),
    time:     interaction.fields.getTextInputValue("time").trim(),
    timezone: (interaction.fields.getTextInputValue("timezone") || "").trim() || DEFAULT_TZ,
  };
}

// ── Shared: detail card (view + manage a single reminder) ──────────────────

const RECURRENCE_KEYS = {
  none:    "reminder.recurNone",
  daily:   "reminder.recurDaily",
  weekly:  "reminder.recurWeekly",
  monthly: "reminder.recurMonthly",
  yearly:  "reminder.recurYearly",
};

function recurrenceLabel(guildId, recurrence) {
  return t(guildId, RECURRENCE_KEYS[recurrence] || RECURRENCE_KEYS.none);
}

function buildDetailView(reminder, guildId) {
  const { id, title, content, remindAt, timezone, dm, channelId, targetUserId, recurrence } = reminder;
  const destination = dm ? "DM 🔒" : `<#${channelId}>`;
  const target       = targetUserId ? `<@${targetUserId}>` : "—";

  const embed = new EmbedBuilder()
    .setColor(0xfbbf24)
    .setTitle(`⏰ ${title}`)
    .addFields(
      { name: t(guildId, "reminder.fieldContent"),    value: content,                       inline: false },
      { name: t(guildId, "reminder.fieldWhen"),       value: formatDateTime(remindAt, timezone), inline: true },
      { name: t(guildId, "reminder.fieldLeft"),       value: timeUntil(remindAt, guildId),   inline: true },
      { name: t(guildId, "reminder.fieldFor"),        value: target,                         inline: true },
      { name: t(guildId, "reminder.fieldTo"),         value: destination,                    inline: true },
      { name: t(guildId, "reminder.fieldRecurrence"), value: recurrenceLabel(guildId, recurrence), inline: true },
    )
    .setTimestamp();

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`reminder_cfg_edit:${id}`).setStyle(ButtonStyle.Primary)
      .setLabel(t(guildId, "reminder.btnEdit")),
    new ButtonBuilder().setCustomId(`reminder_cfg_recurrence:${id}`).setStyle(ButtonStyle.Secondary)
      .setLabel(t(guildId, "reminder.btnRecurrence")),
    new ButtonBuilder().setCustomId(`reminder_cfg_dm:${id}`).setStyle(ButtonStyle.Secondary)
      .setLabel(dm ? t(guildId, "reminder.btnDmOff") : t(guildId, "reminder.btnDmOn")),
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`reminder_cfg_target:${id}`).setStyle(ButtonStyle.Secondary)
      .setLabel(t(guildId, "reminder.btnTarget")),
    new ButtonBuilder().setCustomId(`reminder_cfg_channel:${id}`).setStyle(ButtonStyle.Secondary)
      .setLabel(t(guildId, "reminder.btnChannel")),
    new ButtonBuilder().setCustomId(`reminder_cfg_delete:${id}`).setStyle(ButtonStyle.Danger)
      .setLabel(t(guildId, "reminder.btnDelete")),
  );

  return { embeds: [embed], components: [row1, row2] };
}

function buildDeleteConfirmView(reminder, guildId) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`reminder_cfg_delete_confirm:${reminder.id}`).setStyle(ButtonStyle.Danger)
      .setLabel(t(guildId, "reminder.btnConfirmDelete")),
    new ButtonBuilder().setCustomId(`reminder_cfg_delete_cancel:${reminder.id}`).setStyle(ButtonStyle.Secondary)
      .setLabel(t(guildId, "reminder.btnCancel")),
  );
  return {
    content: t(guildId, "reminder.confirmDelete", { title: reminder.title }),
    embeds: [],
    components: [row],
  };
}

function buildRecurrencePickerView(reminder, guildId) {
  const select = new StringSelectMenuBuilder()
    .setCustomId(`reminder_cfg_recurrence_select:${reminder.id}`)
    .setPlaceholder(t(guildId, "reminder.pickRecurrence"))
    .addOptions(
      RECURRENCE_VALUES.map((value) => ({
        label: recurrenceLabel(guildId, value),
        value,
        default: value === (reminder.recurrence || "none"),
      }))
    );
  const back = new ButtonBuilder().setCustomId(`reminder_cfg_back:${reminder.id}`)
    .setStyle(ButtonStyle.Secondary).setLabel(t(guildId, "reminder.btnBack"));
  return {
    embeds: [],
    content: t(guildId, "reminder.pickRecurrence"),
    components: [new ActionRowBuilder().addComponents(select), new ActionRowBuilder().addComponents(back)],
  };
}

function buildTargetPickerView(reminder, guildId) {
  const select = new UserSelectMenuBuilder()
    .setCustomId(`reminder_cfg_target_select:${reminder.id}`)
    .setPlaceholder(t(guildId, "reminder.pickTarget"));
  const back = new ButtonBuilder().setCustomId(`reminder_cfg_back:${reminder.id}`)
    .setStyle(ButtonStyle.Secondary).setLabel(t(guildId, "reminder.btnBack"));
  return {
    embeds: [],
    content: t(guildId, "reminder.pickTarget"),
    components: [new ActionRowBuilder().addComponents(select), new ActionRowBuilder().addComponents(back)],
  };
}

function buildChannelPickerView(reminder, guildId) {
  const select = new ChannelSelectMenuBuilder()
    .setCustomId(`reminder_cfg_channel_select:${reminder.id}`)
    .setPlaceholder(t(guildId, "reminder.pickChannel"))
    .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement);
  const back = new ButtonBuilder().setCustomId(`reminder_cfg_back:${reminder.id}`)
    .setStyle(ButtonStyle.Secondary).setLabel(t(guildId, "reminder.btnBack"));
  return {
    embeds: [],
    content: t(guildId, "reminder.pickChannel"),
    components: [new ActionRowBuilder().addComponents(select), new ActionRowBuilder().addComponents(back)],
  };
}

// Attaches a collector that lets the user manage a single reminder card
// (edit / toggle / retarget / delete) directly from one ephemeral message.
function attachDetailCollector(message, interaction, reminder) {
  const guildId = interaction.guildId;
  const userId  = interaction.user.id;

  const collector = message.createMessageComponentCollector({
    filter: (i) => i.user.id === userId,
    time: 300_000,
  });

  collector.on("collect", async (i) => {
    try {
      const [action, idStr] = i.customId.split(":");
      const id = Number(idStr);
      const current = getReminderById(id, userId);

      if (!current && action !== "reminder_cfg_delete_confirm") {
        return i.update({ content: t(guildId, "reminder.notFoundSelect"), embeds: [], components: [] });
      }

      switch (action) {
        case "reminder_cfg_edit": {
          const modal = buildCoreModal({
            customId: `reminder_edit_modal:${id}`,
            titleText: t(guildId, "reminder.modalEditTitle"),
            guildId,
            prefill: {
              title: current.title,
              content: current.content,
              date: toDateInputValue(current.remindAt, current.timezone),
              time: toTimeInputValue(current.remindAt, current.timezone),
              timezone: current.timezone,
            },
          });
          return i.showModal(modal);
        }

        case "reminder_cfg_recurrence":
          return i.update(buildRecurrencePickerView(current, guildId));

        case "reminder_cfg_recurrence_select": {
          const picked = i.values[0];
          setReminderRecurrence(id, picked);
          const refreshed = getReminderById(id, userId);
          return i.update(buildDetailView(refreshed, guildId));
        }

        case "reminder_cfg_dm": {
          toggleReminderDm(id, !current.dm);
          const refreshed = getReminderById(id, userId);
          return i.update(buildDetailView(refreshed, guildId));
        }

        case "reminder_cfg_target":
          return i.update(buildTargetPickerView(current, guildId));

        case "reminder_cfg_channel":
          return i.update(buildChannelPickerView(current, guildId));

        case "reminder_cfg_target_select": {
          const picked = i.values[0];
          setReminderTarget(id, picked);
          const refreshed = getReminderById(id, userId);
          return i.update(buildDetailView(refreshed, guildId));
        }

        case "reminder_cfg_channel_select": {
          const picked = i.values[0];
          setReminderChannel(id, picked);
          const refreshed = getReminderById(id, userId);
          return i.update(buildDetailView(refreshed, guildId));
        }

        case "reminder_cfg_back":
          return i.update(buildDetailView(current, guildId));

        case "reminder_cfg_delete":
          return i.update(buildDeleteConfirmView(current, guildId));

        case "reminder_cfg_delete_cancel":
          return i.update(buildDetailView(current, guildId));

        case "reminder_cfg_delete_confirm": {
          const title = current?.title ?? "";
          deleteReminderById(id);
          collector.stop("deleted");
          return i.update({ content: t(guildId, "reminder.deletedMsg", { title }), embeds: [], components: [] });
        }

        default:
          return;
      }
    } catch (err) {
      console.error("[Reminder] detail collector error:", err);
      i.update({ content: t(guildId, "reminder.errUnknown"), embeds: [], components: [] }).catch(() => {});
    }
  });

  collector.on("end", (_collected, reason) => {
    if (reason === "deleted") return;
    interaction.editReply({ components: [] }).catch(() => {});
  });
}

// ── /reminder add ─────────────────────────────────────────────────────────────

async function handleAdd(interaction) {
  const modal = buildCoreModal({
    customId: "reminder_add_modal",
    titleText: t(interaction.guildId, "reminder.modalAddTitle"),
    guildId: interaction.guildId,
  });
  await interaction.showModal(modal);
}

async function handleAddModalSubmit(interaction) {
  await interaction.deferReply({ ephemeral: true });

  try {
    const { title, content, date, time, timezone } = readModalFields(interaction);
    const remindAt = parseDateTime(date, time, timezone);

    if (!remindAt) {
      return interaction.editReply({ content: t(interaction.guildId, "reminder.errFormat") });
    }
    if (remindAt <= Date.now()) {
      return interaction.editReply({ content: t(interaction.guildId, "reminder.errPast") });
    }
    if (findByTitle(interaction.user.id, title)) {
      return interaction.editReply({ content: t(interaction.guildId, "reminder.errTitleTaken", { title }) });
    }
    if (countReminders(interaction.user.id) >= MAX_REMINDERS) {
      return interaction.editReply({ content: t(interaction.guildId, "reminder.errTooMany", { max: MAX_REMINDERS }) });
    }

    const id = insertReminder({
      guildId:      interaction.guildId,
      userId:       interaction.user.id,
      channelId:    interaction.channelId,
      targetUserId: interaction.user.id,
      title, content, remindAt, timezone,
      dm: false, recurrence: "none",
    });

    const reminder = getReminderById(id, interaction.user.id);
    const view = buildDetailView(reminder, interaction.guildId);
    await interaction.editReply({
      content: t(interaction.guildId, "reminder.setSuccess"),
      ...view,
    });
    const message = await interaction.fetchReply();
    attachDetailCollector(message, interaction, reminder);
  } catch (err) {
    console.error("[Reminder] handleAddModalSubmit error:", err);
    return interaction.editReply({ content: t(interaction.guildId, "reminder.errUnknown") });
  }
}

async function handleEditModalSubmit(interaction, id) {
  try {
    const userId = interaction.user.id;
    const existing = getReminderById(id, userId);
    if (!existing) {
      return interaction.reply({ content: t(interaction.guildId, "reminder.notFoundSelect"), ephemeral: true });
    }

    const { title, content, date, time, timezone } = readModalFields(interaction);
    const remindAt = parseDateTime(date, time, timezone);

    if (!remindAt) {
      return interaction.reply({ content: t(interaction.guildId, "reminder.errFormat"), ephemeral: true });
    }
    if (remindAt <= Date.now()) {
      return interaction.reply({ content: t(interaction.guildId, "reminder.errPast"), ephemeral: true });
    }
    const collision = findByTitle(userId, title);
    if (collision && collision.id !== id) {
      return interaction.reply({ content: t(interaction.guildId, "reminder.errTitleTaken", { title }), ephemeral: true });
    }

    updateReminderCore(id, { title, content, remindAt, timezone });
    const refreshed = getReminderById(id, userId);
    return interaction.update(buildDetailView(refreshed, interaction.guildId));
  } catch (err) {
    console.error("[Reminder] handleEditModalSubmit error:", err);
    return interaction.reply({ content: t(interaction.guildId, "reminder.errUnknown"), ephemeral: true }).catch(() => {});
  }
}

// ── /reminder config ──────────────────────────────────────────────────────────

async function handleConfig(interaction) {
  await interaction.deferReply({ ephemeral: true });

  try {
    const items = listReminders(interaction.user.id);
    if (!items.length) {
      return interaction.editReply({ content: t(interaction.guildId, "reminder.listEmpty") });
    }

    const options = items.slice(0, MAX_REMINDERS).map(({ id, title, remindAt, timezone, recurrence }) => {
      const rawDesc = t(interaction.guildId, "reminder.listTimeDesc", {
        time:     formatDateTime(remindAt, timezone),
        timeLeft: timeUntil(remindAt, interaction.guildId),
        recur:    recurrence && recurrence !== "none" ? " 🔁" : "",
      });
      return {
        label:       title.slice(0, 100),
        value:       String(id),
        description: rawDesc.slice(0, 100),
      };
    });

    const menu = new StringSelectMenuBuilder()
      .setCustomId("reminder_cfg_select")
      .setPlaceholder(t(interaction.guildId, "reminder.cfgPlaceholder"))
      .addOptions(options);

    const row = new ActionRowBuilder().addComponents(menu);

    await interaction.editReply({
      content:    t(interaction.guildId, "reminder.cfgTitle", { count: items.length }),
      components: [row],
    });

    const message = await interaction.fetchReply();
    const collector = message.createMessageComponentCollector({
      filter: (i) => i.user.id === interaction.user.id && i.customId === "reminder_cfg_select",
      time: 60_000,
    });

    collector.on("collect", async (i) => {
      try {
        const id = Number(i.values[0]);
        const reminder = getReminderById(id, interaction.user.id);
        if (!reminder) {
          return i.update({ content: t(interaction.guildId, "reminder.notFoundSelect"), components: [] });
        }
        collector.stop("handed_off");
        await i.update(buildDetailView(reminder, interaction.guildId));
        attachDetailCollector(message, interaction, reminder);
      } catch (err) {
        console.error("[Reminder] config select error:", err);
        i.update({ content: t(interaction.guildId, "reminder.errUnknown"), components: [] }).catch(() => {});
      }
    });

    collector.on("end", (_collected, reason) => {
      if (reason === "handed_off") return;
      interaction.editReply({ components: [] }).catch(() => {});
    });
  } catch (err) {
    console.error("[Reminder] handleConfig error:", err);
    return interaction.editReply({ content: t(interaction.guildId, "reminder.errUnknown") });
  }
}

// ── /reminder remove ──────────────────────────────────────────────────────────

async function handleRemove(interaction) {
  await interaction.deferReply({ ephemeral: true });

  try {
    const title   = interaction.options.getString("title");
    const removed = removeReminder(interaction.user.id, title);

    if (!removed) {
      return interaction.editReply({
        content: t(interaction.guildId, "reminder.errNotFound", { title }),
      });
    }
    return interaction.editReply({
      content: t(interaction.guildId, "reminder.delSuccess", { title }),
    });
  } catch (err) {
    console.error("[Reminder] handleRemove error:", err);
    return interaction.editReply({ content: t(interaction.guildId, "reminder.errUnknown") });
  }
}

// ── /reminder list ────────────────────────────────────────────────────────────

async function handleList(interaction) {
  await interaction.deferReply({ ephemeral: true });

  try {
    const items = listReminders(interaction.user.id);

    if (!items.length) {
      return interaction.editReply({ content: t(interaction.guildId, "reminder.listEmpty") });
    }

    const options = items.slice(0, MAX_REMINDERS).map(({ title, remindAt, timezone, recurrence }) => {
      const rawDesc = t(interaction.guildId, "reminder.listTimeDesc", {
        time:     formatDateTime(remindAt, timezone),
        timeLeft: timeUntil(remindAt, interaction.guildId),
        recur:    recurrence && recurrence !== "none" ? " 🔁" : "",
      });
      return {
        label:       title.slice(0, 100),
        value:       title.slice(0, 100),
        description: rawDesc.slice(0, 100),
      };
    });

    const menu = new StringSelectMenuBuilder()
      .setCustomId("reminder_list_select")
      .setPlaceholder(t(interaction.guildId, "reminder.listPlaceholder"))
      .addOptions(options);

    const row = new ActionRowBuilder().addComponents(menu);

    await interaction.editReply({
      content:    t(interaction.guildId, "reminder.listTitle", { count: items.length }),
      components: [row],
    });

    const reply = await interaction.fetchReply();

    const collector = reply.createMessageComponentCollector({
      filter: (i) => i.user.id === interaction.user.id && i.customId === "reminder_list_select",
      time:   60_000,
    });

    collector.on("collect", async (i) => {
      try {
        const selected = items.find((r) => r.title === i.values[0]);
        if (!selected) {
          return i.update({ content: t(interaction.guildId, "reminder.notFoundSelect"), components: [] });
        }

        const { title, content, remindAt, timezone, dm, channelId, targetUserId, recurrence } = selected;
        const destination = dm ? "DM 🔒" : `<#${channelId}>`;
        const target      = targetUserId ? `<@${targetUserId}>` : "—";
        const recurrenceText = recurrenceLabel(interaction.guildId, recurrence);

        const embed = new EmbedBuilder()
          .setColor(0xfbbf24)
          .setTitle(`⏰ ${title}`)
          .addFields(
            { name: t(interaction.guildId, "reminder.fieldContent"),    value: content,                            inline: false },
            { name: t(interaction.guildId, "reminder.fieldWhen"),       value: formatDateTime(remindAt, timezone), inline: true  },
            { name: t(interaction.guildId, "reminder.fieldLeft"),       value: timeUntil(remindAt, interaction.guildId), inline: true },
            { name: t(interaction.guildId, "reminder.fieldFor"),        value: target,                             inline: true  },
            { name: t(interaction.guildId, "reminder.fieldTo"),         value: destination,                        inline: true  },
            { name: t(interaction.guildId, "reminder.fieldRecurrence"), value: recurrenceText,                     inline: true  },
          )
          .setFooter({ text: t(interaction.guildId, "reminder.footerCancel", { title }) })
          .setTimestamp();

        await i.update({
          content:    t(interaction.guildId, "reminder.listTitle", { count: items.length }),
          embeds:     [embed],
          components: [row],
        });
      } catch (err) {
        console.error("[Reminder] collector error:", err);
        i.update({ content: t(interaction.guildId, "reminder.errUnknown"), components: [] }).catch(() => {});
      }
    });

    collector.on("end", () => {
      interaction.editReply({ components: [] }).catch(() => {});
    });
  } catch (err) {
    console.error("[Reminder] handleList error:", err);
    return interaction.editReply({ content: t(interaction.guildId, "reminder.errUnknown") });
  }
}

// ── Routers ───────────────────────────────────────────────────────────────────

async function handleRemind(interaction) {
  const sub = interaction.options.getSubcommand();
  if (sub === "add")    return handleAdd(interaction);
  if (sub === "config") return handleConfig(interaction);
  if (sub === "remove") return handleRemove(interaction);
  if (sub === "list")   return handleList(interaction);
  return interaction.reply({ content: "⚠️ Unknown subcommand.", flags: 64 });
}

// Entry point for the global interactionCreate listener — handles the two
// modal submissions that "add" / "config → edit" can produce.
async function handleModalSubmit(interaction) {
  const [action, idStr] = interaction.customId.split(":");
  if (action === "reminder_add_modal")  return handleAddModalSubmit(interaction);
  if (action === "reminder_edit_modal") return handleEditModalSubmit(interaction, Number(idStr));
}

module.exports = { init, handleRemind, handleModalSubmit, advanceRecurrence };