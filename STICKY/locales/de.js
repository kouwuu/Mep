module.exports = {
  sticky: {
    success: {
      created: "📌 Sticky-Nachricht für diesen Kanal festgelegt.",
      removed: "🗑️ Sticky-Nachricht aus diesem Kanal entfernt.",
      paused: "⏸️ Sticky pausiert — sie bleibt stehen, bis du sie fortsetzt.",
      resumed: "▶️ Sticky fortgesetzt.",
      interval_updated: "🔁 Sticky wird jetzt alle {after} Nachrichten neu gepostet."
    },
    error: {
      no_content: "Diese Nachricht hat keinen Text oder Embed zum Anheften — nur Anhänge werden nicht unterstützt.",
      limit_reached: "Dieser Server hat bereits die maximale Anzahl an Sticky-Nachrichten erreicht.",
      not_found: "In diesem Kanal gibt es noch keine Sticky-Nachricht.",
      invalid_message_ref: "Ich konnte das nicht als Nachrichten-ID oder Link lesen. Versuch, die Nachricht mit Rechtsklick zu kopieren.",
      message_not_found: "Diese Nachricht wurde nicht gefunden — sie wurde vielleicht gelöscht, oder ich habe keinen Zugriff auf den Kanal.",
      cross_guild: "Diese Nachricht stammt aus einem anderen Server — ich kann nur Nachrichten aus diesem Server anheften."
    },
    info: {
      title: "📌 Sticky-Status",
      field_status: "Status",
      status_active: "🟢 Aktiv",
      status_paused: "⏸️ Pausiert",
      field_interval: "Wird neu gepostet alle",
      field_interval_value: "{after} Nachrichten",
      field_progress: "Fortschritt",
      field_progress_value: "{counter}/{after} bis zum nächsten Repost",
      field_message_link: "Aktuelle Nachricht"
    },
    list: {
      title: "📌 Sticky-Nachrichten in diesem Server",
      empty: "In diesem Server gibt es noch keine Sticky-Nachrichten.",
      entry: "{status} {channel} — alle {after} Nachrichten"
    }
  }
};
