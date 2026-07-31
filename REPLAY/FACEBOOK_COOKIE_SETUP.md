# Facebook Cookie-Based Extraction Setup

## What Is This?

The REPLAY plugin uses a **three-tier strategy** to extract Facebook videos:

1. **yt-dlp** (best) - Requires installation
2. **Cookie-based scraping** (good) - Requires this setup
3. **Hand-rolled regex** (last resort) - Often fails on login walls

This guide covers **Tier 2**: using a Facebook session cookie to bypass login walls when yt-dlp isn't available.

## Why Use Cookies?

Facebook often shows login walls to bot requests, blocking video extraction. By providing a valid session cookie, your bot makes authenticated requests that bypass these walls, accessing public video content that should be available but is hidden behind the login prompt.

## Security & Privacy Considerations

⚠️ **IMPORTANT**:
- Only use your own Facebook account cookies
- Use an account dedicated to the bot (not your personal account)
- Cookies grant access to your Facebook account - keep them secret
- Add `.env` to `.gitignore` to prevent committing cookies
- Facebook may flag unusual activity - use sparingly
- This accesses **public** content only (same as viewing while logged in)

## Setup Steps

### 1. Install a Cookie Export Browser Extension

Choose one:
- **Chrome/Edge**: [Get cookies.txt LOCALLY](https://chrome.google.com/webstore/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc)
- **Firefox**: [cookies.txt](https://addons.mozilla.org/en-US/firefox/addon/cookies-txt/)

### 2. Export Your Facebook Cookies

1. Log into Facebook in your browser (use a dedicated bot account)
2. Navigate to any Facebook video page (e.g., `https://www.facebook.com/watch/`)
3. Click the cookie export extension icon
4. Export cookies for `facebook.com`
5. The extension will download a `cookies.txt` file

### 3. Convert cookies.txt to Cookie Header Format

You need to convert the Netscape cookie file format to a `Cookie:` header format.

**Option A: Manual Conversion**

Open `cookies.txt` and look for lines containing relevant cookies. You'll see something like:

```
.facebook.com	TRUE	/	TRUE	1234567890	c_user	123456789
.facebook.com	TRUE	/	TRUE	1234567890	xs	abc123xyz
.facebook.com	TRUE	/	TRUE	1234567890	datr	xyz789abc
```

Convert each line to: `cookiename=value;` format:

```
c_user=123456789; xs=abc123xyz; datr=xyz789abc; ...
```

**Option B: Use This Node.js Script**

Create `convert-cookies.js`:

```javascript
const fs = require('fs');

const cookiesTxt = fs.readFileSync('cookies.txt', 'utf-8');
const lines = cookiesTxt.split('\n').filter(l => l && !l.startsWith('#'));
const cookies = lines
  .map(line => {
    const parts = line.split('\t');
    if (parts.length >= 7) {
      const name = parts[5];
      const value = parts[6];
      return `${name}=${value}`;
    }
    return null;
  })
  .filter(Boolean)
  .join('; ');

console.log('Add this to your .env file:');
console.log(`REPLAY_FB_COOKIE="${cookies}"`);
```

Run it:
```bash
node convert-cookies.js
```

### 4. Add Cookie to Environment Variables

Open your `.env` file and add:

```env
# Facebook session cookie for bypassing login walls
# Get this by exporting cookies from your browser while logged into Facebook
REPLAY_FB_COOKIE="c_user=123456789; xs=abc123xyz; datr=xyz789abc; ..."
```

**Important**: The entire cookie string must be on one line, enclosed in quotes.

### 5. Verify the Cookie Works

Restart your bot and try posting a Facebook `/share/r/` link. Check the logs:

```
[REPLAY/Facebook] TIER 1: Trying yt-dlp...
[REPLAY/Facebook] yt-dlp not available: Error: spawn yt-dlp ENOENT
[REPLAY/Facebook] TIER 2: Trying cookie-based extraction...
[REPLAY/Facebook] ✓ Cookie-based extraction succeeded
[REPLAY/Facebook] Downloading video from CDN...
[REPLAY/Facebook] ✓ Downloaded video (1234567 bytes)
```

If you see "✓ Cookie-based extraction succeeded", it's working!

## Troubleshooting

### "REPLAY_FB_COOKIE not set, skipping cookie-based extraction"

- Check that your `.env` file has `REPLAY_FB_COOKIE="..."`
- Ensure the `.env` file is in your bot's root directory
- Restart the bot after adding the variable

### "Cookie-based extraction found no video URL"

- Your cookie may have expired (Facebook sessions typically last 1-2 weeks)
- Re-export fresh cookies from your browser
- Make sure you're logged into Facebook when exporting

### Facebook Asking for Login Again

- Your account may be flagged for unusual activity
- Try using a less active bot account
- Space out requests (don't spam Facebook links)
- Consider using yt-dlp (Tier 1) instead, which is more robust

### "Cookie-based extraction error"

- Check that the cookie format is correct (no line breaks, proper quotes)
- Ensure all sensitive characters in the cookie are properly escaped
- Try wrapping the entire value in single quotes instead of double quotes

## Cookie Maintenance

Facebook session cookies typically expire after:
- **2 weeks** if you selected "Keep me logged in"
- **1 day** if you didn't check "Keep me logged in"

Set a reminder to refresh your cookies periodically, or handle graceful fallback when Tier 2 fails (which already happens automatically - it falls through to Tier 3).

## Alternative: Install yt-dlp (Recommended)

Instead of managing cookies, consider installing **yt-dlp** (Tier 1 strategy):

```bash
# Using pip
pip install yt-dlp

# Or download standalone binary
# Windows: https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe
# Linux: https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp
```

Keep it updated:
```bash
pip install -U yt-dlp
```

yt-dlp is more reliable than cookie-based scraping and automatically handles Facebook's changing HTML structure.

## Environment Variables Summary

```env
# Optional: Facebook session cookie for Tier 2 extraction
REPLAY_FB_COOKIE="c_user=...; xs=...; datr=..."

# Optional: Max video size to attach (default: 24MB)
REPLAY_FB_MAX_BYTES=25165824

# Optional: yt-dlp timeout in milliseconds (default: 15000)
REPLAY_FB_YTDLP_TIMEOUT_MS=20000
```

## How It Works

When a Facebook URL is detected:

1. **Try yt-dlp** - If installed, use it to extract the video (most reliable)
2. **Try cookie-based scraping** - If `REPLAY_FB_COOKIE` is set, fetch the page with authentication
3. **Try regex scraping** - Last resort, parse HTML without authentication (often fails)
4. **Fall back to facebed.com** - If all extraction fails, post a proxy link instead

The three-tier approach maximizes reliability across different hosting environments.
