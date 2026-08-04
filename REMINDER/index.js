const { PluginDatabase } = require("../core/PluginDatabase");
const { scheduler } = require("../core/Scheduler");
const { errorHandler } = require("../core/errorHandler");
const { t } = require("../core/i18n");
const { init, handleRemind, handleModalSubmit, advanceRecurrence } = require("./src/handler");

const db = new PluginDatabase("Reminder");

let _interactionListener = null;

module.exports = {
  name: "Reminder",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  async healthCheck() {
    return { ok: true, details: "healthy" };
  },

  async onLoad(client) {
    await db.autoInit([
      {
        version: 1,
        sql: `
          CREATE TABLE IF NOT EXISTS reminders (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            guild_id       TEXT    NOT NULL,
            user_id        TEXT    NOT NULL,
            channel_id     TEXT    NOT NULL,
            target_user_id TEXT    NOT NULL DEFAULT '',
            title          TEXT    NOT NULL,
            content        TEXT    NOT NULL,
            remind_at      INTEGER NOT NULL,
            timezone       TEXT    NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
            dm             INTEGER NOT NULL DEFAULT 0,
            sent           INTEGER NOT NULL DEFAULT 0,
            UNIQUE(user_id, title)
          );
        `,
      },
      {
        version: 2,
        sql: `ALTER TABLE reminders ADD COLUMN target_user_id TEXT NOT NULL DEFAULT '';`,
      },
      {
        version: 3,
        sql: `ALTER TABLE reminders ADD COLUMN yearly INTEGER NOT NULL DEFAULT 0;`,
      },
      {
        version: 4,
        sql: `
          ALTER TABLE reminders ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none';
          UPDATE reminders SET recurrence = 'yearly' WHERE yearly = 1;
        `,
      },
    ], init);
  },

  async onEnable(client) {
    scheduler.schedule("reminder:check", 30_000, async () => {
      const database = db.get();
      const due = database
        .prepare(
          `SELECT id, guild_id, user_id, channel_id, target_user_id, title, content, dm, recurrence, timezone
           FROM reminders
           WHERE sent = 0 AND remind_at <= ?`
        )
        .all(Date.now());

      for (const reminder of due) {
        await fireReminder(client, reminder);
      }
    });

    _interactionListener = (interaction) => {
      return errorHandler.withBoundary(
        { plugin: "Reminder", command: interaction.commandName ?? interaction.customId },
        async () => {
          if (interaction.isChatInputCommand()) {
            if (interaction.commandName !== "reminder") return;
            return handleRemind(interaction);
          }
          if (interaction.isModalSubmit()) {
            if (!interaction.customId.startsWith("reminder_")) return;
            return handleModalSubmit(interaction);
          }
          // Buttons and select menus for a given reminder are handled by the
          // per-message collector set up in handler.js, not here.
        }
      ).catch(async (err) => {
        console.error("[Reminder] Unhandled interaction error:", err);
        const reply = interaction.deferred || interaction.replied
          ? interaction.editReply
          : interaction.reply;
        await reply
          .call(interaction, { content: "⚠️ An unexpected error occurred.", flags: 64 })
          .catch(() => {});
      });
    };

    client.on("interactionCreate", _interactionListener);
    console.log("[Reminder] ✅ Ready — /reminder add | config | remove | list");
  },

  async onDisable(client) {
    if (_interactionListener) {
      client.off("interactionCreate", _interactionListener);
      _interactionListener = null;
    }
    scheduler.stop("reminder:check");
  },

  async onUnload(client) {
    db.close();
  },
};

async function fireReminder(client, reminder) {
  const {
    id,
    guild_id:       guildId,
    user_id:        userId,
    channel_id:     channelId,
    target_user_id: targetUserId,
    title, content, dm,
    recurrence,
    timezone,
  } = reminder;

  // targetUserId falls back to the reminder owner for old rows without it
  const pingId       = targetUserId || userId;
  const isSelf       = pingId === userId;
  const plainMessage = `<@${pingId}> ${content}`;

  try {
    if (dm) {
      // Always DM the reminder owner
      const owner = await client.users.fetch(userId);
      await owner.send({ content: plainMessage });

      // If the reminder is for someone else, DM them too
      if (!isSelf) {
        const target = await client.users.fetch(pingId);
        await target.send({ content: plainMessage }).catch((err) => {
          console.warn(`[Reminder] Could not DM target ${pingId}: ${err.message}`);
        });
      }
    } else {
      const guild   = client.guilds.cache.get(guildId);
      const channel = guild?.channels.cache.get(channelId);

      if (channel) {
        await channel.send({ content: plainMessage });
      } else {
        // Channel gone — fall back to DMing the owner
        const owner = await client.users.fetch(userId);
        await owner.send({
          content: t(guildId, "reminder.fallbackDm", { msg: plainMessage }),
        });
      }
    }

    if (recurrence && recurrence !== "none") {
      // Reschedule for the next occurrence instead of marking sent
      const nextAt = advanceRecurrence(reminder.remind_at ?? Date.now(), timezone, recurrence);
      if (nextAt) {
        db.get()
          .prepare(`UPDATE reminders SET remind_at = ?, sent = 0 WHERE id = ?`)
          .run(nextAt, id);
        console.log(`[Reminder] ↻ Rescheduled ${recurrence} "${title}" for ${userId} → ${new Date(nextAt).toISOString()}`);
      } else {
        // Couldn't compute next occurrence (shouldn't happen) — mark sent to avoid loop
        db.get().prepare(`UPDATE reminders SET sent = 1 WHERE id = ?`).run(id);
        console.warn(`[Reminder] ✗ Could not advance ${recurrence} reminder "${title}" — marked sent`);
      }
    } else {
      db.get().prepare(`UPDATE reminders SET sent = 1 WHERE id = ?`).run(id);
    }

    console.log(`[Reminder] ✓ Fired "${title}" for ${userId}`);
  } catch (err) {
    console.error(`[Reminder] ✗ Failed to fire "${title}":`, err.message);
    // Mark sent to avoid infinite retry loop
    db.get().prepare(`UPDATE reminders SET sent = 1 WHERE id = ?`).run(id);
  }
}