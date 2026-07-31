# Mep Setup Guide

## Prerequisites

- **Node.js** 18.x or higher
- **npm** or **yarn**
- **Discord Bot Token** from [Discord Developer Portal](https://discord.com/developers/applications)
- **Git** (for cloning)

## Quick Start

### 1. Clone the Repository
```bash
git clone https://github.com/YOUR_USERNAME/Mep.git
cd Mep
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the root directory:
```bash
cp .env.example .env
```

Edit `.env` and add your credentials:
```env
# Required
DISCORD_BOT_TOKEN=your_discord_bot_token_here
DISCORD_CLIENT_ID=your_discord_client_id_here

# Optional (for specific plugins)
FIREBASE_API_KEY=your_firebase_key_here
BOT_LOCKET_EMAIL=your_locket_email_here
BOT_LOCKET_PASSWORD=your_locket_password_here
BOT_LOCKET_PROFILE=your_locket_profile_url_here

# AI Plugins (at least one recommended)
OPEN_AI_API_KEY=your_openai_key_here
GOOGLE_API_KEY=your_google_ai_key_here
```

### 4. Deploy Commands to Discord
```bash
npm run deploy
```

### 5. Start the Bot
```bash
npm start
```

## Detailed Configuration

### Discord Bot Setup

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Click "New Application"
3. Go to "Bot" section
4. Click "Add Bot"
5. Copy the bot token → Use as `DISCORD_BOT_TOKEN`
6. Go to "OAuth2" → "General"
7. Copy the "Client ID" → Use as `DISCORD_CLIENT_ID`
8. Enable these Privileged Gateway Intents:
   - ✅ Server Members Intent
   - ✅ Message Content Intent

### Bot Invite Link

Use this URL to invite the bot (replace `YOUR_CLIENT_ID`):
```
https://discord.com/api/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=8&scope=bot%20applications.commands
```

Or generate one in the Developer Portal:
1. Go to "OAuth2" → "URL Generator"
2. Select scopes: `bot`, `applications.commands`
3. Select permissions: `Administrator` (or specific permissions)
4. Copy the generated URL

### Environment Variables Reference

| Variable | Required | Plugin | Description |
|----------|----------|--------|-------------|
| `DISCORD_BOT_TOKEN` | ✅ | Core | Your Discord bot token |
| `DISCORD_CLIENT_ID` | ✅ | Core | Your Discord application ID |
| `FIREBASE_API_KEY` | ⚠️ | LOCKET | Firebase key for Locket API |
| `BOT_LOCKET_EMAIL` | ⚠️ | LOCKET | Bot's Locket account email |
| `BOT_LOCKET_PASSWORD` | ⚠️ | LOCKET | Bot's Locket account password |
| `BOT_LOCKET_PROFILE` | ⚠️ | LOCKET | Bot's Locket profile URL |
| `OPEN_AI_API_KEY` | 🔵 | ASSISTANT, VIBE | OpenAI API key |
| `GOOGLE_API_KEY` | 🔵 | ASSISTANT, VIBE | Google AI API key |
| `MISTRAL_API_KEY` | 🔵 | ASSISTANT, VIBE | Mistral AI API key |
| `GROQ_API_KEY` | 🔵 | ASSISTANT, VIBE | Groq API key |
| `OPENROUTER_API_KEY` | 🔵 | ASSISTANT, VIBE | OpenRouter API key |
| `SILICON_FLOW_API_KEY` | 🔵 | ASSISTANT, VIBE | Silicon Flow API key |
| `REPLAY_FB_COOKIE` | 🔵 | REPLAY | Facebook cookies for video extraction |
| `REDDIT_CLIENT_ID` | 🔵 | REPLAY | Reddit API client ID |
| `REDDIT_CLIENT_SECRET` | 🔵 | REPLAY | Reddit API client secret |
| `CLOUDINARY_CLOUD_NAME` | 🔵 | MEOWSIC | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | 🔵 | MEOWSIC | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | 🔵 | MEOWSIC | Cloudinary API secret |
| `SHAZAM_RAPIDAPI_KEY` | 🔵 | SHAZAM | RapidAPI key for Shazam |
| `PIXIV_REFRESH_TOKEN` | 🔵 | PIXIV | Pixiv refresh token |

Legend:
- ✅ Required for bot to run
- ⚠️ Required for specific plugin
- 🔵 Optional (plugin won't work without it)

### Plugin-Specific Setup

#### LOCKET Plugin
1. Create a Locket account at [locket.camera](https://locket.camera)
2. Get your Firebase API key (contact developers or extract from app)
3. Add credentials to `.env`
4. Run `/locket setup` in your Discord server

#### REPLAY Plugin (Facebook)
See [REPLAY/FACEBOOK_COOKIE_SETUP.md](REPLAY/FACEBOOK_COOKIE_SETUP.md) for detailed instructions on extracting Facebook cookies.

#### REPLAY Plugin (Reddit)
See [REPLAY/REDDIT_OAUTH_SETUP.md](REPLAY/REDDIT_OAUTH_SETUP.md) for Reddit OAuth setup.

#### SHAZAM Plugin
1. Sign up at [RapidAPI](https://rapidapi.com/)
2. Subscribe to [Shazam API](https://rapidapi.com/apidojo/api/shazam)
3. Copy your RapidAPI key → Use as `SHAZAM_RAPIDAPI_KEY`

#### PIXIV Plugin
1. Get Pixiv refresh token using [pixivpy](https://github.com/upbit/pixivpy)
2. Add to `.env` as `PIXIV_REFRESH_TOKEN`

#### AI Plugins (ASSISTANT, VIBE)
At least one AI API key is required:
- **OpenAI**: Get from [platform.openai.com](https://platform.openai.com/api-keys)
- **Google AI**: Get from [ai.google.dev](https://ai.google.dev/)
- **Groq**: Get from [console.groq.com](https://console.groq.com/)

## Running the Bot

### Development Mode
```bash
npm run dev
```
Uses nodemon for auto-restart on file changes.

### Production Mode
```bash
npm start
```

### Using PM2 (Recommended for production)
```bash
npm install -g pm2
pm2 start index.js --name mep
pm2 save
pm2 startup
```

## Updating Commands

After modifying command files:
```bash
npm run deploy
```

This updates all slash commands across all servers.

## Troubleshooting

### Bot doesn't respond to commands
1. Check bot token is correct
2. Verify bot has proper permissions in server
3. Ensure Message Content Intent is enabled
4. Run `npm run deploy` to refresh commands
5. Check console for errors

### Database errors
The bot auto-creates databases in `data/plugins/` directory. Ensure:
- Directory exists and is writable
- Not running multiple instances of the bot

### LOCKET plugin not working
1. Verify Firebase API key is correct
2. Check Locket credentials are valid
3. Ensure bot's Locket account exists
4. Check LOCKET folder has proper permissions

### AI features not working
1. Verify at least one AI API key is set
2. Check API key has credits/quota remaining
3. Review console for specific API errors

## File Structure

```
Mep/
├── core/               # Core bot systems
│   ├── pluginManager.js    # Plugin loading
│   ├── i18n.js            # Internationalization
│   └── ...
├── PLUGIN_NAME/        # Individual plugins
│   ├── index.js           # Plugin entry point
│   ├── src/              # Plugin source code
│   ├── locales/          # Translations
│   └── README.md         # Plugin documentation
├── data/               # Database files (gitignored)
├── logs/               # Log files (gitignored)
├── .env                # Environment variables (gitignored)
├── config.js           # Configuration loader
├── index.js            # Bot entry point
└── package.json        # Dependencies
```

## Security Notes

### Never Commit
- `.env` file
- `data/` directory
- `cookies.txt` file
- Any API keys or tokens

### Keep Secure
- Discord bot token (can control your bot)
- API keys (can incur charges)
- User data in `data/` directory

### Best Practices
- Use environment variables for all secrets
- Rotate tokens if accidentally exposed
- Keep dependencies updated
- Review `.gitignore` before committing

## Getting Help

- **Documentation**: See plugin-specific READMEs in each folder
- **Issues**: Report bugs on GitHub Issues
- **Discord**: Join our support server [link]

## Next Steps

1. ✅ Bot is running
2. Invite bot to your Discord server
3. Run `/mep help` to see available commands
4. Configure plugins using their setup commands
5. Read plugin READMEs for detailed features

## Development

### Adding a Plugin
See [docs/PLUGIN_QUICKSTART.md](docs/PLUGIN_QUICKSTART.md)

### Running Tests
```bash
npm test
```

### Code Style
```bash
npm run lint
```

---

For detailed plugin documentation, see the README in each plugin's folder.
