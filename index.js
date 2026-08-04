const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function npmExecutable() {
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}

function runNpm(cwd, args, label, silentEinval = false) {
  try {
    execFileSync(npmExecutable(), args, { cwd, stdio: 'inherit' });
    return true;
  } catch (e) {
    if (silentEinval && process.platform === 'win32' && /EINVAL/i.test(e.message)) {
      // Suppress noisy Windows EINVAL errors during specific operations
      return false;
    }
    console.warn(`[BOOT] ⚠️ ${label}: npm ${args.join(' ')} failed:`, e.message);
    return false;
  }
}

function resolvePluginDir(pluginName) {
  const expected = path.join(__dirname, pluginName);
  if (fs.existsSync(expected)) return expected;

  try {
    const normalizedTarget = pluginName.trim().toLowerCase();
    const entries = fs.readdirSync(__dirname, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.trim().toLowerCase() === normalizedTarget) {
        return path.join(__dirname, entry.name);
      }
    }
  } catch {
    // ignore and fallback
  }
  return expected;
}

// ── Helper: Ensure dependencies are installed ──
function ensureDependencies(dir, label) {
  try {
    const pkgPath = path.join(dir, 'package.json');
    if (!fs.existsSync(pkgPath)) return;

    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
      .filter(dep => dep !== 'better-sqlite3');
    
    const nodeModules = path.join(dir, 'node_modules');
    const missing = !fs.existsSync(nodeModules) || deps.some(dep => !fs.existsSync(path.join(nodeModules, dep)));
    
    if (missing) {
      console.log(`[BOOT] 📦 ${label}: Missing dependencies. Auto-installing...`);
      const installed = runNpm(dir, ['install', '--no-audit', '--no-fund', '--ignore-scripts'], label);
      if (installed) console.log(`[BOOT] ✨ ${label} dependencies installed.`);
    }
  } catch (e) {
    console.warn(`[BOOT] ⚠️ Could not auto-check ${label} dependencies:`, e.message);
  }
}

// ── Auto-install missing dependencies ──
try {
  const pkg = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
  const deps = Object.keys(pkg.dependencies || {});
  const missing = deps.some(dep => !fs.existsSync(`./node_modules/${dep}`));
  
  if (missing || !fs.existsSync('./node_modules')) {
    console.log('[BOOT] 📦 Missing dependencies detected. Auto-installing...');
    if (runNpm(process.cwd(), ['install', '--no-audit', '--no-fund'], 'Root')) {
      console.log('[BOOT] ✨ Dependencies installed successfully!');
    }
  }

  // Optional: Attempt to fix vulnerabilities on boot (opt-in)
  const enableAuditFix = process.env.ENABLE_NPM_AUDIT_FIX === '1' || process.env.ENABLE_NPM_AUDIT_FIX === 'true';
  if (enableAuditFix) {
    console.log('[BOOT] 🔒 Checking for vulnerabilities (npm audit fix)...');
    // On Windows, npm.cmd can fail with EINVAL in some environments; suppress that specific noise.
    runNpm(process.cwd(), ['audit', 'fix', '--no-fund'], 'Root', true);
  } else {
    console.log('[BOOT] Skipping npm audit fix (ENABLE_NPM_AUDIT_FIX not set).');
  }
} catch (e) {
  console.warn('[BOOT] ⚠️ Could not auto-check dependencies or run audit fix:', e.message);
}

// ── Auto-install plugin dependencies ──
try {
  console.log('[BOOT] 🔍 Scanning plugins for dependencies...');
  const entries = fs.readdirSync(__dirname, { withFileTypes: true });
  let pluginsChecked = 0;
  
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    
    const pluginDir = path.join(__dirname, entry.name);
    const pluginPkgPath = path.join(pluginDir, 'package.json');
    
    // Skip if no package.json exists
    if (!fs.existsSync(pluginPkgPath)) continue;
    
    // Skip core directories and special folders
    if (['core', 'data', 'tools', 'tests', 'docs', 'node_modules', '.git', '.github', '.kiro', '.idea', '.cursor', '.qodo'].includes(entry.name)) continue;
    
    pluginsChecked++;
    ensureDependencies(pluginDir, `[${entry.name}]`);
  }
  
  if (pluginsChecked > 0) {
    console.log(`[BOOT] ✓ Checked ${pluginsChecked} plugin(s) for dependencies.`);
  }
} catch (e) {
  console.warn('[BOOT] ⚠️ Could not scan plugins for dependencies:', e.message);
}

// ── Auto-install yt-dlp for REPLAY plugin ──
(async () => {
  try {
    const { ensureYtdlp } = require(path.join(__dirname, "core", "ytdlpInstaller"));
    
    // Check if REPLAY plugin exists
    const replayDir = path.join(__dirname, "REPLAY");
    if (fs.existsSync(replayDir)) {
      console.log('[BOOT] 🎬 REPLAY plugin detected, checking yt-dlp...');
      
      const autoUpdate = process.env.YTDLP_AUTO_UPDATE === '1' || process.env.YTDLP_AUTO_UPDATE === 'true';
      await ensureYtdlp({ 
        autoUpdate,           // Auto-update if enabled via env var
        downloadStandalone: true  // Download binary if pip not available
      });
    }
  } catch (e) {
    console.warn('[BOOT] ⚠️ Could not check/install yt-dlp:', e.message);
  }
})().catch(err => console.error('[BOOT] yt-dlp check failed:', err));

