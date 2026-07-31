# Reddit OAuth Setup Guide

## Why This Is Needed

**Reddit killed unauthenticated `.json` access in May 2026.** Every request to `www.reddit.com/....json` without authentication now returns a 403 error, regardless of headers.

This means the REPLAY plugin **cannot fetch Reddit videos without OAuth authentication**.

## Quick Setup (5 minutes)

### Step 1: Create a Reddit App

1. Go to: https://www.reddit.com/prefs/apps
2. Scroll down and click **"create another app..."** or **"create app"**
3. Fill in the form:
   - **name**: `Mep REPLAY Bot` (or any name you want)
   - **App type**: Select **"script"**
   - **description**: (optional) `Discord bot for fixing Reddit embeds`
   - **about url**: (optional, can leave blank)
   - **redirect uri**: `http://localhost:8080` ⚠️ **REQUIRED** (even though it's not used)
4. Click **"create app"**

### Step 2: Get Your Credentials

After creating the app, you'll see:

```
personal use script
<--- THIS IS YOUR CLIENT_ID (e.g., "a1B2c3D4e5F6g7")

secret
<--- THIS IS YOUR CLIENT_SECRET (click "reveal" if hidden)
```

### Step 3: Add to .env File

Open your `.env` file and add:

```env
REDDIT_CLIENT_ID=a1B2c3D4e5F6g7
REDDIT_CLIENT_SECRET=your_secret_here_longer_string
REDDIT_USER_AGENT=discord:koffy-mep-replay:v1.0 (by /u/your_reddit_username)
```

⚠️ **Important:** Replace `your_reddit_username` with your actual Reddit username in the User-Agent string!

### Step 4: Restart Mep

Restart your bot. You should see:

```
[REPLAY/Reddit] ✓ OAuth token obtained
```

in the logs when a Reddit link is posted.

## How It Works

The bot uses Reddit's **client_credentials OAuth flow**:

1. Bot sends Client ID + Client Secret to Reddit
2. Reddit returns an access token (valid for ~1 hour)
3. Bot uses this token with `oauth.reddit.com` instead of `www.reddit.com`
4. Token is automatically cached and refreshed before expiry

**No user login required** - this is app-only authentication for reading public posts.

## Troubleshooting

### "OAuth failed: HTTP 401"

**Cause:** User-Agent is missing, generic, or malformed.

**Fix:** Make sure your `REDDIT_USER_AGENT` follows this exact format:
```
discord:koffy-mep-replay:v1.0 (by /u/your_actual_reddit_username)
```

Replace `your_actual_reddit_username` with your real Reddit username.

### "Missing REDDIT_CLIENT_ID or REDDIT_CLIENT_SECRET"

**Cause:** Environment variables not set or `.env` file not loaded.

**Fix:** 
- Double-check your `.env` file has the correct variable names
- Make sure there are no spaces around the `=` sign
- Restart the bot after editing `.env`

### "Could not parse post data"

**Cause:** Either:
- The Reddit link is not a video post (it's an image/text/link)
- The post was deleted
- The subreddit is private/banned

**Fix:** This is expected behavior - the bot only converts video posts.

### Video has no audio

**Cause:** Reddit serves video and audio as separate streams (`fallback_url` only has video).

**Fix:** This is a Reddit limitation. The same issue affects all Reddit embed services. To get audio, you'd need to:
1. Download the video stream
2. Download the separate audio stream from `/DASH_AUDIO.mp4`
3. Merge them with ffmpeg
4. Re-upload to Discord

This is complex and not currently implemented. Most users accept video-only for Reddit links.

## Share Links (/s/xxx)

The bot automatically handles Reddit's short share links like:
```
https://www.reddit.com/r/videos/s/AbCdEfGhIj
```

It follows the redirect to get the actual post URL before fetching.

## Rate Limits

Reddit's OAuth token is valid for ~60 minutes and is shared across all requests. The bot automatically:
- Caches the token
- Refreshes it 5 minutes before expiry
- Handles 401 errors by clearing the cache and re-authenticating

Normal usage (a few Reddit links per hour) will never hit rate limits.

## Security

Your Reddit credentials are stored in `.env` which should be:
- ✅ Listed in `.gitignore` (never committed to Git)
- ✅ Only accessible by the bot process
- ✅ Not shared publicly

The app type "script" means:
- ✅ Only has read access to public content
- ✅ Cannot post, vote, or modify anything
- ✅ Cannot access private messages or user data

## Still Not Working?

Check the console logs for `[REPLAY/Reddit]` messages:

```
[REPLAY/Reddit] Fetching: https://oauth.reddit.com/r/videos/comments/.../....json
[REPLAY/Reddit] Post type: hosted:video is_video: true
[REPLAY/Reddit] ✓ Extracted video URL (video only, no audio)
```

If you see HTTP error codes:
- **403**: OAuth not working (check credentials)
- **401**: User-Agent is wrong or token expired (check User-Agent format)
- **429**: Rate limited (wait a few minutes)
- **404**: Post doesn't exist or was deleted
