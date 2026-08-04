# Userpic

Fetch and display a user's avatar or profile banner.

**✨ Cross-Server Support:** Both `/avatar` and `/banner` commands can be added to your Discord profile and used in **any server or DM — even without Mep installed**!

## Commands

- `/avatar [user]` — Shows the user's avatar. If they've set a server-specific
  (per-guild) avatar, that's shown as the main image with a link to their
  global avatar underneath. Defaults to yourself if no user is given.
- `/banner [user]` — Shows the user's profile banner, if they have one.
  Replies with a friendly "no banner set" message otherwise.

## Features

- **Cross-Server Support**: Use anywhere - Mep installation not required
- **Server-Specific Avatars**: Detects and displays per-guild avatars
- **High Resolution**: Fetches images at 1024px for best quality
- **No Database Required**: Reads live Discord data only

## Localization

🇬🇧 English · 🇻🇳 Vietnamese · 🇩🇪 German · 🇪🇸 Spanish

## Notes

- Banners are **not** included in Discord.js's default user cache. The handler
  force-fetches the user (`client.users.fetch(id, { force: true })`) to get
  fresh banner data — this costs an extra API call per `/banner` use, which is
  why it's not done for every command.
- Uses `deferReply()` in both handlers since the guild-member fetch and the
  forced user fetch can take a moment.

## Setup

1. Drop the `USERPIC/` folder into your plugins directory.
2. Add `"./USERPIC/src/commands.js"` to your `deploy-all-commands.js`
   `COMMAND_FILES` list (and the `autoDeploy()` function in `index.js`, per
   the quickstart guide).
3. Restart the bot / redeploy commands.
