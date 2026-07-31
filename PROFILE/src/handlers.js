/**
 * Profile/src/handlers.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Handles all /profile slash command interactions.
 * All user-facing strings go through core/i18n t().
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { t }                = require("../../core/i18n");
const db                   = require("./db");
const embed                = require("./embed");
const { getProviderNames } = require("./statProviders");

// Hardcoded sentinel that lets users unequip their active title
const NONE_TITLE = { name: "— None —", value: "__none__" };

// ── Helpers ───────────────────────────────────────────────────────────────────

function isValidUrl(url) {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

function isDirectImageUrl(url) {
  try {
    const u = new URL(url);
    return /\.(jpg|jpeg|png|gif|webp)(\?.*)?$/i.test(u.pathname);
  } catch {
    return false;
  }
}

// Cooldown map: userId → last command timestamp
const cooldowns   = new Map();
const COOLDOWN_MS = 10_000;

function checkCooldown(userId) {
  const last = cooldowns.get(userId) ?? 0;
  const now  = Date.now();
  if (now - last < COOLDOWN_MS) {
    return Math.ceil((COOLDOWN_MS - (now - last)) / 1000);
  }
  cooldowns.set(userId, now);
  return 0;
}

// ── Autocomplete handler ──────────────────────────────────────────────────────

/**
 * Handles all autocomplete interactions for /profile.
 *
 * Branches:
 *  - `section` (for /profile hide) — registered provider names
 *  - `title`   (for /profile title) — user's earned titles from profile_titles
 *
 * @param {import("discord.js").AutocompleteInteraction} interaction
 */
async function handleAutocomplete(interaction) {
  if (interaction.commandName !== "profile") return;

  const focused = interaction.options.getFocused(true);

  // ── /profile hide <section> ──────────────────────────────────────────────
  if (focused.name === "section") {
    const typed   = focused.value.toLowerCase();
    const choices = getProviderNames()
      .filter(name => name.toLowerCase().includes(typed))
      .slice(0, 25)
      .map(name => ({ name, value: name }));
    return interaction.respond(choices);
  }

  // ── /profile title <title> ───────────────────────────────────────────────
  if (focused.name === "title") {
    const userId = interaction.user.id;
    const typed  = focused.value.toLowerCase();

    const earned = db.getUserTitles(userId);

    if (earned.length === 0) {
      // Nothing to offer — Discord will show an empty list;
      // the command validator will surface a friendly error.
      return interaction.respond([]);
    }

    // Build choices: "— None —" always at the top (if it matches filter),
    // followed by owned titles filtered by the typed prefix.
    const choices = [];

    if (NONE_TITLE.name.toLowerCase().includes(typed) || typed === "") {
      choices.push(NONE_TITLE);
    }

    const titleChoices = earned
      .filter(row => row.title.toLowerCase().includes(typed))
      .slice(0, 24) // leave room for the None entry
      .map(row => ({ name: row.title, value: row.title }));

    choices.push(...titleChoices);

    return interaction.respond(choices.slice(0, 25));
  }
}

// ── Main handler ──────────────────────────────────────────────────────────────

