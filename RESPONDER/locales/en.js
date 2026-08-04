module.exports = {
  responder: {
    error: {
      admin_only: "admins only",
      none: "nothing here yet",
      gone: "that one's gone now",
      max_reached: "🐈 you've hit the {{max}} responder limit — remove one or upgrade to premium for {{premium}}"
    },
    add: {
      done: 'watching for "{{trigger}}" now'
    },
    remove: {
      prompt: "pick one to remove",
      confirm: 'delete "{{trigger}}"? no undo',
      done: "gone",
      cancelled: "kept it"
    },
    config: {
      prompt: "pick one to configure",
      title: '"{{trigger}}"',
      pick_matchmode: "pick a new matchmode"
    },
    field: {
      trigger: "trigger",
      reply: "reply",
      matchmode: "matchmode"
    },
    reset: {
      confirm: "delete all **{{count}}** responders? no undo",
      done: "all gone",
      cancelled: "kept them"
    }
  }
};
