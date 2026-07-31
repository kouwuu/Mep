module.exports = {
  sticky: {
    success: {
      created: "📌 Sticky message set for this channel.",
      removed: "🗑️ Sticky message removed from this channel.",
      paused: "⏸️ Sticky paused — it will stay put until you resume it.",
      resumed: "▶️ Sticky resumed.",
      interval_updated: "🔁 Sticky will now repost every {after} messages."
    },
    error: {
      no_content: "That message has no text or embeds I can stick — attachments alone aren't supported.",
      limit_reached: "This server already has the maximum number of sticky messages.",
      not_found: "There's no sticky message in this channel yet.",
      invalid_message_ref: "I couldn't read that as a message ID or link. Try right-clicking the message and copying its link instead.",
      message_not_found: "I couldn't find that message — it may have been deleted, or I don't have access to that channel.",
      cross_guild: "That message is from a different server — I can only stickify messages from this one."
    },
    info: {
      title: "📌 Sticky Status",
      field_status: "Status",
      status_active: "🟢 Active",
      status_paused: "⏸️ Paused",
      field_interval: "Reposts every",
      field_interval_value: "{after} messages",
      field_progress: "Progress",
      field_progress_value: "{counter}/{after} until next repost",
      field_message_link: "Current message"
    },
    list: {
      title: "📌 Sticky Messages in this Server",
      empty: "No sticky messages set up in this server yet.",
      entry: "{status} {channel} — every {after} messages"
    }
  }
};
