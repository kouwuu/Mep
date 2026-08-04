/**
 * DELVIANT/auditUrls.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Audit script to analyze URL optimization status and potential savings.
 * 
 * Provides insights into:
 * - How many URLs are optimized vs unoptimized
 * - Platform distribution (Cloudinary vs Vimeo)
 * - Estimated bandwidth savings potential
 * - Recommendations for optimization
 * 
 * Usage: node auditUrls.js
 */

"use strict";

const path = require("path");
const Database = require("better-sqlite3");

// ── Configuration ─────────────────────────────────────────────────────────────

const DB_PATH = path.join(__dirname, "../data/mep.db");

// ── Analysis Functions ────────────────────────────────────────────────────────

function analyzeUrl(url) {
  if (!url) {
    return { platform: 'unknown', optimized: false, hasTransformations: false };
  }

  if (url.includes('cloudinary.com')) {
    const hasTransformations = url.includes('f_auto') || url.includes('q_auto');
    const hasResolutionCap = url.includes('w_1280') || url.includes('w_720');
    const optimized = hasTransformations && hasResolutionCap;
    
    return {
      platform: 'cloudinary',
      optimized,
      hasTransformations,
      hasResolutionCap,
      currentTransformations: url.match(/\/upload\/([^\/]+)\//)?.[1] || 'none',
    };
  }

  if (url.includes('vimeo.com')) {
    return { platform: 'vimeo', optimized: true, note: 'Vimeo handles optimization' };
  }

  return { platform: 'other', optimized: false, url };
}

// ── Main Audit ────────────────────────────────────────────────────────────────

function auditUrls() {
  console.log("🔍 Starting DELVIANT URL Audit...\n");

  // Open database
  const db = new Database(DB_PATH, { readonly: true });
  console.log(`📂 Database: ${DB_PATH}\n`);

  // Get all tracks
  const tracks = db.prepare("SELECT * FROM tracks ORDER BY date_added DESC").all();
  console.log(`📊 Total tracks: ${tracks.length}\n`);

  if (tracks.length === 0) {
    console.log("✅ No tracks to audit.");
    db.close();
    return;
  }

  // Analyze each track
  const stats = {
    total: tracks.length,
    cloudinary: {
      total: 0,
      fullyOptimized: 0,
      partiallyOptimized: 0,
      unoptimized: 0,
      needsResolutionCap: 0,
    },
    vimeo: 0,
    other: 0,
  };

  const issues = [];

  console.log("=".repeat(80));
  console.log("ANALYZING TRACKS");
  console.log("=".repeat(80));

  for (const track of tracks) {
    const analysis = analyzeUrl(track.url);

    if (analysis.platform === 'cloudinary') {
      stats.cloudinary.total++;

      if (analysis.optimized) {
        stats.cloudinary.fullyOptimized++;
        console.log(`✅ ${track.title} - Fully optimized`);
      } else if (analysis.hasTransformations && !analysis.hasResolutionCap) {
        stats.cloudinary.partiallyOptimized++;
        stats.cloudinary.needsResolutionCap++;
        console.log(`⚠️  ${track.title} - Missing resolution cap (${analysis.currentTransformations})`);
        issues.push({ track, reason: 'missing_resolution_cap', current: analysis.currentTransformations });
      } else if (!analysis.hasTransformations) {
        stats.cloudinary.unoptimized++;
        console.log(`❌ ${track.title} - Unoptimized (raw URL)`);
        issues.push({ track, reason: 'unoptimized' });
      }
    } else if (analysis.platform === 'vimeo') {
      stats.vimeo++;
      console.log(`✓  ${track.title} - Vimeo (managed)`);
    } else {
      stats.other++;
      console.log(`❓ ${track.title} - Unknown platform`);
    }
  }

  db.close();

  // Summary Report
  console.log("\n" + "=".repeat(80));
  console.log("AUDIT SUMMARY");
  console.log("=".repeat(80));

  console.log(`\n📊 Platform Distribution:`);
  console.log(`   Cloudinary:  ${stats.cloudinary.total} (${((stats.cloudinary.total / stats.total) * 100).toFixed(1)}%)`);
  console.log(`   Vimeo:       ${stats.vimeo} (${((stats.vimeo / stats.total) * 100).toFixed(1)}%)`);
  console.log(`   Other:       ${stats.other} (${((stats.other / stats.total) * 100).toFixed(1)}%)`);

  if (stats.cloudinary.total > 0) {
    console.log(`\n🔧 Cloudinary Optimization Status:`);
    console.log(`   ✅ Fully optimized:      ${stats.cloudinary.fullyOptimized} (${((stats.cloudinary.fullyOptimized / stats.cloudinary.total) * 100).toFixed(1)}%)`);
    console.log(`   ⚠️  Partially optimized:  ${stats.cloudinary.partiallyOptimized} (${((stats.cloudinary.partiallyOptimized / stats.cloudinary.total) * 100).toFixed(1)}%)`);
    console.log(`   ❌ Unoptimized:          ${stats.cloudinary.unoptimized} (${((stats.cloudinary.unoptimized / stats.cloudinary.total) * 100).toFixed(1)}%)`);

    // Estimate potential savings
    const needsOptimization = stats.cloudinary.unoptimized + stats.cloudinary.partiallyOptimized;
    if (needsOptimization > 0) {
      const estimatedSavingsPercent = stats.cloudinary.unoptimized * 50 + stats.cloudinary.partiallyOptimized * 25;
      console.log(`\n💰 Potential Bandwidth Savings:`);
      console.log(`   ${needsOptimization} tracks need optimization`);
      console.log(`   Estimated average reduction: 30-70% per track`);
      console.log(`   For a 5MB average track, that's ~2-3.5MB saved per view`);
      console.log(`   At 1000 views/month: ~${(needsOptimization * 2.5).toFixed(1)}GB saved`);
    }
  }

  // Recommendations
  console.log("\n" + "=".repeat(80));
  console.log("RECOMMENDATIONS");
  console.log("=".repeat(80));

  if (stats.cloudinary.unoptimized > 0 || stats.cloudinary.partiallyOptimized > 0) {
    console.log("\n⚡ Action Required:");
    console.log("   Run optimization to improve all Cloudinary URLs:");
    console.log("   → node migrateUrls.js");
    console.log("   → OR use Discord command: /delviant optimize-urls");
  } else if (stats.cloudinary.total > 0) {
    console.log("\n✅ All Cloudinary URLs are fully optimized!");
  }

  if (issues.length > 0) {
    console.log(`\n📝 Issues found: ${issues.length}`);
    console.log("   Run the migration script to fix automatically.");
  }

  console.log("\n" + "=".repeat(80));
}

// ── Run Audit ─────────────────────────────────────────────────────────────────

try {
  auditUrls();
} catch (error) {
  console.error("\n❌ Audit failed:", error.message);
  console.error(error.stack);
  process.exit(1);
}
