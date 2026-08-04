/**
 * DELVIANT/migrateUrls.js
 * ─────────────────────────────────────────────────────────────────────────────
 * One-time migration script to optimize all existing Cloudinary URLs in the
 * database by adding f_auto,q_auto transformations.
 * 
 * This reduces file sizes by 30-50% with minimal quality loss.
 * Discord will re-fetch and re-cache the optimized versions on first view.
 * 
 * Usage: node migrateUrls.js
 */

"use strict";

const path = require("path");
const Database = require("better-sqlite3");

// ── Configuration ─────────────────────────────────────────────────────────────

const DB_PATH = path.join(__dirname, "../data/mep.db");

// ── Main Migration ────────────────────────────────────────────────────────────

function migrateUrls() {
  console.log("🚀 Starting Cloudinary URL optimization migration...\n");

  // Open database
  const db = new Database(DB_PATH);
  console.log(`📂 Database: ${DB_PATH}\n`);

  // Get all tracks
  const tracks = db.prepare("SELECT * FROM tracks").all();
  console.log(`📊 Found ${tracks.length} tracks in database\n`);

  if (tracks.length === 0) {
    console.log("✅ No tracks to process. Migration complete!");
    db.close();
    return;
  }

  let optimizedCount = 0;
  let skippedCount = 0;
  let nonCloudinaryCount = 0;

  console.log("Processing tracks:\n");

  for (const track of tracks) {
    const { id, url, title, artist } = track;

    // Skip non-Cloudinary URLs
    if (!url.includes('cloudinary.com')) {
      console.log(`⏭️  Skipped (non-Cloudinary): ${title} by ${artist}`);
      nonCloudinaryCount++;
      continue;
    }

    // Skip already optimized URLs (contains f_auto)
    if (url.includes('f_auto')) {
      console.log(`✓  Already optimized: ${title} by ${artist}`);
      skippedCount++;
      continue;
    }

    // Optimize URL by inserting f_auto,q_auto,w_1280 after /upload/
    // w_1280 caps resolution at 1280px width (720p equivalent) - perfect for music videos
    const optimizedUrl = url.replace('/upload/', '/upload/f_auto,q_auto,w_1280/');

    // Update database
    db.prepare("UPDATE tracks SET url = ? WHERE id = ?").run(optimizedUrl, id);

    console.log(`✨ Optimized: ${title} by ${artist}`);
    console.log(`   Before: ${url.substring(0, 80)}...`);
    console.log(`   After:  ${optimizedUrl.substring(0, 80)}...`);
    console.log();

    optimizedCount++;
  }

  db.close();

  // Summary
  console.log("\n" + "=".repeat(60));
  console.log("📊 Migration Summary:");
  console.log("=".repeat(60));
  console.log(`✨ Optimized:        ${optimizedCount} tracks`);
  console.log(`✓  Already optimized: ${skippedCount} tracks`);
  console.log(`⏭️  Non-Cloudinary:   ${nonCloudinaryCount} tracks`);
  console.log(`📊 Total:            ${tracks.length} tracks`);
  console.log("=".repeat(60));

  if (optimizedCount > 0) {
    console.log("\n💡 Benefits:");
    console.log("   • 30-50% smaller file sizes with minimal quality loss");
    console.log("   • Automatic format selection (e.g., WebM for supported browsers)");
    console.log("   • Resolution capped at 1280px width (720p) - perfect for music videos");
    console.log("   • Discord will re-fetch and re-cache optimized versions");
    console.log("\n✅ Migration complete!");
  } else {
    console.log("\n✅ All Cloudinary URLs already optimized!");
  }
}

// ── Run Migration ─────────────────────────────────────────────────────────────

try {
  migrateUrls();
} catch (error) {
  console.error("\n❌ Migration failed:", error.message);
  console.error(error.stack);
  process.exit(1);
}
