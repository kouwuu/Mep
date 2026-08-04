# Railway Deployment Guide

Quick guide to deploy the Mep Discord bot on Railway.app

---

## 🚀 Quick Setup

### 1. Create Railway Account
- Go to [railway.app](https://railway.app)
- Sign up with GitHub

### 2. Create New Project
- Click "New Project"
- Select "Deploy from GitHub repo"
- Choose your Mep repository
- Railway will auto-detect it's a Node.js project

### 3. Configure Environment Variables
Add these in Railway dashboard → Variables tab:

```
DISCORD_BOT_TOKEN=your_token_here
DISCORD_CLIENT_ID=your_client_id_here

# Optional - AI features
MISTRAL_API_KEY=your_key
OPENROUTER_API_KEY=your_key
GROQ_API_KEY=your_key

# Optional - Social media integrations
BLUESKY_HANDLE=your_handle
BLUESKY_PASSWORD=your_password
PIXIV_REFRESH_TOKEN=your_token

# Optional - YouTube
YOUTUBE_API_KEY=your_key
```

### 4. Deploy
- Railway will automatically deploy
- Check logs for "Bot ready" message
- Bot should come online in Discord

---

## 📊 Monitoring

**Check Logs:**
- Railway dashboard → Deployments tab → Click latest deployment → Logs

**Expected startup:**
```
[BOOT] ✓ Checked X plugin(s) for dependencies
Bot ready
[Roomlet] Polling started — interval 120s
```

---

## 🔄 Auto-Deploy

Railway automatically redeploys when you push to GitHub:
```bash
git add .
git commit -m "Update bot"
git push
```

Railway detects the push and redeploys within 1-2 minutes.

---

## 💾 Persistent Data

**Database Location:**
- Railway provides persistent volumes
- Bot databases are stored in `/data/plugins/`
- Survives redeploys automatically

**No additional configuration needed!**

---

## 🐛 Troubleshooting

### Bot crashes immediately
- Check logs for error messages
- Verify environment variables are set correctly
- Ensure `DISCORD_BOT_TOKEN` is valid

### Bot connects but commands don't work
- Commands are deployed on first startup
- Wait 30 seconds after "Bot ready"
- Try `/ping` or `/help` in Discord

### Roomlet not posting
- Use `/roomlet debug` in Discord to check status
- Check logs for `[Roomlet] Polling started`
- Verify subscription with `/roomlet list`

---

## ✅ Advantages Over Pterodactyl

- ✅ No network timeouts (reliable infrastructure)
- ✅ No HTTP caching issues
- ✅ Auto-deploy from GitHub
- ✅ Better logging interface
- ✅ Free tier is generous (500 hours/month)
- ✅ Persistent storage included

---

## 📚 Resources

- [Railway Docs](https://docs.railway.app/)
- [Railway Discord](https://discord.gg/railway)
- [Node.js on Railway](https://docs.railway.app/guides/nodejs)

---

**Last Updated**: August 4, 2026  
**Status**: Recommended hosting platform
