# Assistant Plugin

Internal Mep plugin. Provides Mep's conversational personality and conversation-summary features.

No slash commands — server configuration lives in `/mep config` (GENERAL plugin).

---

## Behavior

Mep responds **only** when @mentioned. Replies to her messages are not a trigger.

- `@Mep hello` → responds
- Any message without @mention → ignored

---

## Normal Conversation

When mentioned without a summary keyword, Mep fetches the last **15 messages** for context and replies in character.

Token limit: **256** · Temperature: **1.0**

---

## Conversation Summaries (Developer-Only)

Summary features are restricted to the three authorized developer IDs in `core/permissions.js`.

**Trigger keywords** (detected in the mention content):

`summarize` · `summary` · `what's happening` · `what's going on` · `what's about` · `explain` · `tldr` · `recap` · `catch up` · `what did they discuss` · `what did they talk` · `context`

When a summary is triggered, Mep fetches up to **300 messages**, annotates them with timestamps / attachments / reaction counts, and sends a summary using the `SUMMARY_PROMPT` persona (not the creature persona).

Token limit: **300** (`premiumSummaryMaxTokens`) · Temperature: **0.7**

Non-developers who trigger a summary keyword receive a random in-character rejection instead.

### Time-based filtering

Append a timeframe to narrow the fetch:

```
@Mep summarize the last 2 hours
@Mep recap the last 30 minutes
@Mep what happened today?
@Mep tldr yesterday
```

Supported patterns: `last N hours` · `last N minutes` · `last hour` · `today` · `yesterday` · `this morning` (~6 h)

### User-specific filtering

Mention a user alongside a summary keyword to filter by their messages only:

```
@Mep what did @alice say?
@Mep summarize @bob today
```

Both filters can be combined.

---

## Localization

Language is set per-guild via `/mep config language:<en|vi|de|es>`.

Supported languages: **English** · **Vietnamese** · **German** · **Spanish**

---

## Configuration

| Setting | Default | Set via |
|---------|---------|---------|
| `language` | `en` | `/mep config language:` |
| `timezone` | — | `/mep config timezone:` |
| `replyMode` | `reply` | `guildSettings` |

---

## Authorized Developer IDs

Hardcoded in `core/permissions.js`:

```
1305397831980421151
1406254365647441951
1350306127128166410
```
