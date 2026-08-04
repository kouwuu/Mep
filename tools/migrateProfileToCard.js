/**
 * tools/migrateProfileToCard.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Migrate PROFILE plugin database tables to CARD plugin naming.
 * This script renames all profile-related tables to card-related tables.
 * 
 * Run this once after renaming the PROFILE plugin to CARD.
 * 
 * Usage:
 *   node tools/migrateProfileToCard.js
 */

const path = require("path");
const Database = require("better-sqlite3");

const dbPath = path.join(__dirname, "..", "data", "plugins", "card.db");

console.log("[Migration] Starting PROFILE → CARD table migration...");
console.log(`[Migration] Database: ${dbPath}`);

try {
  const db = new Database(dbPath);
  
  // Check if old tables exist
  const tables = db.prepare(`
    SELECT name FROM sqlite_master 
    WHERE type='table' 
    AND name LIKE 'profile%'
  `).all();
  
  if (tables.length === 0) {
    console.log("[Migration] ✅ No profile tables found. Migration not needed (already migrated or fresh install).");
    db.close();
    process.exit(0);
  }
  
  console.log(`[Migration] Found ${tables.length} profile tables to migrate:`);
  tables.forEach(t => console.log(`  - ${t.name}`));
  
  // Start transaction
  db.exec("BEGIN TRANSACTION");
  
  try {
    // Rename tables
    const renames = [
      { from: "profiles", to: "cards" },
      { from: "profile_more_fields", to: "card_more_fields" },
      { from: "profile_interests", to: "card_interests" },
      { from: "profile_hidden_providers", to: "card_hidden_providers" },
      { from: "profile_titles", to: "card_titles" },
    ];
    
    for (const { from, to } of renames) {
      // Check if source table exists
      const exists = db.prepare(`
        SELECT name FROM sqlite_master 
        WHERE type='table' AND name = ?
      `).get(from);
      
      if (exists) {
        console.log(`[Migration] Renaming ${from} → ${to}...`);
        db.exec(`ALTER TABLE ${from} RENAME TO ${to}`);
      } else {
        console.log(`[Migration] ⏭️  Skipping ${from} (doesn't exist)`);
      }
    }
    
    // Commit transaction
    db.exec("COMMIT");
    
    console.log("[Migration] ✅ Successfully migrated all tables!");
    console.log("[Migration] You can now restart the bot.");
    
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  
  db.close();
  
} catch (error) {
  console.error("[Migration] ❌ Error:", error.message);
  console.error(error.stack);
  process.exit(1);
}
