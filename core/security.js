"use strict";

const crypto = require("crypto");

class SecurityManager {
  constructor() {
    this.cooldowns = new Map();
    this.rateWindows = new Map();
    this.blacklist = new Set();
    this.whitelist = new Set();
  }

  setBlacklist(users = []) {
    this.blacklist = new Set(users);
  }

  setWhitelist(users = []) {
    this.whitelist = new Set(users);
  }

  checkAccess({ userId }) {
    if (this.whitelist.size > 0 && !this.whitelist.has(userId)) return false;
    if (this.blacklist.has(userId)) return false;
    return true;
  }

  enforceCooldown(key, cooldownMs) {
    const now = Date.now();
    const until = this.cooldowns.get(key) || 0;
    if (until > now) return { allowed: false, retryAfterMs: until - now };
    this.cooldowns.set(key, now + cooldownMs);
    return { allowed: true, retryAfterMs: 0 };
  }

  enforceRateLimit(key, { windowMs, max }) {
    const now = Date.now();
    const events = (this.rateWindows.get(key) || []).filter((ts) => now - ts < windowMs);
    if (events.length >= max) {
      this.rateWindows.set(key, events);
      return { allowed: false, remaining: 0, resetInMs: windowMs - (now - events[0]) };
    }
    events.push(now);
    this.rateWindows.set(key, events);
    return { allowed: true, remaining: max - events.length, resetInMs: windowMs };
  }

  validateInput(input, options = {}) {
    const value = String(input ?? "");
    const maxLength = Number(options.maxLength || 2000);
    if (value.length > maxLength) return { valid: false, reason: `Input exceeds ${maxLength} characters.` };
    if (/[<>]/.test(value) && options.disallowTags) return { valid: false, reason: "Potentially unsafe embed content." };
    return { valid: true, reason: "" };
  }

  encryptSecret(raw, key = process.env.SECRET_ENCRYPTION_KEY || "") {
    if (!key || key.length < 32) throw new Error("SECRET_ENCRYPTION_KEY must be at least 32 chars.");
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv("aes-256-cbc", Buffer.from(key.slice(0, 32)), iv);
    const encrypted = Buffer.concat([cipher.update(String(raw), "utf8"), cipher.final()]);
    return `${iv.toString("hex")}:${encrypted.toString("hex")}`;
  }

  decryptSecret(payload, key = process.env.SECRET_ENCRYPTION_KEY || "") {
    if (!key || key.length < 32) throw new Error("SECRET_ENCRYPTION_KEY must be at least 32 chars.");
    const [ivHex, encryptedHex] = String(payload).split(":");
    const decipher = crypto.createDecipheriv("aes-256-cbc", Buffer.from(key.slice(0, 32)), Buffer.from(ivHex, "hex"));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(encryptedHex, "hex")), decipher.final()]);
    return decrypted.toString("utf8");
  }
}

const security = new SecurityManager();
module.exports = { SecurityManager, security };
