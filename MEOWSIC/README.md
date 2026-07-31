# MEOWSIC Plugin

A URL-only music video library plugin for Mep bot. Store and share your own music videos hosted on Cloudinary and Vimeo without using any disk space.

**✨ Cross-Server Support:** `/music random` and all other `/music` commands can be added to your Discord profile and used in any server or DM — even without Mep installed! See [App Authorization Guide](../docs/APP_AUTHORIZATION_GUIDE.md).

## Features

- **Zero Disk Space**: Only stores URLs and metadata in SQLite (~KB for hundreds of tracks)
- **URL-Only Storage**: Never downloads video files - Discord fetches directly from CDN
- **Supported Platforms**: Cloudinary and Vimeo
- **Channel Subscriptions**: Auto-post new music to subscribed channels when tracks are added
- **Shuffle Button**: `/music random` includes a shuffle button to play more random tracks
- **Rich Embeds**: Beautiful video players with track metadata

## Commands

All commands use the `/music` prefix:

### User Commands
- `/music play <title>` - Play a specific track by title (autocomplete)
- `/music random` - Play a random track with a shuffle button to get more random tracks
- `/music latest` - Play the most recently added track
- `/music list` - Show all tracks in the library
- `/music subscribe [channel]` - Subscribe a channel (or current channel) to auto-posts of new tracks
- `/music unsubscribe [channel]` - Unsubscribe a channel (or current channel) from auto-posts

### Dev Commands (restricted to bot developers)
- `/music add <url> <title> <artist>` - Add a new track to the library
- `/music remove <title>` - Remove a track from the library (autocomplete)

## Database Schema

### `tracks` table
- `id` - Auto-increment primary key
- `url` - Video URL (embed-friendly)
- `title` - Track title
- `artist` - Artist name
- `platform` - Platform (cloudinary, vimeo)
- `date_added` - Unix timestamp

### `subscriptions` table
- `guild_id` - Discord guild ID
- `channel_id` - Discord channel ID
- Composite primary key: (guild_id, channel_id)

## URL Formats

### Cloudinary
```
https://res.cloudinary.com/[cloud]/video/upload/[...]/video.mp4
```

### Vimeo
```
https://vimeo.com/[video_id]
```

Discord will auto-embed both formats.

## Storage Efficiency

Example storage usage:
- 100 tracks = ~15KB of SQLite data
- 500 tracks = ~75KB of SQLite data

All videos stay on CDN - bot never downloads files.

## Future Features

- Playlist support
- Track statistics (play count, reactions)
- Search by artist
- YouTube support
