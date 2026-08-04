/**
 * STICKY/locales/es.js
 * Spanish translations for Sticky plugin
 */

"use strict";

module.exports = {
  sticky: {
    success: {
      created: "📌 mensaje fijo establecido para este canal",
      removed: "🗑️ mensaje fijo eliminado de este canal",
      paused: "⏸️ fijo pausado — se quedará quieto hasta que lo reanudes",
      resumed: "▶️ fijo reanudado",
      interval_updated: "🔁 el fijo se reposteará cada {after} mensajes"
    },
    error: {
      no_content: "ese mensaje no tiene texto ni embeds que pueda fijar — attachments solos no son soportados",
      limit_reached: "este servidor ya tiene el número máximo de mensajes fijos",
      not_found: "no hay mensaje fijo en este canal aún",
      invalid_message_ref: "no pude leer eso como ID de mensaje o enlace — intenta hacer clic derecho en el mensaje y copiar su enlace",
      message_not_found: "no encuentro ese mensaje — puede que haya sido eliminado, o no tengo acceso a ese canal",
      cross_guild: "ese mensaje es de otro servidor — solo puedo fijar mensajes de este"
    },
    info: {
      title: "📌 estado del fijo",
      field_status: "estado",
      status_active: "🟢 activo",
      status_paused: "⏸️ pausado",
      field_interval: "reposts cada",
      field_interval_value: "{after} mensajes",
      field_progress: "progreso",
      field_progress_value: "{counter}/{after} hasta próximo repost",
      field_message_link: "mensaje actual"
    },
    list: {
      title: "📌 mensajes fijos en este servidor",
      empty: "no hay mensajes fijos configurados en este servidor aún",
      entry: "{status} {channel} — cada {after} mensajes"
    }
  }
};
