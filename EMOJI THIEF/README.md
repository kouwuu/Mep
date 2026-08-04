# EmojiThief Plugin

Lets any server member right-click a Discord message and instantly download all custom emojis, stickers, and GIFs it contains as image files.

---

## How to Use

1. Find a message that has a custom emoji, sticker, or GIF.
2. Right-click the message (or long-press on mobile).
3. Go to **Apps → Steal Emoji / Sticker**.
4. Mep replies to you **privately** with all downloadable files attached.

---

## Supported Assets

| Asset | Format | Notes |
|---|---|---|
| Custom emoji (static) | `.png` | Up to 256 px |
| Custom emoji (animated) | `.gif` | Full animation |
| Discord sticker (PNG/APNG) | `.png` | Up to 320 px |
| Discord sticker (GIF) | `.gif` | Up to 320 px |
| Discord sticker (Lottie) | `.json` | Vector — use LottieFiles.com to preview |
| GIF attachment | `.gif` | Direct upload only |
| Tenor / Giphy link | `.gif` | Follows redirect to raw media |

> **Limit:** Up to 9 assets per message (Discord's attachment cap).

> **Size:** Files over 8 MB are skipped with a warning (Discord upload limit).

> **Replies are ephemeral** — only the person who ran the command can see the result.

---

## Commands

| Command | Type | Description |
|---|---|---|
| `Steal Emoji / Sticker` | Message Context Menu | Extract and download assets from a message |

---

## Events Emitted

None — this plugin is fully stateless and self-contained.

---

## Events Consumed

None.

---

## Environment Variables

None required.

---

## Deployment

This plugin registers a **Message Context Menu** command, not a slash command.  
Run the standard deploy script after adding the plugin:

```bash
node deploy-all-commands.js
```

The `commands.js` file exports a `commands` array that the deploy script picks up automatically.

---

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Notes

- Standard Unicode emoji (e.g. 😀) are built into the OS and cannot be downloaded — only **custom server emoji** are extractable.
- Lottie stickers are vector animations served as JSON. To view them, drop the `.json` file into [LottieFiles.com](https://lottiefiles.com/preview).
- The reply is ephemeral so it's not visible to others in the channel.
