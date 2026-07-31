"use strict";

const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

/**
 * MockDatabase - In-memory SQLite database fixture for testing
 * 
 * Provides:
 * - In-memory SQLite database instances
 * - Schema setup and teardown helpers
 * - Transaction isolation between tests
 * - Query helpers and assertion utilities
 * - Automatic cleanup
 * 
 * @class MockDatabase
 */
class MockDatabase {
  /**
   * Create a new in-memory database
   * @param {Object} options - Configuration options
   * @param {string} options.name - Optional name for the database (for debugging)
   * @param {boolean} options.verbose - Enable verbose SQL logging
   */
  constructor(options = {}) {
    this.name = options.name || `test-db-${Date.now()}`;
    this.verbose = options.verbose || false;
    
    // Create in-memory database
    this.db = new Database(":memory:", {
      verbose: this.verbose ? console.log : undefined,
    });

    // Enable foreign keys
    this.db.pragma("foreign_keys = ON");
    
    // Track created tables for cleanup verification
    this._tables = new Set();
    this._prepared = new Map();
  }

  /**
   * Execute a SQL query
   * @param {string} sql - SQL query
   * @param {Array} params - Query parameters
   * @returns {Object} Database result
   */
  exec(sql, params = []) {
    return this.db.prepare(sql).run(...params);
  }

  /**
   * Execute a query and return all rows
   * @param {string} sql - SQL query
   * @param {Array} params - Query parameters
   * @returns {Array} Array of rows
   */
  all(sql, params = []) {
    return this.db.prepare(sql).all(...params);
  }

  /**
   * Execute a query and return the first row
   * @param {string} sql - SQL query
   * @param {Array} params - Query parameters
   * @returns {Object|undefined} First row or undefined
   */
  get(sql, params = []) {
    return this.db.prepare(sql).get(...params);
  }

  /**
   * Prepare a statement for reuse
   * @param {string} sql - SQL query
   * @returns {Statement} Prepared statement
   */
  prepare(sql) {
    if (!this._prepared.has(sql)) {
      this._prepared.set(sql, this.db.prepare(sql));
    }
    return this._prepared.get(sql);
  }

  /**
   * Create a table from schema definition
   * @param {string} tableName - Name of the table
   * @param {string} schema - SQL CREATE TABLE statement
   */
  createTable(tableName, schema) {
    this.db.exec(schema);
    this._tables.add(tableName);
  }

  /**
   * Load schema from a SQL file
   * @param {string} schemaPath - Path to SQL schema file
   */
  loadSchema(schemaPath) {
    const schema = fs.readFileSync(schemaPath, "utf-8");
    const statements = schema
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const statement of statements) {
      this.db.exec(statement);
      
      // Extract table name from CREATE TABLE statement
      const match = statement.match(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([^\s(]+)/i);
      if (match) {
        this._tables.add(match[1]);
      }
    }
  }

  /**
   * Insert test data into a table
   * @param {string} tableName - Table name
   * @param {Object|Array} data - Data to insert (object or array of objects)
   * @returns {Object} Insert result
   */
  insert(tableName, data) {
    const rows = Array.isArray(data) ? data : [data];
    const results = [];

    for (const row of rows) {
      const columns = Object.keys(row);
      const placeholders = columns.map(() => "?").join(", ");
      const sql = `INSERT INTO ${tableName} (${columns.join(", ")}) VALUES (${placeholders})`;
      const values = columns.map((col) => row[col]);
      
      results.push(this.exec(sql, values));
    }

    return results.length === 1 ? results[0] : results;
  }

  /**
   * Count rows in a table
   * @param {string} tableName - Table name
   * @param {string} whereClause - Optional WHERE clause
   * @param {Array} params - Parameters for WHERE clause
   * @returns {number} Row count
   */
  count(tableName, whereClause = "", params = []) {
    const sql = `SELECT COUNT(*) as count FROM ${tableName} ${whereClause}`;
    const result = this.get(sql, params);
    return result.count;
  }

