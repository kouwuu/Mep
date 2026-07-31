/**
 * core/ytdlpInstaller.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Auto-installer for yt-dlp (required for REPLAY plugin Tier 1 Facebook extraction)
 * 
 * Checks if yt-dlp is available and attempts to install it automatically on startup.
 * Falls back gracefully if Python/pip is not available (Tier 2/3 will still work).
 */

"use strict";

const { execSync, spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const https = require("https");

/**
 * Check if a command exists on the system
 */
function commandExists(cmd) {
  try {
    execSync(
      process.platform === "win32" 
        ? `where ${cmd}` 
        : `which ${cmd}`,
      { stdio: "ignore" }
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Check if yt-dlp is already installed
 */
function isYtdlpInstalled() {
  return commandExists("yt-dlp");
}

/**
 * Get yt-dlp version if installed
 */
function getYtdlpVersion() {
  try {
    const version = execSync("yt-dlp --version", { 
      encoding: "utf-8", 
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000 
    }).trim();
    return version;
  } catch {
    return null;
  }
}

/**
 * Install yt-dlp via pip
 */
function installViaPip() {
  console.log("[YTDLP] 📥 Installing yt-dlp via pip...");
  
  try {
    // Try pip3 first, then pip
    const pipCmd = commandExists("pip3") ? "pip3" : "pip";
    
    execSync(`${pipCmd} install yt-dlp`, {
      stdio: "inherit",
      timeout: 60000, // 60 second timeout
    });
    
    return true;
  } catch (err) {
    console.error("[YTDLP] ✗ pip install failed:", err.message);
    return false;
  }
}

/**
 * Update yt-dlp via pip
 */
function updateViaPip() {
  console.log("[YTDLP] 🔄 Updating yt-dlp via pip...");
  
  try {
    const pipCmd = commandExists("pip3") ? "pip3" : "pip";
    
    execSync(`${pipCmd} install -U yt-dlp`, {
      stdio: "inherit",
      timeout: 60000,
    });
    
    return true;
  } catch (err) {
    console.warn("[YTDLP] ⚠️ pip update failed:", err.message);
    return false;
  }
}

/**
 * Download standalone yt-dlp binary (fallback if pip not available)
 */
async function downloadStandaloneBinary() {
  const binDir = path.join(__dirname, "..", "bin");
  const binaryName = process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp";
  const binaryPath = path.join(binDir, binaryName);
  
  // If already exists, don't re-download
  if (fs.existsSync(binaryPath)) {
    console.log("[YTDLP] ✓ Standalone binary already exists:", binaryPath);
    return binaryPath;
  }
  
  console.log("[YTDLP] 📥 Downloading standalone yt-dlp binary...");
  
  // Create bin directory if it doesn't exist
  if (!fs.existsSync(binDir)) {
    fs.mkdirSync(binDir, { recursive: true });
  }
  
  const url = process.platform === "win32"
    ? "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe"
    : "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp";
  
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(binaryPath);
    
    https.get(url, { timeout: 30000 }, (response) => {
      if (response.statusCode === 302 || response.statusCode === 301) {
        // Follow redirect
        https.get(response.headers.location, (redirectResponse) => {
          redirectResponse.pipe(file);
          
          file.on("finish", () => {
            file.close();
            
            // Make executable on Unix-like systems
            if (process.platform !== "win32") {
              fs.chmodSync(binaryPath, 0o755);
            }
            
            console.log("[YTDLP] ✓ Downloaded to:", binaryPath);
            resolve(binaryPath);
          });
        }).on("error", reject);
      } else {
        response.pipe(file);
        
        file.on("finish", () => {
          file.close();
          
          if (process.platform !== "win32") {
            fs.chmodSync(binaryPath, 0o755);
          }
          
          console.log("[YTDLP] ✓ Downloaded to:", binaryPath);
          resolve(binaryPath);
        });
      }
    }).on("error", (err) => {
      fs.unlink(binaryPath, () => {}); // Delete partial file
      reject(err);
    });
    
    file.on("error", (err) => {
      fs.unlink(binaryPath, () => {});
      reject(err);
    });
  });
}

/**
 * Check version age and recommend update if needed
 */
function checkVersionAge(version) {
  // yt-dlp versions are like: 2024.01.15
  const match = version.match(/(\d{4})\.(\d{2})\.(\d{2})/);
  if (!match) return false;
  
  const [, year, month, day] = match;
  const releaseDate = new Date(year, month - 1, day);
  const now = new Date();
  const ageInDays = Math.floor((now - releaseDate) / (1000 * 60 * 60 * 24));
  
  // Recommend update if older than 30 days
  if (ageInDays > 30) {
    console.log(`[YTDLP] ⚠️ yt-dlp is ${ageInDays} days old (${version}). Consider updating: pip install -U yt-dlp`);
    return true;
  }
  
  return false;
}

/**
 * Main auto-install function
 * Called during bot startup to ensure yt-dlp is available
 */
async function ensureYtdlp(options = {}) {
  const { autoUpdate = false, downloadStandalone = true } = options;
  
  console.log("[YTDLP] 🔍 Checking yt-dlp availability...");
  
  // Check if already installed
  if (isYtdlpInstalled()) {
    const version = getYtdlpVersion();
    console.log(`[YTDLP] ✓ yt-dlp is installed: ${version}`);
    
    // Check if update is recommended
    const needsUpdate = checkVersionAge(version);
    
    // Auto-update if enabled and version is old
    if (autoUpdate && needsUpdate) {
      if (commandExists("pip") || commandExists("pip3")) {
        updateViaPip();
      }
    }
    
    return { installed: true, version, method: "system" };
  }
  
  // Try to install via pip first (preferred method)
  if (commandExists("pip") || commandExists("pip3")) {
    console.log("[YTDLP] 📦 Python/pip detected. Attempting installation...");
    const success = installViaPip();
    
    if (success && isYtdlpInstalled()) {
      const version = getYtdlpVersion();
      console.log(`[YTDLP] ✅ Successfully installed yt-dlp: ${version}`);
      return { installed: true, version, method: "pip" };
    }
  } else {
    console.log("[YTDLP] ⚠️ Python/pip not found on system");
  }
  
  // Fallback: Download standalone binary
  if (downloadStandalone) {
    try {
      const binaryPath = await downloadStandaloneBinary();
      
      // Add to PATH for this session
      const binDir = path.dirname(binaryPath);
      process.env.PATH = `${binDir}${path.delimiter}${process.env.PATH}`;
      
      // Verify it works
      if (isYtdlpInstalled()) {
        const version = getYtdlpVersion();
        console.log(`[YTDLP] ✅ Successfully installed standalone yt-dlp: ${version}`);
        return { installed: true, version, method: "standalone", path: binaryPath };
      }
    } catch (err) {
      console.error("[YTDLP] ✗ Standalone download failed:", err.message);
    }
  }
  
  // Could not install
  console.warn("[YTDLP] ⚠️ Could not install yt-dlp. REPLAY will use Tier 2/3 fallbacks.");
  console.warn("[YTDLP] 💡 To enable Tier 1 (best reliability):");
  console.warn("[YTDLP]    - Install Python: https://www.python.org/downloads/");
  console.warn("[YTDLP]    - Run: pip install yt-dlp");
  
  return { installed: false, method: "none" };
}

module.exports = { ensureYtdlp, isYtdlpInstalled, getYtdlpVersion };
