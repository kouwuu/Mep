/**
 * DELVIANT/stats.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Quick stats viewer for DELVIANT library.
 * Shows track count, platform distribution, and top artists.
 * 
 * Usage: node stats.js
 */

"use strict";

const path = require("path");
const Database = require("better-sqlite3");

// ── Configuration ─────────────────────────────────────────────────────────────

const DB_PATH = path.join(__dirname, "../data/mep.db");

// ── Main Stats ────────────────────────────────────────────────────────────────

function showStats() {
  console.log("📊 DELVIANT Library Statistics\n");

  // Open database
  const db = new Database(DB_PATH, { readonly: true });

  // Get all tracks
  const tracks = db.prepare("SELECT * FROM tracks ORDER BY date_added DESC").all();
  
  if (tracks.length === 0) {
    console.log("✨ Library is empty\n");
    db.close();
    return;
  }

  // Basic stats
  console.log("=".repeat(60));
  console.log(`📚 Total Tracks: ${tracks.length}`);
  console.log("=".repeat(60));

  // Platform distribution
  const platforms = tracks.reduce((acc, track) => {
    let platform = 'other';
    if (track.url.includes('cloudinary.com')) platform = 'cloudinary';
    else if (track.url.includes('vimeo.com')) platform = 'vimeo';
    acc[platform] = (acc[platform] || 0) + 1;
    return acc;
  }, {});

  console.log("\n🎬 Platform Distribution:");
  Object.entries(platforms).forEach(([platform, count]) => {
    const percentage = ((count / tracks.length) * 100).toFixed(1);
    console.log(`   ${platform.padEnd(15)} ${count.toString().padStart(3)} (${percentage}%)`);
  });

  // Optimization status (Cloudinary only)
  if (platforms.cloudinary) {
    const optimized = tracks.filter(t => 
      t.url.includes('cloudinary.com') && t.url.includes('f_auto')
    ).length;
    const cloudinaryCount = platforms.cloudinary;
    const optimizationRate = ((optimized / cloudinaryCount) * 100).toFixed(1);

    console.log("\n🔧 Cloudinary Optimization:");
    console.log(`   Optimized:   ${optimized}/${cloudinaryCount} (${optimizationRate}%)`);
    
    if (optimized < cloudinaryCount) {
      console.log(`   ⚠️  ${cloudinaryCount - optimized} tracks need optimization`);
    } else {
      console.log(`   ✅ All Cloudinary tracks optimized!`);
    }
  }

  // Top artists
  const artistCounts = tracks.reduce((acc, track) => {
    acc[track.artist] = (acc[track.artist] || 0) + 1;
    return acc;
  }, {});

  const topArtists = Object.entries(artistCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  console.log("\n🎤 Top 10 Artists:");
  topArtists.forEach(([artist, count], index) => {
    console.log(`   ${(index + 1).toString().padStart(2)}. ${artist.padEnd(25)} ${count} track${count !== 1 ? 's' : ''}`);
  });

  // Recent additions
  const recent = tracks.slice(0, 5);
  console.log("\n🆕 Recently Added:");
  recent.forEach((track, index) => {
    const date = new Date(track.date_added).toLocaleDateString();
    console.log(`   ${index + 1}. ${track.title} - ${track.artist} (${date})`);
  });

  // Subscriptions
  const subscriptions = db.prepare("SELECT * FROM subscriptions").all();
  if (subscriptions.length > 0) {
    const guildCounts = subscriptions.reduce((acc, sub) => {
      acc[sub.guild_id] = (acc[sub.guild_id] || 0) + 1;
      return acc;
    }, {});

    console.log("\n📢 Subscriptions:");
    console.log(`   ${subscriptions.length} channel${subscriptions.length !== 1 ? 's' : ''} across ${Object.keys(guildCounts).length} server${Object.keys(guildCounts).length !== 1 ? 's' : ''}`);
  }

  // Storage estimate
  const avgUrlLength = tracks.reduce((sum, t) => sum + (t.url?.length || 0), 0) / tracks.length;
  const estimatedSize = ((tracks.length * (avgUrlLength + 100)) / 1024).toFixed(2); // Rough estimate

  console.log("\n💾 Storage:");
  console.log(`   Estimated DB size: ~${estimatedSize}KB`);
  console.log(`   (URL-only storage, no media files)`);

  console.log("\n" + "=".repeat(60));

  db.close();
}

// ── Run Stats ─────────────────────────────────────────────────────────────────

try {
  showStats();
} catch (error) {
  console.error("\n❌ Failed to get stats:", error.message);
  console.error(error.stack);
  process.exit(1);
}
