/**
 * RESPONDER/locales/es.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Spanish translations for Responder plugin.
 */

"use strict";

module.exports = {
  responder: {
    error: {
      admin_only: "solo admins",
      none: "nada aún",
      gone: "ese ya no existe",
      max_reached: "🐈 llegaste al límite de {{max}} respuestas automáticas — elimina una o mejora a premium para {{premium}}"
    },
    add: {
      done: 'vigilando "{{trigger}}" ahora'
    },
    remove: {
      prompt: "elige uno para eliminar",
      confirm: 'eliminar "{{trigger}}"? sin deshacer',
      done: "eliminado",
      cancelled: "conservado"
    },
    config: {
      prompt: "elige uno para configurar",
      title: '"{{trigger}}"',
      pick_matchmode: "elige un nuevo modo de coincidencia"
    },
    field: {
      trigger: "disparador",
      reply: "respuesta",
      matchmode: "modo"
    },
    reset: {
      confirm: "eliminar todas las **{{count}}** respuestas? sin deshacer",
      done: "todas eliminadas",
      cancelled: "conservadas"
    }
  }
};
