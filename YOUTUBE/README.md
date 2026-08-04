# YouTube

Subscribe to YouTube channels and have their new videos automatically posted to a Discord channel. Polls YouTube Data API v3 every 10 minutes.

---

## Commands

| Command | Type | Description |
|---------|------|-------------|
| `/youtube subscribe <channel> <discord_channel>` | slash | Subscribe to a YouTube channel (admin only) |
| `/youtube unsubscribe <channel>` | slash | Stop following a YouTube channel |
| `/youtube list` | slash | Show all YouTube subscriptions in this server |

`<channel>` accepts:
- YouTube channel URL (e.g., `https://youtube.com/@username` or `https://youtube.com/channel/UC...`)
- Handle (e.g., `@username`)
- Channel ID (e.g., `UC...`)

### Subscribe Options

- `channel` **(required)**: YouTube channel URL, @handle, or channel ID (UC...)
- `discord_channel` **(required)**: Discord channel where new videos will be posted

**Examples:**
```
/youtube subscribe channel:https://youtube.com/@LinusTechTips discord_channel:#tech
/youtube subscribe channel:@MrBeast discord_channel:#videos
/youtube subscribe channel:UCX6OQ3DkcsbYNE6H8uQQuVA discord_channel:#music
```

---

## Setup

**Required:** YouTube Data API v3 key

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (or select existing)
3. Enable **YouTube Data API v3**
4. Create credentials → API key
5. Add the API key to your `.env`:
   ```
   YOUTUBE_API_KEY=your_api_key_here
   ```

**Optional environment variables:**
```
YOUTUBE_POLL_INTERVAL_MS=600000    # Poll interval (default: 10 minutes)
YOUTUBE_POST_DELAY_MS=3000         # Delay between posting videos (default: 3s)
```

---

## Limits

- Max 15 subscriptions per server (unlimited for bot developer guilds)
- Admin-only for subscribe/unsubscribe
- YouTube API quota: 10,000 units/day (free tier)
  - Each poll cycle costs ~3-5 units per subscribed channel
  - Default settings (10min interval) = ~150 units/day per channel
  - Free tier supports ~60-70 active channel subscriptions across all servers

---

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Database

Stores subscriptions in `data/plugins/youtube.db`.

| Table | Purpose |
|-------|---------|
| `subscriptions` | Per-guild YouTube channel subscriptions with last seen video ID |

---

## API Usage Notes

- Uses YouTube Data API v3 (public, no OAuth required)
- Searches for latest videos via `search.list` endpoint
- Resolves handles/URLs to channel IDs via `channels.list`
- Respects rate limits automatically via axios timeout
- Free tier quota is sufficient for moderate usage

---

## How It Works

1. Every 10 minutes, the poller fetches the latest 15 videos from each subscribed channel
2. Compares video IDs to the last seen video for each guild subscription
3. Posts new videos (up to 3 per cycle) to the configured Discord channel
4. On first subscription, posts the 2 most recent videos as a seed

---

## Privacy & Compliance

- ✅ Uses official YouTube Data API v3
- ✅ No scraping or unofficial methods
- ✅ Complies with Discord Developer ToS
- ✅ Only accesses public video data
- ✅ No user tracking or data collection
