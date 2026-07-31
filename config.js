// config.js
module.exports = {
  // Discord & Bot Settings
  DISCORD_BOT_TOKEN:   process.env.DISCORD_BOT_TOKEN,
  DISCORD_CLIENT_ID:   process.env.DISCORD_CLIENT_ID,
  POLL_INTERVAL_MS:    parseInt(process.env.POLL_INTERVAL_MS) || 15000,

  // Locket Credentials
  BOT_LOCKET_EMAIL:    process.env.BOT_LOCKET_EMAIL,
  BOT_LOCKET_PASSWORD: process.env.BOT_LOCKET_PASSWORD,
  BOT_LOCKET_PROFILE:  process.env.BOT_LOCKET_PROFILE,

  // AI API Keys (Ordered by Priority: Strong -> Weak/Fallback)
  OPENAI_API_KEY:      process.env.OPEN_AI_API_KEY,
  GOOGLE_API_KEY:      process.env.GOOGLE_API_KEY,      
  MISTRAL_API_KEY:     process.env.MISTRAL_API_KEY,     
  OPENROUTER_API_KEY:  process.env.OPENROUTER_API_KEY, 
  GROQ_API_KEY:        process.env.GROQ_API_KEY,        
  SILICON_FLOW_API_KEY: process.env.SILICON_FLOW_API_KEY,
  // Firebase Settings
  
  FIREBASE_API_KEY:    process.env.FIREBASE_API_KEY,
};