/**
 * ERASER/locales/es.js
 * Spanish translations for Eraser plugin
 */

"use strict";

module.exports = {
  traceEraser: {
    commands: {
      setup: {
        reply: "✅ limpiando <#{channelId}> después de **{timeFormatted}** (ignorar fijados: {ignorePinned})"
      },
      remove: {
        reply: "✅ dejé de limpiar <#{channelId}> (eliminé {count} borrados pendientes)",
        notFound: "no hay config de auto-limpieza para <#{channelId}>"
      },
      list: {
        title: "📋 configuración de auto-limpieza",
        empty: "no hay canales configurados — usa `/eraser setup` para empezar",
        item: "🗨️ <#{channelId}> • ⏱️ {timeFormatted} • 📌 {ignorePinned} • 📊 {count} pendientes"
      },
      clear: {
        confirm: "⚠️ esto detendrá la auto-limpieza en **{channelCount} canales** y eliminará **{messageCount} borrados pendientes** — ¿continuar?",
        success: "✅ limpié todas las configs ({channelCount} canales, {messageCount} mensajes)",
        cancelled: "❌ cancelado",
        empty: "no hay canales configurados"
      }
    },
  },
};
