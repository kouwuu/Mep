const db = require("./database");
const { fetchLatestMoment, fetchUserProfile, login, refreshIdToken, acceptFriendRequest, fetchPendingFriendRequests } = require("./locket");
const config = require("../../config");
const { t } = require("../../core/i18n");
const { scheduler } = require("../../core/Scheduler");

let botIdToken = null;
let botRefreshToken = null;
let botTokenExpires = 0;
let botUid = null;
let botLastMomentId = null;

async function getBotToken() {
  if (botIdToken && Date.now() < botTokenExpires - 60000) return botIdToken;

  if (botRefreshToken) {
    try {
      const refreshed = await refreshIdToken(botRefreshToken);
      botIdToken = refreshed.idToken;
      botRefreshToken = refreshed.refreshToken;
      botTokenExpires = Date.now() + 55 * 60 * 1000;
      console.log("[BOT] Token refreshed.");
      return botIdToken;
    } catch {}
  }

  try {
    const data = await login(config.BOT_LOCKET_EMAIL, config.BOT_LOCKET_PASSWORD);
    botIdToken = data.idToken;
    botRefreshToken = data.refreshToken;
    botTokenExpires = Date.now() + 55 * 60 * 1000;
    botUid = data.uid;
    console.log("[BOT] Logged in. UID: " + data.uid);
    return botIdToken;
  } catch (err) {
    console.error("[BOT] Login failed:", err?.response?.data || err.message);
    return null;
  }
}

let _friendRequestConsecutiveFails = 0;
let _friendRequestLastWarnAt = 0;
let _friendRequestCircuitOpen = false;
let _friendRequestCircuitOpenAt = 0;
const CIRCUIT_RESET_MS = 60 * 60 * 1000; // retry every 1 hour

async function autoAcceptPendingFriendRequests(idToken, botUid) {
  if (_friendRequestCircuitOpen) {
    if (Date.now() - _friendRequestCircuitOpenAt >= CIRCUIT_RESET_MS) {
      console.log("[AutoAccept] Resetting circuit breaker, retrying endpoint.");
      _friendRequestCircuitOpen = false;
      _friendRequestConsecutiveFails = 0;
    } else {
      return;
    }
  }

  try {
    const pending = await fetchPendingFriendRequests(idToken, botUid);
    // Success path resets circuit breaker
    _friendRequestConsecutiveFails = 0;
    _friendRequestCircuitOpen = false;

    if (!pending || pending.length === 0) return;

    for (const req of pending) {
      const uid = req.uid || req.user_uid;
      if (!uid) continue;
      try {
        await acceptFriendRequest(idToken, uid);
        console.log("[AutoAccept] Accepted friend request from " + uid);
      } catch (err) {
        console.error("[AutoAccept] Failed to accept from " + uid + ":", err.message);
      }
    }
  } catch (err) {
    _friendRequestConsecutiveFails++;

    const now = Date.now();
    const coolDownMs = 5 * 60 * 1000; // 5 minutes

    // After 3 consecutive failures, open circuit breaker and stop calling.
    if (_friendRequestConsecutiveFails >= 3) {
      _friendRequestCircuitOpen = true;
      _friendRequestCircuitOpenAt = Date.now();

      if (now - _friendRequestLastWarnAt >= coolDownMs) {
        _friendRequestLastWarnAt = now;
        console.warn(
          "[AutoAccept] fetchPendingFriendRequests failing repeatedly; circuit breaker open.",
          { consecutiveFails: _friendRequestConsecutiveFails, lastError: err?.message }
        );
      }
      return;
    }

    console.error("[AutoAccept] Error:", err.message);
  }
}