require("dotenv").config();
const { Client, GatewayIntentBits, Partials, REST, Routes, Events } = require("discord.js");
const loader = require(path.join(__dirname, "core", "loader"));
const { monitoring } = require(path.join(__dirname, "core", "monitoring"));
const { errorHandler, ErrorType } = require(path.join(__dirname, "core", "errorHandler"));
const guildSettings = require(path.join(__dirname, "core", "guildSettings"));

// ── Auto-deploy slash commands on every startup ───────────────────────────────

async function autoDeploy() {
  const token    = process.env.DISCORD_BOT_TOKEN;
  const clientId = process.env.DISCORD_CLIENT_ID;

  if (!token || !clientId) {
    console.warn("[DEPLOY] Skipping — DISCORD_BOT_TOKEN or DISCORD_CLIENT_ID missing.");
    return;
  }

  // Use commandDiscovery to automatically find all commands across every plugin.
  // No manual COMMAND_FILES list needed — new plugins are picked up automatically.
  const { discoverCommands } = require(path.join(__dirname, "tools", "commandDiscovery"));
  const { registry, durationMs } = discoverCommands({
    rootDir:     __dirname,
    incremental: true,
    verbose:     false,
  });

  if (registry.errors.length) {
    registry.errors.forEach((e) => console.error(`[DEPLOY] ✗ ${e}`));
  }
  if (registry.warnings.length) {
    registry.warnings.forEach((w) => console.warn(`[DEPLOY] ⚠ ${w}`));
  }

  const allCommands = registry.commands.map((c) => c.data);

  if (!allCommands.length) {
    console.warn("[DEPLOY] No commands found, skipping deploy.");
    return;
  }

  try {
    const rest = new REST({ 
      version: "10",
      timeout: 30000, // 30 seconds, matches client timeout
    }).setToken(token);
    await rest.put(Routes.applicationCommands(clientId), { body: allCommands });
    console.log(`[DEPLOY] ✓ ${allCommands.length} command(s) deployed (discovered in ${durationMs}ms).`);
  } catch (err) {
    console.error("[DEPLOY] ✗ Failed:", err.message);
  }
}

// ── Bot ───────────────────────────────────────────────────────────────────────

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildVoiceStates,
  ],
  // Required for ColorRoles: reactions on messages sent before the last bot
  // restart won't fire events unless these partials are enabled.
  partials: [Partials.Message, Partials.Reaction, Partials.User],
  // Increase REST timeout to handle slow network connections (default: 10s)
  rest: {
    timeout: 30000, // 30 seconds
  },
});

client.setMaxListeners(30);

client.once(Events.ClientReady, async () => {
  monitoring.info("Bot ready", { user: client.user.tag, guilds: client.guilds.cache.size });
  
  // Wait for shards to be fully ready before setting presence
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // Set bot status to Do Not Disturb with custom status
  try {
    client.user.setPresence({
      status: 'dnd', // 'online', 'idle', 'dnd', 'invisible'
      activities: [{
        name: 'paleheart – rivoices 🤍', // Custom status message
        type: 2 // 0 = Playing, 1 = Streaming, 2 = Listening, 3 = Watching, 5 = Competing
      }]
    });
  } catch (presenceErr) {
    console.warn('[Bot] Could not set presence:', presenceErr.message);
  }
  
  await errorHandler.withBoundary({ phase: "boot", plugin: "core" }, async () => {
    // Initialize global guild settings (language, timezone, behavior) before plugins
    await guildSettings.initialize();
    await autoDeploy();
    await loader.run(client, { botVersion: require("./package.json").version });
  });
});

client.on(Events.InteractionCreate, async (interaction) => {
  const start = Date.now();
  const commandName = interaction.commandName || "unknown";
  const guildId = interaction.guildId || "dm";
  const userId = interaction.user?.id || "unknown";
  monitoring.trackCommand({
    plugin: "unknown",
    command: commandName,
    guildId,
    userId,
  });
  monitoring.trackDbQuery("interaction-latency", Date.now() - start);
});

async function gracefulShutdown(signal) {
  monitoring.warn("Received shutdown signal", { signal });
  await errorHandler.withBoundary({ phase: "shutdown", plugin: "core" }, async () => {
    await loader.shutdown(client);
    guildSettings.close();
  });
  await client.destroy();
  process.exit(0);
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("uncaughtException", (error) => {
  error.type = ErrorType.CRITICAL;
  errorHandler.report(error, { plugin: "core", phase: "uncaughtException" });
});
process.on("unhandledRejection", (reason) => {
  const error = reason instanceof Error ? reason : new Error(String(reason));
  error.type = ErrorType.SYSTEM;
  errorHandler.report(error, { plugin: "core", phase: "unhandledRejection" });
});

monitoring.cleanupOldLogs();
client.login(process.env.DISCORD_BOT_TOKEN);