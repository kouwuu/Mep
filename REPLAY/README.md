# REPLAY Plugin

Automatically fixes social media embeds in Discord by replacing platform URLs with embed-friendly alternatives.

## Documentation

📚 **[Complete Documentation](./docs/README.md)** - Setup guides, troubleshooting, and technical details

**Quick Links:**
- ✅ [Your Setup Status](./docs/SETUP_COMPLETE.md) - Test your current configuration
- 🎬 [Facebook Setup](./docs/FACEBOOK_THREE_TIER_UPDATE.md) - Three-tier extraction system
- 🤖 [yt-dlp Auto-Installer](./docs/YTDLP_AUTO_INSTALLER.md) - How it works
- 🍪 [Cookie Setup](./FACEBOOK_COOKIE_SETUP.md) - Tier 2 fallback configuration
- 🔴 [Reddit OAuth Setup](./REDDIT_OAUTH_SETUP.md) - Reddit configuration guide
- 📝 [Update History](./UPDATE_SUMMARY.md) - Changelog

## Supported Platforms

✅ **TikTok** → `tfxktok.com`  
✅ **Instagram** → `kkclip.com`  
✅ **Facebook** → `facebed.com` (proxy service)  
✅ **YouTube Shorts** → `koutube.com`  
✅ **Bluesky** → `bskye.app`  
✅ **Twitter/X** → `vxtwitter.com`  
❌ **Reddit** → Disabled (requires OAuth, see note below)

## How It Works

1. **Detects** social media links in messages
2. **Converts** URLs to embed-friendly alternatives
3. **Deletes** the original message (requires Manage Messages permission)
4. **Reposts** with the fixed URL and mentions the original author

## Facebook Video Extraction

Facebook uses a **three-tier extraction system** for maximum reliability:

1. **Tier 1: yt-dlp** (~90-95% success) - **Auto-installed on startup!**
2. **Tier 2: Cookie-based** (~60-80% success) - Bypasses login walls
3. **Tier 3: Direct scraping** (~20-40% success) - Last resort fallback

**No setup required!** The bot automatically installs yt-dlp on startup. See [documentation](./docs/FACEBOOK_THREE_TIER_UPDATE.md) for details.

### Optional Enhancements

**Enable auto-update** (keeps yt-dlp fresh):
```env
YTDLP_AUTO_UPDATE=1
```

**Add cookie-based fallback** (for when yt-dlp fails):
```env
REPLAY_FB_COOKIE="datr=...; xs=...; ..."
```

See [Cookie Setup Guide](./FACEBOOK_COOKIE_SETUP.md) for cookie extraction instructions.

## Reddit Status

**Reddit support is currently disabled** due to Reddit's API policy changes:
- Reddit killed unauthenticated API access in May 2026
- Now requires OAuth app registration and approval
- Approval process is bureaucratic with unclear criteria
- Even with OAuth, Reddit videos have no audio (separate streams)

If you want to enable Reddit, see `REDDIT_OAUTH_SETUP.md` for instructions, but be aware of the limitations.

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

## Configuration

All platform rules are defined in `constants.js`. To add/modify platforms:

```javascript
{
  name: "PlatformName",
  pattern: /regex_pattern/gi,
  fix: (url) => url.replace(...), // or null for async
  async: true, // optional, for platforms requiring API calls
}
```

## Requirements

- **Message Content Intent** enabled in Discord Developer Portal
- **Manage Messages** permission in channels where it operates

## Files

- `index.js` - Plugin entry point and lifecycle hooks
- `constants.js` - Platform detection rules
- `src/handlers.js` - Main message processing logic
- `src/redditHandler.js` - Reddit-specific video extraction
