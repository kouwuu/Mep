/**
 * Card/src/handlers.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Handles all /card slash command interactions.
 * All user-facing strings go through core/i18n t().
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { t }                = require("../../core/i18n");
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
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

/**
 * Creates a shuffle button component for random card browsing.
 * @returns {ActionRowBuilder}
 */
function createShuffleButton() {
  const shuffleButton = new ButtonBuilder()
    .setCustomId("card_shuffle")
    .setLabel("🔀 Shuffle")
    .setStyle(ButtonStyle.Secondary);

  return new ActionRowBuilder().addComponents(shuffleButton);
}

// ── Autocomplete handler ──────────────────────────────────────────────────────

/**
 * Handles all autocomplete interactions for /card.
 *
 * Branches:
 *  - `section` (for /card hide) — registered provider names
 *  - `title`   (for /card title) — user's earned titles from card_titles
 *
 * @param {import("discord.js").AutocompleteInteraction} interaction
 */
async function handleAutocomplete(interaction) {
  if (interaction.commandName !== "card") return;

  const focused = interaction.options.getFocused(true);

  // ── /card hide <section> ──────────────────────────────────────────────
  if (focused.name === "section") {
    const typed   = focused.value.toLowerCase();
    const choices = getProviderNames()
      .filter(name => name.toLowerCase().includes(typed))
      .slice(0, 25)
      .map(name => ({ name, value: name }));
    return interaction.respond(choices);
  }

  // ── /card title <title> ───────────────────────────────────────────────
  if (focused.name === "title") {
    const userId = interaction.user.id;
    const typed  = focused.value.toLowerCase();

    const earned = db.getUserTitles(userId);

    // Build choices: "— None —" always at the top (if it matches filter),
    // followed by earned titles (as suggestions) filtered by the typed prefix.
    // Note: Users can type any custom title they want, these are just suggestions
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

async function handleCard(interaction) {
  const userId  = interaction.user.id;
  const guildId = interaction.guildId;

  // ── Button: Shuffle ──────────────────────────────────────────────────
  if (interaction.isButton() && interaction.customId === "card_shuffle") {
    // Defer immediately to prevent timeout
    try {
      await interaction.deferUpdate();
    } catch (deferError) {
      console.error("[Card] Failed to defer shuffle button:", deferError.message);
      return; // Can't respond if defer fails on a button
    }
    
    const randomCardData = db.getRandomCard();
    
    if (!randomCardData) {
      return interaction.editReply({
        content: t(guildId, "card.noCards"),
        embeds: [],
        components: [createShuffleButton()],
      });
    }

    // Fetch the user from Discord
    let randomUser;
    try {
      randomUser = await interaction.client.users.fetch(randomCardData.user_id);
    } catch (err) {
      // User not found, try another random card
      return interaction.editReply({
        content: t(guildId, "card.userNotFound"),
        embeds: [],
        components: [createShuffleButton()],
      });
    }

    const member = interaction.guild?.members.cache.get(randomUser.id) ?? randomUser;
    const cardEmbed = await embed.buildCardEmbed(member, guildId);

    return interaction.editReply({
      content: null,
      embeds: [cardEmbed],
      components: [createShuffleButton()],
    });
  }

  // ── Context menu: View Card ──────────────────────────────────────────
  if (interaction.isUserContextMenuCommand() && interaction.commandName === "View Card") {
    const target = interaction.targetUser;
    const member = interaction.guild?.members.cache.get(target.id) ?? target;

    await interaction.deferReply();
    const cardEmbed = await embed.buildCardEmbed(member, guildId);
    return interaction.editReply({ embeds: [cardEmbed] });
  }

  const sub   = interaction.options.getSubcommand(false);
  const group = interaction.options.getSubcommandGroup(false);

  // /card view bypasses cooldown
  if (sub !== "view") {
    const wait = checkCooldown(userId);
    if (wait > 0) {
      return interaction.reply({
        content:   t(guildId, "card.cooldown", { wait }),
        ephemeral: true,
      });
    }
  }

  // ── /card more set|remove ────────────────────────────────────────────
  if (group === "more") {
    if (sub === "set") {
      const name  = interaction.options.getString("name");
      const value = interaction.options.getString("value");
      const res   = db.setMoreField(userId, name, value);
      if (!res.ok) {
        return interaction.reply({
          content:   t(guildId, "card.moreMaxFields"),
          ephemeral: true,
        });
      }
      return interaction.reply({
        content:   t(guildId, "card.moreSet", { name }),
        ephemeral: true,
      });
    }

    if (sub === "remove") {
      const name = interaction.options.getString("name");
      db.removeMoreField(userId, name);
      return interaction.reply({
        content:   t(guildId, "card.moreRemoved", { name }),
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
      const cardEmbed = await embed.buildCardEmbed(member, guildId);
      return interaction.editReply({ embeds: [cardEmbed] });
    }

    case "random": {
      // Defer immediately to prevent timeout - wrap in try/catch for safety
      try {
        await interaction.deferReply();
      } catch (deferError) {
        console.error("[Card] Failed to defer random interaction:", deferError.message);
        // If we can't defer, try to reply with an error using flags
        return interaction.reply({
          content: "Something went wrong. Please try again.",
          flags: 64, // MessageFlags.Ephemeral
        }).catch(() => {}); // Silent fail if reply also fails
      }
      
      const randomCardData = db.getRandomCard();
      
      if (!randomCardData) {
        return interaction.editReply({
          content: t(guildId, "card.noCards"),
        });
      }

      // Fetch the user from Discord
      let randomUser;
      try {
        randomUser = await interaction.client.users.fetch(randomCardData.user_id);
      } catch (err) {
        return interaction.editReply({
          content: t(guildId, "card.userNotFound"),
        });
      }

      const member = interaction.guild?.members.cache.get(randomUser.id) ?? randomUser;
      const cardEmbed = await embed.buildCardEmbed(member, guildId);

      return interaction.editReply({
        embeds: [cardEmbed],
        components: [createShuffleButton()],
      });
    }

    case "title": {
      const choice = interaction.options.getString("title");

      // Sentinel value from autocomplete — unequip
      if (choice === "__none__" || choice.toLowerCase() === "clear") {
        db.setActiveTitle(userId, null);
        return interaction.reply({ content: t(guildId, "card.titleCleared"), ephemeral: true });
      }

      // Allow any custom title - no ownership check needed
      db.setActiveTitle(userId, choice);

      return interaction.reply({ content: t(guildId, "card.titleSet", { text: choice }), ephemeral: true });
    }

    case "about": {
      const text = interaction.options.getString("text").trim();

      if (text.toLowerCase() === "clear") {
        db.setCardField(userId, "about", null);
        return interaction.reply({ content: t(guildId, "card.aboutCleared"), ephemeral: true });
      }
      db.setCardField(userId, "about", text);
      return interaction.reply({ content: t(guildId, "card.aboutSet"), ephemeral: true });
    }

    case "interests": {
      const action   = interaction.options.getString("action");
      const interest = interaction.options.getString("text").trim();

      if (action === "add") {
        const res = db.addInterest(userId, interest);
        if (!res.ok) {
          const key = res.reason === "max" ? "card.interestsMax" : "card.interestsDuplicate";
          return interaction.reply({ content: t(guildId, key), ephemeral: true });
        }
        return interaction.reply({
          content:   t(guildId, "card.interestAdded", { interest }),
          ephemeral: true,
        });
      }

      if (action === "remove") {
        db.removeInterest(userId, interest);
        return interaction.reply({
          content:   t(guildId, "card.interestRemoved", { interest }),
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
        db.setCardField(userId, `fav_${type}`, null);
        if (!["food", "game", "book", "person"].includes(type)) db.setCardField(userId, `fav_${type}_url`, null);
        return interaction.reply({
          content:   t(guildId, "card.favCleared", { type }),
          ephemeral: true,
        });
      }

      if (url && !isValidUrl(url)) {
        return interaction.reply({
          content:   t(guildId, "card.favInvalidUrl"),
          ephemeral: true,
        });
      }

      db.setCardField(userId, `fav_${type}`, content);
      if (!["food", "game", "book", "person"].includes(type)) {
        db.setCardField(userId, `fav_${type}_url`, url ?? null);
      }

      return interaction.reply({
        content:   t(guildId, "card.favSet", { type, content }),
        ephemeral: true,
      });
    }

    case "banner": {
      const url = interaction.options.getString("url").trim();

      if (url.toLowerCase() === "clear") {
        db.setCardField(userId, "banner", null);
        return interaction.reply({ content: t(guildId, "card.bannerCleared"), ephemeral: true });
      }

      if (!isDirectImageUrl(url)) {
        return interaction.reply({ content: t(guildId, "card.bannerInvalidUrl"), ephemeral: true });
      }

      db.setCardField(userId, "banner", url);
      return interaction.reply({
        content:   t(guildId, "card.bannerSet", { url }),
        ephemeral: true,
      });
    }

    case "theme": {
      const name = interaction.options.getString("name");

      if (name === "clear") {
        db.setCardField(userId, "theme", "default");
        return interaction.reply({ content: t(guildId, "card.themeCleared"), ephemeral: true });
      }

      if (!embed.VALID_THEMES.includes(name)) {
        return interaction.reply({
          content:   t(guildId, "card.themeInvalid", { themes: embed.VALID_THEMES.join(", ") }),
          ephemeral: true,
        });
      }

      db.setCardField(userId, "theme", name);
      return interaction.reply({
        content:   t(guildId, "card.themeSet", { name }),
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
          content:   t(guildId, "card.hideInvalidSection", { section }),
          ephemeral: true,
        });
      }

      db.setProviderVisibility(userId, section, hidden);

      const messageKey = hidden ? "card.sectionHidden" : "card.sectionShown";
      return interaction.reply({
        content:   t(guildId, messageKey, { section }),
        ephemeral: true,
      });
    }
  }
}

module.exports = { handleCard, handleAutocomplete };