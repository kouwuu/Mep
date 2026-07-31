module.exports = {
  traceEraser: {
    commands: {
      setup: {
        reply: "✅ oke sẽ dọn dẹp <#{channelId}> sau **{timeFormatted}** (bỏ qua tin ghim: {ignorePinned})"
      },
      remove: {
        reply: "✅ đã dừng dọn dẹp <#{channelId}> (đã xóa {count} tin nhắn chờ xóa)",
        notFound: "không tìm thấy cấu hình tự động dọn cho <#{channelId}>"
      },
      list: {
        title: "📋 Cấu Hình Tự Động Dọn Dẹp",
        empty: "chưa cấu hình kênh nào. dùng `/eraser setup` để bắt đầu",
        item: "🗨️ <#{channelId}> • ⏱️ {timeFormatted} • 📌 {ignorePinned} • 📊 {count} chờ xóa"
      },
      clear: {
        confirm: "⚠️ Điều này sẽ dừng tự động dọn trong **{channelCount} kênh** và xóa **{messageCount} tin nhắn chờ xóa**. Tiếp tục?",
        success: "✅ đã xóa tất cả cấu hình tự động dọn ({channelCount} kênh, {messageCount} tin nhắn)",
        cancelled: "❌ đã hủy",
        empty: "chưa cấu hình kênh nào"
      }
    },
  },
};

