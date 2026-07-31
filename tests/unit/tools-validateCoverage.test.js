/**
 * Unit tests for Coverage Validation Script
 * 
 * Tests the validateCoverage.js tool which:
 * - Reads Jest coverage output (coverage/coverage-summary.json)
 * - Compares against thresholds (80% core, 75% plugins)
 * - Generates detailed reports
 * - Exports metrics for CI/CD
 * 
 * Requirements: 1.6, 1.7, 1.10
 */

'use strict';

const {
  generateReport,
  checkThreshold,
  getThreshold,
  isCoreModule,
  isPluginModule,
  THRESHOLDS,
} = require('../../tools/validateCoverage');

describe('validateCoverage utility functions', () => {
  describe('isCoreModule', () => {
    it('should identify core/loader.js as core module', () => {
      expect(isCoreModule('d:\\Studio Projects\\Mep\\core\\loader.js')).toBe(true);
      expect(isCoreModule('core/loader.js')).toBe(true);
    });

    it('should identify core/pluginManager.js as core module', () => {
      expect(isCoreModule('core/pluginManager.js')).toBe(true);
    });

    it('should identify core/eventBus.js as core module', () => {
      expect(isCoreModule('core/eventBus.js')).toBe(true);
    });

    it('should not identify plugin files as core modules', () => {
      expect(isCoreModule('ACTIVITY/src/db.js')).toBe(false);
      expect(isCoreModule('CONFESS/src/commands.js')).toBe(false);
    });

    it('should not identify other files as core modules', () => {
      expect(isCoreModule('index.js')).toBe(false);
      expect(isCoreModule('config.js')).toBe(false);
    });
  });

  describe('isPluginModule', () => {
    it('should identify plugin src files as plugin modules', () => {
      expect(isPluginModule('ACTIVITY/src/db.js')).toBe(true);
      expect(isPluginModule('CONFESS/src/commands.js')).toBe(true);
      expect(isPluginModule('REMINDER/src/listener.js')).toBe(true);
    });

    it('should identify files with src/ pattern as plugin modules', () => {
      expect(isPluginModule('some/src/file.js')).toBe(true);
    });

    it('should not identify core modules as plugin modules', () => {
      expect(isPluginModule('core/loader.js')).toBe(false);
      expect(isPluginModule('core/pluginManager.js')).toBe(false);
    });

    it('should not identify root files as plugin modules', () => {
      expect(isPluginModule('index.js')).toBe(false);
      expect(isPluginModule('config.js')).toBe(false);
    });
  });

  describe('getThreshold', () => {
    it('should return core thresholds for core modules', () => {
      expect(getThreshold('core/loader.js')).toEqual(THRESHOLDS.core);
      expect(getThreshold('core/pluginManager.js')).toEqual(THRESHOLDS.core);
      expect(getThreshold('core/eventBus.js')).toEqual(THRESHOLDS.core);
    });

    it('should return plugin thresholds for plugin modules', () => {
      expect(getThreshold('ACTIVITY/src/db.js')).toEqual(THRESHOLDS.plugins);
      expect(getThreshold('CONFESS/src/commands.js')).toEqual(THRESHOLDS.plugins);
    });

    it('should return global thresholds for other files', () => {
      expect(getThreshold('index.js')).toEqual(THRESHOLDS.global);
      expect(getThreshold('config.js')).toEqual(THRESHOLDS.global);
    });
  });

  describe('checkThreshold', () => {
    it('should pass when all metrics meet threshold', () => {
      const coverage = {
        lines: { pct: 85 },
        functions: { pct: 85 },
        branches: { pct: 70 },
        statements: { pct: 85 },
      };
      const threshold = THRESHOLDS.core; // 80% lines, 80% functions

      const result = checkThreshold(coverage, threshold);

      expect(result.passed).toBe(true);
      expect(result.details.lines.passed).toBe(true);
      expect(result.details.functions.passed).toBe(true);
    });

    it('should fail when lines coverage is below threshold', () => {
      const coverage = {
        lines: { pct: 70 }, // Below 80% threshold
        functions: { pct: 85 },
        branches: { pct: 70 },
        statements: { pct: 85 },
      };
      const threshold = THRESHOLDS.core;

      const result = checkThreshold(coverage, threshold);

      expect(result.passed).toBe(false);
      expect(result.details.lines.passed).toBe(false);
      expect(result.details.lines.actual).toBe(70);
      expect(result.details.lines.required).toBe(80);
    });

    it('should fail when functions coverage is below threshold', () => {
      const coverage = {
        lines: { pct: 85 },
        functions: { pct: 60 }, // Below 80% threshold
        branches: { pct: 70 },
        statements: { pct: 85 },
      };
      const threshold = THRESHOLDS.core;

      const result = checkThreshold(coverage, threshold);

      expect(result.passed).toBe(false);
      expect(result.details.functions.passed).toBe(false);
    });

    it('should pass for plugin threshold of 75%', () => {
      const coverage = {
        lines: { pct: 76 },
        functions: { pct: 72 },
        branches: { pct: 65 },
        statements: { pct: 76 },
      };
      const threshold = THRESHOLDS.plugins; // 75% lines, 70% functions

      const result = checkThreshold(coverage, threshold);

      expect(result.passed).toBe(true);
    });

    it('should report exact percentages in details', () => {
      const coverage = {
        lines: { pct: 82.5 },
        functions: { pct: 91.3 },
        branches: { pct: 68.7 },
        statements: { pct: 85.1 },
      };
      const threshold = THRESHOLDS.core;

      const result = checkThreshold(coverage, threshold);

      expect(result.details.lines.actual).toBe(82.5);
      expect(result.details.functions.actual).toBe(91.3);
      expect(result.details.branches.actual).toBe(68.7);
      expect(result.details.statements.actual).toBe(85.1);
    });
  });

  describe('generateReport', () => {
    it('should generate report for coverage data', () => {
      const coverageData = {
        total: {
          lines: { pct: 85 },
          functions: { pct: 80 },
          branches: { pct: 70 },
          statements: { pct: 85 },
        },
        'core/loader.js': {
          lines: { pct: 85 },
          functions: { pct: 85 },
          branches: { pct: 70 },
          statements: { pct: 85 },
        },
        'ACTIVITY/src/db.js': {
          lines: { pct: 80 },
          functions: { pct: 75 },
          branches: { pct: 65 },
          statements: { pct: 80 },
        },
      };

      const report = generateReport(coverageData);

      expect(report).toBeDefined();
      expect(report.totalModules).toBe(2);
      expect(report.moduleResults).toHaveLength(2);
      expect(report.global).toBeDefined();
      expect(report.global.coverage).toEqual(coverageData.total);
    });

    it('should categorize modules correctly', () => {
      const coverageData = {
        total: {
          lines: { pct: 85 },
          functions: { pct: 80 },
          branches: { pct: 70 },
          statements: { pct: 85 },
        },
        'core/loader.js': {
          lines: { pct: 85 },
          functions: { pct: 85 },
          branches: { pct: 70 },
          statements: { pct: 85 },
        },
        'ACTIVITY/src/db.js': {
          lines: { pct: 80 },
          functions: { pct: 75 },
          branches: { pct: 65 },
          statements: { pct: 80 },
        },
        'config.js': {
          lines: { pct: 90 },
          functions: { pct: 90 },
          branches: { pct: 80 },
          statements: { pct: 90 },
        },
      };

      const report = generateReport(coverageData);

      const coreModule = report.moduleResults.find(
        (m) => m.filePath === 'core/loader.js'
      );
      const pluginModule = report.moduleResults.find(
        (m) => m.filePath === 'ACTIVITY/src/db.js'
      );
      const otherModule = report.moduleResults.find(
        (m) => m.filePath === 'config.js'
      );

      expect(coreModule.moduleType).toBe('core');
      expect(pluginModule.moduleType).toBe('plugin');
      expect(otherModule.moduleType).toBe('other');
    });

    it('should count passed and failed modules', () => {
      const coverageData = {
        total: {
          lines: { pct: 85 },
          functions: { pct: 80 },
          branches: { pct: 70 },
          statements: { pct: 85 },
        },
        'core/loader.js': {
          lines: { pct: 85 }, // PASS (80% threshold)
          functions: { pct: 85 },
          branches: { pct: 70 },
          statements: { pct: 85 },
        },
        'core/pluginManager.js': {
          lines: { pct: 70 }, // FAIL (below 80% threshold)
          functions: { pct: 70 },
          branches: { pct: 60 },
          statements: { pct: 70 },
        },
        'ACTIVITY/src/db.js': {
          lines: { pct: 80 }, // PASS (75% threshold)
          functions: { pct: 75 },
          branches: { pct: 65 },
          statements: { pct: 80 },
        },
      };

      const report = generateReport(coverageData);

      expect(report.totalPassed).toBe(2);
      expect(report.totalFailed).toBe(1);
      expect(report.totalModules).toBe(3);
    });

    it('should report overall pass only if all modules pass', () => {
      const passingData = {
        total: {
          lines: { pct: 85 },
          functions: { pct: 80 },
          branches: { pct: 70 },
          statements: { pct: 85 },
        },
        'core/loader.js': {
          lines: { pct: 85 },
          functions: { pct: 85 },
          branches: { pct: 70 },
          statements: { pct: 85 },
        },
      };

      const failingData = {
        total: {
          lines: { pct: 85 },
          functions: { pct: 80 },
          branches: { pct: 70 },
          statements: { pct: 85 },
        },
        'core/loader.js': {
          lines: { pct: 70 }, // FAIL
          functions: { pct: 70 },
          branches: { pct: 60 },
          statements: { pct: 70 },
        },
      };

      expect(generateReport(passingData).passed).toBe(true);
      expect(generateReport(failingData).passed).toBe(false);
    });

    it('should skip total key in coverage data', () => {
      const coverageData = {
        total: {
          lines: { pct: 85 },
          functions: { pct: 80 },
          branches: { pct: 70 },
          statements: { pct: 85 },
        },
        'core/loader.js': {
          lines: { pct: 85 },
          functions: { pct: 85 },
          branches: { pct: 70 },
          statements: { pct: 85 },
        },
      };

      const report = generateReport(coverageData);

      // Should only have 1 module (not counting 'total')
      expect(report.moduleResults).toHaveLength(1);
      expect(report.moduleResults[0].filePath).toBe('core/loader.js');
    });
  });

  describe('THRESHOLDS configuration', () => {
    it('should have core threshold of 80% for lines', () => {
      expect(THRESHOLDS.core.lines).toBe(80);
    });

    it('should have plugin threshold of 75% for lines', () => {
      expect(THRESHOLDS.plugins.lines).toBe(75);
    });

    it('should have global threshold of 80% for lines', () => {
      expect(THRESHOLDS.global.lines).toBe(80);
    });

    it('should have all required metrics defined', () => {
      ['core', 'plugins', 'global'].forEach((category) => {
        expect(THRESHOLDS[category]).toHaveProperty('lines');
        expect(THRESHOLDS[category]).toHaveProperty('functions');
        expect(THRESHOLDS[category]).toHaveProperty('branches');
        expect(THRESHOLDS[category]).toHaveProperty('statements');
      });
    });
  });
});
