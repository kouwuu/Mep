const {
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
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

function upsertReminder({ guildId, userId, channelId, targetUserId, title, content, remindAt, timezone, dm, yearly }) {
  const database = db.get();
  const existing = database
    .prepare(`SELECT id FROM reminders WHERE user_id = ? AND title = ?`)
    .get(userId, title);

  if (existing) {
    database
      .prepare(
        `UPDATE reminders
            SET content=?, remind_at=?, timezone=?, dm=?, sent=0, channel_id=?, target_user_id=?, yearly=?
          WHERE user_id=? AND title=?`
      )
      .run(content, remindAt, timezone, dm ? 1 : 0, channelId, targetUserId, yearly ? 1 : 0, userId, title);
  } else {
    database
      .prepare(
        `INSERT INTO reminders
           (guild_id, user_id, channel_id, target_user_id, title, content, remind_at, timezone, dm, yearly)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(guildId, userId, channelId, targetUserId, title, content, remindAt, timezone, dm ? 1 : 0, yearly ? 1 : 0);
  }
}

function removeReminder(userId, title) {
  const database = db.get();
  const existing = database
    .prepare(`SELECT id FROM reminders WHERE user_id = ? AND title = ?`)
    .get(userId, title);
  if (!existing) return false;
  database.prepare(`DELETE FROM reminders WHERE user_id = ? AND title = ?`).run(userId, title);
  return true;
}

function listReminders(userId) {
  return db.get()
    .prepare(
      `SELECT title, content, remind_at, timezone, dm, channel_id, target_user_id, yearly
       FROM reminders
       WHERE user_id = ? AND sent = 0
       ORDER BY remind_at ASC`
    )
    .all(userId)
    .map((r) => ({
      title:        r.title,
      content:      r.content,
      remindAt:     r.remind_at,
      timezone:     r.timezone,
      dm:           !!r.dm,
      channelId:    r.channel_id,
      targetUserId: r.target_user_id,
      yearly:       !!r.yearly,
    }));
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

// Advance a UTC timestamp by exactly one year in the given timezone,
// preserving the wall-clock time (handles DST shifts and Feb 29 → Feb 28).
function advanceOneYear(ms, timezone) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
    hour12: false,
  });
  const p = Object.fromEntries(
    f.formatToParts(new Date(ms)).map(({ type, value }) => [type, value])
  );
  // Bump year, keep everything else; Feb 29 → Feb 28 on non-leap years
  const nextYear = Number(p.year) + 1;
  const nextDateStr = `${p.day}/${p.month.replace(/^0/, "")}/${String(nextYear).slice(-2)}`;
  const timeStr = `${p.hour}:${p.minute}`;
  return parseDateTime(nextDateStr, timeStr, timezone) ?? null;
}

function formatDateTime(ms, timezone) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: timezone, day: "2-digit", month: "2-digit",
    year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(ms));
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

// ── /reminder set ─────────────────────────────────────────────────────────────

async function handleSet(interaction) {
  await interaction.deferReply({ ephemeral: true });

  try {
    const title      = interaction.options.getString("title");
    const content    = interaction.options.getString("content");
    const dateStr    = interaction.options.getString("date");
    const timeStr    = interaction.options.getString("time");
    const timezone   = interaction.options.getString("timezone") ?? DEFAULT_TZ;
    const dm         = interaction.options.getBoolean("dm") ?? false;
    const yearly     = interaction.options.getBoolean("yearly") ?? false;
    const channel    = interaction.options.getChannel("channel");
    const targetUser = interaction.options.getUser("user") ?? interaction.user;
    const channelId  = dm ? interaction.channelId : (channel?.id ?? interaction.channelId);

    const remindAt = parseDateTime(dateStr, timeStr, timezone);

    if (!remindAt) {
      return interaction.editReply({ content: t(interaction.guildId, "reminder.errFormat") });
    }
    if (remindAt <= Date.now()) {
      return interaction.editReply({ content: t(interaction.guildId, "reminder.errPast") });
    }

    const database = db.get();
    const existingTitle = database
      .prepare(`SELECT id FROM reminders WHERE user_id = ? AND title = ?`)
      .get(interaction.user.id, title);

    if (!existingTitle && countReminders(interaction.user.id) >= MAX_REMINDERS) {
      return interaction.editReply({
        content: t(interaction.guildId, "reminder.errTooMany", { max: MAX_REMINDERS }),
      });
    }

    upsertReminder({
      guildId:      interaction.guildId,
      userId:       interaction.user.id,
      channelId,
      targetUserId: targetUser.id,
      title, content, remindAt, timezone, dm, yearly,
    });

    const isSelf = targetUser.id === interaction.user.id;
    return interaction.editReply({
      content: t(interaction.guildId, isSelf ? "reminder.setSuccess" : "reminder.setSuccessFor", {
        user: `<@${targetUser.id}>`,
      }),
    });
  } catch (err) {
    console.error("[Reminder] handleSet error:", err);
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

    const options = items.slice(0, MAX_REMINDERS).map(({ title, remindAt, timezone, yearly }) => {
      const rawDesc = t(interaction.guildId, "reminder.listTimeDesc", {
        time:     formatDateTime(remindAt, timezone),
        timeLeft: timeUntil(remindAt, interaction.guildId),
        yearly:   yearly ? " 🔁" : "",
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

        const { title, content, remindAt, timezone, dm, channelId, targetUserId, yearly } = selected;
        const destination = dm ? "DM 🔒" : `<#${channelId}>`;
        const target      = targetUserId ? `<@${targetUserId}>` : "—";
        const recurrence  = yearly
          ? t(interaction.guildId, "reminder.yearly")
          : t(interaction.guildId, "reminder.once");

        const embed = new EmbedBuilder()
          .setColor(0xfbbf24)
          .setTitle(`⏰ ${title}`)
          .addFields(
            { name: t(interaction.guildId, "reminder.fieldContent"),    value: content,                            inline: false },
            { name: t(interaction.guildId, "reminder.fieldWhen"),       value: formatDateTime(remindAt, timezone), inline: true  },
            { name: t(interaction.guildId, "reminder.fieldLeft"),       value: timeUntil(remindAt, interaction.guildId), inline: true },
            { name: t(interaction.guildId, "reminder.fieldFor"),        value: target,                             inline: true  },
            { name: t(interaction.guildId, "reminder.fieldTo"),         value: destination,                        inline: true  },
            { name: t(interaction.guildId, "reminder.fieldRecurrence"), value: recurrence,                         inline: true  },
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

// ── Router ────────────────────────────────────────────────────────────────────

async function handleRemind(interaction) {
  const sub = interaction.options.getSubcommand();
  if (sub === "set")    return handleSet(interaction);
  if (sub === "remove") return handleRemove(interaction);
  if (sub === "list")   return handleList(interaction);
  return interaction.reply({ content: "⚠️ Unknown subcommand.", flags: 64 });
}

module.exports = { init, handleRemind, advanceOneYear };