async function sendToChannel(client, channelId, moment, userRecord, profile) {
  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (!channel) return;

  // Display name
  const showName = userRecord.show_username !== 0;
  let displayName = t(userRecord.guild_id, "locket.anonymous");
  if (showName) {
    displayName = userRecord.custom_nickname
      || [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim()
      || profile?.username
      || userRecord.locket_username
      || t(userRecord.guild_id, "locket.unknown");
  }

  // Avatar
  const showAvatar = userRecord.show_avatar !== 0;
  let avatarUrl = null;
  if (showAvatar) {
    avatarUrl = userRecord.custom_icon_url || profile?.profile_picture_url || null;

    if (!avatarUrl && userRecord.user_id) {
      const discordUser = await client.users.fetch(userRecord.user_id).catch(() => null);
      if (discordUser) avatarUrl = discordUser.displayAvatarURL({ format: "png", size: 512 });
    }
  }

  const embed = {
    color: 0xFBA300,
    author: { name: displayName, ...(avatarUrl && { icon_url: avatarUrl }) },
    timestamp: moment.date?._seconds
      ? new Date(moment.date._seconds * 1000).toISOString()
      : new Date().toISOString(),
    footer: { text: moment.video_url ? t(userRecord.guild_id, "locket.videoLocket") : t(userRecord.guild_id, "locket.photoLocket") },
  };

  if (moment.caption) embed.description = moment.caption;
  if (moment.thumbnail_url) embed.image = { url: moment.thumbnail_url };
  if (moment.video_url) {
    embed.fields = [{ name: t(userRecord.guild_id, "locket.watchVideo"), value: t(userRecord.guild_id, "locket.clickToWatch", { url: moment.video_url }), inline: false }];
  }

  try {
    const msg = await channel.send({ embeds: [embed] });
    await msg.react("💛").catch(() => {});
    console.log("[POST] " + displayName + " -> " + channelId);
  } catch (err) {
    console.error("[ERR] Send failed:", err.message);
  }
}

async function poll(client) {
  const idToken = await getBotToken();
  if (!idToken) return;

  console.log(`[Locket Poll] botUid=${botUid}`);

  // Auto-accept any pending incoming friend requests to the bot account
  // (guarded by circuit breaker inside autoAcceptPendingFriendRequests)
  await autoAcceptPendingFriendRequests(idToken, botUid).catch(() => {});


  let moment;
  try {
    moment = await fetchLatestMoment(idToken);
  } catch (err) {
    if (err?.response?.status === 401) botIdToken = null;
    console.error("[ERR] fetchLatestMoment:", err?.response?.data || err.message);
    return;
  }

  if (!moment) return;

  const { uid: senderUid, id: momentId } = moment;

  const allUsers = db.getAllRegisteredUsers();
  console.log(`[Locket Poll] senderUid=${senderUid} momentId=${momentId} totalRegisteredUsers=${allUsers.length}`);

  const matchingUsers = allUsers.filter(u => u.locket_uid === senderUid);
  console.log(`[Locket Poll] matchingUsers=${matchingUsers.length} for senderUid=${senderUid}`);

  if (!matchingUsers.length) {
    // The sender is the bot's own Locket account — it's never in the users
    // table, so handle it separately: post once to every configured guild.
    if (botUid && senderUid === botUid) {
      if (momentId === botLastMomentId) return;
      botLastMomentId = momentId;

      const profile = await fetchUserProfile(senderUid, idToken);
      const guildsPosted = new Set();

      for (const u of allUsers) {
        if (guildsPosted.has(u.guild_id)) continue;
        const serverConfig = db.getServerConfig(u.guild_id);
        if (!serverConfig) continue;

        // Synthetic record — bot has no users row, so we build one on the fly
        const syntheticRecord = {
          guild_id: u.guild_id,
          user_id: null,               // no Discord user to fetch avatar from
          locket_uid: senderUid,
          show_username: 1,
          show_avatar: 1,
          custom_nickname: config.BOT_LOCKET_DISPLAY_NAME || null,
          custom_icon_url: config.BOT_LOCKET_AVATAR_URL || null,
          locket_username: null,
          last_moment_id: null,
        };

        guildsPosted.add(u.guild_id);
        console.log("[NEW] bot moment -> guild=" + u.guild_id);
        await sendToChannel(client, serverConfig.channel_id, moment, syntheticRecord, profile);
      }
    }
    return;
  }

  const profile = await fetchUserProfile(senderUid, idToken);

  for (const userRecord of matchingUsers) {
    const shouldSkip = momentId === userRecord.last_moment_id;

    console.log(`[Locket Poll] check guild=${userRecord.guild_id} user_id=${userRecord.user_id} storedLastMoment=${userRecord.last_moment_id} skip=${shouldSkip}`);
    if (shouldSkip) continue;

    const serverConfig = db.getServerConfig(userRecord.guild_id);
    if (!serverConfig) continue;

    db.updateLastMoment(userRecord.guild_id, userRecord.user_id, momentId);
    console.log("[NEW] guild=" + userRecord.guild_id + " sender=" + senderUid);

    await sendToChannel(client, serverConfig.channel_id, moment, userRecord, profile);
  }
}

function startPolling(client) {
  console.log("[POLL] Started (" + config.POLL_INTERVAL_MS / 1000 + "s interval)");
  getBotToken().then(() => {
    scheduler.schedule("locket:poll", config.POLL_INTERVAL_MS, () => poll(client));
  });
}

module.exports = { startPolling, getBotToken };