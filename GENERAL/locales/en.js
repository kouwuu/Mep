"use strict";

module.exports = {
  general: {
    config: {
      title: "settings saved",
      description: "Mep is currently using these settings",
      noPermission: "you need **Manage Server** permission to change this",
      fields: {
        language: "🌐 language",
        timezone: "🕐 timezone",
      },
      footer: "changes take effect immediately",
    },

    help: {
      title: "Need help with Mep?",
      intro: "Pick a topic below to learn more",
      placeholder: "choose a topic...",
      footer: "Use the menu to switch between topics",
      notFound: "Mep couldn't find that topic",

      topics: {
        config: {
          label: "Language & timezone",
          desc: "change the language and timezone for the server",
          emoji: "⚙️",
          content:
            "Use `/mep config` to change the language and timezone for the server.\n\nEnglish, Vietnamese, Spanish and German are currently supported.",
        },

        autopost: {
          label: "Bluesky & Pixiv",
          desc: "automatically post new content",
          emoji: "🎨",
          content:
            "Get the card URL or UID and then use:\n\n`/bluesky subscribe [URL] #channel`\n`/pixiv subscribe [UID] #channel`\n\nWhen new posts appear, Mep will publish them to the channel.",
        },

        music: {
          label: "Delviant Playlist",
          desc: "Delviant's personal curated collection",
          emoji: "🖤",
          content:
            "**Discover new music:**\n• `/music random` — play a random track (with shuffle button)\n• `/music play [title]` — play a specific track\n• `/music latest` — play the newest addition\n• `/music list` — browse the full collection\n\n**Get updates in your server:**\n• `/music subscribe #channel` — newly curated tracks posted automatically\n• `/music unsubscribe #channel` — stop auto-posting\n\n**Genres:** witch house, electroclash, angelcore, darkwave, phonk\n\ncurated by @delviant 🫶🏻",
        },

        userpic: {
          label: "Userpic",
          desc: "view user avatars and banners",
          emoji: "🖼️",
          content:
            "Show high-resolution avatars and card banners.\n\n• `/avatar [user]` — show avatar (detects server-specific avatars)\n• `/banner [user]` — show card banner\n\n**Works cross-server** — use anywhere without Mep installed.",
        },

        eraser: {
          label: "Eraser",
          desc: "automatically clean up old messages",
          emoji: "🧹",
          content:
            "Messages are deleted automatically after a set amount of time.\n\nUse `/eraser setup` to enable it for a channel.",
        },

        card: {
          label: "Card",
          desc: "carry your card across many servers",
          emoji: "🪪",
          content:
            "Create a card you can take anywhere.\n\nYou can customize preferences, favorites, banners, and themes.\n\nThe card is still viewable on other servers as long as embed links are allowed.\n\nUse `/card view` to see the card.",
        },

        reminder: {
          label: "Reminder",
          desc: "set reminders",
          emoji: "⏰",
          content:
            "When the time comes, Mep will remind you.\n\nUse `/reminder set` to create one.\n\nYou can make it repeat daily, weekly, monthly, or yearly.\n\nManage it with `/reminder config`, `/reminder list` and `/reminder remove`.",
        },

        responder: {
          label: "Auto replies",
          desc: "reply based on keywords",
          emoji: "🤖",
          content:
            "Create triggers so the bot can reply when a message matches.\n\nUse `/responder add` to add a trigger.\n\nManage them with `/responder list` and `/responder remove`.",
        },

        welcomer: {
          label: "Welcomer",
          desc: "welcome new members",
          emoji: "👋",
          content:
            "New members are welcomed automatically.\n\nUse `/welcomer set channel:#channel message:[message]` to set it up.\n\nWhen someone joins, Mep randomly picks a greeting.\n\nDisable it with `/welcomer remove`.",
        },

        colorroles: {
          label: "Color Roles",
          desc: "create color roles with one command",
          emoji: "🌈",
          content:
            "Allow everyone to choose their own name color.\n\nUse `/colorroles setup` in the channel you want.\n\nMep will create the color roles and post the selection menu.\n\nChoosing a new color will automatically remove the old one to avoid duplicates.",
        },

        replay: {
          label: "Replay",
          desc: "auto-embed media links",
          emoji: "�",
          content:
            "When you post media links, Mep automatically converts them to embed-friendly versions.\n\n**Supported platforms:**\n• TikTok, Instagram, Facebook\n• YouTube Shorts, Twitter/X\n• Threads, Pixiv, Pinterest\n• Bilibili\n\nNo commands needed — just paste a link and Mep handles the rest.",
        },

        assistant: {
          label: "@Mep",
          desc: "ask Mep for help",
          emoji: "😼",
          content:
            "mention @mep to:\n\n• analyze images\n• summarize recent chat\n• answer questions\n• chat casually\n\nfree: once per 6 hours\nsupporters: unlimited",
        },

        emojiThief: {
          label: "Emoji / Sticker Thief",
          desc: "collect emojis and stickers from messages",
          emoji: "🥷",
          content:
            "**How to use it:**\n1. Right-click a message\n2. Choose **Apps → Steal Emoji / Sticker**\n3. Mep will gather the downloadable files for you\n\n**Supports:** custom emojis, Discord stickers, attached GIFs, Tenor, and Giphy.\n\n**Note:** Mep needs to be added to your app collection first.\n\nMep card → Add App → Add to My Apps",
        },

        quote: {
          label: "Quote This Message",
          desc: "turn messages into customizable quote cards",
          emoji: "💬",
          content:
            "**How to use it:**\n1. Right-click any message\n2. Choose **Apps → Quote This Message**\n3. Customize style, background, font, colors, and effects\n4. Click **Post** when ready\n\n**Styles:** Lyric (image + text panel), Classic (full image with overlay), Meme (bold captions)\n\n**Effects:** Grayscale, Sepia, Invert, Blur, Pixelate, Wave\n\nAll edits preview live before posting.",
        },
      },
    },
  },
};
