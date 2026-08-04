"use strict";

module.exports = {
  general: {
    config: {
      title: "đã lưu cài đặt nhe",
      description: "mep đang dùng mấy thiết lập này",
      noPermission: "cần quyền **Quản lý Server** để đổi phần này",
      fields: {
        language: "🌐 ngôn ngữ",
        timezone: "🕐 múi giờ",
      },
      footer: "đổi xong là có hiệu lực luôn",
    },

    help: {
      title: "cần giúp gì hong",
      intro: "chọn thử một mục bên dưới nha",
      placeholder: "chọn mục...",
      footer: "dùng menu để xem thêm",
      notFound: "mep chưa tìm thấy mục đó",

      topics: {
        config: {
          label: "Ngôn ngữ & múi giờ",
          desc: "đổi ngôn ngữ và múi giờ cho server",
          emoji: "⚙️",
          content:
            "Dùng `/mep config` để đổi ngôn ngữ và múi giờ.\n\nHiện hỗ trợ Tiếng Anh, Tiếng Việt và Tiếng Đức.",
        },

        autopost: {
          label: "Bluesky & Pixiv",
          desc: "tự động đăng bài mới",
          emoji: "🎨",
          content:
            "Lấy URL card hoặc UID rồi dùng:\n\n`/bluesky subscribe [URL] #kênh`\n`/pixiv subscribe [UID] #kênh`\n\nCó bài mới là mep tự đăng lên luôn.",
        },

        music: {
          label: "Delviant Playlist",
          desc: "bộ sưu tập cá nhân được tuyển chọn của Delviant",
          emoji: "🖤",
          content:
            "**Khám phá nhạc mới:**\n• `/music random` — phát bài ngẫu nhiên (có nút shuffle)\n• `/music play [tên]` — phát bài cụ thể\n• `/music latest` — phát bài mới nhất\n• `/music list` — xem toàn bộ bộ sưu tập\n\n**Nhận cập nhật trong server:**\n• `/music subscribe #kênh` — bài mới được tự động đăng\n• `/music unsubscribe #kênh` — tắt tự động đăng\n\n**Thể loại:** witch house, electroclash, angelcore, darkwave, phonk\n\nđược tuyển chọn bởi @delviant 🫶🏻",
        },

        userpic: {
          label: "Userpic",
          desc: "xem avatar và banner của người dùng",
          emoji: "🖼️",
          content:
            "Hiển thị avatar và banner hồ sơ độ phân giải cao.\n\n• `/avatar [người dùng]` — xem avatar (phát hiện avatar riêng của server)\n• `/banner [người dùng]` — xem banner hồ sơ\n\n**Dùng được cross-server** — dùng ở đâu cũng được không cần cài Mep.",
        },

        eraser: {
          label: "Eraser",
          desc: "tự động dọn tin nhắn cũ",
          emoji: "🧹",
          content:
            "Tự động xóa tin nhắn sau một khoảng thời gian nhất định.\n\nDùng `/eraser setup` để bật cho một kênh.",
        },

        card: {
          label: "Card",
          desc: "mang card đi giữa nhiều server",
          emoji: "🪪",
          content:
            "Tạo một card mang đi đâu cũng được.\n\nCó thể favs, banner và theme.\n\nCard vẫn xem được ở server khác miễn là cho phép embed link.\n\nDùng `/card view` để xem card.",
        },

        reminder: {
          label: "Reminder",
          desc: "đặt nhắc nhở",
          emoji: "⏰",
          content:
            "Tới giờ mep sẽ nhắc.\n\nDùng `/reminder set` để tạo reminder.\n\nCó thể đặt lặp lại theo ngày, tuần, tháng hoặc năm.\n\nQuản lý bằng `/reminder config`, `/reminder list` và `/reminder remove`.",
        },

        responder: {
          label: "Tự động phản hồi",
          desc: "trả lời theo từ khóa",
          emoji: "🤖",
          content:
            "Tạo trigger để bot tự trả lời khi có tin nhắn khớp.\n\nDùng `/responder add` để thêm một trigger.\n\nQuản lý bằng `/responder list` và `/responder remove`.",
        },

        welcomer: {
          label: "Welcomer",
          desc: "chào thành viên mới",
          emoji: "👋",
          content:
            "Tự động chào người mới vào server.\n\nDùng `/welcomer set channel:#channel message:[tin_nhắn]` để thiết lập.\n\nCó người mới vào là mep sẽ chọn ngẫu nhiên một lời chào.\n\nTắt bằng `/welcomer remove`.",
        },

        colorroles: {
          label: "Color Roles",
          desc: "tạo bảng role màu chỉ với 1 lệnh",
          emoji: "🌈",
          content:
            "Cho phép mọi người tự chọn màu tên.\n\nDùng `/colorroles setup` tại kênh muốn đặt.\n\nMep sẽ tạo role màu và đăng bảng chọn màu.\n\nĐổi màu mới sẽ tự gỡ màu cũ để tránh bị trùng.",
        },

        replay: {
          label: "Replay",
          desc: "tự động nhúng link media",
          emoji: "🔄",
          content:
            "Khi bạn đăng link media, Mep tự động chuyển sang phiên bản có embed.\n\n**Nền tảng hỗ trợ:**\n• TikTok, Instagram, Facebook\n• YouTube Shorts, Twitter/X\n• Threads, Pixiv, Pinterest\n• Bilibili\n\nKhông cần lệnh — chỉ dán link là Mep lo.",
        },

        assistant: {
          label: "@Mep",
          desc: "gọi mep để hỏi linh tinh",
          emoji: "😼",
          content:
            "@mep để:\n\n• phân tích ảnh\n• tóm tắt chat gần đây\n• trả lời câu hỏi\n• trò chuyện\n\nchỉ cần nói điều muốn làm",
        },

        emojiThief: {
          label: "Emoji / Sticker Thief",
          desc: "lấy emoji và sticker từ tin nhắn",
          emoji: "🥷",
          content:
            "**Cách dùng:**\n1. Nhấp chuột phải vào tin nhắn\n2. Chọn **Apps → Steal Emoji / Sticker**\n3. Mep sẽ gom các file có thể tải xuống cho luôn\n\n**Hỗ trợ:** emoji tùy chỉnh, sticker Discord, GIF đính kèm, Tenor và Giphy.\n\n**Lưu ý:** cần thêm Mep vào kho app cá nhân trước.\n\nProfile của Mep → Add App → Add to My Apps",
        },

        quote: {
          label: "Quote This Message",
          desc: "biến tin nhắn thành quote card",
          emoji: "💬",
          content:
            "**Cách dùng:**\n1. Nhấp chuột phải vào tin nhắn\n2. Chọn **Apps → Quote This Message**\n3. Tùy chỉnh style, nền, font, màu và hiệu ứng\n4. Nhấn **Post** khi xong\n\n**Styles:** Lyric (ảnh + khung text), Classic (ảnh full với chữ đè), Meme (chữ đậm trên dưới)\n\n**Hiệu ứng:** Grayscale, Sepia, Invert, Blur, Pixelate, Wave\n\nXem trước live trước khi đăng.",
        },
      },
    },
  },
};
