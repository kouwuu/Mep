# DELVIANT Plugin

**🖤 Delviant's Personal Delviant Collection**

A curated playlist of witch house, electroclash, angelcore, darkwave, and phonk tracks. URL-only storage means zero disk usage - all videos are hosted on Cloudinary and Vimeo.

**✨ Cross-Server Support:** All `/delviant` commands work in **any server or DM — even without Mep installed**! Perfect for sharing delviant discoveries across communities. See [App Authorization Guide](../docs/APP_AUTHORIZATION_GUIDE.md).

*curated by @delviant 🫶🏻*

**✨ Cross-Server Support:** All `/delviant` commands can be added to your Discord profile and used in **any server or DM — even without Mep installed**! The command trigger and user will be visible to everyone. See [App Authorization Guide](../docs/APP_AUTHORIZATION_GUIDE.md).

## Features

- **Cross-Server Discovery**: Share tracks anywhere without requiring Mep installation
- **Curated Collection**: Handpicked witch house, electroclash, angelcore, darkwave & phonk
- **Channel Subscriptions**: Get new additions automatically posted to your server
- **Shuffle Button**: Discover random tracks with built-in shuffle functionality
- **Zero Storage**: URL-only database (~KB for hundreds of tracks)
- **Auto-Unfurl**: Videos display with Discord's native player
- **Smart Cooldown**: Per-server 24h cooldown prevents same track spam
- **Usage Analytics**: Track plays, bandwidth usage, and popular tracks

## Commands

All commands use the `/delviant` prefix:

### Discovery Commands (Work Cross-Server)
- `/delviant random` - Discover a random track from the collection (with shuffle button)
- `/delviant play <title>` - Play a specific track by title (autocomplete)
- `/delviant latest` - Listen to the newest addition to the collection
- `/delviant list` - Browse the complete catalog (private view)

### Subscription Commands
- `/delviant subscribe [channel]` - Get new tracks posted automatically (or current channel)
- `/delviant unsubscribe [channel]` - Stop auto-posting

> **Note:** Discovery commands post publicly and show who triggered them, enabling cross-server sharing.

### Curator Commands (restricted to @delviant)
- `/delviant add <url> <title> <artist>` - Add a new track to the collection
- `/delviant remove <title>` - Remove a track from the collection

## Cooldown System

To prevent spam and reduce redundant bandwidth, DELVIANT implements a **24-hour cooldown system**:

- **Random/Shuffle in servers**: Won't re-post the same track to the same server within 24h (per-server cooldown)
- **Random/Shuffle in DMs**: Won't re-post the same track to the same user within 24h (per-user cooldown)
- **Cross-server usage**: Each server has independent cooldown - same track can play in different servers
- **Specific tracks**: `/delviant play` and `/delviant latest` bypass cooldown (intentional requests)
- **Smart handling**: If all tracks on cooldown, shows message to wait

This design balances:
- **Server channels**: Prevents spam, ensures variety
- **DMs**: Personal cooldown prevents user from seeing same track repeatedly
- **Cross-server discovery**: Each server/user has independent cooldown
- **User intent**: Specific requests always work

**Example:**
```
Server A: /delviant random → Track "Recrush"
Server A: /delviant random → Different track (Recrush on cooldown for 24h in Server A)
Server B: /delviant random → Could be "Recrush" (Server B has separate cooldown)
Your DM:  /delviant random → Track "Recrush" 
Your DM:  /delviant random → Different track (Recrush on cooldown for you for 24h)
Friend DM: /delviant random → Could be "Recrush" (friend has separate cooldown)
```

This cuts redundant fetches in servers AND DMs while maintaining discovery across different contexts.

## Usage Analytics

All plays are logged for bandwidth monitoring:

- **Track popularity**: See which tracks get the most plays
- **Server distribution**: Understand where usage comes from

## Genres

- 🖤 **Witch House** - Dark, occult-inspired electronic
- ⚡ **Electroclash** - Aggressive synth-punk fusion
- 🪽 **Angelcore** - Ethereal, celestial aesthetics
- 🌑 **Darkwave** - Gothic post-punk electronics
- 🔊 **Phonk** - Memphis rap meets dark trap

## Storage Efficiency

Example storage usage:
- 100 tracks = ~15KB of SQLite data
- 500 tracks = ~75KB of SQLite data

All videos stay on CDN - bot never downloads files.

## Supported Platforms

- **Cloudinary**: `https://res.cloudinary.com/[cloud]/video/upload/[...]/video.mp4`
- **Vimeo**: `https://vimeo.com/[video_id]`

Discord auto-embeds both formats with full video player.

**For cooldown features, see legacy documentation in the `/legacy` folder.**

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish
