const { AttachmentBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const https = require("https");
const http = require("http");
const { extractAssets } = require("./extractor");
const { EMBED_COLOR, EMBED_COLOR_WARN, EMBED_COLOR_ERROR } = require("./constants");
const { t } = require("../../core/i18n");

// Session storage for pagination: messageId -> { assets, currentIndex, downloads, isPublic, userId }
const paginationSessions = new Map();
const SESSION_TTL = 10 * 60 * 1000; // 10 minutes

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

// ─── Pagination helpers ───────────────────────────────────────────────────────

function buildPaginationButtons(currentIndex, totalCount, isPublic) {
  const prevButton = new ButtonBuilder()
    .setCustomId('emoji_prev')
    .setLabel('◀️ Previous')
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(currentIndex === 0);

  const nextButton = new ButtonBuilder()
    .setCustomId('emoji_next')
    .setLabel('Next ▶️')
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(currentIndex >= totalCount - 1);

  const toggleButton = new ButtonBuilder()
    .setCustomId('emoji_toggle_public')
    .setLabel(isPublic ? 'Make Private' : 'Make Public')
    .setStyle(isPublic ? ButtonStyle.Secondary : ButtonStyle.Primary);

  const row = new ActionRowBuilder().addComponents(prevButton, nextButton, toggleButton);
  return [row];
}

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [msgId, session] of paginationSessions) {
    if (session.expiresAt < now) {
      paginationSessions.delete(msgId);
    }
  }
}

// ─── Main handler ─────────────────────────────────────────────────────────────

/**
 * Handles the "Steal Emoji / Sticker" message context menu command.
 * @param {import("discord.js").MessageContextMenuCommandInteraction} interaction
 */
async function handleGetAsset(interaction) {
  // Defer with ephemeral flag (user can toggle to public later)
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

  // Download all assets concurrently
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
        buffer,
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

  // Store session for pagination
  const reply = await interaction.fetchReply();
  const session = {
    assets: successes,
    failures,
    currentIndex: 0,
    isPublic: false,
    userId: interaction.user.id,
    guildId,
    expiresAt: Date.now() + SESSION_TTL,
  };
  paginationSessions.set(reply.id, session);
  cleanupExpiredSessions();

  // Show first emoji
  await displayEmoji(interaction, session, 0);
}

/**
 * Display a single emoji with pagination buttons
 */
async function displayEmoji(interactionOrUpdate, session, index) {
  const current = session.assets[index];
  const guildId = session.guildId;

  const tag =
    current.asset.type === "sticker"
      ? "🖼️ Sticker"
      : current.asset.animated
      ? "🎞️ Animated"
      : "😀 Emoji";
  
  const lottieNote = current.asset.lottie ? ` ${t(guildId, "emojiThief.lottieNote")}` : "";

  const description = [
    `${tag} **${current.asset.name}**${lottieNote}`,
    `📦 Size: ${current.sizeKb} KB`,
    ``,
    `Showing ${index + 1} of ${session.assets.length}`,
  ];

  if (session.failures.length > 0) {
    description.push(
      ``,
      `⚠️ **${t(guildId, "emojiThief.couldntDownload")} (${session.failures.length})**`,
      ...session.failures.slice(0, 3).map((f) => `• ${f.asset.name}`)
    );
    if (session.failures.length > 3) {
      description.push(`• ...and ${session.failures.length - 3} more`);
    }
  }

  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle(`🎨 ${t(guildId, "emojiThief.extracted")}`)
    .setDescription(description.join("\n"))
    .setFooter({
      text: t(guildId, "emojiThief.footer"),
    });

  const attachment = new AttachmentBuilder(current.buffer, {
    name: current.asset.filename,
    description: `${current.asset.type} · ${current.asset.name}`,
  });

  const components = session.assets.length > 1 
    ? buildPaginationButtons(index, session.assets.length, session.isPublic)
    : buildPaginationButtons(index, session.assets.length, session.isPublic).map(row => {
        // Only show toggle button if single emoji
        const buttons = row.components.filter(btn => btn.data.custom_id === 'emoji_toggle_public');
        return new ActionRowBuilder().addComponents(buttons);
      });

  if (interactionOrUpdate.editReply) {
    await interactionOrUpdate.editReply({
      embeds: [embed],
      files: [attachment],
      components,
    });
  } else {
    await interactionOrUpdate.update({
      embeds: [embed],
      files: [attachment],
      components,
    });
  }

  session.currentIndex = index;
}

/**
 * Handle button interactions for pagination
 */
async function handleButton(interaction) {
  const session = paginationSessions.get(interaction.message.id);

  if (!session) {
    return interaction.reply({
      content: "⏱️ This session has expired. Please use the context menu command again.",
      ephemeral: true,
    });
  }

  if (interaction.user.id !== session.userId) {
    return interaction.reply({
      content: "❌ Only the person who triggered this command can use these buttons.",
      ephemeral: true,
    });
  }

  session.expiresAt = Date.now() + SESSION_TTL; // Extend session

  if (interaction.customId === 'emoji_prev') {
    const newIndex = Math.max(0, session.currentIndex - 1);
    await displayEmoji(interaction, session, newIndex);
  } else if (interaction.customId === 'emoji_next') {
    const newIndex = Math.min(session.assets.length - 1, session.currentIndex + 1);
    await displayEmoji(interaction, session, newIndex);
  } else if (interaction.customId === 'emoji_toggle_public') {
    session.isPublic = !session.isPublic;
    
    // Re-send the message with new visibility
    if (session.isPublic) {
      // Delete ephemeral message and post publicly
      const current = session.assets[session.currentIndex];
      const guildId = session.guildId;

      const tag =
        current.asset.type === "sticker"
          ? "🖼️ Sticker"
          : current.asset.animated
          ? "🎞️ Animated"
          : "😀 Emoji";
      
      const lottieNote = current.asset.lottie ? ` ${t(guildId, "emojiThief.lottieNote")}` : "";

      const description = [
        `${tag} **${current.asset.name}**${lottieNote}`,
        `📦 Size: ${current.sizeKb} KB`,
      ];

      if (session.assets.length > 1) {
        description.push(``, `📚 ${session.assets.length} total assets extracted`);
      }

      const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle(`🎨 ${t(guildId, "emojiThief.extracted")}`)
        .setDescription(description.join("\n"))
        .setFooter({
          text: `Shared by ${interaction.user.username}`,
        });

      const attachment = new AttachmentBuilder(current.buffer, {
        name: current.asset.filename,
      });

      await interaction.channel.send({
        embeds: [embed],
        files: [attachment],
      });

      await interaction.update({
        content: "✅ Posted publicly to the channel!",
        embeds: [],
        files: [],
        components: [],
      });

      paginationSessions.delete(interaction.message.id);
    } else {
      // Back to ephemeral
      await displayEmoji(interaction, session, session.currentIndex);
    }
  }
}

module.exports = { handleGetAsset, handleButton };
