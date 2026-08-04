# Profile

Personal card that works across all servers. Users can customize their about section, interests, favorites, banner, and theme. Works via both slash commands and a right-click context menu.

---

## Commands

| Command | Type | Description |
|---------|------|-------------|
| `/card view [user]` | slash | View your card or someone else's |
| `/card title <title>` | slash | Equip an earned title (autocomplete) |
| `/card about <text>` | slash | Set your about section (max 200 chars, or `clear`) |
| `/card interests add/remove <text>` | slash | Add or remove an interest (max 10) |
| `/card fav <type> <content> [url]` | slash | Set a favorite (song, artist, food, game, book, person) |
| `/card more set/remove <name>` | slash | Manage up to 3 custom fields |
| `/card banner <url>` | slash | Set a banner image (direct image URL) |
| `/card theme <name>` | slash | Change your card theme |
| `/card hide <section> show/hide` | slash | Show or hide a stats section |
| `View Card` | context-menu | Right-click a user → Apps → View Card |

---

## Public API

Access via `getPluginAPI('Profile')`:

- `registerStatProvider(name, fn)` — Register a stat section (used by Activity, Shop, etc.)
- `unregisterStatProvider(name)` — Remove a stat section
- `awardTitle(userId, title, source)` — Grant a title to a user
- `getUserTitles(userId)` — Get all earned titles for a user

---

## Dependencies

**Optional:** Activity (for activity stats), Shop (for purchase stats)

---

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Database

| Table | Purpose |
|-------|---------|
| `profiles` | Core card data (title, about, theme, banner, favs) |
| `profile_interests` | Up to 10 interests per user |
| `profile_more_fields` | Up to 3 custom fields per user |
| `profile_hidden_providers` | Per-user hidden stat sections |
| `profile_titles` | Earned title collection |
