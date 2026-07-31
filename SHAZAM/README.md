# TrackID Plugin

Right-click any message with an audio/video attachment → "Apps" → **Shazam this** →
identifies the track playing in it.

Deliberately kept separate from REPLAY. REPLAY's job is "fix the embed and repost."
This plugin's job is "identify audio." Different failure modes, different external
dependency (RapidAPI vs yt-dlp/cookies), different lifecycle — merging them would
mean a RapidAPI outage or format-spec change could get blamed on REPLAY, or vice versa.

## How it works

1. Context menu command on a message → grabs the first audio/video attachment
2. `ffmpeg` extracts a 5s clip, converts to raw PCM (44.1kHz, mono, 16-bit LE) —
   the exact spec the recognition API requires
3. Base64-encoded clip (must stay under 500KB) is POSTed to the RapidAPI Shazam
   wrapper
4. Result rendered as an embed; if the **Vibe** plugin is enabled, a button lets
   the user push the match straight into the music-link board

## Known fragility (read before relying on this)

- This is an **unofficial, reverse-engineered** wrapper around Shazam's private
  API, not an official product. It has broken before when Shazam changed their
  backend, and can break again without notice.
- Recognition accuracy is poor on remixes, background music, or clips under a
  few seconds — a "no match" result is expected/normal, not necessarily a bug.
- Requires `TRACKID_RAPIDAPI_KEY` in the environment.
- Requires `ffmpeg` available on PATH (same requirement REPLAY already has).

## Setup

```env
TRACKID_RAPIDAPI_KEY="your-rapidapi-key"
```

No database, no scheduled tasks — fully stateless. Safe to disable at any time
without side effects on other plugins (Vibe integration degrades gracefully
when TrackID isn't present, and vice versa).
