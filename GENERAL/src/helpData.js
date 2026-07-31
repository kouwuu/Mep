"use strict";

/**
 * Topic help registry — drives the FAQ-style help menu.
 *
 * Fields:
 *   id         — select-menu value, locale key segment
 *   color      — embed accent color (hex)
 *   labelKey   — i18n key for the dropdown label
 *   descKey    — i18n key for the dropdown description
 *   emojiKey   — i18n key for the emoji
 *   contentKey — i18n key for the full explanation content
 */
const TOPICS = [
  {
    id: "config",
    color: "#99AAB5",
  },
  {
    id: "locket",
    color: "#F4A460",
  },
  {
    id: "autopost",
    color: "#00B0FF",
  },
  {
    id: "music",
    color: "#FF69B4",
  },
  {
    id: "eraser",
    color: "#95A5A6",
  },
  {
    id: "profile",
    color: "#7289DA",
  },
  {
    id: "reminder",
    color: "#5865F2",
  },
  {
    id: "assistant",
    color: "#FF69B4",
  },
  {
    id: "emojiThief",
    color: "#9B59B6",
  },
  {
    id: "responder",
    color: "#4CAF50",
  },
  {
    id: "welcomer",
    color: "#E91E63",
  },
  {
    id: "colorroles",
    color: "#E91E63",
  },
  {
    id: "quote",
    color: "#FF6B9D",
  },
];

// Derive locale keys from id
TOPICS.forEach((t) => {
  const base = `general.help.topics.${t.id}`;
  t.labelKey   = `${base}.label`;
  t.descKey    = `${base}.desc`;
  t.emojiKey   = `${base}.emoji`;
  t.contentKey = `${base}.content`;
});

module.exports = { TOPICS };
