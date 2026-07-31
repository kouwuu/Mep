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
            "Use `/mep config` to change the language and timezone for the server.\n\nEnglish, Vietnamese, and German are currently supported.",
        },

        locket: {
          label: "Setup Locket",
          desc: "automatically post Locket photos",
          emoji: "📸",
          content:
            "**1.** `/locket setup #channel`\n**2.** `/locket register [gmail] [password]`\n**3.** Add Locket as a friend to Mep and you're done\n\nWhen new photos are available, Mep will post them to the channel automatically.\n\n**Optional:**\n• `/locket privacy`\n• `/locket nickname`\n• `/locket avatar`",
        },

        autopost: {
          label: "Bluesky & Pixiv",
          desc: "automatically post new content",
          emoji: "🎨",
          content:
            "Get the profile URL or UID and then use:\n\n`/bluesky subscribe [URL] #channel`\n`/pixiv subscribe [UID] #channel`\n\nWhen new posts appear, Mep will publish them to the channel.",
        },

        music: {
          label: "Music Library (Meowsic)",
          desc: "manage and play your music video library",
          emoji: "🎵",
          content:
            "**Play music:**\n• `/music play [title]` — play a specific track\n• `/music random` — play random track (with shuffle button)\n• `/music latest` — play newest track\n• `/music list` — see all tracks\n\n**Auto-post new tracks:**\n• `/music subscribe #channel` — new tracks posted to that channel\n• `/music unsubscribe #channel` — stop auto-posting\n\n**Dev only:**\n• `/music add [url] [title] [artist]` — add new track (Cloudinary/Vimeo)",
        },

        eraser: {
          label: "Eraser",
          desc: "automatically clean up old messages",
          emoji: "🧹",
          content:
            "Messages are deleted automatically after a set amount of time.\n\nUse `/eraser setup` to enable it for a channel.",
        },

        profile: {
          label: "Profile",
          desc: "carry your profile across many servers",
          emoji: "🪪",
          content:
            "Create a profile you can take anywhere.\n\nYou can customize preferences, favorites, banners, and themes.\n\nThe profile is still viewable on other servers as long as embed links are allowed.\n\nUse `/profile view` to see the profile.",
        },

        reminder: {
          label: "Reminder",
          desc: "set reminders",
          emoji: "⏰",
          content:
            "When the time comes, Mep will remind you.\n\nUse `/reminder set` to create one.\n\nYou can make it repeat daily, monthly, or yearly.\n\nManage it with `/reminder list` and `/reminder remove`.",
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

        assistant: {
          label: "@Mep",
          desc: "ask Mep for help",
          emoji: "😼",
          content:
            "If you are the **boss** of Mep, just mention @mep to:\n\n• analyze images\n• summarize recent chat\n• answer questions\n• chat casually\n\nJust say what you want to do.",
        },

        emojiThief: {
          label: "Emoji / Sticker Thief",
          desc: "collect emojis and stickers from messages",
          emoji: "🥷",
          content:
            "**How to use it:**\n1. Right-click a message\n2. Choose **Apps → Steal Emoji / Sticker**\n3. Mep will gather the downloadable files for you\n\n**Supports:** custom emojis, Discord stickers, attached GIFs, Tenor, and Giphy.\n\n**Note:** Mep needs to be added to your app collection first.\n\nMep profile → Add App → Add to My Apps",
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
