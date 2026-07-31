// ColorRoles/src/embeds.js
const { EmbedBuilder } = require("discord.js");

function buildColorBox(colors) {
  const lines = colors.map((c) => `│ ${c.emoji}  ${c.roleName}`);
  return ["╭────────────────────────────╮", ...lines, "╰────────────────────────────╯"].join("\n");
}

function buildEmbed(builderDef) {
  const header = [builderDef.topBar, `          ${builderDef.title}`, builderDef.bottomBar].join("\n");

  const description = [
    "```",
    header,
    "```",
    builderDef.tagline,
    "```",
    buildColorBox(builderDef.colors),
    "```",
    builderDef.footerLine,
  ].join("\n");

  return new EmbedBuilder().setDescription(description).setColor(builderDef.accent);
}

module.exports = { buildEmbed };
