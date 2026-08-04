/**
 * REMINDER/locales/es.js
 * Spanish translations for Reminder plugin
 */

"use strict";

module.exports = {
  reminder: {
    now: "ahora",
    errFormat: "fecha/hora inválida\nformato: `date: 25/12/25` · `time: 08:30`",
    errPast: "esa hora ya pasó",
    setSuccess: "recordatorio establecido",
    errNotFound: "no encuentro **\"{title}\"**",
    delSuccess: "eliminé **\"{title}\"**",
    listEmpty: "no hay recordatorios",
    listTimeDesc: "{time} · quedan {timeLeft}{recur}",
    listPlaceholder: "selecciona un recordatorio...",
    listTitle: "📋 recordatorios ({count})",
    notFoundSelect: "no encontrado",
    fieldContent: "📝 contenido",
    fieldWhen: "📅 cuándo",
    fieldLeft: "⏳ quedan",
    fieldFor: "👤 para",
    fieldTo: "📬 enviar a",
    footerCancel: "/reminder remove title:{title}",
    setSuccessFor: "recordatorio establecido para {user}",
    recurNone: "1️⃣ una vez",
    recurDaily: "📆 diario",
    recurWeekly: "🗓️ semanal",
    recurMonthly: "📅 mensual",
    recurYearly: "🔁 anual",
    pickRecurrence: "¿qué tan seguido debería repetirse?",
    fieldRecurrence: "🔄 repite",
    fallbackDm: "_canal se fue, recordando aquí:_ {msg}",
    modalAddTitle: "nuevo recordatorio",
    modalEditTitle: "editar recordatorio",
    fieldTitleLabel: "título",
    fieldContentLabel: "contenido",
    fieldDateLabel: "fecha (DD/MM/AA)",
    fieldTimeLabel: "hora (HH:MM)",
    fieldTimezoneLabel: "zona horaria (opcional, default UTC+7)",
    errTitleTaken: "ya tienes un recordatorio llamado **\"{title}\"** — edítalo con `/reminder config`",
    cfgPlaceholder: "elige un recordatorio para gestionar...",
    cfgTitle: "⚙️ gestionar recordatorios ({count})",
    btnEdit: "✏️ editar",
    btnRecurrence: "🔁 cambiar repetición",
    btnDmOn: "📨 DM: desactivado",
    btnDmOff: "📨 DM: activado",
    btnTarget: "👤 cambiar objetivo",
    btnChannel: "📍 cambiar canal",
    btnDelete: "🗑️ eliminar",
    btnConfirmDelete: "🗑️ confirmar eliminar",
    btnCancel: "cancelar",
    btnBack: "◀️ volver",
    confirmDelete: "¿eliminar **\"{title}\"**? no se puede deshacer",
    deletedMsg: "**\"{title}\"** eliminado",
    pickTarget: "¿a quién debería mencionar?",
    pickChannel: "¿a qué canal debería ir?"
  }
};
