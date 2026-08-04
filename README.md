# Mep — Media Tracking Bot & Toolkit App

**Status:** Stable (June 2026) · Node.js ≥ 18 · discord.js 14

**What is Mep?** A focused Discord bot that tracks media content from multiple platforms (Bluesky, Pixiv, Locket, music) and provides essential server utilities — without the bloat of economy systems or social gamification.

**✨ Cross-Server Commands:** Select commands (`/music random`, Quote This Message) can be added to your Discord profile and used anywhere — even in servers without Mep installed! See [App Authorization Guide](docs/APP_AUTHORIZATION_GUIDE.md).

---

## Table of Contents

- [Quick Start](#quick-start)
- [Architecture](#architecture)
- [Plugins](#plugins)
- [Plugin APIs](#plugin-apis)
- [Core Modules](#core-modules)
- [Tools](#tools)
- [File Structure](#file-structure)
- [Environment Variables](#environment-variables)
- [Dev Commands](#dev-commands)
- [Documentation](#documentation)

---

## Quick Start

```bash
npm install
cp .env.example .env       # fill in DISCORD_BOT_TOKEN, DISCORD_CLIENT_ID, AI keys

npm run dev                # development (nodemon)
npm start                  # production
```

Slash commands are deployed automatically on every startup. No manual `deploy-commands` step required unless you need to force a refresh:

```bash
node deploy-all-commands.js
```

---

## Architecture

Mep is a **plugin-based media tracking bot**. Media tracking plugins (Bluesky, Pixiv, Locket, Vibe, Delviant) form the core identity, with utility plugins providing essential server management tools. The `core/` layer handles lifecycle, database, scheduling, i18n, error handling, and inter-plugin communication — plugins just implement a standard contract and let core do the rest.

### Startup sequence

```
index.js boots
  └─ guildSettings.initialize()       load per-guild config from DB
  └─ autoDeploy()                      register all slash commands via REST
  └─ loader.run(client)
       └─ pluginManager.initialize()
            ├─ discoverPluginDirs()    scan root for folders with index.js
            ├─ validatePlugin()        check shape, locales, semver
            ├─ topologicalSort()       order by dependencies
            └─ for each plugin:
                 onLoad()  → onEnable()  → healthCheck()
```

On SIGTERM/SIGINT: `onDisable() → onUnload()` in reverse load order.

---

## Plugins

### 📡 Media Tracking (Core Features)

| Plugin | Version | What it does |
|--------|---------|-------------|
| **Bluesky** | 1.0.0 | Subscribes to Bluesky accounts; new posts are auto-delivered to Discord channels. Polls AT Protocol API every 5 min. Max 5 subscriptions/server. |
| **Pixiv** | 1.0.0 | Subscribes to Pixiv artists; new artwork is auto-posted to Discord channels. Polls Pixiv AJAX API every 5 min. Max 7 subscriptions/server. |
| **Locket** | 1.0.0 | Syncs Locket photo app moments to Discord channels. Per-user account linking, custom nicknames, avatar display. |
| **Vibe** | 1.0.0 | Auto-reacts to music links. Tracks posts; deletes them if they fall below reaction threshold after 24 hours. Quality-gates music content. |
| **Delviant** | 1.0.0 | Music video library plugin. URL-only storage (Cloudinary, Vimeo). Subscribe channels to auto-posts of new tracks. Shuffle button for random playback. |
| **Replay** | 1.0.0 | **Auto-fixes social media embeds.** Detects TikTok, Instagram, Facebook, YouTube Shorts, Twitter/X, Bluesky, Reddit links and converts them to embed-friendly alternatives. Three-tier Facebook extraction (yt-dlp → cookies → scraping) with auto-installer. Deletes original, reposts with working embed. |
| **Shazam** | 1.0.0 | **Music recognition.** Right-click any message with audio/video → Apps → Shazam this. Identifies tracks using Shazam API. Optional integration with Vibe to add recognized tracks to music board. |

### 🛠️ Server Toolkit

| Plugin | Version | What it does |
|--------|---------|-------------|
| **General** | 1.0.0 | Bot configuration and help. Sets guild language and timezone. Provides `/mep help` and `/mep status` for diagnostics. |
| **Reminder** | 1.0.0 | Timed reminders via DM or channel. Can tag other users. Supports yearly recurrence (e.g. birthdays). |
| **Eraser** | 1.1.0 | Auto-deletes messages in configured channels after a set time. Backfills on startup. Skips pinned messages and Vibe-protected music posts. |
| **Responder** | 1.0.0 | Custom auto-reply engine. Admins define trigger → response mappings with `exact`, `contains`, or `startswith` matching. |
| **Emoji Thief** | 1.0.0 | Extracts custom emojis and stickers from any message. Right-click any message → Apps → Steal Emoji/Sticker. Stateless utility. |
| **Welcomer** | 1.0.0 | Greets new members in a configured channel. Supports custom message pools with `{user}` placeholder. |
| **Color Roles** | 1.0.0 | Self-service cosmetic role management. Users pick colors, admins manage available roles. |
| **Quote** | 1.0.0 | Right-click any message → Apps → Quote This Message. Renders customizable quote cards with live preview. Lyric/Classic/Meme styles, fonts, colors, and image effects. |

### 🤖 AI Assistant (Optional)

| Plugin | Version | What it does |
|--------|---------|-------------|
| **Assistant** | 1.0.0 | AI-powered conversational assistant. Responds when mentioned. Enriches context with server mood. Provider chain: Mistral → OpenRouter → Groq. |

### ⚠️ Legacy/Deprecated (Economy & Social Features)

These plugins are **out of scope** for Mep's focused identity as a media tracking bot. They will be deprecated in future releases.

<details>
<summary>Click to expand deprecated plugins</summary>

| Plugin | Version | Why Deprecated |
|--------|---------|----------------|
| **Bank** | 2.0.0 | Economy system — doesn't fit media tracking or toolkit identity |
| **Activity** | 3.0.0 | Passive earning system — gamification layer orthogonal to core purpose |
| **Shop** | 1.0.0 | Currency spending system — completes economy loop Mep shouldn't have |
| **Confess** | 1.0.0 | Anonymous confessions — social feature, not media or utility |
| **Personal Lore** | 1.0.0 | Community lore writing — social/roleplay system unrelated to core |
| **Decree** | 1.1.0 | Random role-based gimmicks — chaotic social feature |

See [docs/PLUGIN_CATEGORIZATION.md](docs/PLUGIN_CATEGORIZATION.md) for full analysis.

</details>

---

## Plugin APIs

Plugins can expose methods to other plugins via the `api` property on their module. Access them safely at runtime:

```javascript
const { getPluginAPI } = require("../core/pluginHelpers");
const vibeAPI = getPluginAPI("Vibe"); // null if not loaded
```

Always null-check — the plugin may be disabled. Never load via `getPluginAPI` at module level; do it inside `onEnable`.

### VibeAPI

**Access:** `getPluginAPI("Vibe")`

```javascript
vibeAPI.isTracked(messageId)                      // → boolean
vibeAPI.getReactionCount(client, messageId)       // → Promise<number|null>
vibeAPI.getMinReactions()                         // → number
```

Used by Eraser to preserve music posts that met the reaction threshold.

---

### ⚠️ Deprecated APIs (Legacy Economy Plugins)

<details>
<summary>BankAPI, ProfileAPI, ActivityAPI, ShopAPI (click to expand)</summary>

These APIs are deprecated as part of removing economy/gamification features from Mep's scope.

### BankAPI

**Access:** `getPluginAPI("Bank")`

```javascript
// Read balance
const balance = await bankAPI.getBalance(guildId, userId, 'stars'); // → number

// Add currency
await bankAPI.addCurrency({
  guildId, userId,
  amount: 100,
  source: "plugin:action",
  metadata: { reason: "..." }
});

// Deduct currency
const result = await bankAPI.spendCurrency({ guildId, userId, amount: 50, source: "shop:purchase" });
// result.success = false if insufficient balance

// Leaderboard
const top10 = await bankAPI.getGuildLeaderboard(guildId, memberIds, 'stars', 10);

// User rank
const rank = await bankAPI.getUserRank(guildId, userId, 'stars'); // → number | null
```

**Events emitted:** `transactionCreated`, `balanceUpdated`

### ProfileAPI

**Access:** `getPluginAPI("Profile")`

```javascript
// Register a stat section
profileAPI.registerStatProvider("MyPlugin", async (userId, guildId) => {
  const data = getMyData(userId, guildId);
  if (!data) return null;
  return {
    label: "My Stats",
    icon:  "🎮",
    value: "Level 42 · 1,234 XP",
    rank:  5
  };
});

// Unregister
profileAPI.unregisterStatProvider("MyPlugin");

// Award a title
profileAPI.awardTitle(userId, "Master Trader", "MyPlugin");

// Read titles
const titles = profileAPI.getUserTitles(userId);
```

### ActivityAPI

**Access:** `getPluginAPI("Activity")`

```javascript
const stats = activityAPI.getActivityStats(guildId, userId);
// → { message_count, voice_minutes, total_earned, voice_earned, message_earned }

const messages = activityAPI.getMessageCount(guildId, userId);
const minutes  = activityAPI.getVoiceMinutes(guildId, userId);
const earnings = activityAPI.getEarnings(guildId, userId);

const top10 = activityAPI.getLeaderboard(guildId, 10);
const rank  = activityAPI.getUserRank(guildId, userId);
```

### ShopAPI

**Access:** `getPluginAPI("Shop")`

```javascript
shopAPI.getShopItems(guildId)
shopAPI.getUserPurchases(guildId, userId)
shopAPI.getPurchaseStats(guildId, userId)
```

### Personal Lore API

**Access:** `getPluginAPI("Personal Lore")`

```javascript
loreAPI.getLoreByUser({ guildId, targetId })      // → lore entry array
```

</details>

---

## Core Modules

All shared infrastructure lives in `core/`. Every plugin should use these instead of rolling their own.

| Module | Role |
|--------|------|
| **loader.js** | Plugin discovery and bootstrap. Creates PluginManager, runs `run()`, `reloadPlugin()`, `shutdown()`. |
| **pluginManager.js** | Lifecycle orchestrator. Topological sort on dependencies, full `init → enable → disable → unload` sequence, hot-reload with rollback, health checks, status reports. |
| **PluginDatabase.js** | Unified SQLite wrapper. Instance registry (deduplication), WAL mode, FK enforcement, versioned migrations, `autoInit()` convenience method. All DBs stored in `data/plugins/`. |
| **eventBus.js** | System-wide typed EventEmitter. Warns on unknown event names. Wraps all listeners with error handling. Tracks per-event stats. |
| **i18n.js** | Translation loader. Auto-discovers all plugin `locales/` dirs. Deep-merges with core locales. Falls back to English. Cache-aware reload via `reloadLocales()`. |
| **guildSettings.js** | Per-guild persistent config: language (`en`/`vi`/`de`), timezone (IANA). |
| **errorHandler.js** | Error boundaries (`withBoundary`), classification, deduplication, dead-letter queue, retry with exponential backoff, circuit breaker factory. |
| **aiClient.js** | Multi-provider AI client. `callAI()` tries Mistral → OpenRouter (5 free models) → Groq. `callWithContext()` for guild-aware AI calls. |
| **security.js** | Rate limits, cooldowns, input validation, AES-256-CBC secret encryption/decryption. |
| **monitoring.js** | Structured JSON logging (`error`/`warn`/`info`/`debug`/`trace`), log file rotation (14-day default), command/latency/error metrics, process memory samples, health snapshots. |
| **permissions.js** | `isAdmin(member)`, `isBooster(member)`, `isExempt(member)`, `isBotDeveloper(userId)`, `requireAdmin(interaction)`, `replyError(interaction, msg)`. |
| **pluginHelpers.js** | `getPluginAPI(name)` — safe cross-plugin API access. `isPluginLoaded(name)`. `loadOptionalPlugin(name, opts)`. |
| **Scheduler.js** | Centralized `setInterval` manager. Naming convention: `plugin:task`. `registerJobs(jobs[])`, `stopPlugin(prefix)`, `getAllStatus()` snapshot for admin commands. |
| **pluginValidator.js** | Validates plugin shape, locale files, and semver fields at load time. Blocks malformed plugins from loading. |
| **migrations.js** | File-based migration runner (separate from PluginDatabase inline migrations). Supports lock files and backup creation. |

### EventBus typed events

```javascript
const { eventBus, Events } = require("../core/eventBus");

Events.PROFILE_VIEWED         // 'profile.viewed'
Events.BADGE_EARNED           // 'profile.badge_earned'
Events.LOCKET_PHOTO_SYNCED    // 'locket.photo_synced'
Events.PLUGIN_READY           // 'system.plugin_ready'
Events.PLUGIN_ERROR           // 'system.plugin_error'
```

Always use `Events.*` constants — emitting unknown strings logs a warning.

---

## Tools

Developer tools in `tools/`. Run via npm scripts or directly with Node.

| Script | Tool | What it does |
|--------|------|-------------|
| `npm run validate:apis` | `runApiValidation.js` → `apiContractValidator.js` | Extracts `api: {}` contracts from all plugins; detects callers using methods not in the contract. |
| `npm run validate:schemas` | `runSchemaValidation.js` → `schemaValidator.js` | Opens all SQLite DBs read-only, compares live schema against migration SQL, reports missing tables/columns and corrective SQL. |
| `npm run validate:locales` | `runLocaleValidation.js` → `localeValidator.js` | Checks all plugin locale files: missing keys, unused keys, `{placeholder}` mismatches between en/vi/de. |
| `npm run validate:coverage` | `validateCoverage.js` | Reads Jest's `coverage-summary.json`, enforces: core ≥80%, plugins ≥75%. Exits 1 on failure. |
| `npm run generate:readmes` | `runReadmeGeneration.js` → `readmeGenerator.js` | Auto-generates README.md for plugins without one. Extracts commands, dependencies, locales, API methods, env vars from source. |
| `npm run discover:commands` | `commandDiscovery.js` | Scans all plugin dirs, extracts slash/context-menu command definitions, deduplicates, mtime-cached incremental scanning. |
| `npm run scan` | `scan_unused.js` | Reports unused exports, stale imports, and TODO/FIXME comments. |
| — | `standardize_logs.js` | Normalizes console.log patterns across plugin index files. |
| — | `dbInitMigrator.js` | Migrates `registerMigrations() + initialize()` patterns to `autoInit()`. Creates backups before writing. |
| — | `generatePluginTests.js` | Generates test file stubs for a plugin: lifecycle, commands, DB, API, event listeners, health checks. |
| — | `cli.js` | CLI interface for plugin enable/disable/reload/status/backup/restore. |

---

## File Structure

```
Mep/
├── index.js                      ← Entry point: boot, auto-deploy commands, start plugins
├── config.js                     ← Env var accessors
├── package.json
│
├── core/                         ← Shared infrastructure (all plugins use this)
│   ├── loader.js                 ← Plugin discovery and bootstrap
│   ├── pluginManager.js          ← Lifecycle: init → enable → disable → unload
│   ├── PluginDatabase.js         ← Unified SQLite with versioned migrations
│   ├── eventBus.js               ← Typed system-wide EventEmitter
│   ├── Scheduler.js              ← Centralized background tasks
│   ├── i18n.js                   ← t(guildId, key, args) runtime
│   ├── guildSettings.js          ← Per-guild config (language, timezone, behavior, mood)
│   ├── errorHandler.js           ← Boundaries, retry, circuit breaker
│   ├── aiClient.js               ← callAI() / callWithContext() — Mistral → OpenRouter → Groq
│   ├── security.js               ← Rate limits, input validation, AES encryption
│   ├── monitoring.js             ← Structured logs, metrics, health snapshots
│   ├── permissions.js            ← isAdmin, isBooster, isBotDeveloper, requireAdmin
│   ├── pluginHelpers.js          ← getPluginAPI(), isPluginLoaded()
│   ├── pluginValidator.js        ← Shape and locale validation at load time
│   ├── migrations.js             ← File-based migration runner
│   └── locales/en.js, vi.js, de.js
│
├── tools/                        ← Developer tooling
│   ├── apiContractValidator.js
│   ├── schemaValidator.js
│   ├── commandDiscovery.js
│   ├── readmeGenerator.js
│   ├── validateCoverage.js
│   ├── standardize_logs.js
│   ├── dbInitMigrator.js
│   └── ...
│
├── data/                         ← Runtime data (gitignored)
│   └── plugins/                  ← All plugin SQLite DBs (<pluginname>.db)
│
├── docs/                         ← Developer documentation
│   ├── DEVELOPER_GUIDE.md
│   ├── PLUGIN_QUICKSTART.md
│   ├── CORE_API_ARCHITECTURE.md
│   ├── PLUGIN_ECOSYSTEM.md
│   ├── MEP_PERSONALITY.md
│   └── ...
│
├── tests/
│   ├── unit/
│   └── integration/
│
└── [PLUGIN_NAME]/                ← One folder per plugin
    ├── index.js                  ← Plugin contract (lifecycle hooks + api export)
    ├── constants.js              ← Command names, embed colors, cooldowns
    ├── locales/
    │   ├── en.js
    │   ├── vi.js
    │   └── de.js
    ├── src/
    │   ├── commands.js           ← Slash command builders
    │   ├── handlers.js           ← Interaction logic
    │   └── database.js           ← DB access layer
    └── README.md
```

**Special cases:**
- `EMOJI THIEF/` — folder names contain spaces.

---

## Plugin Contract

Every plugin exports this shape from `index.js`:

```javascript
module.exports = {
  name:          "MyPlugin",     // must match folder name (case-insensitive)
  version:       "1.0.0",        // semver
  minBotVersion: "1.0.0",

  dependencies: {
    required: [],                // load before this plugin, fail if missing
    optional: ["Profile"],       // load before if present, skip if not
  },

  async onLoad(client)    { /* DB init, migrations — runs once */ },
  async onEnable(client)  { /* register listeners, start schedulers */ },
  async onDisable(client) { /* remove listeners, stop schedulers */ },
  async onUnload(client)  { /* close DB, final cleanup */ },

  async healthCheck() {
    return { ok: true, details: "healthy" };
  },

  api: {                         // optional: methods for other plugins
    someMethod(userId, guildId) { /* ... */ }
  }
};
```

Full template, patterns, and migration guide: [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md)

---

## Localization

**Supported Languages:** English (`en`), Vietnamese (`vi`), German (`de`), Spanish (`es`)

Set per-guild language via `/mep config language`. Language affects all bot responses and command output.

```javascript
const { t } = require("../core/i18n");

// Simple translation
await interaction.reply({ content: t(guildId, "myplugin.success") });

// With variables (placeholders preserved in all languages)
await interaction.reply({ 
  content: t(guildId, "myplugin.greeting", { name: user.username }) 
});
```

**Translation guidelines:**
- Every plugin ships `locales/en.js`, `locales/vi.js`, `locales/de.js`, `locales/es.js`
- Missing non-English keys fall back to `en`, then to the key itself
- All placeholders (`{name}`, `{count}`, etc.) remain in English across all languages
- Mep's personality stays minimal, creature-like, and low-energy in all languages
- Validate all four files: `npm run validate:locales`
- Voice and style guide: [docs/MEP_PERSONALITY.md](docs/MEP_PERSONALITY.md)

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DISCORD_BOT_TOKEN` | ✅ | Bot token |
| `DISCORD_CLIENT_ID` | ✅ | Application ID for command registration |
| `MISTRAL_API_KEY` | Optional | Mistral AI (primary provider) |
| `OPENROUTER_API_KEY` | Optional | OpenRouter free-tier models (fallback) |
| `GROQ_API_KEY` | Optional | Groq (last-resort fallback) |
| `GOOGLE_API_KEY` | Optional | Gemini (referenced in config, not yet wired in aiClient) |
| `SILICON_FLOW_API_KEY` | Optional | Silicon Flow AI |
| `BOT_LOCKET_EMAIL` | Optional | Locket plugin account |
| `BOT_LOCKET_PASSWORD` | Optional | Locket plugin account |
| `BOT_LOCKET_PROFILE` | Optional | Locket profile identifier |
| `FIREBASE_API_KEY` | Optional | Firebase integration |
| `YTDLP_AUTO_UPDATE` | Optional | Set to `1` to auto-update yt-dlp on startup (REPLAY plugin) |
| `REPLAY_FB_COOKIE` | Optional | Facebook session cookie for Tier 2 extraction (REPLAY plugin) |
| `REPLAY_FB_MAX_BYTES` | Optional | Max Facebook video size in bytes (default: 24MB) |
| `REPLAY_FB_YTDLP_TIMEOUT_MS` | Optional | yt-dlp timeout in milliseconds (default: 15000) |
| `REDDIT_CLIENT_ID` | Optional | Reddit OAuth app client ID (REPLAY plugin) |
| `REDDIT_CLIENT_SECRET` | Optional | Reddit OAuth app secret (REPLAY plugin) |
| `REDDIT_USER_AGENT` | Optional | Reddit API user agent (REPLAY plugin) |
| `SHAZAM_RAPIDAPI_KEY` | Optional | RapidAPI key for Shazam music recognition (SHAZAM plugin) |
| `ENABLE_NPM_AUDIT_FIX` | Optional | Set to `1` to run `npm audit fix` on startup |
| `LOG_LEVEL` | Optional | Monitoring log level: `error`/`warn`/`info`/`debug`/`trace` (default: `info`) |
| `LOG_RETENTION_DAYS` | Optional | Log file retention in days (default: 14) |

---

## Dev Commands

```bash
npm run dev                     # start with nodemon (hot-reload)
npm start                       # production

npm run lint                    # ESLint
npm run format                  # Prettier

npm test                        # all tests (Jest --runInBand)
npm run test:unit               # unit tests only
npm run test:coverage           # with coverage report

npm run validate:locales        # check locale completeness
npm run validate:schemas        # check DB schema vs migrations
npm run validate:apis           # check cross-plugin API contracts
npm run validate:coverage       # enforce coverage thresholds
npm run discover:commands       # scan and report all slash commands

npm run scan                    # find unused exports and TODOs
npm run generate:readmes        # auto-generate missing plugin READMEs
```

CI runs on every PR and push to `main`: lint → test → `npm audit --audit-level=high`.

---

## Documentation

| File | Contents |
|------|----------|
| [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md) | Full plugin authoring guide: lifecycle, core services, DB, commands, localization, testing, PR checklist, migration guide from legacy patterns |
| [docs/PLUGIN_QUICKSTART.md](docs/PLUGIN_QUICKSTART.md) | Build a working plugin from scratch in under 30 minutes |
| [docs/MEP_PERSONALITY.md](docs/MEP_PERSONALITY.md) | Mep's voice and writing style guide for localization strings |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Deployment, hosting, and ops procedures |
| [docs/SECURITY.md](docs/SECURITY.md) | Security practices and policies |

---

## License

MIT
