module.exports = {
  sticky: {
    success: {
      created: "📌 Đã đặt tin nhắn ghim cho kênh này.",
      removed: "🗑️ Đã xoá tin nhắn ghim khỏi kênh này.",
      paused: "⏸️ Đã tạm dừng — tin nhắn sẽ giữ nguyên vị trí cho đến khi bạn tiếp tục.",
      resumed: "▶️ Đã tiếp tục ghim tin nhắn.",
      interval_updated: "🔁 Tin nhắn sẽ được đăng lại sau mỗi {after} tin nhắn."
    },
    error: {
      no_content: "Tin nhắn đó không có nội dung hoặc embed để ghim — chỉ có file đính kèm thì không hỗ trợ.",
      limit_reached: "Server này đã đạt giới hạn số lượng tin nhắn ghim.",
      not_found: "Kênh này chưa có tin nhắn ghim nào.",
      invalid_message_ref: "Không đọc được đây là ID hay link tin nhắn. Hãy thử click chuột phải vào tin nhắn rồi copy link.",
      message_not_found: "Không tìm thấy tin nhắn đó — có thể đã bị xoá, hoặc mình không có quyền truy cập kênh đó.",
      cross_guild: "Tin nhắn đó thuộc server khác — mình chỉ ghim được tin nhắn trong server này thôi."
    },
    info: {
      title: "📌 Trạng thái Sticky",
      field_status: "Trạng thái",
      status_active: "🟢 Đang hoạt động",
      status_paused: "⏸️ Tạm dừng",
      field_interval: "Đăng lại mỗi",
      field_interval_value: "{after} tin nhắn",
      field_progress: "Tiến độ",
      field_progress_value: "{counter}/{after} đến lần đăng lại tiếp theo",
      field_message_link: "Tin nhắn hiện tại"
    },
    list: {
      title: "📌 Danh sách tin nhắn ghim trong server",
      empty: "Server này chưa có tin nhắn ghim nào.",
      entry: "{status} {channel} — mỗi {after} tin nhắn"
    }
  }
};
