/**
 * DELVIANT/locales/vi.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Vietnamese translations for Delviant plugin.
 */

"use strict";

module.exports = {
  // Permissions
  NO_PERMISSION: "chỉ dev mới dùng được",

  // Track management
  TRACK_ADDED: "đã lưu **{title}** của {artist} ({platform})",
  TRACK_REMOVED: "đã xóa **{title}**",
  TRACK_ALREADY_EXISTS: "**{title}** đã tồn tại rồi",
  TRACK_NOT_FOUND: "không tìm thấy **{title}**",
  TRACK_LIMIT_REACHED: "thư viện đầy ({max} bài tối đa)",

  // Library
  NO_TRACKS_IN_LIBRARY: "chưa có gì",
  TRACK_LIST_TITLE: "🎵 thư viện nhạc",
  TRACK_LIST_FOOTER: "{count} bài",

  // Subscriptions
  SUBSCRIBED: "{channel} đã đăng ký nhạc mới",
  UNSUBSCRIBED: "{channel} đã hủy đăng ký nhạc",
  ALREADY_SUBSCRIBED: "đã đăng ký rồi",
  NOT_SUBSCRIBED: "chưa đăng ký",
  SUBSCRIPTION_LIMIT_REACHED: "đã đạt giới hạn ({max} tối đa)",
  INVALID_CHANNEL_TYPE: "kênh phải là text hoặc announcement",

  // Errors
  INVALID_URL: "url không hợp lệ (chỉ cloudinary hoặc vimeo)",
  TRACK_URL_DUPLICATE: "url này đã có trong thư viện",
  TRACK_ADD_ERROR: "thêm bài hát thất bại",
  UNKNOWN_SUBCOMMAND: "không hiểu lệnh này",
  TRACK_POSTED: "đã đăng",
};
