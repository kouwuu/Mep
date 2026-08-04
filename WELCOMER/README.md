# Welcomer

Sends a "hellu @user :emoji:" message in a configured channel whenever a new member joins, optionally followed by custom side content.

## Usage

```
/welcomer set channel:#general message:remember to check rules!
```

Result when someone joins:
```
hellu @newuser 🐸 remember to check rules!
```
(emoji is picked at random from a fixed pool every time)

To disable, run `/welcomer set` with no `channel` option:
```
/welcomer set
```

Check current config:
```
/welcomer status
```

## How it works

- `/welcomer set` is admin-only (uses `core/permissions.isAdmin()` for consistency with other plugins).
- Config (channel + side content) is stored per-guild in SQLite via `PluginDatabase`, so it survives restarts.
- Omitting the `channel` option sets `channel_id` to `NULL`, which the `guildMemberAdd` handler checks to decide whether to send anything. Side content is preserved on disable so re-enabling later doesn't lose the wording.
- On every join, one emoji is picked at random from `WELCOME_EMOJIS` in `constants.js`.

## Emoji pool

Edit `constants.js` to change which emojis get used:

```js
const WELCOME_EMOJIS = [
  "<:capoo_shy:1517952265200078889>",
  "<:capoo_bouncin:1517951838761128077>",
  "<:hi_mocha:1517951534816694275>",
  "<:hi_neko:1517951512582820091>",
  "<:hi_fox:1517951491724415177>",
  "<:capoo_chillin:1517951073724272774>",
  "<:bongo:1517950790323404910>",
];
```

⚠️ I assumed these are **static** emojis (`<:name:id>`). If any of them are actually animated (gif), prefix that entry with `a`, e.g. `<a:capoo_bouncin:1517951838761128077>` — otherwise Discord will render it as a broken/static image.

## Files

```
Welcomer/
├── index.js              ← plugin contract, wires up onLoad/onEnable/onDisable
├── constants.js           ← emoji pool
├── locales/
│   ├── en.js
│   ├── vi.js
│   └── de.js
├── src/
│   ├── commands.js        ← /welcomer slash command (set, status subcommands)
│   ├── handlers.js         ← interaction + guildMemberAdd logic, message builder
│   └── database.js         ← per-guild config storage
└── README.md
```

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Don't forget

~~Add `Welcomer/src/commands.js` to your `deploy-all-commands.js` COMMAND_FILES list so the slash command actually registers.~~

✅ **Already integrated!** Commands are registered in `deploy-all-commands.js`.
