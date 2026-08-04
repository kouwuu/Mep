# Vibe

Tracks music link posts in the server. Posts that don't get enough reactions within a time window are automatically removed, keeping music channels clean and curated.

---

## How It Works

1. A user posts a message containing a music link (Spotify, YouTube, SoundCloud, etc.)
2. Mep reacts to signal it's being tracked
3. If the post doesn't receive the minimum reactions within the expiry window, Mep removes it

---

## Public API

Access via `getPluginAPI('Vibe')`:

- `isTracked(messageId)` — Check if a message is a tracked music post
- `getReactionCount(client, messageId)` — Get the current reaction count for a tracked post
- `getMinReactions()` — Get the minimum reactions threshold

---

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Configuration

Set `MIN_REACTIONS` in `VIBE/constants.js` to change the reaction threshold.

---

## Database

| Table | Purpose |
|-------|---------|
| `vibe_posts` | Tracked music posts with expiry timestamps |
