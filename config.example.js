// config.example.js
// Copy this to config.js and fill in your actual values
// OR use environment variables in .env file (recommended)

module.exports = {
  // ═══════════════════════════════════════════════════════════════════════════
  // Discord & Bot Settings
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Your Discord bot token from https://discord.com/developers/applications
  DISCORD_BOT_TOKEN:   process.env.DISCORD_BOT_TOKEN,
  
  // Your Discord application/client ID
  DISCORD_CLIENT_ID:   process.env.DISCORD_CLIENT_ID,
  
  // Polling interval for various features (milliseconds)
  POLL_INTERVAL_MS:    parseInt(process.env.POLL_INTERVAL_MS) || 15000,

  // ═══════════════════════════════════════════════════════════════════════════
  // Locket Plugin (Optional)
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Bot's own Locket account for the LOCKET plugin
  // Leave empty to disable LOCKET plugin features
  BOT_LOCKET_EMAIL:    process.env.BOT_LOCKET_EMAIL,
  BOT_LOCKET_PASSWORD: process.env.BOT_LOCKET_PASSWORD,
  BOT_LOCKET_PROFILE:  process.env.BOT_LOCKET_PROFILE,

  // ═══════════════════════════════════════════════════════════════════════════
  // AI API Keys (Optional - for ASSISTANT/VIBE plugins)
  // ═══════════════════════════════════════════════════════════════════════════
  // Ordered by priority: Strong models -> Weak/Fallback models
  // At least one API key required for AI features
  
  OPENAI_API_KEY:      process.env.OPEN_AI_API_KEY,        // OpenAI (GPT models)
  GOOGLE_API_KEY:      process.env.GOOGLE_API_KEY,         // Google AI (Gemini)
  MISTRAL_API_KEY:     process.env.MISTRAL_API_KEY,        // Mistral AI
  OPENROUTER_API_KEY:  process.env.OPENROUTER_API_KEY,     // OpenRouter (multi-provider)
  GROQ_API_KEY:        process.env.GROQ_API_KEY,           // Groq (fast inference)
  SILICON_FLOW_API_KEY: process.env.SILICON_FLOW_API_KEY,  // Silicon Flow
  
  // ═══════════════════════════════════════════════════════════════════════════
  // Firebase Settings (Required for LOCKET plugin)
  // ═══════════════════════════════════════════════════════════════════════════
  
  FIREBASE_API_KEY:    process.env.FIREBASE_API_KEY,
};
