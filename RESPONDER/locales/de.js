module.exports = {
  responder: {
    error: {
      admin_only: "nur admins",
      none: "noch nichts hier",
      gone: "das gibt's nicht mehr",
      max_reached: "max {{max}} responder. erst einen entfernen"
    },
    add: {
      done: 'beobachtet jetzt "{{trigger}}"'
    },
    remove: {
      prompt: "einen zum entfernen wählen",
      confirm: '"{{trigger}}" löschen? kein zurück',
      done: "weg",
      cancelled: "behalten"
    },
    config: {
      prompt: "einen zum bearbeiten wählen",
      title: '"{{trigger}}"',
      pick_matchmode: "neuen matchmode wählen"
    },
    field: {
      trigger: "trigger",
      reply: "reply",
      matchmode: "matchmode"
    },
    reset: {
      confirm: "alle **{{count}}** responder löschen? kein zurück",
      done: "alle weg",
      cancelled: "alle behalten"
    }
  }
};