async function handleProfile(interaction) {
  const userId  = interaction.user.id;
  const guildId = interaction.guildId;

  // ── Context menu: View Profile ──────────────────────────────────────────
  if (interaction.isUserContextMenuCommand() && interaction.commandName === "View Profile") {
    const target = interaction.targetUser;
    const member = interaction.guild?.members.cache.get(target.id) ?? target;

    await interaction.deferReply();
    const profileEmbed = await embed.buildProfileEmbed(member, guildId);
    return interaction.editReply({ embeds: [profileEmbed] });
  }

  const sub   = interaction.options.getSubcommand(false);
  const group = interaction.options.getSubcommandGroup(false);

  // /profile view bypasses cooldown
  if (sub !== "view") {
    const wait = checkCooldown(userId);
    if (wait > 0) {
      return interaction.reply({
        content:   t(guildId, "profile.cooldown", { wait }),
        ephemeral: true,
      });
    }
  }

  // ── /profile more set|remove ────────────────────────────────────────────
  if (group === "more") {
    if (sub === "set") {
      const name  = interaction.options.getString("name");
      const value = interaction.options.getString("value");
      const res   = db.setMoreField(userId, name, value);
      if (!res.ok) {
        return interaction.reply({
          content:   t(guildId, "profile.moreMaxFields"),
          ephemeral: true,
        });
      }
      return interaction.reply({
        content:   t(guildId, "profile.moreSet", { name }),
        ephemeral: true,
      });
    }

    if (sub === "remove") {
      const name = interaction.options.getString("name");
      db.removeMoreField(userId, name);
      return interaction.reply({
        content:   t(guildId, "profile.moreRemoved", { name }),
        ephemeral: true,
      });
    }
  }

  // ── Subcommands ───────────────────────────────────────────────────────────
  switch (sub) {

    case "view": {
      const target = interaction.options.getUser("user") ?? interaction.user;
      const member = interaction.guild?.members.cache.get(target.id) ?? target;

      await interaction.deferReply();
      const profileEmbed = await embed.buildProfileEmbed(member, guildId);
      return interaction.editReply({ embeds: [profileEmbed] });
    }

    case "title": {
      const choice = interaction.options.getString("title");

      // Sentinel value from autocomplete — unequip
      if (choice === "__none__") {
        db.setActiveTitle(userId, null);
        return interaction.reply({ content: t(guildId, "profile.titleCleared"), ephemeral: true });
      }

      // Guard: user somehow submitted a value without going through autocomplete
      const res = db.setActiveTitle(userId, choice);
      if (!res.ok) {
        return interaction.reply({ content: t(guildId, "profile.titleNotOwned"), ephemeral: true });
      }

      return interaction.reply({ content: t(guildId, "profile.titleSet", { text: choice }), ephemeral: true });
    }

    case "about": {
      const text = interaction.options.getString("text").trim();

      if (text.toLowerCase() === "clear") {
        db.setProfileField(userId, "about", null);
        return interaction.reply({ content: t(guildId, "profile.aboutCleared"), ephemeral: true });
      }
      db.setProfileField(userId, "about", text);
      return interaction.reply({ content: t(guildId, "profile.aboutSet"), ephemeral: true });
    }

    case "interests": {
      const action   = interaction.options.getString("action");
      const interest = interaction.options.getString("text").trim();

      if (action === "add") {
        const res = db.addInterest(userId, interest);
        if (!res.ok) {
          const key = res.reason === "max" ? "profile.interestsMax" : "profile.interestsDuplicate";
          return interaction.reply({ content: t(guildId, key), ephemeral: true });
        }
        return interaction.reply({
          content:   t(guildId, "profile.interestAdded", { interest }),
          ephemeral: true,
        });
      }

      if (action === "remove") {
        db.removeInterest(userId, interest);
        return interaction.reply({
          content:   t(guildId, "profile.interestRemoved", { interest }),
          ephemeral: true,
        });
      }
      break;
    }

    case "fav": {
      const type    = interaction.options.getString("type");
      const content = interaction.options.getString("content").trim();
      const url     = interaction.options.getString("url")?.trim() ?? null;

      if (content.toLowerCase() === "clear") {
        db.setProfileField(userId, `fav_${type}`, null);
        if (!["food", "game", "book", "person"].includes(type)) db.setProfileField(userId, `fav_${type}_url`, null);
        return interaction.reply({
          content:   t(guildId, "profile.favCleared", { type }),
          ephemeral: true,
        });
      }

      if (url && !isValidUrl(url)) {
        return interaction.reply({
          content:   t(guildId, "profile.favInvalidUrl"),
          ephemeral: true,
        });
      }

      db.setProfileField(userId, `fav_${type}`, content);
      if (!["food", "game", "book", "person"].includes(type)) {
        db.setProfileField(userId, `fav_${type}_url`, url ?? null);
      }

      return interaction.reply({
        content:   t(guildId, "profile.favSet", { type, content }),
        ephemeral: true,
      });
    }

    case "banner": {
      const url = interaction.options.getString("url").trim();

      if (url.toLowerCase() === "clear") {
        db.setProfileField(userId, "banner", null);
        return interaction.reply({ content: t(guildId, "profile.bannerCleared"), ephemeral: true });
      }

      if (!isDirectImageUrl(url)) {
        return interaction.reply({ content: t(guildId, "profile.bannerInvalidUrl"), ephemeral: true });
      }

      db.setProfileField(userId, "banner", url);
      return interaction.reply({
        content:   t(guildId, "profile.bannerSet", { url }),
        ephemeral: true,
      });
    }

    case "theme": {
      const name = interaction.options.getString("name");

      if (name === "clear") {
        db.setProfileField(userId, "theme", "default");
        return interaction.reply({ content: t(guildId, "profile.themeCleared"), ephemeral: true });
      }

      if (!embed.VALID_THEMES.includes(name)) {
        return interaction.reply({
          content:   t(guildId, "profile.themeInvalid", { themes: embed.VALID_THEMES.join(", ") }),
          ephemeral: true,
        });
      }

      db.setProfileField(userId, "theme", name);
      return interaction.reply({
        content:   t(guildId, "profile.themeSet", { name }),
        ephemeral: true,
      });
    }

    case "hide": {
      const section    = interaction.options.getString("section");
      const visibility = interaction.options.getString("visibility");
      const hidden     = visibility === "hide";

      // Validate the section against currently registered providers
      const validProviders = getProviderNames();
      if (!validProviders.includes(section)) {
        return interaction.reply({
          content:   t(guildId, "profile.hideInvalidSection", { section }),
          ephemeral: true,
        });
      }

      db.setProviderVisibility(userId, section, hidden);

      const messageKey = hidden ? "profile.sectionHidden" : "profile.sectionShown";
      return interaction.reply({
        content:   t(guildId, messageKey, { section }),
        ephemeral: true,
      });
    }
  }
}

module.exports = { handleProfile, handleAutocomplete };