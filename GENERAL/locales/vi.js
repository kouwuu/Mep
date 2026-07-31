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

        locket: {
          label: "Setup Locket",
          desc: "tự động đăng ảnh từ Locket",
          emoji: "📸",
          content:
            "**1.** `/locket setup #kênh`\n**2.** `/locket register [gmail] [mật khẩu]`\n**3.** kết bạn Locket với mep là xong\n\nCó ảnh mới là mep tự đăng lên kênh.\n\n**Tùy chọn:**\n• `/locket privacy`\n• `/locket nickname`\n• `/locket avatar`",
        },

        autopost: {
          label: "Bluesky & Pixiv",
          desc: "tự động đăng bài mới",
          emoji: "🎨",
          content:
            "Lấy URL profile hoặc UID rồi dùng:\n\n`/bluesky subscribe [URL] #kênh`\n`/pixiv subscribe [UID] #kênh`\n\nCó bài mới là mep tự đăng lên luôn.",
        },

        music: {
          label: "Thư viện nhạc (Meowsic)",
          desc: "quản lý và phát nhạc video",
          emoji: "🎵",
          content:
            "**Phát nhạc:**\n• `/music play [tên]` — phát bài cụ thể\n• `/music random` — phát ngẫu nhiên (có nút shuffle)\n• `/music latest` — phát bài mới nhất\n• `/music list` — xem tất cả bài\n\n**Tự động đăng bài mới:**\n• `/music subscribe #kênh` — bài mới tự đăng lên kênh đó\n• `/music unsubscribe #kênh` — tắt tự động đăng\n\n**Chỉ dành cho dev:**\n• `/music add [url] [tên] [nghệ sĩ]` — thêm bài mới (Cloudinary/Vimeo)",
        },

        eraser: {
          label: "Eraser",
          desc: "tự động dọn tin nhắn cũ",
          emoji: "🧹",
          content:
            "Tự động xóa tin nhắn sau một khoảng thời gian nhất định.\n\nDùng `/eraser setup` để bật cho một kênh.",
        },

        profile: {
          label: "Profile",
          desc: "mang profile đi giữa nhiều server",
          emoji: "🪪",
          content:
            "Tạo một profile mang đi đâu cũng được.\n\nCó thể chỉnh sở thích, favs, banner và theme.\n\nProfile vẫn xem được ở server khác miễn là cho phép embed link.\n\nDùng `/profile view` để xem profile.",
        },

        reminder: {
          label: "Reminder",
          desc: "đặt nhắc nhở",
          emoji: "⏰",
          content:
            "Tới giờ mep sẽ nhắc.\n\nDùng `/reminder set` để tạo reminder.\n\nCó thể đặt lặp lại theo ngày, tháng hoặc năm.\n\nQuản lý bằng `/reminder list` và `/reminder remove`.",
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

        assistant: {
          label: "@Mep",
          desc: "gọi mep để hỏi linh tinh",
          emoji: "😼",
          content:
            "Nếu là **sếp** của mep thì chỉ cần @mep để:\n\n• phân tích ảnh\n• tóm tắt chat gần đây\n• trả lời câu hỏi\n• trò chuyện\n\nCứ @mep rồi nói điều muốn làm là được.",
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
          desc: "biến tin nhắn thành quote card đẹp",
          emoji: "💬",
          content:
            "**Cách dùng:**\n1. Nhấp chuột phải vào tin nhắn\n2. Chọn **Apps → Quote This Message**\n3. Tùy chỉnh style, nền, font, màu và hiệu ứng\n4. Nhấn **Post** khi xong\n\n**Styles:** Lyric (ảnh + khung text), Classic (ảnh full với chữ đè), Meme (chữ đậm trên dưới)\n\n**Hiệu ứng:** Grayscale, Sepia, Invert, Blur, Pixelate, Wave\n\nXem trước live trước khi đăng.",
        },
      },
    },
  },
};
