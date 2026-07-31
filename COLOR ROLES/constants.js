// ColorRoles/constants.js
// Two embed "builders" worth of pickable color roles.
// `key` = stable identifier stored in DB, `roleName` = Discord role name (created on first setup),
// `emoji` = reaction trigger (must be unique WITHIN each embed), `hex` = role + embed accent color.

const BUILDER_1 = {
  embedKey: "builder1",
  title: "𝒄𝒐𝒍𝒐𝒓 𝒓𝒐𝒍𝒆𝒔 Ⅰ",
  topBar: "╭────────────── ✦ ──────────────╮",
  bottomBar: "╰────────────── ✦ ──────────────╯",
  tagline: "⋆｡˚ ☁︎ Pick a color that feels like you.",
  footerLine: "ೃ⁀➷\nChoose one reaction below.\nRemove your reaction to remove the role.\n✦ ───────────────────── ✦",
  accent: 0xffb6d9,
  colors: [
    { key: "crimson",   roleName: "Crimson",   emoji: "❤️", hex: 0xdc143c },
    { key: "rose",      roleName: "Rose",      emoji: "🩷", hex: 0xff66a3 },
    { key: "blush",     roleName: "Blush",     emoji: "💖", hex: 0xff8fb1 },
    { key: "pink",      roleName: "Pink",      emoji: "💗", hex: 0xff5fa2 },
    { key: "lavender",  roleName: "Lavender",  emoji: "💜", hex: 0xb497d6 },
    { key: "violet",    roleName: "Violet",    emoji: "🟣", hex: 0x8a2be2 },
    { key: "sapphire",  roleName: "Sapphire",  emoji: "💙", hex: 0x0f52ba },
    { key: "sky",       roleName: "Sky",       emoji: "🩵", hex: 0x87ceeb },
    { key: "ice",       roleName: "Ice",       emoji: "🧊", hex: 0xafeeee },
    { key: "emerald",   roleName: "Emerald",   emoji: "💚", hex: 0x50c878 },
    { key: "mint",      roleName: "Mint",      emoji: "🍃", hex: 0x98ff98 },
    { key: "lemon",     roleName: "Lemon",     emoji: "💛", hex: 0xfff44f },
    { key: "peach",     roleName: "Peach",     emoji: "🧡", hex: 0xffcba4 },
    { key: "sunset",    roleName: "Sunset",    emoji: "🌇", hex: 0xff7e47 },
    { key: "cocoa",     roleName: "Cocoa",     emoji: "🤎", hex: 0x6f4e37 },
    { key: "pearl",     roleName: "Pearl",     emoji: "🤍", hex: 0xf2f0e6 },
    { key: "silver",    roleName: "Silver",    emoji: "🩶", hex: 0xc0c0c0 },
    { key: "obsidian",  roleName: "Obsidian",  emoji: "🖤", hex: 0x0b0b0b },
  ],
};

const BUILDER_2 = {
  embedKey: "builder2",
  title: "𝒄𝒐𝒍𝒐𝒓 𝒓𝒐𝒍𝒆𝒔 Ⅱ",
  topBar: "╭────────────── ☾ ──────────────╮",
  bottomBar: "╰────────────── ☾ ──────────────╯",
  tagline: "⋆｡˚ 🌙 Wear the night you belong to.",
  footerLine: "❀ ─────────── ☾ ─────────── ❀\nReact to receive a color.\nChange your reaction anytime.\n⋆｡˚✩",
  accent: 0x6f5ce6,
  colors: [
    { key: "scarlet",   roleName: "Scarlet",   emoji: "❤️", hex: 0xff2400 },
    { key: "sakura",    roleName: "Sakura",    emoji: "🩷", hex: 0xffb7c5 },
    { key: "coral",     roleName: "Coral",     emoji: "🧡", hex: 0xff7f50 },
    { key: "amber",     roleName: "Amber",     emoji: "💛", hex: 0xffbf00 },
    { key: "lime",      roleName: "Lime",      emoji: "💚", hex: 0x32cd32 },
    { key: "sage",      roleName: "Sage",      emoji: "🌿", hex: 0x9caf88 },
    { key: "aqua",      roleName: "Aqua",      emoji: "🩵", hex: 0x00ffff },
    { key: "ocean",     roleName: "Ocean",     emoji: "💙", hex: 0x006994 },
    { key: "royal",     roleName: "Royal",     emoji: "🔵", hex: 0x4169e1 },
    { key: "amethyst",  roleName: "Amethyst",  emoji: "💜", hex: 0x9966cc },
    { key: "indigo",    roleName: "Indigo",    emoji: "🔮", hex: 0x4b0082 },
    { key: "galaxy",    roleName: "Galaxy",    emoji: "🌌", hex: 0x2e1a47 },
    { key: "snow",      roleName: "Snow",      emoji: "🤍", hex: 0xfffafa },
    { key: "ash",       roleName: "Ash",       emoji: "🩶", hex: 0x9a9a9a },
    { key: "midnight",  roleName: "Midnight",  emoji: "🖤", hex: 0x191970 },
    { key: "bronze",    roleName: "Bronze",    emoji: "🤎", hex: 0xcd7f32 },
    { key: "gold",      roleName: "Gold",      emoji: "✨", hex: 0xffd700 },
    { key: "cyan",      roleName: "Cyan",      emoji: "💎", hex: 0x00b7c2 },
  ],
};

const BUILDERS = [BUILDER_1, BUILDER_2];

// Flat lookup of every color key -> definition, with which builder it belongs to.
const ALL_COLORS = BUILDERS.flatMap((b) =>
  b.colors.map((c) => ({ ...c, embedKey: b.embedKey }))
);

const ROLE_PREFIX = ""; // set e.g. "🎨 " if you want a visual prefix on created roles

module.exports = { BUILDERS, ALL_COLORS, ROLE_PREFIX };
