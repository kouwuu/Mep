# ROOMLET Plugin

RSS-style plugin for subscribing to Roomlet collections. Automatically posts new collections from specific categories or creators to Discord channels.

## Features

- **Category Subscriptions**: Subscribe to categories like `photography`, `art`, `gaming`, etc.
- **Creator Subscriptions**: Subscribe to specific creators by username
- **NSFW Filtering**: Automatically filters NSFW content in SFW channels
- **Multi-Guild Support**: Each server can have up to 10 subscriptions (unlimited for bot developer guilds)
- **Rich Embeds**: Beautiful Discord embeds with thumbnails, creator info, and category tags
- **Automatic Polling**: Checks for new collections every 2 minutes

## Commands

All commands require admin permissions.

### `/roomlet subscribe`
Subscribe to a Roomlet category or creator.

**Parameters:**
- `type`: Choose `category` or `creator`
- `identifier`: Category slug (e.g. `photography`) or creator username (e.g. `@johndoe`)
- `channel`: The Discord channel where new collections will be posted

**Examples:**
```
/roomlet subscribe type:category identifier:photography channel:#art
/roomlet subscribe type:creator identifier:@johndoe channel:#creators
```

### `/roomlet unsubscribe`
Stop following a category or creator.

**Parameters:**
- `type`: Choose `category` or `creator`
- `identifier`: Category slug or creator username

**Examples:**
```
/roomlet unsubscribe type:category identifier:photography
/roomlet unsubscribe type:creator identifier:@johndoe
```

### `/roomlet list`
Show all active Roomlet subscriptions in the server.

## Configuration

### Environment Variables

Add these to your `.env` file to customize behavior:

```env
# Poll interval in milliseconds (default: 120000 = 2 minutes)
ROOMLET_POLL_INTERVAL_MS=120000

# Delay between posting multiple items in milliseconds (default: 3000 = 3 seconds)
ROOMLET_POST_DELAY_MS=3000

# Custom Roomlet API URL (optional, defaults to https://koregous.vercel.app/api/feed/latest)
ROOMLET_API_URL=https://koregous.vercel.app/api/feed/latest
```

## How It Works

1. **Polling**: The plugin polls the Roomlet feed API every 2 minutes (configurable)
2. **Filtering**: It fetches new collections based on your subscriptions (category or creator)
3. **NSFW Protection**: NSFW content is only posted to NSFW-marked Discord channels
4. **Deduplication**: Tracks the last posted item ID to avoid duplicates
5. **Burst Control**: Posts up to 3 new items per subscription per poll cycle to avoid spam

## API Integration

This plugin uses the public Roomlet feed API:

- **Endpoint**: `https://koregous.vercel.app/api/feed/latest`
- **Authentication**: None required (public data)
- **Rate Limiting**: Respects polite polling intervals (2+ minutes)

### API Features Used

- Category filtering: `?category=<slug>`
- Creator filtering: `?creator=<username>`
- Time-based filtering: `?since=<ISO timestamp>`
- Result limiting: `?limit=<number>`

## Database Schema

```sql
CREATE TABLE subscriptions (
  guild_id       TEXT NOT NULL,
  channel_id     TEXT NOT NULL,
  sub_type       TEXT NOT NULL,      -- 'category' or 'creator'
  identifier     TEXT NOT NULL,      -- category slug or creator username
  display_name   TEXT DEFAULT '',    -- human-readable name
  last_item_id   TEXT,                -- ID of last posted collection
  created_at     INTEGER DEFAULT (strftime('%s','now')),
  PRIMARY KEY (guild_id, sub_type, identifier)
);
```

## Limits

- **Free Servers**: 10 subscriptions maximum
- **Developer Guilds**: Unlimited subscriptions
- **Initial Posts**: Shows 3 most recent collections on first subscription
- **Burst Limit**: Posts max 3 new items per poll cycle per subscription

## Troubleshooting

### No posts appearing

1. Check channel permissions (bot needs `SEND_MESSAGES` and `EMBED_LINKS`)
2. Verify the category/creator has published new collections
3. Check bot logs for API errors
4. Ensure NSFW content isn't being filtered (check channel NSFW setting)

### Duplicate posts

- The plugin tracks `last_item_id` to prevent duplicates
- If you see duplicates, check bot logs for database errors

### API errors

- Verify Roomlet API is accessible: `https://koregous.vercel.app/api/feed/latest`
- Check your network connection
- Review configured `ROOMLET_API_URL` in `.env`

## Similar Plugins

- **BLUESKY**: Subscribe to Bluesky accounts
- **PIXIV**: Subscribe to Pixiv artists

## Support

For issues or feature requests, check the main bot documentation or contact the bot developer.

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Version

- **Plugin Version**: 1.0.0
- **Bot Version Required**: 1.0.0
- **Dependencies**: None (core only)
