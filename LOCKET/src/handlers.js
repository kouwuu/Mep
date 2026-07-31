const config = require("../../config");
const { ChannelType, PermissionFlagsBits } = require("discord.js");
const db = require("./database");
const { login, acceptFriendRequest, sendFriendRequest, fetchUserProfile } = require("./locket");
const { t } = require("../../core/i18n");

// ─── /locket setup ───────────────────────────────────────────────────────────
async function handleSetup(interaction) {
  // Early validation checks - reply immediately to avoid timeout
  try {
    // Check for ADMINISTRATOR permission
    if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: "❌ You need Administrator permission to use this command.",
        flags: 64,
      });
    }

    const channel = interaction.options.getChannel("channel");

    if (!channel) {
      return interaction.reply({
        content: "❌ Please provide a valid channel.",
        flags: 64,
      });
    }

    if (![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) {
      return interaction.reply({
        content: t(interaction.guildId, "locket.errTextChannel"),
        flags: 64,
      });
    }

    // Defer before DB operation
    await interaction.deferReply({ flags: 64 });

    // Perform DB operation
    try {
      db.setServerChannel(interaction.guildId, channel.id);
      
      await interaction.editReply({
        content: t(interaction.guildId, "locket.setupSuccess", { channel: channel.id }),
      });
    } catch (dbErr) {
      console.error("[Locket] Database error in setup:", dbErr);
      await interaction.editReply({
        content: `❌ Failed to save configuration: ${dbErr.message}`,
      });
    }
  } catch (err) {
    console.error("[Locket] Setup error:", err);
    console.error(err.stack);
    
    try {
      if (interaction.deferred) {
        await interaction.editReply({
          content: `❌ Failed to setup Locket: ${err.message}`,
        });
      } else if (!interaction.replied) {
        await interaction.reply({
          content: `❌ Failed to setup Locket: ${err.message}`,
          flags: 64,
        });
      }
    } catch (replyErr) {
      console.error("[Locket] Failed to send setup error response (interaction may have expired):", replyErr.message);
    }
  }
}

// ─── /locket register ─────────────────────────────────────────────────────────
async function handleRegister(interaction) {
  console.log(`[Locket handlers] handleRegister started`);
  
  // Only defer if not already deferred (in case router deferred early)
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ flags: 64 });
    console.log(`[Locket handlers] Deferred reply`);
  }

  const serverConfig = db.getServerConfig(interaction.guildId);
  if (!serverConfig) {
    return interaction.editReply(t(interaction.guildId, "locket.errNotSetup"));
  }

  const email = interaction.options.getString("email");
  const password = interaction.options.getString("password");

  try {
    console.log(`[Locket handlers] Calling login...`);
    const { idToken, refreshToken, uid } = await login(email, password);
    console.log(`[Locket handlers] Login successful, uid: ${uid}`);

    // Fetch user profile to get username
    let locketUsername = null;
    try {
      console.log(`[Locket handlers] Fetching user profile...`);
      const profile = await fetchUserProfile(uid, idToken);
      if (profile) {
        locketUsername = profile.username || profile.first_name || null;
        console.log("[OK] User profile fetched:", { username: locketUsername, first_name: profile.first_name, profile });
      }
    } catch (err) {
      console.warn("[WARN] Could not fetch user profile:", err.message);
    }

    console.log(`[Locket handlers] Calling upsertUser...`);
    db.upsertUser(
      interaction.guildId,
      interaction.user.id,
      uid,
      email,
      idToken,
      refreshToken,
      locketUsername
    );
    console.log(`[Locket handlers] upsertUser completed`);

    // Bot tu dong accept friend request + gui friend request nguoc lai
    try {
      const { getBotToken } = require("./poller");
      const botToken = await getBotToken();
      if (botToken) {
        await acceptFriendRequest(botToken, uid).catch(() => {});
        await sendFriendRequest(botToken, uid).catch(() => {});
        console.log("[OK] Auto friend request handled for " + uid);
      } else {
        console.warn("[WARN] Bot token unavailable - skipping auto friend request for " + uid);
      }
    } catch (e) {
      console.error("[WARN] Friend request auto-handle failed:", e.message);
    }

    console.log(`[Locket handlers] Sending success reply...`);
    const usernameNode = locketUsername ? t(interaction.guildId, "locket.locketUsername", { username: locketUsername }) : "\n";
    await interaction.editReply(
      t(interaction.guildId, "locket.registerSuccess", {
        email, uid, usernameNode, botProfile: config.BOT_LOCKET_PROFILE, channel: serverConfig.channel_id
      })
    );
    console.log(`[Locket handlers] Success reply sent`);
  } catch (err) {
    console.error(`[Locket handlers] Error in handleRegister:`, err);
    const msg = err?.response?.data?.error?.message || err.message;
    await interaction.editReply(
      t(interaction.guildId, "locket.registerFailed", { msg })
    );
  }
}

