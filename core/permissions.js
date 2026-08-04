/**
 * core/permissions.js
 * ────────────────────────────────────────────────────────────────────────────
 * Shared permission helpers used across all plugins.
 *
 * Usage:
 *   const { isAdmin, isBooster, isExempt } = require("../core/permissions");
 *   if (isExempt(interaction.member)) { // bypass limits }
 * ────────────────────────────────────────────────────────────────────────────
 */

const { PermissionFlagsBits } = require("discord.js");

// ─────────────────────────────────────────────────────────────────────────────
// Bot Developers (hardcoded)
// ─────────────────────────────────────────────────────────────────────────────

const BOT_DEVELOPERS = [
  "1305397831980421151",
  "1406254365647441951", 
  "1350306127128166410",
  "1251754513069768778",
];

/**
 * Check if a user is a bot developer.
 * @param {string} userId - Discord user ID
 * @returns {boolean}
 */
function isBotDeveloper(userId) {
  return BOT_DEVELOPERS.includes(userId);
}

/**
 * Check if a guild member has admin-level permissions (ManageGuild).
 * @param {import("discord.js").GuildMember} member
 * @returns {boolean}
 */
function isAdmin(member) {
  if (!member || !member.permissions) return false;
  
  // Check if permissions has the .has() method (PermissionsBitField)
  if (typeof member.permissions.has !== 'function') {
    // Fallback: check if it's a plain object or string representation
    return false;
  }
  
  return member.permissions.has(PermissionFlagsBits.ManageGuild);
}

/**
 * Check if a guild member is a Nitro Booster.
 * @param {import("discord.js").GuildMember} member
 * @returns {boolean}
 */
function isBooster(member) {
  if (!member) return false;
  return member.premiumSince != null;
}

/**
 * Check if a guild member is exempt from rate limits and caps.
 * Exemption is granted to admins and Nitro Boosters.
 * @param {import("discord.js").GuildMember} member
 * @returns {boolean}
 */
function isExempt(member) {
  if (!member) return false;
  return isAdmin(member) || isBooster(member);
}

/**
 * Middleware to require admin permissions (ManageGuild).
 * Automatically replies with an error message if the user lacks permission.
 * 
 * @param {import("discord.js").ChatInputCommandInteraction} interaction
 * @returns {Promise<boolean>} true if admin, false if not (and reply sent)
 * 
 * @example
 * if (!await requireAdmin(interaction)) return;
 * // Continue with admin-only logic
 */
async function requireAdmin(interaction) {
  if (!interaction.member || !isAdmin(interaction.member)) {
    const { t } = require("./i18n");
    await interaction.reply({
      content: t(interaction.guildId, "core.adminOnly") || "❌ This command requires Manage Server permission.",
      ephemeral: true
    });
    return false;
  }
  return true;
}

/**
 * Reply with an error message (always ephemeral).
 * Handles both initial replies and follow-ups automatically.
 * 
 * @param {import("discord.js").ChatInputCommandInteraction} interaction
 * @param {string} message - The error message to display
 * @param {Object} [options={}] - Additional reply options
 * @returns {Promise<import("discord.js").Message>}
 * 
 * @example
 * return replyError(interaction, "Invalid input");
 * return replyError(interaction, t(guildId, "errors.notFound"));
 */
async function replyError(interaction, message, options = {}) {
  const method = interaction.replied || interaction.deferred ? "followUp" : "reply";
  return interaction[method]({
    content: message,
    ephemeral: true,
    ...options
  });
}

module.exports = { 
  isAdmin, 
  isBooster, 
  isExempt, 
  isBotDeveloper, 
  BOT_DEVELOPERS,
  requireAdmin,
  replyError
};
