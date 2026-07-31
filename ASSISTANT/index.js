const { handleMessage } = require("./src/responder");
const { registerEventListeners } = require("./src/eventListener");

// Note: server config (/mep config) was moved to the GENERAL plugin.

let _messageListener = null;

module.exports = {
  name: "Assistant",
  version: "1.0.0",
  minBotVersion: "1.0.0",
  dependencies: { required: [], optional: [] },

  async healthCheck() {
    return { ok: true, details: "healthy" };
  },

  async onEnable(client) {
    // ── Handle messages ───────────────────────────────────────────────────
    _messageListener = (message) => handleMessage(message, client);
    client.on("messageCreate", _messageListener);

    // ── Register eventBus listeners ───────────────────────────────────────
    registerEventListeners(client);

    console.log("[Assistant] ✅ Ready — mention-only mode");
  },

  async onDisable(client) {
    if (_messageListener) {
      client.off("messageCreate", _messageListener);
      _messageListener = null;
    }
  },
};