// ─── /locket privacy ─────────────────────────────────────────────────────────
async function handlePrivacy(interaction) {
  const user = db.getUser(interaction.guildId, interaction.user.id);
  if (!user) {
    return interaction.reply({
      content: t(interaction.guildId, "locket.notRegistered"),
      flags: 64,
    });
  }

  const showName = interaction.options.getBoolean("show_name");
  const showAvatar = interaction.options.getBoolean("show_avatar");

  if (showName === null && showAvatar === null) {
    const nameStatus = user.show_username ? t(interaction.guildId, "locket.nameShow") : t(interaction.guildId, "locket.nameHide");
    const avatarStatus = user.show_avatar !== 0 ? t(interaction.guildId, "locket.avatarShow") : t(interaction.guildId, "locket.avatarHide");
    return interaction.reply({
      content: t(interaction.guildId, "locket.privacyStatus", { nameStatus, avatarStatus }),
      flags: 64,
    });
  }

  const lines = [];

  if (showName !== null) {
    db.setShowUsername(interaction.guildId, interaction.user.id, showName);
    lines.push(showName ? t(interaction.guildId, "locket.nameShowLines") : t(interaction.guildId, "locket.nameHideLines"));
  }

  if (showAvatar !== null) {
    db.setShowAvatar(interaction.guildId, interaction.user.id, showAvatar);
    lines.push(showAvatar ? t(interaction.guildId, "locket.avatarShowLines") : t(interaction.guildId, "locket.avatarHideLines"));
  }

  await interaction.reply({
    content: t(interaction.guildId, "locket.privacyUpdated", { lines: lines.join("\n> ") }),
    flags: 64,
  });
}

// ─── /locket avatar ───────────────────────────────────────────────────────────
async function handleAvatarCmd(interaction) {
  const user = db.getUser(interaction.guildId, interaction.user.id);
  if (!user) {
    return interaction.reply({
      content: t(interaction.guildId, "locket.notRegistered"),
      flags: 64,
    });
  }

  const url = interaction.options.getString("url") || null;

  if (url) {
    try {
      new URL(url);

      if (url.includes("pin.it") || url.includes("bit.ly") || url.includes("tinyurl") || url.includes("short")) {
        return interaction.reply({
          content: t(interaction.guildId, "locket.shortUrlWarn", { url }),
          flags: 64,
        });
      }
    } catch {
      return interaction.reply({ content: t(interaction.guildId, "locket.invalidUrl"), flags: 64 });
    }
  }

  db.setCustomIconUrl(interaction.guildId, interaction.user.id, url);

  await interaction.reply({
    content: url ? t(interaction.guildId, "locket.customAvatarUpdated", { url }) : t(interaction.guildId, "locket.customAvatarReset"),
    flags: 64,
  });
}

// ─── /locket nickname ─────────────────────────────────────────────────────────
async function handleNickname(interaction) {
  const user = db.getUser(interaction.guildId, interaction.user.id);
  if (!user) {
    return interaction.reply({
      content: t(interaction.guildId, "locket.notRegistered"),
      flags: 64,
    });
  }

  const name = interaction.options.getString("name") || null;
  db.setDisplayName(interaction.guildId, interaction.user.id, name);

  await interaction.reply({
    content: name ? t(interaction.guildId, "locket.nicknameUpdated", { name }) : t(interaction.guildId, "locket.nicknameReset"),
    flags: 64,
  });
}

