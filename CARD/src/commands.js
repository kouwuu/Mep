/**
 * Card/src/commands.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Slash command definitions for /card.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { SlashCommandBuilder, ContextMenuCommandBuilder, ApplicationCommandType } = require("discord.js");
const { VALID_THEMES } = require("./embed");

const cardCommand = new SlashCommandBuilder()
  .setName("card")
  .setDescription("View and manage your personal card")
  .setIntegrationTypes(0, 1) // 0 = Guild Install, 1 = User Install
  .setContexts(0, 1, 2) // 0 = Guild, 1 = Bot DM, 2 = Private Channel

  // ── view ──────────────────────────────────────────────────────────────────
  .addSubcommand(sub =>
    sub
      .setName("view")
      .setDescription("View a card")
      .addUserOption(opt =>
        opt.setName("user").setDescription("User to view (defaults to yourself)").setRequired(false)
      )
  )

  // ── random ────────────────────────────────────────────────────────────────
  .addSubcommand(sub =>
    sub
      .setName("random")
      .setDescription("View a random card from existing cards")
  )

  // ── title ─────────────────────────────────────────────────────────────────
  // Uses autocomplete so only earned titles (from card_titles) are offered.
  // A hardcoded "— None —" entry at the top lets users unequip.
  .addSubcommand(sub =>
    sub
      .setName("title")
      .setDescription("Equip one of your earned titles")
      .addStringOption(opt =>
        opt
          .setName("title")
          .setDescription("Choose a title you've earned")
          .setRequired(true)
          .setAutocomplete(true)
      )
  )

  // ── about ─────────────────────────────────────────────────────────────────
  .addSubcommand(sub =>
    sub
      .setName("about")
      .setDescription("Set your about section")
      .addStringOption(opt =>
        opt
          .setName("text")
          .setDescription("About yourself (max 200 chars) — or 'clear' to remove")
          .setRequired(true)
          .setMaxLength(200)
      )
  )

  // ── interests ─────────────────────────────────────────────────────────────
  .addSubcommand(sub =>
    sub
      .setName("interests")
      .setDescription("Add or remove an interest")
      .addStringOption(opt =>
        opt
          .setName("action")
          .setDescription("add or remove")
          .setRequired(true)
          .addChoices(
            { name: "add", value: "add" },
            { name: "remove", value: "remove" }
          )
      )
      .addStringOption(opt =>
        opt
          .setName("text")
          .setDescription("Interest (max 40 chars)")
          .setRequired(true)
          .setMaxLength(40)
      )
  )

  // ── fav ───────────────────────────────────────────────────────────────────
  .addSubcommand(sub =>
    sub
      .setName("fav")
      .setDescription("Set a favorite (song, artist, or food)")
      .addStringOption(opt =>
        opt
          .setName("type")
          .setDescription("What kind of favorite")
          .setRequired(true)
          .addChoices(
            { name: "song",   value: "song"   },
            { name: "artist", value: "artist" },
            { name: "food",   value: "food"   },
            { name: "game",   value: "game"   },
            { name: "book",   value: "book"   },
            { name: "person", value: "person" }
          )
      )
      .addStringOption(opt =>
        opt
          .setName("content")
          .setDescription('Name of song/artist/food — or "clear" to remove')
          .setRequired(true)
          .setMaxLength(80)
      )
      .addStringOption(opt =>
        opt
          .setName("url")
          .setDescription("Optional link (for song or artist)")
          .setRequired(false)
          .setMaxLength(500)
      )
  )

  // ── more ──────────────────────────────────────────────────────────────────
  .addSubcommandGroup(group =>
    group
      .setName("more")
      .setDescription("Manage more fields (max 3)")
      .addSubcommand(sub =>
        sub
          .setName("set")
          .setDescription("Set a more field")
          .addStringOption(opt =>
            opt.setName("name").setDescription("Field name (max 20 chars)").setRequired(true).setMaxLength(20)
          )
          .addStringOption(opt =>
            opt.setName("value").setDescription("Field value (max 100 chars)").setRequired(true).setMaxLength(100)
          )
      )
      .addSubcommand(sub =>
        sub
          .setName("remove")
          .setDescription("Remove a more field")
          .addStringOption(opt =>
            opt.setName("name").setDescription("Field name to remove").setRequired(true).setMaxLength(20)
          )
      )
  )

  // ── banner ────────────────────────────────────────────────────────────────
  .addSubcommand(sub =>
    sub
      .setName("banner")
      .setDescription("Set your card banner image")
      .addStringOption(opt =>
        opt
          .setName("url")
          .setDescription('Direct image URL (ends in .jpg/.png/.gif) — or "clear" to remove')
          .setRequired(true)
          .setMaxLength(500)
      )
  )

  // ── theme ─────────────────────────────────────────────────────────────────
  .addSubcommand(sub => {
    const s = sub
      .setName("theme")
      .setDescription("Set your card theme")
      .addStringOption(opt => {
        const o = opt
          .setName("name")
          .setDescription('Theme name — or "clear" for default')
          .setRequired(true);
        VALID_THEMES.forEach(t => o.addChoices({ name: t, value: t }));
        o.addChoices({ name: "clear", value: "clear" });
        return o;
      });
    return s;
  })

  // ── hide ──────────────────────────────────────────────────────────────────
  // Uses autocomplete for <section> because provider names are dynamic —
  // hardcoded choices would need a redeploy every time a plugin registers.
  .addSubcommand(sub =>
    sub
      .setName("hide")
      .setDescription("Show or hide a stats section on your card")
      .addStringOption(opt =>
        opt
          .setName("section")
          .setDescription("Stats section name (e.g. Activity, Duel)")
          .setRequired(true)
          .setAutocomplete(true)
      )
      .addStringOption(opt =>
        opt
          .setName("visibility")
          .setDescription("Show or hide this section")
          .setRequired(true)
          .addChoices(
            { name: "show", value: "show" },
            { name: "hide", value: "hide" }
          )
      )
  );

const viewCardContextMenu = new ContextMenuCommandBuilder()
  .setName("View Card")
  .setType(ApplicationCommandType.User)
  .setIntegrationTypes(0, 1) // 0 = Guild Install, 1 = User Install
  .setContexts(0, 1, 2); // 0 = Guild, 1 = Bot DM, 2 = Private Channel

module.exports = [cardCommand.toJSON(), viewCardContextMenu.toJSON()];