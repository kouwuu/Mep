/**
 * Card/src/embed.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Builds the Discord embed for /card view.
 * All section header labels come from i18n so they respect the guild language.
 *
 * Banner: embed.setImage(url) places the image full-width at the bottom of the
 * embed, with all text content floating above — the editorial layout.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { EmbedBuilder } = require("discord.js");
const { t }            = require("../../core/i18n");
const db               = require("./db");
const { collectStats } = require("./statProviders");

// ── Theme definitions ─────────────────────────────────────────────────────────

const THEMES = {
  default:   { format: (s) => `— ${s} —`,              color: 0x5865f2 },
  minimal:   { format: (s) => s,                        color: 0x2b2d31 },
  aesthetic: { format: (s) => `✦ ${s}`,                color: 0xf2a7c3 },
  cyber:     { format: (s) => `[ ${s.toUpperCase()} ]`, color: 0x00ffe7 },
  sakura:    { format: (s) => `🌸 ${s}`,               color: 0xffb7c5 },
  void:      { format: (s) => `◈ ${s}`,                color: 0x111111 },
};

const VALID_THEMES = Object.keys(THEMES);

// Divider overlays for each theme (displayed before banner)
const DIVIDER_OVERLAYS = {
  default:   "⚬──────────✧──────────⚬",
  minimal:   "᠎",
  aesthetic: "• . ݁₊ ⊹ . ݁꒰ঌ·✦·໒꒱ ݁ . ⊹ ₊ ݁. •",
  cyber:     "──◆───┈┈┈──◆───┈┈┈──◆──",
  sakura:    "𓈒⠀𓂃⠀⠀˖⠀𓇬⠀˖⠀⠀𓂃⠀𓈒",
  void:      "୧‿̩͙ ˖︵ ꕀ⠀ ♱⠀ ꕀ ︵˖ ‿̩͙୨",
};

// ── Build embed (async) ───────────────────────────────────────────────────────

/**
 * @param {import("discord.js").GuildMember | import("discord.js").User} target
 * @param {string | null} guildId
 * @returns {Promise<EmbedBuilder>}
 */
async function buildCardEmbed(target, guildId) {
  // Check if target is a GuildMember (has guild property) or just a User
  const isGuildMember = target.guild !== undefined;

  const userId  = isGuildMember ? target.user.id : target.id;
  const display = isGuildMember
    ? target.displayName
    : (target.globalName || target.username);
  const avatarUrl = target.displayAvatarURL({ dynamic: true });

  const card      = db.getCard(userId);
  const interests = db.getInterests(userId);
  const mores     = db.getMoreFields(userId);

  const themeName = card?.theme ?? "default";
  const theme     = THEMES[themeName] ?? THEMES.default;
  const H         = (key) => theme.format(t(guildId, key));

  const embed = new EmbedBuilder()
    .setColor(theme.color)
    .setAuthor({ name: display, iconURL: avatarUrl });

  // Active title sits under the username as description.
  // If the title has a source attribution, show it as a subtle subtext line.
  if (card?.title) {
    const titleLines = [card.title];
    if (card.title_source) {
      titleLines.push(`-# *via ${card.title_source}*`);
    }
    embed.setDescription(titleLines.join("\n"));
  }

  // About
  if (card?.about) {
    embed.addFields({ name: H("card.sectionAbout"), value: card.about, inline: false });
  }

  // Interests
  if (interests.length) {
    embed.addFields({
      name:  H("card.sectionInterests"),
      value: interests.map(i => `• ${i}`).join("\n"),
      inline: false,
    });
  }

  // Favorites
  const favLines = [];
  if (card?.fav_song) {
    const label = card.fav_song_url
      ? `[${card.fav_song}](${card.fav_song_url})`
      : card.fav_song;
    favLines.push(`${t(guildId, "card.favLabelSong")}: ${label}`);
  }
  if (card?.fav_artist) {
    const label = card.fav_artist_url
      ? `[${card.fav_artist}](${card.fav_artist_url})`
      : card.fav_artist;
    favLines.push(`${t(guildId, "card.favLabelArtist")}: ${label}`);
  }
  if (card?.fav_food)   favLines.push(`${t(guildId, "card.favLabelFood")}: ${card.fav_food}`);
  if (card?.fav_game)   favLines.push(`${t(guildId, "card.favLabelGame")}: ${card.fav_game}`);
  if (card?.fav_book)   favLines.push(`${t(guildId, "card.favLabelBook")}: ${card.fav_book}`);
  if (card?.fav_person) favLines.push(`${t(guildId, "card.favLabelPerson")}: ${card.fav_person}`);
  if (favLines.length) {
    embed.addFields({ name: H("card.sectionFavorites"), value: favLines.join("\n"), inline: false });
  }

  // More fields
  if (mores.length) {
    embed.addFields({
      name:  H("card.sectionMore"),
      value: mores.map(f => `${f.field_name}: ${f.field_value}`).join("\n"),
      inline: false,
    });
  }

  // Stats — collected from all registered providers (only in guild context)
  if (guildId) {
    const hiddenProviders = db.getHiddenProviders(userId);
    const statSections    = await collectStats(userId, guildId, hiddenProviders);

    for (const section of statSections) {
      const headerLabel = `${section.icon} ${section.label}${section.rank != null ? ` · #${section.rank}` : ""}`;
      embed.addFields({
        name:   theme.format(headerLabel),
        value:  section.value,
        inline: false,
      });
    }
  }

  // End-of-content divider overlay — breathing room before banner
  if (card?.banner) {
    const divider = DIVIDER_OVERLAYS[themeName];
    if (divider) {
      embed.addFields({ name: "\u200B", value: divider, inline: false });
    }
  }

  // Banner — full-width image rendered below all text fields
  if (card?.banner) {
    embed.setImage(card.banner);
  }

  return embed;
}

module.exports = { buildCardEmbed, THEMES, VALID_THEMES };