/**
 * Plugin Scanner
 * 
 * Scans the root directory to discover all plugin folders and build
 * metadata about each plugin for the command auto-discovery system.
 * 
 * @module tools/pluginScanner
 */

const fs = require('fs');
const path = require('path');

/**
 * Directories to exclude from plugin scanning
 */
const EXCLUDED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  '.github',
  '.idea',
  '.cursor',
  '.kiro',
  '.kilo',
  'tests',
  'test',
  'coverage',
  'core',
  'tools',
  'docs',
  'data',
  'logs',
  'dist',
  'build',
  '.vscode',
  '.backups',
]);

/**
 * @typedef {Object} PluginMetadata
 * @property {string} name - Plugin name (folder name)
 * @property {string} path - Absolute path to plugin directory
 * @property {boolean} hasIndex - Whether plugin has index.js entry point
 * @property {string|null} indexPath - Absolute path to index.js if it exists
 */

/**
 * Check if a directory should be excluded from plugin scanning
 * 
 * @param {string} dirName - Directory name to check
 * @returns {boolean} True if directory should be excluded
 */
function shouldExcludeDirectory(dirName) {
  // Exclude hidden directories (start with .)
  if (dirName.startsWith('.')) {
    return true;
  }
  
  // Exclude known non-plugin directories
  if (EXCLUDED_DIRECTORIES.has(dirName)) {
    return true;
  }
  
  return false;
}

/**
 * Check if a directory is a valid plugin by checking for index.js
 * 
 * @param {string} dirPath - Absolute path to directory
 * @returns {boolean} True if directory contains index.js
 */
function isPlugin(dirPath) {
  const indexPath = path.join(dirPath, 'index.js');
  try {
    return fs.existsSync(indexPath) && fs.statSync(indexPath).isFile();
  } catch (error) {
    return false;
  }
}

/**
 * Scan root directory for plugin folders and build metadata list
 * 
 * @param {string} rootDir - Root directory to scan (defaults to project root)
 * @returns {PluginMetadata[]} Array of plugin metadata objects
 */
function scanPlugins(rootDir = process.cwd()) {
  const plugins = [];
  
  try {
    // Read all entries in root directory
    const entries = fs.readdirSync(rootDir, { withFileTypes: true });
    
    for (const entry of entries) {
      // Skip files and non-directories
      if (!entry.isDirectory()) {
        continue;
      }
      
      // Skip excluded directories
      if (shouldExcludeDirectory(entry.name)) {
        continue;
      }
      
      const dirPath = path.join(rootDir, entry.name);
      
      // Check if directory is a plugin (has index.js)
      if (isPlugin(dirPath)) {
        const indexPath = path.join(dirPath, 'index.js');
        
        plugins.push({
          name: entry.name,
          path: dirPath,
          hasIndex: true,
          indexPath: indexPath,
        });
      }
    }
    
  } catch (error) {
    throw new Error(`Failed to scan plugins in ${rootDir}: ${error.message}`);
  }
  
  return plugins;
}

/**
 * Get metadata for a specific plugin by name
 * 
 * @param {string} pluginName - Name of the plugin to find
 * @param {string} rootDir - Root directory to scan (defaults to project root)
 * @returns {PluginMetadata|null} Plugin metadata or null if not found
 */
function getPluginMetadata(pluginName, rootDir = process.cwd()) {
  const plugins = scanPlugins(rootDir);
  return plugins.find(p => p.name === pluginName) || null;
}

/**
 * Get all plugin names discovered in the root directory
 * 
 * @param {string} rootDir - Root directory to scan (defaults to project root)
 * @returns {string[]} Array of plugin names
 */
function getPluginNames(rootDir = process.cwd()) {
  const plugins = scanPlugins(rootDir);
  return plugins.map(p => p.name).sort();
}

module.exports = {
  scanPlugins,
  getPluginMetadata,
  getPluginNames,
  shouldExcludeDirectory,
  isPlugin,
  EXCLUDED_DIRECTORIES,
};
