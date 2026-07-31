const handlers = require('./REPLAY/src/handlers');

// Test message object
const testMessage = {
  content: "Check this out https://www.instagram.com/reel/ABC123/",
  author: { bot: false, id: "123", username: "testuser" },
  guild: { id: "456" },
  channel: { name: "test", id: "789", send: async (opts) => console.log("Would send:", opts) },
  delete: async () => console.log("Would delete original message"),
  id: "msg123"
};

console.log("Testing REPLAY handler...\n");
handlers.onMessage(testMessage);
