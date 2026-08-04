# Bluesky

Subscribe to Bluesky accounts and have their new posts automatically delivered to a Discord channel. Checks every ~5 minutes using the public AT Protocol API — no authentication required.

---

## Commands

| Command | Type | Description |
|---------|------|-------------|
| `/bluesky subscribe <account> <channel>` | slash | Subscribe to a Bluesky account (admin only) |
| `/bluesky unsubscribe <account>` | slash | Stop following an account in this server |
| `/bluesky list` | slash | Show all Bluesky subscriptions in this server |

`<account>` accepts a handle (`someone.bsky.social`), a profile URL, or a DID.

---

## Limits

- Max 15 subscriptions per server (unlimited for bot developer guilds)
- Admin-only for subscribe/unsubscribe

---

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Database

Stores subscriptions in `data/plugins/bluesky.db`.

| Table | Purpose |
|-------|---------|
| `subscriptions` | Per-guild subscriptions (DID, handle, last seen post) |
