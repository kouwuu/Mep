# ColorRoles

A reaction-based color role picker. `/colorroles setup` posts two themed embeds (Ⅰ and Ⅱ),
36 colors total, with one reaction per color. Reacting assigns that color's role and **automatically
removes any previous color role + the user's previous reaction** (on either embed) — no manual
unreact step needed to swap. Manually removing your active reaction still drops the role, per the
original "remove your reaction to remove the role" behavior.

## Setup

1. Run `/colorroles setup` in the channel you want the picker in (requires **Manage Roles**).
2. The plugin creates one Discord role per color (36 roles) if they don't already exist, named
   after the color (e.g. `Crimson`, `Sakura`, `Midnight`).
3. **Bot role position**: make sure ColorRoles' bot role sits *above* all 36 created color roles
   in the server's role list, or role assignment will silently fail.

## Behavior

- React to a color emoji on either embed → get that role.
- React to a *different* color (same or other embed) → old role removed, old reaction removed,
  new role added. Effectively "lazy" one-active-color-at-a-time behavior.
- Manually remove your current reaction → role removed, no replacement.
- Reacting with a non-color emoji on a color message is stripped automatically.

## Data model

- `color_roles_setup` — one row per guild: channel + both message IDs.
- `color_roles_map` — color key → created role ID, per guild.
- `color_roles_user` — each user's currently active color + which message/emoji granted it.

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

## Notes / things to double check before shipping

- **Discord intents/partials**: `messageReactionAdd`/`Remove` need
  `GatewayIntentBits.GuildMessageReactions` plus `Partials.Message`, `Partials.Reaction`,
  `Partials.User` enabled bot-wide (in your main client setup), otherwise reactions added
  to messages from before a restart won't fire events.
- **Emoji de-duplication**: your original Builder I list reused 🩵, 💚, and 🧡 twice each.
  Discord won't allow a bot to add the same emoji reaction twice on one message, so the
  second occurrence of each was swapped: Ice → 🧊, Mint → 🍃, Sunset → 🌇. Edit
  `constants.js` if you'd rather use different substitutes (e.g. custom server emoji).
- Register `./ColorRoles/src/commands.js` in `deploy-all-commands.js` per the usual flow.
