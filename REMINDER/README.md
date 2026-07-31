# Reminder

Set one-time or yearly recurring reminders. Mep sends a ping at the specified time via channel or DM. Perfect for birthdays and anniversaries.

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
| `yearly` | Repeat every year (e.g. birthdays) |

---

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German

---

## Database

| Table | Purpose |
|-------|---------|
| `reminders` | Pending reminders with title, content, time, recurrence |
