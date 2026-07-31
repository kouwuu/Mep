// ColorRoles/src/handlers.js
const { PermissionFlagsBits } = require("discord.js");
const { t } = require("../../core/i18n");
const { BUILDERS, ALL_COLORS } = require("../constants");
const { buildEmbed } = require("./embeds");
const db = require("./database");

/** Find which builder + color a given (messageId, emoji) pair refers to, for this guild. */
function resolveColorFromReaction(setup, messageId, emoji) {
  let builderIndex = -1;
  if (messageId === setup.message1_id) builderIndex = 0;
  else if (messageId === setup.message2_id) builderIndex = 1;
  if (builderIndex === -1) return null;

  const builder = BUILDERS[builderIndex];
  const color = builder.colors.find((c) => c.emoji === emoji);
  if (!color) return null;
  return { builder, color, builderIndex };
}

async function ensureRolesExist(guild) {
  for (const color of ALL_COLORS) {
    let roleId = db.getRoleId(guild.id, color.key);
    let role = roleId ? guild.roles.cache.get(roleId) : null;

    if (!role) {
      role = guild.roles.cache.find((r) => r.name === color.roleName);
    }
    if (!role) {
      role = await guild.roles.create({
        name: color.roleName,
        color: color.hex,
        permissions: [],
        reason: "ColorRoles plugin setup",
      });
    }
    db.saveRole(guild.id, color.key, role.id);
  }
}

async function handleSetupCommand(interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles)) {
    return interaction.reply({
      content: t(interaction.guildId, "colorroles.no_permission"),
      ephemeral: true,
    });
  }

  await interaction.deferReply({ ephemeral: true });

  await ensureRolesExist(interaction.guild);

  const embed1 = buildEmbed(BUILDERS[0]);
  const embed2 = buildEmbed(BUILDERS[1]);

  const msg1 = await interaction.channel.send({ embeds: [embed1] });
  for (const color of BUILDERS[0].colors) {
    await msg1.react(color.emoji);
  }

  const msg2 = await interaction.channel.send({ embeds: [embed2] });
  for (const color of BUILDERS[1].colors) {
    await msg2.react(color.emoji);
  }

  db.saveSetup(interaction.guildId, interaction.channelId, msg1.id, msg2.id);

  await interaction.editReply({
    content: t(interaction.guildId, "colorroles.setup_done"),
  });
}

async function handleInteraction(interaction) {
  if (!interaction.isChatInputCommand() || interaction.commandName !== "colorroles") return;
  if (interaction.options.getSubcommand() === "setup") {
    await handleSetupCommand(interaction);
  }
}

/** A reaction was added — assign the matching color role, swapping out any previous one. */
async function handleReactionAdd(reaction, user) {
  if (user.bot) return;
  if (reaction.partial) await reaction.fetch().catch(() => null);
  if (reaction.message.partial) await reaction.message.fetch().catch(() => null);

  const guildId = reaction.message.guildId;
  if (!guildId) return;

  const setup = db.getSetup(guildId);
  if (!setup) return;

  const resolved = resolveColorFromReaction(setup, reaction.message.id, reaction.emoji.name);
  if (!resolved) {
    // Only strip stray reactions if this message is actually one of the two
    // color-role embeds. Reactions on any other message in the guild must be
    // left alone — this plugin has no business touching them.
    const isColorRoleMessage =
      reaction.message.id === setup.message1_id ||
      reaction.message.id === setup.message2_id;
    if (isColorRoleMessage) {
      await reaction.users.remove(user.id).catch(() => null);
    }
    return;
  }

  const { color } = resolved;
  const roleId = db.getRoleId(guildId, color.key);
  if (!roleId) return;

  const guild = reaction.message.guild;
  const member = await guild.members.fetch(user.id).catch(() => null);
  if (!member) return;

  const previous = db.getUserColor(guildId, user.id);

  // Already wearing this exact color — nothing to swap.
  if (previous && previous.color_key === color.key) {
    if (!member.roles.cache.has(roleId)) {
      await member.roles.add(roleId).catch(() => null);
    }
    return;
  }

  // Record the new color BEFORE touching the old reaction, so the resulting
  // messageReactionRemove event (fired by our own removal below) sees the
  // mismatch and no-ops instead of deleting the role we're about to add.
  db.setUserColor(guildId, user.id, color.key, reaction.message.id, color.emoji);

  if (previous) {
    const oldRoleId = db.getRoleId(guildId, previous.color_key);
    if (oldRoleId && member.roles.cache.has(oldRoleId)) {
      await member.roles.remove(oldRoleId).catch(() => null);
    }

    // Remove the user's old reaction from whichever message it lived on.
    const oldMessageId = previous.message_id;
    if (oldMessageId && oldMessageId !== reaction.message.id) {
      const oldChannel = reaction.message.channel;
      const oldMessage = await oldChannel.messages.fetch(oldMessageId).catch(() => null);
      if (oldMessage) {
        const oldReaction = oldMessage.reactions.cache.find(
          (r) => r.emoji.name === previous.emoji
        );
        if (oldReaction) {
          await oldReaction.users.remove(user.id).catch(() => null);
        }
      }
    } else if (oldMessageId === reaction.message.id && previous.emoji !== color.emoji) {
      const oldReaction = reaction.message.reactions.cache.find(
        (r) => r.emoji.name === previous.emoji
      );
      if (oldReaction) {
        await oldReaction.users.remove(user.id).catch(() => null);
      }
    }
  }

  if (!member.roles.cache.has(roleId)) {
    await member.roles.add(roleId).catch(() => null);
  }
}

/** A reaction was removed — if it was the user's active color reaction, drop the role. */
async function handleReactionRemove(reaction, user) {
  if (user.bot) return;
  if (reaction.partial) await reaction.fetch().catch(() => null);
  if (reaction.message.partial) await reaction.message.fetch().catch(() => null);

  const guildId = reaction.message.guildId;
  if (!guildId) return;

  const setup = db.getSetup(guildId);
  if (!setup) return;

  const resolved = resolveColorFromReaction(setup, reaction.message.id, reaction.emoji.name);
  if (!resolved) return;

  const previous = db.getUserColor(guildId, user.id);
  if (!previous) return;

  // Only act if this removal matches the user's CURRENTLY active color+message+emoji.
  // (Swap-driven removals are already accounted for and will mismatch here.)
  const isCurrentActive =
    previous.color_key === resolved.color.key &&
    previous.message_id === reaction.message.id &&
    previous.emoji === reaction.emoji.name;

  if (!isCurrentActive) return;

  const roleId = db.getRoleId(guildId, previous.color_key);
  const guild = reaction.message.guild;
  const member = await guild.members.fetch(user.id).catch(() => null);

  if (member && roleId && member.roles.cache.has(roleId)) {
    await member.roles.remove(roleId).catch(() => null);
  }

  db.clearUserColor(guildId, user.id);
}

module.exports = { handleInteraction, handleReactionAdd, handleReactionRemove };
