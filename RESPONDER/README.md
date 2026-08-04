# Responder

Teach Mep custom auto-replies. When a message matches a trigger, Mep replies automatically. Supports exact, contains, and startswith matching modes.

---

## Commands

| Command | Type | Description |
|---------|------|-------------|
| `/responder add <trigger> <matchmode>` | slash | Create a new auto-reply (admin only) |
| `/responder remove` | slash | Pick and remove an existing responder |
| `/responder config` | slash | Edit an existing responder |
| `/responder reset` | slash | Delete all responders in this server |

### Match modes

| Mode | Behaviour |
|------|-----------|
| `exact` | Message must match the trigger exactly |
| `contains` | Trigger appears anywhere in the message |
| `startswith` | Message must start with the trigger |

---

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Database

Stores responders in `data/plugins/responder.db` (keyed `RESPONDER`).

| Table | Purpose |
|-------|---------|
| `responders` | Trigger → reply mappings per guild |
