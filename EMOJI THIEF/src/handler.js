const { AttachmentBuilder, EmbedBuilder } = require("discord.js");
const https = require("https");
const http = require("http");
const { extractAssets } = require("./extractor");
const { EMBED_COLOR, EMBED_COLOR_WARN, EMBED_COLOR_ERROR } = require("./constants");
const { t } = require("../../core/i18n");

// ─── HTTP fetch helper ────────────────────────────────────────────────────────

/**
 * Downloads a URL into a Buffer. Follows up to MAX_REDIRECTS redirects.
 * Times out after FETCH_TIMEOUT_MS.
 *
 * @param {string} url
 * @param {number} [redirects=0]
 * @returns {Promise<{ buffer: Buffer, contentType: string }>}
 */
const FETCH_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 5;

function fetchBuffer(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https") ? https : http;
    const req = lib.get(url, { timeout: FETCH_TIMEOUT_MS }, (res) => {
      // Follow redirects (Tenor does this a lot)
      if (
        res.statusCode >= 300 &&
        res.statusCode < 400 &&
        res.headers.location
      ) {
        if (redirects >= MAX_REDIRECTS) {
          return reject(new Error(`Too many redirects for ${url}`));
        }
        return resolve(fetchBuffer(res.headers.location, redirects + 1));
      }

      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }

      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () =>
        resolve({
          buffer: Buffer.concat(chunks),
          contentType: res.headers["content-type"] ?? "application/octet-stream",
        })
      );
      res.on("error", reject);
    });

    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${url}`));
    });
    req.on("error", reject);
  });
}

// ─── Size guard ───────────────────────────────────────────────────────────────

/** Discord's max file size for bots without Nitro boost (8 MB) */
const MAX_FILE_BYTES = 8 * 1024 * 1024;

// ─── Main handler ─────────────────────────────────────────────────────────────

/**
 * Handles the "Steal Emoji / Sticker" message context menu command.
 * @param {import("discord.js").MessageContextMenuCommandInteraction} interaction
 */
async function handleGetAsset(interaction) {
  // Defer ephemerally so only the requester sees the result
  await interaction.deferReply({ ephemeral: true });

  const guildId = interaction.guildId;
  const message = interaction.targetMessage;
  const assets = extractAssets(message);

  if (assets.length === 0) {
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR_WARN)
      .setTitle(t(guildId, "emojiThief.notFound"))
      .setDescription(t(guildId, "emojiThief.notFoundDesc"));
    return interaction.editReply({ embeds: [embed] });
  }

  // ── Download all assets concurrently ──────────────────────────────────────
  const results = await Promise.allSettled(
    assets.map(async (asset) => {
      const { buffer, contentType } = await fetchBuffer(asset.url);

      if (buffer.byteLength > MAX_FILE_BYTES) {
        throw new Error(
          `File too large (${(buffer.byteLength / 1_048_576).toFixed(1)} MB > 8 MB)`
        );
      }

      return {
        asset,
        attachment: new AttachmentBuilder(buffer, {
          name: asset.filename,
          description: `${asset.type} · ${asset.name}`,
        }),
        contentType,
        sizeKb: Math.round(buffer.byteLength / 1024),
      };
    })
  );

  const successes = results
    .filter((r) => r.status === "fulfilled")
    .map((r) => r.value);

  const failures = results
    .filter((r) => r.status === "rejected")
    .map((r, i) => ({ asset: assets[i], reason: r.reason?.message ?? "Unknown error" }));

  if (successes.length === 0) {
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR_ERROR)
      .setTitle(t(guildId, "emojiThief.downloadFailed"))
      .setDescription(
        failures.map((f) => `• **${f.asset.name}**: ${f.reason}`).join("\n")
      );
    return interaction.editReply({ embeds: [embed] });
  }

  // ── Build summary embed ───────────────────────────────────────────────────
  const lines = successes.map((s) => {
    const tag =
      s.asset.type === "sticker"
        ? "🖼️ Sticker"
        : s.asset.animated
        ? "🎞️ Animated"
        : "😀 Emoji";
    const lottieNote = s.asset.lottie ? ` ${t(guildId, "emojiThief.lottieNote")}` : "";
    return `${tag} **${s.asset.name}**${lottieNote} — ${s.sizeKb} KB`;
  });

  if (failures.length > 0) {
    lines.push(
      "",
      `⚠️ **${t(guildId, "emojiThief.couldntDownload")}**`,
      ...failures.map((f) => `• ${f.asset.name}: ${f.reason}`)
    );
  }

  const extractedLabel = successes.length === 1 
    ? t(guildId, "emojiThief.extracted")
    : t(guildId, "emojiThief.extractedPlural");

  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle(`🎨 ${successes.length} ${extractedLabel}`)
    .setDescription(lines.join("\n"))
    .setFooter({
      text: t(guildId, "emojiThief.footer"),
    });

  await interaction.editReply({
    embeds: [embed],
    files: successes.map((s) => s.attachment),
  });
}

module.exports = { handleGetAsset };
