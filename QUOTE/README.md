# Quote

Context-menu plugin: right-click any message → Apps → **Quote This Message**.
Turns it into a rendered quote card, editable live before posting.

**✨ Cross-Server Support:** Quote This Message can be added to your Discord profile and used in any server or DM — even without Mep installed! See [App Authorization Guide](../docs/APP_AUTHORIZATION_GUIDE.md).

## Flow

1. User right-clicks a message → `Quote This Message`.
2. Mep pulls the message text + author, and an image (message's own image attachment/embed if it has one, otherwise the author's avatar).
3. Renders a default preview (Lyric style, black bg, white text) as an **ephemeral** reply with a preview image and 3 rows of buttons:
   - Row 1: `Style` `Background` `Font`
   - Row 2: `Font Size` `Text Color` `Image Effect`
   - Row 3: `Post` `Reset` `Cancel`
4. Clicking a category button swaps the message's components to a single select menu for that category + a `Back` button (keeps every screen under Discord's 5-action-row cap while still giving true dropdown pickers, not just cycling).
5. Picking a value re-renders the image server-side and returns to the main button row, now labeled with the current value (e.g. `🟡 Gold`).
6. `Post` sends the final PNG to the channel as a normal message and closes the ephemeral editor. `Cancel` discards it. `Reset` reverts to defaults without losing the target message/text.

## Styles

- **Lyric** — image on the left, quote text on a solid/transparent panel on the right (matches the reference screenshots).
- **Classic** — full-bleed image with a dark gradient and the quote overlaid at the bottom, `"quoted"` style.
- **Meme** — bold stroked caption top-aligned over the image, impact-font energy, for the funny designs half of the ask.

## Image effects

`grayscale`, `sepia`, `invert`, `blur`, `pixelate`, `wave` (a cheap per-row sine-shift stand-in for a "liquid distort/magik" look — true seam-carving liquid rescale is expensive to do server-side per edit; `wave` gets the same "something's off" feeling near-instantly). Effects are pure canvas pixel ops — no external service calls, so every edit round-trips fast enough to feel live.

## Session model

Customization state (`text`, `author`, source image buffer, and current option picks) lives in an in-memory `Map` keyed by the ephemeral reply's message id, not the database — quote drafts are throwaway and don't need to survive a restart. Sessions expire after `SESSION_TTL_MS` (10 min of inactivity); a scheduler sweep (`quote:session-sweep`) clears stale ones so the Map doesn't grow unbounded. Only the user who triggered the context menu can touch their own session's components.

## Setup

- Requires the [`canvas`](https://www.npmjs.com/package/canvas) package (native build — needs the usual `node-canvas` system deps: `cairo`, `pango`, `libjpeg`, `libgif`, `librsvg` — check node-canvas's install docs for your host OS).
- Optional: drop `.ttf` files into `assets/fonts/` matching the names in `src/renderer.js`'s `FONT_MAP` (Inter, Playfair Display, JetBrains Mono, M PLUS Rounded 1c, Caveat Brush — or swap in whatever you like, just update the map). Without them, every font option silently falls back to canvas' default sans-serif, so the plugin works with zero font setup, just less variety.
- Register the context menu command like any other command — add `"./Quote/src/commands.js"` to `COMMAND_FILES` in `deploy-all-commands.js` and to `index.js`'s `autoDeploy()`.
- No database, no migrations — nothing to wire into `PluginDatabase`.

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

---

## Possible follow-ups (not built)

- A `default preset` per-server setting (persisted via `guildSettings`) so a community can set their own house style.
- Saving a user's last-used combo (persisted, not just session-scoped) so repeat users don't have to re-pick every time.
- A proper seam-carving liquid-rescale effect if `wave` doesn't scratch the itch — heavier CPU cost, worth benchmarking on the Pterodactyl box before shipping.
