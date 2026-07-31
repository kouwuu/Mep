/**
 * Unit tests for tools/pluginScanner.js
 * 
 * Tests plugin discovery, metadata extraction, and directory filtering
 */

const fs = require('fs');
const path = require('path');
const {
  scanPlugins,
  getPluginMetadata,
  getPluginNames,
  shouldExcludeDirectory,
  isPlugin,
  EXCLUDED_DIRECTORIES,
} = require('../../tools/pluginScanner');

describe('pluginScanner', () => {
  describe('shouldExcludeDirectory', () => {
    test('excludes hidden directories starting with dot', () => {
      expect(shouldExcludeDirectory('.git')).toBe(true);
      expect(shouldExcludeDirectory('.github')).toBe(true);
      expect(shouldExcludeDirectory('.kiro')).toBe(true);
    });

    test('excludes known non-plugin directories', () => {
      expect(shouldExcludeDirectory('node_modules')).toBe(true);
      expect(shouldExcludeDirectory('tests')).toBe(true);
      expect(shouldExcludeDirectory('core')).toBe(true);
      expect(shouldExcludeDirectory('tools')).toBe(true);
      expect(shouldExcludeDirectory('coverage')).toBe(true);
    });

    test('does not exclude valid plugin directory names', () => {
      expect(shouldExcludeDirectory('ACTIVITY')).toBe(false);
      expect(shouldExcludeDirectory('BANK')).toBe(false);
      expect(shouldExcludeDirectory('GENERAL')).toBe(false);
      expect(shouldExcludeDirectory('REMINDER')).toBe(false);
    });
  });

  describe('isPlugin', () => {
    test('returns true for directory with index.js', () => {
      const testDir = path.join(__dirname, '..', '..', 'ACTIVITY');
      if (fs.existsSync(testDir)) {
        expect(isPlugin(testDir)).toBe(true);
      }
    });

    test('returns false for directory without index.js', () => {
      const testDir = path.join(__dirname, '..', '..', 'tests');
      expect(isPlugin(testDir)).toBe(false);
    });

    test('returns false for non-existent directory', () => {
      const testDir = path.join(__dirname, 'nonexistent-plugin');
      expect(isPlugin(testDir)).toBe(false);
    });
  });

  describe('scanPlugins', () => {
    test('discovers plugins in root directory', () => {
      const rootDir = path.join(__dirname, '..', '..');
      const plugins = scanPlugins(rootDir);

      // Should find at least some known plugins
      expect(plugins.length).toBeGreaterThan(0);
      expect(Array.isArray(plugins)).toBe(true);
    });

    test('plugin metadata has required properties', () => {
      const rootDir = path.join(__dirname, '..', '..');
      const plugins = scanPlugins(rootDir);

      if (plugins.length > 0) {
        const plugin = plugins[0];
        expect(plugin).toHaveProperty('name');
        expect(plugin).toHaveProperty('path');
        expect(plugin).toHaveProperty('hasIndex');
        expect(plugin).toHaveProperty('indexPath');
        
        expect(typeof plugin.name).toBe('string');
        expect(typeof plugin.path).toBe('string');
        expect(plugin.hasIndex).toBe(true);
        expect(typeof plugin.indexPath).toBe('string');
      }
    });

    test('does not include excluded directories', () => {
      const rootDir = path.join(__dirname, '..', '..');
      const plugins = scanPlugins(rootDir);

      const pluginNames = plugins.map(p => p.name);
      
      // Should not include any excluded directories
      expect(pluginNames).not.toContain('node_modules');
      expect(pluginNames).not.toContain('tests');
      expect(pluginNames).not.toContain('core');
      expect(pluginNames).not.toContain('tools');
      expect(pluginNames).not.toContain('.git');
      expect(pluginNames).not.toContain('coverage');
    });

    test('verifies index.js exists for all discovered plugins', () => {
      const rootDir = path.join(__dirname, '..', '..');
      const plugins = scanPlugins(rootDir);

      for (const plugin of plugins) {
        expect(fs.existsSync(plugin.indexPath)).toBe(true);
        expect(fs.statSync(plugin.indexPath).isFile()).toBe(true);
      }
    });

    test('includes known plugin directories', () => {
      const rootDir = path.join(__dirname, '..', '..');
      const plugins = scanPlugins(rootDir);
      const pluginNames = plugins.map(p => p.name);

      // Check for some known plugins that should exist
      const expectedPlugins = ['ACTIVITY', 'BANK', 'GENERAL', 'REMINDER'];
      const existingExpected = expectedPlugins.filter(name => {
        const pluginPath = path.join(rootDir, name);
        return fs.existsSync(pluginPath) && fs.existsSync(path.join(pluginPath, 'index.js'));
      });

      for (const expected of existingExpected) {
        expect(pluginNames).toContain(expected);
      }
    });

    test('throws error for non-existent directory', () => {
      const invalidDir = path.join(__dirname, 'definitely-does-not-exist');
      expect(() => scanPlugins(invalidDir)).toThrow();
    });
  });

  describe('getPluginMetadata', () => {
    test('returns metadata for existing plugin', () => {
      const rootDir = path.join(__dirname, '..', '..');
      const plugins = scanPlugins(rootDir);
      
      if (plugins.length > 0) {
        const firstPlugin = plugins[0];
        const metadata = getPluginMetadata(firstPlugin.name, rootDir);
        
        expect(metadata).not.toBeNull();
        expect(metadata.name).toBe(firstPlugin.name);
        expect(metadata.path).toBe(firstPlugin.path);
      }
    });

    test('returns null for non-existent plugin', () => {
      const rootDir = path.join(__dirname, '..', '..');
      const metadata = getPluginMetadata('NONEXISTENT_PLUGIN', rootDir);
      
      expect(metadata).toBeNull();
    });
  });

  describe('getPluginNames', () => {
    test('returns sorted array of plugin names', () => {
      const rootDir = path.join(__dirname, '..', '..');
      const names = getPluginNames(rootDir);

      expect(Array.isArray(names)).toBe(true);
      expect(names.length).toBeGreaterThan(0);

      // Verify sorted order
      const sorted = [...names].sort();
      expect(names).toEqual(sorted);
    });

    test('all returned names correspond to valid plugins', () => {
      const rootDir = path.join(__dirname, '..', '..');
      const names = getPluginNames(rootDir);

      for (const name of names) {
        const pluginPath = path.join(rootDir, name);
        const indexPath = path.join(pluginPath, 'index.js');
        
        expect(fs.existsSync(pluginPath)).toBe(true);
        expect(fs.existsSync(indexPath)).toBe(true);
      }
    });
  });

  describe('EXCLUDED_DIRECTORIES constant', () => {
    test('is a Set containing expected exclusions', () => {
      expect(EXCLUDED_DIRECTORIES instanceof Set).toBe(true);
      expect(EXCLUDED_DIRECTORIES.has('node_modules')).toBe(true);
      expect(EXCLUDED_DIRECTORIES.has('tests')).toBe(true);
      expect(EXCLUDED_DIRECTORIES.has('core')).toBe(true);
      expect(EXCLUDED_DIRECTORIES.has('.git')).toBe(true);
    });
  });
});
