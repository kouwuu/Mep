"use strict";

const PLUGIN_ID = "quote";

// Discord select menus cap at 25 options — every preset list below must stay <= 25.
const STYLE_OPTIONS = [
  { label: "Lyric", value: "lyric", description: "image left, quote right", emoji: "🎬" },
  { label: "Classic", value: "classic", description: "full image, text at bottom", emoji: "🖼️" },
  { label: "Meme", value: "meme", description: "bold caption top & bottom", emoji: "😹" },
];

const BG_OPTIONS = [
  { label: "Black", value: "black", emoji: "⚫" },
  { label: "Midnight", value: "midnight", emoji: "🌌" },
  { label: "Plum", value: "plum", emoji: "🍇" },
  { label: "Forest", value: "forest", emoji: "🌲" },
  { label: "White", value: "white", emoji: "⚪" },
  { label: "Transparent", value: "transparent", emoji: "🫥" },
];

const FONT_OPTIONS = [
  { label: "Sans", value: "sans", emoji: "🔤" },
  { label: "Serif", value: "serif", emoji: "🖋️" },
  { label: "Mono", value: "mono", emoji: "⌨️" },
  { label: "Rounded", value: "rounded", emoji: "☁️" },
  { label: "Handwritten", value: "hand", emoji: "✍️" },
  { label: "Anton", value: "anton", emoji: "💥" },
  { label: "Bebas Neue", value: "bebas", emoji: "📢" },
  { label: "Inconsolata", value: "inconsolata", emoji: "🧮" },
  { label: "Libertinus Math", value: "libertinus", emoji: "➗" },
];

const FONT_SIZE_OPTIONS = [
  { label: "Small", value: "small", emoji: "🔹" },
  { label: "Medium", value: "medium", emoji: "🔸" },
  { label: "Large", value: "large", emoji: "🔶" },
  { label: "Huge", value: "huge", emoji: "🔺" },
];

const TEXT_COLOR_OPTIONS = [
  { label: "White", value: "white", emoji: "⚪" },
  { label: "Black", value: "black", emoji: "⚫" },
  { label: "Gold", value: "gold", emoji: "🟡" },
  { label: "Mep Green", value: "mep_green", emoji: "🟢" },
  { label: "Pink", value: "pink", emoji: "🩷" },
  { label: "Sky", value: "sky", emoji: "🔵" },
];

const EFFECT_OPTIONS = [
  { label: "None", value: "none", emoji: "✨" },
  { label: "Grayscale", value: "grayscale", emoji: "🎞️" },
  { label: "Sepia", value: "sepia", emoji: "🟤" },
  { label: "Invert", value: "invert", emoji: "🔄" },
  { label: "Blur", value: "blur", emoji: "💧" },
  { label: "Pixelate", value: "pixelate", emoji: "🧱" },
  { label: "Wave", value: "wave", emoji: "🌊" },
];

const DEFAULT_OPTIONS = {
  style: "lyric",
  bg: "black",
  font: "sans",
  fontSize: "medium",
  textColor: "white",
  effect: "none",
};

// how long a quote draft stays editable before the session is dropped
const SESSION_TTL_MS = 10 * 60 * 1000;

module.exports = {
  PLUGIN_ID,
  STYLE_OPTIONS,
  BG_OPTIONS,
  FONT_OPTIONS,
  FONT_SIZE_OPTIONS,
  TEXT_COLOR_OPTIONS,
  EFFECT_OPTIONS,
  DEFAULT_OPTIONS,
  SESSION_TTL_MS,
};