  /**
   * Check if a row exists
   * @param {string} tableName - Table name
   * @param {Object} conditions - Conditions as key-value pairs
   * @returns {boolean} True if row exists
   */
  exists(tableName, conditions) {
    const whereClause = Object.keys(conditions)
      .map((key) => `${key} = ?`)
      .join(" AND ");
    const params = Object.values(conditions);
    const sql = `SELECT 1 FROM ${tableName} WHERE ${whereClause} LIMIT 1`;
    return this.get(sql, params) !== undefined;
  }

  /**
   * Truncate a table (delete all rows)
   * @param {string} tableName - Table name
   */
  truncate(tableName) {
    this.db.exec(`DELETE FROM ${tableName}`);
  }

  /**
   * Truncate all tracked tables
   */
  truncateAll() {
    for (const table of this._tables) {
      this.truncate(table);
    }
  }

  /**
   * Drop a table
   * @param {string} tableName - Table name
   */
  dropTable(tableName) {
    this.db.exec(`DROP TABLE IF EXISTS ${tableName}`);
    this._tables.delete(tableName);
  }

  /**
   * Drop all tracked tables
   */
  dropAll() {
    for (const table of this._tables) {
      this.dropTable(table);
    }
  }

  /**
   * Begin a transaction
   * @returns {Transaction} Transaction object
   */
  transaction(fn) {
    return this.db.transaction(fn);
  }

  /**
   * Execute a function within a transaction
   * @param {Function} fn - Function to execute
   * @returns {*} Function return value
   */
  runInTransaction(fn) {
    const trx = this.db.transaction(fn);
    return trx();
  }

  /**
   * Get list of all tables in the database
   * @returns {Array<string>} Table names
   */
  getTables() {
    const rows = this.all(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    );
    return rows.map((row) => row.name);
  }

  /**
   * Get table schema
   * @param {string} tableName - Table name
   * @returns {Array} Column definitions
   */
  getTableSchema(tableName) {
    return this.all(`PRAGMA table_info(${tableName})`);
  }

  /**
   * Create a savepoint for nested transactions
   * @param {string} name - Savepoint name
   */
  savepoint(name) {
    this.db.exec(`SAVEPOINT ${name}`);
  }

  /**
   * Release a savepoint
   * @param {string} name - Savepoint name
   */
  release(name) {
    this.db.exec(`RELEASE SAVEPOINT ${name}`);
  }

  /**
   * Rollback to a savepoint
   * @param {string} name - Savepoint name
   */
  rollbackTo(name) {
    this.db.exec(`ROLLBACK TO SAVEPOINT ${name}`);
  }

  /**
   * Get database statistics
   * @returns {Object} Database statistics
   */
  getStats() {
    return {
      tables: this._tables.size,
      preparedStatements: this._prepared.size,
      inTransaction: this.db.inTransaction,
    };
  }

  /**
   * Close the database connection and clean up
   */
  close() {
    this._prepared.clear();
    this._tables.clear();
    this.db.close();
  }

  /**
   * Reset the database to empty state
   */
  reset() {
    this.dropAll();
    this._prepared.clear();
  }
}

/**
 * Factory function to create a mock database
 * @param {Object} options - Configuration options
 * @returns {MockDatabase} New mock database instance
 */
function createMockDatabase(options = {}) {
  return new MockDatabase(options);
}

/**
 * Create a mock database with a standard plugin schema
 * @param {string} pluginName - Name of the plugin
 * @param {string} schemaPath - Path to schema SQL file (optional)
 * @returns {MockDatabase} Configured mock database
 */
function createPluginDatabase(pluginName, schemaPath = null) {
  const db = new MockDatabase({ name: `${pluginName}-test-db` });
  
  if (schemaPath && fs.existsSync(schemaPath)) {
    db.loadSchema(schemaPath);
  }
  
  return db;
}

module.exports = {
  MockDatabase,
  createMockDatabase,
  createPluginDatabase,
};
