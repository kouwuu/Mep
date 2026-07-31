module.exports = {
  traceEraser: {
    commands: {
      setup: {
        reply: "✅ ok cleaning <#{channelId}> nach **{timeFormatted}** (ignore pinned: {ignorePinned})"
      },
      remove: {
        reply: "✅ cleaning gestoppt <#{channelId}> ({count} ausstehende Löschungen entfernt)",
        notFound: "keine Auto-Clean-Konfiguration für <#{channelId}> gefunden"
      },
      list: {
        title: "📋 Auto-Clean-Konfiguration",
        empty: "keine Kanäle konfiguriert. verwende `/eraser setup` zum Starten",
        item: "🗨️ <#{channelId}> • ⏱️ {timeFormatted} • 📌 {ignorePinned} • 📊 {count} ausstehend"
      },
      clear: {
        confirm: "⚠️ Dies stoppt das automatische Löschen in **{channelCount} Kanälen** und entfernt **{messageCount} ausstehende Löschungen**. Fortfahren?",
        success: "✅ alle Auto-Clean-Konfigurationen gelöscht ({channelCount} Kanäle, {messageCount} Nachrichten)",
        cancelled: "❌ abgebrochen",
        empty: "keine Kanäle konfiguriert"
      }
    },
  },
};

