# Sticky

Keeps a message pinned to the *bottom* of a channel so it never gets flooded away by chat activity — including when the message you're stickifying was originally sent by another bot.

## How it works

One sticky per channel. Every time a new message lands in that channel, a counter ticks up. Once the counter hits `trigger_after` (default 4), Sticky deletes its old repost and sends a fresh copy at the bottom of the channel, resetting the counter. A hard 3s cooldown (`MIN_REPOST_INTERVAL_MS`) prevents rapid-fire delete/resend loops in very busy channels even if `after` is set to 1.

## Usage

### Slash commands (`/sticky ...`)

| Subcommand | What it does |
|---|---|
| `create text:<string> [after:<int>]` | Sticks a message you type directly |
| `from message:<id or link> [after:<int>]` | Stickifies an *existing* message — text + embeds, works on bot messages too |
| `remove` | Removes the sticky and deletes its last post |
| `pause` / `resume` | Temporarily stops/resumes reposting without losing the config |
| `interval after:<int>` | Changes the repost threshold |
| `info` | Shows status, interval, and progress for this channel |
| `list` | Lists every sticky in the server |

All management subcommands default to requiring **Manage Messages** (set via `setDefaultMemberPermissions` — server admins can further restrict this in Integrations settings).

### Context menu — "Make Sticky"

Right-click (or long-press on mobile) any message → **Apps → Make Sticky**. This is the fastest way to stickify a bot's message (e.g. an announcement, a leaderboard post, a rules embed) without retyping anything.

## Known limitation: attachments

Raw file/image **attachments** on a Discord message are served through signed CDN URLs that expire (~24h). Sticky intentionally does **not** attempt to re-host these — only message `content` text and `embeds` are captured, since embeds are stored as structured JSON and survive indefinitely. If you `/sticky from` a message that's *only* an image attachment with no embed or caption, Sticky will tell you it has nothing to stick. Workaround: attach the image via an embed (e.g. through another bot, or `EmbedBuilder.setImage()`), then stickify that.

## Data model

```sql
sticky_messages (
  guild_id, channel_id UNIQUE, content, embed_json,
  author_id, current_message_id, trigger_after,
  message_counter, enabled, last_reposted_at,
  created_at, updated_at
)
```

One row per channel (`channel_id` is UNIQUE) — creating a new sticky in a channel that already has one just replaces it.

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Setup checklist

1. Drop this folder into your plugins directory as `Sticky/`.
2. Add `./Sticky/src/commands.js` slash commands **and** `contextMenuCommands` to your `deploy-all-commands.js` / `autoDeploy()` — this plugin exports both `slashCommands` and `contextMenuCommands` from `src/commands.js`, so make sure your deploy script registers both arrays, not just `module.exports` as a flat array.
3. Restart the bot.
