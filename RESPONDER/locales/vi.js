module.exports = {
  responder: {
    error: {
      admin_only: "chỉ admin thôi",
      none: "chưa có gì ở đây",
      gone: "cái đó biến mất rồi",
      max_reached: "🐈 bạn đã chạm giới hạn {{max}} responder — xóa một responder hoặc nâng cấp lên premium để có {{premium}} responder",
    },

    add: {
      done: 'đang theo dõi "{{trigger}}" rồi'
    },
    remove: {
      prompt: "chọn 1 cái để xóa",
      confirm: 'xóa "{{trigger}}"? không hoàn tác được',
      done: "xóa rồi",
      cancelled: "giữ lại"
    },
    config: {
      prompt: "chọn 1 cái để chỉnh",
      title: '"{{trigger}}"',
      pick_matchmode: "chọn matchmode mới"
    },
    field: {
      trigger: "trigger",
      reply: "reply",
      matchmode: "matchmode"
    },
    reset: {
      confirm: "xóa hết **{{count}}** responder? không hoàn tác được",
      done: "xóa hết rồi",
      cancelled: "giữ lại hết"
    }
  }
};
