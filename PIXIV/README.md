# Pixiv

Subscribe to Pixiv artists and have their new artwork automatically posted to a Discord channel. Polls Pixiv's public AJAX API every 5 minutes.

---

## Commands

| Command | Type | Description |
|---------|------|-------------|
| `/pixiv subscribe <artist> <channel> [filter_nsfw]` | slash | Subscribe to an artist (admin only) |
| `/pixiv unsubscribe <artist>` | slash | Stop following an artist |
| `/pixiv list` | slash | Show all Pixiv subscriptions in this server |
| `/pixiv trace <artist> <channel>` | slash | Fetch and post all historical works from an artist |

`<artist>` accepts a Pixiv profile URL or numeric user ID.

### Subscribe Options

- `artist` **(required)**: Pixiv profile URL or numeric user ID
- `channel` **(required)**: Discord channel where new works will be posted
- `filter_nsfw` *(optional)*: Set to `true` to filter out R-18/NSFW content (default: `false` - allow all content)

**Examples:**
```
/pixiv subscribe artist:https://www.pixiv.net/en/users/12345 channel:#art
/pixiv subscribe artist:12345 channel:#art filter_nsfw:true
```

---

## NSFW Content Filtering

The `filter_nsfw` option allows you to control whether R-18/NSFW content should be posted:

- **`false` (default)**: All content including NSFW/R-18 works will be posted
- **`true`**: Only SFW content will be posted, R-18 works are automatically filtered

**Note**: This is different from Discord's channel NSFW setting. The Pixiv filter works independently:
- Works with xRestrict >= 1 are considered NSFW/R-18
- Filter applies per subscription, not per channel
- You can have multiple subscriptions to the same artist with different filter settings in different channels

---

## Limits

- Max 15 subscriptions per server (unlimited for bot developer guilds)
- Admin-only for subscribe/unsubscribe/trace

---

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Database

Stores subscriptions in `data/plugins/pixiv.db`.

| Table | Purpose |
|-------|---------|
| `subscriptions` | Per-guild artist subscriptions with last seen post ID and NSFW filter preference |
