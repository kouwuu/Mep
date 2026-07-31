module.exports = {
  traceEraser: {
    commands: {
      setup: {
        reply: "✅ ok cleaning <#{channelId}> after **{timeFormatted}** (ignore pinned: {ignorePinned})"
      },
      remove: {
        reply: "✅ stopped cleaning <#{channelId}> (removed {count} pending deletions)",
        notFound: "no auto-clean config found for <#{channelId}>"
      },
      list: {
        title: "📋 Auto-Clean Configuration",
        empty: "no channels configured. use `/eraser setup` to start",
        item: "🗨️ <#{channelId}> • ⏱️ {timeFormatted} • 📌 {ignorePinned} • 📊 {count} pending"
      },
      clear: {
        confirm: "⚠️ This will stop auto-cleaning in **{channelCount} channels** and remove **{messageCount} pending deletions**. Continue?",
        success: "✅ cleared all auto-clean configs ({channelCount} channels, {messageCount} messages)",
        cancelled: "❌ cancelled",
        empty: "no channels configured"
      }
    },
  },
};

