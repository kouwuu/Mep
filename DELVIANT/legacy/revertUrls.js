/**
 * DELVIANT/revertUrls.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Revert URL optimization migration - removes f_auto,q_auto,w_1280 transformations
 * from Cloudinary URLs to restore Discord's auto-play video embed functionality.
 * 
 * The optimization broke Discord's native video embeds, which is more valuable
 * than the bandwidth savings.
 * 
 * Usage: node revertUrls.js
 */

"use strict";

const path = require("path");
const Database = require("better-sqlite3");

// ── Configuration ─────────────────────────────────────────────────────────────

const DB_PATH = path.join(__dirname, "../data/plugins/delviant.db");

// ── Main Revert ───────────────────────────────────────────────────────────────

function revertUrls() {
  console.log("🔄 Reverting Cloudinary URL optimization to restore auto-play embeds...\n");

  // Open database
  const db = new Database(DB_PATH);
  console.log(`📂 Database: ${DB_PATH}\n`);

  // Get all tracks
  const tracks = db.prepare("SELECT * FROM tracks").all();
  console.log(`📊 Found ${tracks.length} tracks in database\n`);

  if (tracks.length === 0) {
    console.log("✅ No tracks to process. Revert complete!");
    db.close();
    return;
  }

  let revertedCount = 0;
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

    // Skip URLs that don't have the optimization parameters
    if (!url.includes('f_auto')) {
      console.log(`✓  Already clean: ${title} by ${artist}`);
      skippedCount++;
      continue;
    }

    // Remove optimization parameters by removing /f_auto,q_auto,w_1280/ or similar patterns
    // Match various patterns: f_auto,q_auto,w_1280 or f_auto,q_auto or just f_auto
    const revertedUrl = url.replace(/\/f_auto[^\/]*\//, '/');

    // Update database
    db.prepare("UPDATE tracks SET url = ? WHERE id = ?").run(revertedUrl, id);

    console.log(`✨ Reverted: ${title} by ${artist}`);
    console.log(`   Before: ${url.substring(0, 80)}...`);
    console.log(`   After:  ${revertedUrl.substring(0, 80)}...`);
    console.log();

    revertedCount++;
  }

  db.close();

  // Summary
  console.log("\n" + "=".repeat(60));
  console.log("📊 Revert Summary:");
  console.log("=".repeat(60));
  console.log(`✨ Reverted:         ${revertedCount} tracks`);
  console.log(`✓  Already clean:    ${skippedCount} tracks`);
  console.log(`⏭️  Non-Cloudinary:   ${nonCloudinaryCount} tracks`);
  console.log(`📊 Total:            ${tracks.length} tracks`);
  console.log("=".repeat(60));

  if (revertedCount > 0) {
    console.log("\n💡 Results:");
    console.log("   • Discord auto-play video embeds restored");
    console.log("   • Users can watch videos directly without clicking");
    console.log("   • Better user experience at the cost of bandwidth");
    console.log("\n✅ Revert complete! Discord should now auto-play videos again.");
  } else {
    console.log("\n✅ All Cloudinary URLs already clean (no optimization parameters)!");
  }
}

// ── Run Revert ────────────────────────────────────────────────────────────────

try {
  revertUrls();
} catch (error) {
  console.error("\n❌ Revert failed:", error.message);
  console.error(error.stack);
  process.exit(1);
}
