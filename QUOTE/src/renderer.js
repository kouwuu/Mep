"use strict";

const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");
const path = require("path");
const fs = require("fs");

// ---------------------------------------------------------------------------
// Fonts — drop .ttf files into assets/fonts and register them here.
// Falls back to canvas' built-in sans-serif if a file is missing, so the
// plugin still works with zero setup.
// ---------------------------------------------------------------------------
// Checks both spellings since folder names are easy to typo by hand in a
// file panel ("assets" vs "assests") — whichever one actually exists wins,
// so this doesn't silently no-op if the folder got created either way.
function resolveFontDir() {
  const candidates = [
    path.join(__dirname, "..", "assets", "fonts"),
    path.join(__dirname, "..", "assests", "fonts"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return candidates[0]; // neither exists yet — fine, every lookup just misses gracefully
}
const FONT_DIR = resolveFontDir();
const FONT_MAP = {
  sans: { file: "GoogleSansFlex_24pt-Regular.ttf", family: "QuoteSans" },
  serif: { file: "PlayfairDisplay-Regular.ttf", family: "QuoteSerif" },
  mono: { file: "JetBrainsMono-Regular.ttf", family: "QuoteMono" },
  rounded: { file: "MPLUSRounded1c-Regular.ttf", family: "QuoteRounded" },
  hand: { file: "Caveat-Regular.ttf", family: "QuoteHand" },
  anton: { file: "Anton-Regular.ttf", family: "QuoteAnton" },
  bebas: { file: "BebasNeue-Regular.ttf", family: "QuoteBebas" },
  inconsolata: { file: "Inconsolata-Regular.ttf", family: "QuoteInconsolata" },
  libertinus: { file: "LibertinusMath-Regular.ttf", family: "QuoteLibertinus" },
};

const _registered = new Set();

// These are real files, not name-guesses — a minimal Pterodactyl container
// almost certainly ships zero system fonts, so referencing names like
// "Arial Unicode MS" or "DejaVu Sans" without actually registering a file
// for them does nothing and silently falls through to whatever narrow
// default the runtime has. Drop the actual .ttf files in assets/fonts/:
//   - NotoSans-Regular.ttf   → broad general coverage (Latin/Cyrillic/Greek/
//                              phonetic marks/most symbols people actually use)
//   - unifont.otf            → GNU Unifont, near-total BMP coverage, used only
//                              as the last-resort catch for genuinely obscure
//                              codepoints (rare CJK/Yi/etc.) so nothing ever
//                              shows as a blank tofu box
// Both are optional — each is skipped if its file isn't present.
const FALLBACK_FONTS = [
  { file: "NotoSans-Regular.ttf", family: "QuoteFallbackNoto" },
  { file: "unifont.otf", family: "QuoteFallbackUnifont" },
];

let _fallbackStack = null;
function unicodeFallbackStack() {
  if (_fallbackStack !== null) return _fallbackStack;
  const families = [];
  for (const f of FALLBACK_FONTS) {
    const fullPath = path.join(FONT_DIR, f.file);
    if (fs.existsSync(fullPath)) {
      GlobalFonts.registerFromPath(fullPath, f.family);
      families.push(`"${f.family}"`);
    }
  }
  families.push("sans-serif"); // absolute last resort, whatever the runtime has
  _fallbackStack = families.join(", ");
  return _fallbackStack;
}

// Returns a ready-to-use font stack for ctx.font — callers must NOT wrap
// this in another pair of quotes, it's already valid CSS font-family syntax.
function fontFamilyFor(key) {
  const entry = FONT_MAP[key] || FONT_MAP.sans;
  const fullPath = path.join(FONT_DIR, entry.file);
  if (!_registered.has(entry.family)) {
    if (fs.existsSync(fullPath)) {
      GlobalFonts.registerFromPath(fullPath, entry.family);
    }
    _registered.add(entry.family);
  }
  // custom font first (covers the quote text itself), then the bundled
  // fallback chain for glyphs the custom font doesn't have (e.g. decorative
  // Discord usernames) — only prepend the custom family if it actually loaded
  return fs.existsSync(fullPath) ? `"${entry.family}", ${unicodeFallbackStack()}` : unicodeFallbackStack();
}

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------
const BACKGROUND_COLORS = {
  black: "#0b0b0d",
  midnight: "#0d1424",
  plum: "#1c0f1f",
  forest: "#0c1a12",
  white: "#f5f5f5",
  transparent: null, // keeps source image's own colors, no side panel fill
};

const TEXT_COLORS = {
  white: "#f2f2f2",
  black: "#111111",
  gold: "#e8c468",
  mep_green: "#7fd97f",
  pink: "#f2a6c8",
  sky: "#8fc7ff",
};

const FONT_SIZES = { small: 26, medium: 34, large: 44, huge: 58 };

const STYLES = ["lyric", "classic", "meme"];
const EFFECTS = ["none", "grayscale", "sepia", "invert", "blur", "pixelate", "wave"];

// ---------------------------------------------------------------------------
// Image effects — operate directly on ImageData
// ---------------------------------------------------------------------------
function applyEffect(ctx, w, h, effect) {
  if (!effect || effect === "none") return;

  if (effect === "wave") {
    // cheap "liquid distort" stand-in: shift each row sideways on a sine wave
    const src = ctx.getImageData(0, 0, w, h);
    const out = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const shift = Math.round(Math.sin(y / 14) * 10);
      for (let x = 0; x < w; x++) {
        const sx = ((x + shift) % w + w) % w;
        const si = (y * w + sx) * 4;
        const di = (y * w + x) * 4;
        out.data[di] = src.data[si];
        out.data[di + 1] = src.data[si + 1];
        out.data[di + 2] = src.data[si + 2];
        out.data[di + 3] = src.data[si + 3];
      }
    }
    ctx.putImageData(out, 0, 0);
    return;
  }

  if (effect === "pixelate") {
    const block = Math.max(4, Math.round(Math.min(w, h) / 60));
    for (let y = 0; y < h; y += block) {
      for (let x = 0; x < w; x += block) {
        const bw = Math.min(block, w - x);
        const bh = Math.min(block, h - y);
        const data = ctx.getImageData(x, y, 1, 1).data;
        ctx.fillStyle = `rgb(${data[0]},${data[1]},${data[2]})`;
        ctx.fillRect(x, y, bw, bh);
      }
    }
    return;
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  if (effect === "blur") {
    // simple box blur, small radius, good enough at message-card size
    const radius = 3;
    const copy = new Uint8ClampedArray(d);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, a = 0, n = 0;
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const i = (ny * w + nx) * 4;
            r += copy[i]; g += copy[i + 1]; b += copy[i + 2]; a += copy[i + 3];
            n++;
          }
        }
        const i = (y * w + x) * 4;
        d[i] = r / n; d[i + 1] = g / n; d[i + 2] = b / n; d[i + 3] = a / n;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (effect === "grayscale") {
      const v = 0.299 * r + 0.587 * g + 0.114 * b;
      d[i] = d[i + 1] = d[i + 2] = v;
    } else if (effect === "sepia") {
      d[i] = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
      d[i + 1] = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
      d[i + 2] = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);
    } else if (effect === "invert") {
      d[i] = 255 - r; d[i + 1] = 255 - g; d[i + 2] = 255 - b;
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

// ---------------------------------------------------------------------------
// Text wrapping
// ---------------------------------------------------------------------------
function wrapText(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// ---------------------------------------------------------------------------
// Style renderers
// options = {
//   style, bg, textColor, font, fontSize, effect,
//   text, author, sourceImageBuffer (optional), avatarUrl (fallback)
// }
// ---------------------------------------------------------------------------
async function loadSourceImage(options) {
  if (options.sourceImageBuffer) return loadImage(options.sourceImageBuffer);
  if (options.avatarUrl) return loadImage(options.avatarUrl);
  return null;
}

function coverDraw(ctx, img, dx, dy, dw, dh) {
  const scale = Math.max(dw / img.width, dh / img.height);
  const sw = dw / scale, sh = dh / scale;
  const sx = (img.width - sw) / 2, sy = (img.height - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

async function renderLyric(options) {
  const W = 900, H = 500;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const img = await loadSourceImage(options);
  const bg = BACKGROUND_COLORS[options.bg] ?? BACKGROUND_COLORS.black;

  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }

  const imgW = W * 0.48;
  if (img) coverDraw(ctx, img, 0, 0, imgW, H);
  else { ctx.fillStyle = "#222"; ctx.fillRect(0, 0, imgW, H); }

  applyEffect(ctx, imgW, H, options.effect);

  // subtle fade where image meets text panel
  const grad = ctx.createLinearGradient(imgW - 60, 0, imgW, 0);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, bg || "rgba(0,0,0,0.6)");
  ctx.fillStyle = grad;
  ctx.fillRect(imgW - 60, 0, 60, H);

  const font = fontFamilyFor(options.font);
  const size = FONT_SIZES[options.fontSize] ?? FONT_SIZES.medium;
  ctx.fillStyle = TEXT_COLORS[options.textColor] ?? TEXT_COLORS.white;
  ctx.font = `${size}px ${font}`;
  ctx.textBaseline = "top";

  const padX = imgW + 40;
  const maxWidth = W - padX - 30;
  const lines = wrapText(ctx, options.text, maxWidth).slice(0, 8);
  const lineHeight = size * 1.25;
  const blockHeight = lines.length * lineHeight;
  let y = (H - blockHeight) / 2 - 20;

  for (const line of lines) {
    ctx.fillText(line, padX, y);
    y += lineHeight;
  }

  if (options.author) {
    ctx.font = `${Math.round(size * 0.5)}px ${font}`;
    ctx.globalAlpha = 0.75;
    ctx.fillText(`— ${options.author}`, padX, y + 10);
    ctx.globalAlpha = 1;
  }

  return canvas.toBuffer("image/png");
}

async function renderClassic(options) {
  const W = 900, H = 900;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const img = await loadSourceImage(options);

  if (img) coverDraw(ctx, img, 0, 0, W, H);
  else { ctx.fillStyle = "#111"; ctx.fillRect(0, 0, W, H); }

  applyEffect(ctx, W, H, options.effect);

  const overlay = ctx.createLinearGradient(0, H * 0.45, 0, H);
  overlay.addColorStop(0, "rgba(0,0,0,0)");
  overlay.addColorStop(1, "rgba(0,0,0,0.85)");
  ctx.fillStyle = overlay;
  ctx.fillRect(0, 0, W, H);

  const font = fontFamilyFor(options.font);
  const size = FONT_SIZES[options.fontSize] ?? FONT_SIZES.large;
  ctx.fillStyle = TEXT_COLORS[options.textColor] ?? TEXT_COLORS.white;
  ctx.font = `${size}px ${font}`;
  ctx.textBaseline = "bottom";

  const padX = 50;
  const maxWidth = W - padX * 2;
  const lines = wrapText(ctx, `"${options.text}"`, maxWidth).slice(0, 6);
  const lineHeight = size * 1.25;
  let y = H - 70 - (options.author ? size * 0.7 : 0);

  for (let i = lines.length - 1; i >= 0; i--) {
    ctx.fillText(lines[i], padX, y);
    y -= lineHeight;
  }

  if (options.author) {
    ctx.font = `${Math.round(size * 0.55)}px ${font}`;
    ctx.globalAlpha = 0.8;
    ctx.fillText(`— ${options.author}`, padX, H - 30);
    ctx.globalAlpha = 1;
  }

  return canvas.toBuffer("image/png");
}

async function renderMeme(options) {
  // top/bottom impact-style caption bars over the source image — funny mode
  const W = 800, H = 800;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const img = await loadSourceImage(options);

  if (img) coverDraw(ctx, img, 0, 0, W, H);
  else { ctx.fillStyle = "#111"; ctx.fillRect(0, 0, W, H); }

  applyEffect(ctx, W, H, options.effect);

  const font = fontFamilyFor(options.font);
  const size = FONT_SIZES[options.fontSize] ?? FONT_SIZES.large;
  ctx.font = `bold ${size}px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.lineWidth = Math.max(3, size / 10);
  ctx.strokeStyle = "#000";
  ctx.fillStyle = TEXT_COLORS[options.textColor] ?? TEXT_COLORS.white;

  const lines = wrapText(ctx, options.text.toUpperCase(), W - 60);
  let y = 20;
  for (const line of lines) {
    ctx.strokeText(line, W / 2, y);
    ctx.fillText(line, W / 2, y);
    y += size * 1.1;
  }

  if (options.author) {
    ctx.font = `bold ${Math.round(size * 0.6)}px ${font}`;
    ctx.textBaseline = "bottom";
    ctx.strokeText(`@${options.author}`, W / 2, H - 15);
    ctx.fillText(`@${options.author}`, W / 2, H - 15);
  }

  ctx.textAlign = "left";
  return canvas.toBuffer("image/png");
}

async function render(options) {
  const style = STYLES.includes(options.style) ? options.style : "lyric";
  if (style === "classic") return renderClassic(options);
  if (style === "meme") return renderMeme(options);
  return renderLyric(options);
}

module.exports = {
  render,
  BACKGROUND_COLORS,
  TEXT_COLORS,
  FONT_SIZES,
  FONT_MAP,
  STYLES,
  EFFECTS,
};