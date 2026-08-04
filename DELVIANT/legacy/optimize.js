/**
 * DELVIANT/optimize.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Master optimization script - runs audit, migration, and verification.
 * 
 * Workflow:
 * 1. Audit current state
 * 2. Prompt for confirmation
 * 3. Run migration if needed
 * 4. Show final stats
 * 
 * Usage: node optimize.js [--auto]
 *        --auto flag skips confirmation prompt
 */

"use strict";

const path = require("path");
const Database = require("better-sqlite3");
const readline = require("readline");

// ── Configuration ─────────────────────────────────────────────────────────────

const DB_PATH = path.join(__dirname, "../data/mep.db");
const AUTO_MODE = process.argv.includes("--auto");

// ── Utility Functions ─────────────────────────────────────────────────────────

function prompt(question) {
  if (AUTO_MODE) {
    console.log(`${question} (auto-mode: yes)`);
    return Promise.resolve("yes");
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.toLowerCase());
    });
  });
}

// ── Audit Phase ───────────────────────────────────────────────────────────────

function auditPhase() {
  console.log("🔍 PHASE 1: Auditing Current State");
  console.log("=".repeat(80));

  const db = new Database(DB_PATH, { readonly: true });
  const tracks = db.prepare("SELECT * FROM tracks").all();

  if (tracks.length === 0) {
    console.log("\n✨ Library is empty - nothing to optimize.\n");
    db.close();
    process.exit(0);
  }

  const stats = {
    total: tracks.length,
    cloudinary: 0,
    optimized: 0,
    needsOptimization: 0,
  };

  for (const track of tracks) {
    if (track.url.includes('cloudinary.com')) {
      stats.cloudinary++;
      if (track.url.includes('f_auto')) {
        stats.optimized++;
      } else {
        stats.needsOptimization++;
      }
    }
  }

  db.close();

  console.log(`\n📊 Audit Results:`);
  console.log(`   Total tracks:          ${stats.total}`);
  console.log(`   Cloudinary tracks:     ${stats.cloudinary}`);
  console.log(`   Already optimized:     ${stats.optimized}`);
  console.log(`   Need optimization:     ${stats.needsOptimization}`);

  if (stats.needsOptimization === 0) {
    console.log(`\n✅ All Cloudinary URLs are already optimized!`);
    console.log(`   Nothing to do here.\n`);
    process.exit(0);
  }

  console.log(`\n💰 Potential Impact:`);
  const avgSavings = 6; // MB per track
  const totalSavings = stats.needsOptimization * avgSavings;
  console.log(`   ~${totalSavings}MB saved per view`);
  console.log(`   At 1000 views/month: ~${(totalSavings / 1024).toFixed(1)}GB saved`);

  return stats;
}

// ── Migration Phase ───────────────────────────────────────────────────────────

function migrationPhase(stats) {
  console.log("\n🚀 PHASE 2: Running Migration");
  console.log("=".repeat(80));

  const db = new Database(DB_PATH);
  const tracks = db.prepare("SELECT * FROM tracks").all();

  let optimizedCount = 0;

  for (const track of tracks) {
    if (track.url && track.url.includes('cloudinary.com') && !track.url.includes('f_auto')) {
      const optimizedUrl = track.url.replace('/upload/', '/upload/f_auto,q_auto,w_1280/');
      
      db.prepare("UPDATE tracks SET url = ? WHERE id = ?").run(optimizedUrl, track.id);
      
      console.log(`✨ Optimized: ${track.title} by ${track.artist}`);
      optimizedCount++;
    }
  }

  db.close();

  console.log(`\n✅ Migration Complete!`);
  console.log(`   ${optimizedCount} tracks optimized`);

  return optimizedCount;
}

// ── Stats Phase ───────────────────────────────────────────────────────────────

function statsPhase() {
  console.log("\n📊 PHASE 3: Final Verification");
  console.log("=".repeat(80));

  const db = new Database(DB_PATH, { readonly: true });
  const tracks = db.prepare("SELECT * FROM tracks").all();

  const cloudinaryTracks = tracks.filter(t => t.url.includes('cloudinary.com'));
  const optimized = cloudinaryTracks.filter(t => t.url.includes('f_auto'));
  const optimizationRate = cloudinaryTracks.length > 0 
    ? ((optimized.length / cloudinaryTracks.length) * 100).toFixed(1)
    : 0;

  console.log(`\n✅ Final Status:`);
  console.log(`   Cloudinary tracks:     ${cloudinaryTracks.length}`);
  console.log(`   Optimized:             ${optimized.length} (${optimizationRate}%)`);

  if (optimized.length === cloudinaryTracks.length) {
    console.log(`\n🎉 All Cloudinary URLs are now optimized!`);
  } else {
    console.log(`\n⚠️  ${cloudinaryTracks.length - optimized.length} tracks still need optimization`);
  }

  db.close();
}

// ── Main Workflow ─────────────────────────────────────────────────────────────

async function main() {
  console.log("\n");
  console.log("═".repeat(80));
  console.log("🔧 DELVIANT URL OPTIMIZATION".padStart(50));
  console.log("═".repeat(80));
  console.log("\n");

  // Phase 1: Audit
  const stats = auditPhase();

  // Confirm before proceeding
  console.log("\n" + "─".repeat(80));
  const answer = await prompt(`\n💡 Proceed with optimization? (yes/no): `);
  
  if (!answer.startsWith('y')) {
    console.log("\n❌ Optimization cancelled.\n");
    process.exit(0);
  }

  // Phase 2: Migrate
  migrationPhase(stats);

  // Phase 3: Verify
  statsPhase();

  console.log("\n" + "═".repeat(80));
  console.log("\n💡 Next Steps:");
  console.log("   • Run 'node stats.js' to see detailed library stats");
  console.log("   • Use '/delviant random' to test optimized URLs");
  console.log("   • Check Cloudinary dashboard in a week to see bandwidth reduction");
  console.log("\n✨ Optimization complete!\n");
}

// ── Run ───────────────────────────────────────────────────────────────────────

main().catch((error) => {
  console.error("\n❌ Optimization failed:", error.message);
  console.error(error.stack);
  process.exit(1);
});