// ─── /locket status ───────────────────────────────────────────────────────────
async function handleStatus(interaction) {
  const user = db.getUser(interaction.guildId, interaction.user.id);
  if (!user) {
    return interaction.reply({
      content: t(interaction.guildId, "locket.notRegistered"),
      flags: 64,
    });
  }

  const privacyName = user.show_username ? t(interaction.guildId, "locket.statusOnName") : t(interaction.guildId, "locket.statusOffName");
  const privacyAvatar = user.show_avatar ? t(interaction.guildId, "locket.statusOnAvatar") : t(interaction.guildId, "locket.statusOffAvatar");
  const customAvatar = user.custom_icon_url ? `\`${user.custom_icon_url}\`` : t(interaction.guildId, "locket.useLocketAvatar");
  const locketUsername = user.locket_username ? `\`${user.locket_username}\`` : t(interaction.guildId, "locket.noLocketUsername");

  // FIX Bug 2: was user.display_name → correct column is custom_nickname
  const nickname = user.custom_nickname ? `\`${user.custom_nickname}\`` : t(interaction.guildId, "locket.noNickname");

  // FIX Bug 2: was user.registered_at → correct column is created_at
  //            was user.locket_email  → correct column is email
  const date = new Date(user.created_at * 1000).toLocaleDateString("vi-VN");

  await interaction.reply({
    content: t(interaction.guildId, "locket.statusContent", {
      email: user.email,        // FIX: was user.locket_email
      uid: user.locket_uid,
      username: locketUsername,
      privacyName,
      privacyAvatar,
      customAvatar,
      nickname,
      date,
    }),
    flags: 64,
  });
}

// ─── /locket unregister ───────────────────────────────────────────────────────
async function handleUnregister(interaction) {
  const user = db.getUser(interaction.guildId, interaction.user.id);
  if (!user) {
    return interaction.reply({
      content: t(interaction.guildId, "locket.notRegistered"),
      flags: 64,
    });
  }

  db.removeUser(interaction.guildId, interaction.user.id);

  await interaction.reply({
    content: t(interaction.guildId, "locket.unregisterSuccess"),
    flags: 64,
  });
}

// ─── Router ───────────────────────────────────────────────────────────────────
async function handleInteraction(interaction) {
  if (!interaction.isChatInputCommand()) {
    return;
  }

  const { commandName } = interaction;
  if (commandName !== "locket") {
    return;
  }

  console.log(`[Locket handlers] Command: ${commandName}`);
  const sub = interaction.options.getSubcommand();
  console.log(`[Locket handlers] Locket subcommand: ${sub}`);
  
  if (sub === "setup")     return handleSetup(interaction);
  if (sub === "register")   return handleRegister(interaction);
  if (sub === "privacy")    return handlePrivacy(interaction);
  if (sub === "avatar")     return handleAvatarCmd(interaction);
  if (sub === "nickname")   return handleNickname(interaction);
  if (sub === "status")     return handleStatus(interaction);
  if (sub === "unregister") return handleUnregister(interaction);
}

// ─── Link Drop Detector ───────────────────────────────────────────────────────
async function handleLocketLinkDrop(message) {
  try {
    if (!message.guildId) return;

    // Check if server is configured
    const serverConfig = db.getServerConfig(message.guildId);
    if (!serverConfig || !serverConfig.channel_id) return;

    // Check if link matches
    if (!message.content.includes("locket.camera/links/")) return;

    // Send friendly nudge reply
    await message.reply({
      content: t(message.guildId, "locket.linkDetect", { channel: serverConfig.channel_id }),
      allowedMentions: { repliedUser: true }
    });
  } catch (err) {
    console.error("[Locket handlers] Error handling link drop:", err);
  }
}

module.exports = { handleInteraction, handleLocketLinkDrop };