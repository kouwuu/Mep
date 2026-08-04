# Reminder

Set one-time or recurring reminders. Mep sends a ping at the specified time via channel or DM. Perfect for birthdays, anniversaries, and regular tasks.

---

## Commands

| Command | Type | Description |
|---------|------|-------------|
| `/reminder set <title> <content> <date> <time> [options]` | slash | Create a new reminder |
| `/reminder remove <title>` | slash | Delete a reminder by title |
| `/reminder list` | slash | View all your pending reminders |

### Options for `/reminder set`

| Option | Description |
|--------|-------------|
| `timezone` | Timezone (default UTC+7 Vietnam) |
| `user` | Remind someone else instead of yourself |
| `dm` | Send as DM instead of channel message |
| `channel` | Override the target channel |

---

## Recurrence Options

After creating a reminder, you can configure it to repeat automatically:

| Recurrence | Icon | Description | Use Cases |
|------------|------|-------------|-----------|
| **Once** | 1️⃣ | One-time reminder (default) | Appointments, deadlines |
| **Daily** | 📆 | Repeats every day | Daily tasks, medication |
| **Weekly** | 🗓️ | Repeats every week | Weekly meetings, habits |
| **Monthly** | 📅 | Repeats every month | Bill payments, monthly check-ins |
| **Yearly** | 🔁 | Repeats every year | Birthdays, anniversaries |

Configure recurrence using `/reminder config` after creating the reminder.

---

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Database

| Table | Purpose |
|-------|---------|
| `reminders` | Pending reminders with title, content, time, recurrence |
