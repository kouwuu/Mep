# Roomlet Plugin Setup Guide

Quick guide to get the Roomlet plugin running in your Discord bot.

## Prerequisites

- Mep bot version 1.0.0 or higher
- Node.js 18+ 
- Discord bot with proper permissions
- axios dependency (already included in Mep)

## Installation

The plugin is auto-discovered by the bot's plugin manager. No manual registration needed!

### Step 1: Bot Permissions

Ensure your bot has these permissions in target channels:
- `SEND_MESSAGES`
- `EMBED_LINKS`
- `VIEW_CHANNEL`

### Step 2: Environment Variables (Optional)

Add these to your `.env` file to customize behavior:

```env
# Roomlet polling interval (default: 120000 = 2 minutes)
ROOMLET_POLL_INTERVAL_MS=120000

# Delay between posting items (default: 3000 = 3 seconds)
ROOMLET_POST_DELAY_MS=3000

# Custom API URL (optional)
ROOMLET_API_URL=https://koregous.vercel.app/api/feed/latest
```

### Step 3: Start the Bot

```bash
npm start
```

The plugin will automatically:
1. Create its database tables
2. Register slash commands
3. Start the polling loop

## Usage

### Subscribe to a Category

```
/roomlet subscribe type:category identifier:photography channel:#art
```

**Popular categories:**
- `photography`
- `art`
- `gaming`
- `design`
- `music`
- `writing`

### Subscribe to a Creator

```
/roomlet subscribe type:creator identifier:@username channel:#creators
```

### List Subscriptions

```
/roomlet list
```

### Unsubscribe

```
/roomlet unsubscribe type:category identifier:photography
/roomlet unsubscribe type:creator identifier:@username
```

## NSFW Content Handling

- ✅ **NSFW channels**: All content (including NSFW) will be posted
- ⛔ **SFW channels**: NSFW content is automatically filtered out

To enable NSFW content in a channel:
1. Go to channel settings
2. Enable "Age-Restricted Channel (NSFW)"

## Subscription Limits

- **Free servers**: 10 subscriptions max
- **Bot developer servers**: Unlimited

To check if your server has unlimited subscriptions, the server owner must be marked as a bot developer in the core permissions system.

## Verification

After starting the bot, verify the plugin loaded:

1. Check bot logs for: `[Roomlet] ✅ Ready`
2. Check polling started: `[Roomlet] Polling started — interval 120s, post delay 3s`
3. Try the `/roomlet list` command

## Troubleshooting

### Commands not appearing

1. Restart Discord client (slash commands cache)
2. Check bot logs for command registration errors
3. Verify bot has `applications.commands` scope

### No posts appearing

1. Verify subscription exists: `/roomlet list`
2. Check channel permissions (bot needs `SEND_MESSAGES` and `EMBED_LINKS`)
3. Check if content is NSFW and channel is SFW (filtered out)
4. Check bot logs for API errors

### API connection errors

Test the API manually:
```bash
curl https://koregous.vercel.app/api/feed/latest?limit=5
```

If the API is down, the plugin will log errors but continue polling.

## Database

The plugin creates a SQLite database at:
```
data/plugins/Roomlet.sqlite3
```

**Schema:**
```sql
subscriptions (
  guild_id, 
  channel_id, 
  sub_type,      -- 'category' or 'creator'
  identifier,    -- slug or username
  display_name,
  last_item_id,
  created_at
)
```

## Monitoring

Check plugin health:
```
/mep status
```

This shows:
- Plugin state (enabled/disabled)
- Health check status
- Polling job info (next run, run count)

## Advanced Configuration

### Change polling interval

In `.env`:
```env
# Poll every 5 minutes instead of 2
ROOMLET_POLL_INTERVAL_MS=300000
```

### Disable for specific guilds

Use the plugin manager:
```
/mep disable Roomlet
```

To re-enable:
```
/mep enable Roomlet
```

## Development Notes

### File Structure

```
ROOMLET/
├── index.js              # Plugin entry point
├── constants.js          # Configuration constants
├── README.md             # Plugin documentation
├── SETUP_GUIDE.md        # This file
├── src/
│   ├── commands.js       # Slash command definitions
│   ├── database.js       # DB operations
│   ├── handlers.js       # Command handlers
│   ├── poller.js         # Background polling loop
│   └── roomletApi.js     # API wrapper
└── locales/
    ├── en.js             # English translations
    ├── de.js             # German translations
    └── vi.js             # Vietnamese translations
```

### Adding New Locales

1. Copy `locales/en.js` to `locales/{locale}.js`
2. Translate all strings in the `roomlet` object
3. Restart bot (locales auto-reload)

### Debugging

Enable verbose logging by checking:
```javascript
// In poller.js, pollOnce() logs:
console.log(`[Roomlet] guild=${sub.guild_id} ${key} posted ${toDeliver.length} item(s)`);
```

Watch for these log messages:
- `[Roomlet] Polling started`
- `[Roomlet] Posted N initial items`
- `[Roomlet] Poll error for {key}`
- `[Roomlet] Skipping NSFW content in SFW channel`

## Support

For issues or questions:
1. Check bot logs in console
2. Review the main README.md for plugin details
3. Test the API endpoint manually
4. Verify channel permissions

## Next Steps

- Add more subscriptions with `/roomlet subscribe`
- Set up category-specific channels (e.g., #photography, #art)
- Enable NSFW channels for mature content
- Monitor with `/mep status` and `/roomlet list`

Enjoy your automated Roomlet feed! 🎨📸
