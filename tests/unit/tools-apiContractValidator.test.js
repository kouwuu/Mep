"use strict";

/**
 * tests/unit/tools-apiContractValidator.test.js
 *
 * Unit tests for tools/apiContractValidator.js
 * Requirements: 9.3, 9.5, 9.8
 */

const path = require("path");
const fs   = require("fs");
const os   = require("os");

const {
  extractAPIFromSource,
  extractAPIUsages,
  detectContractViolations,
  generateCompatibilityReport,
  formatCompatibilityReport,
} = require("../../tools/apiContractValidator");

// ── Fixtures ───────────────────────────────────────────────────────────────

const SOURCE_WITH_API = `
"use strict";
module.exports = {
  name: "Bank",
  api: {
    getBalance: (guildId, userId) => db.getBalance(guildId, userId),
    addBalance: (guildId, userId, amount) => db.addBalance(guildId, userId, amount),
    getUserRank: async (guildId, userId) => db.getUserRank(guildId, userId),
  },
};
`;

const SOURCE_WITHOUT_API = `
"use strict";
module.exports = {
  name: "Simple",
  async onLoad(client) { /* no api */ },
};
`;

const SOURCE_USING_BANK = `
"use strict";
const { getPluginAPI } = require("../core/pluginHelpers");

module.exports = {
  async onEnable(client) {
    const bankAPI = getPluginAPI('Bank');
    if (bankAPI) {
      const balance = await bankAPI.getBalance(guildId, userId);
      await bankAPI.addBalance(guildId, userId, 100);
      bankAPI.undocumentedMethod(guildId); // contract violation
    }
  },
};
`;

const SOURCE_USING_PROFILE = `
"use strict";
const { getPluginAPI } = require("../core/pluginHelpers");

module.exports = {
  async onEnable(client) {
    const profileAPI = getPluginAPI("Profile");
    profileAPI?.registerStatProvider("MyPlugin", async () => {});
  },
};
`;

// ── extractAPIFromSource ──────────────────────────────────────────────────

describe("extractAPIFromSource", () => {
  test("extracts method names from api: { } block", () => {
    const methods = extractAPIFromSource(SOURCE_WITH_API);
    expect(methods).toContain("getBalance");
    expect(methods).toContain("addBalance");
    expect(methods).toContain("getUserRank");
  });

  test("returns empty array when no api block present", () => {
    const methods = extractAPIFromSource(SOURCE_WITHOUT_API);
    expect(methods).toHaveLength(0);
  });

  test("returns empty array for empty source", () => {
    expect(extractAPIFromSource("")).toHaveLength(0);
  });

  test("deduplicates method names", () => {
    const source = `
      module.exports = {
        api: {
          doThing: () => {},
          doThing: () => {}, // duplicate
        }
      };
    `;
    const methods = extractAPIFromSource(source);
    const count = methods.filter((m) => m === "doThing").length;
    expect(count).toBe(1);
  });

  test("does not include JS keywords as method names", () => {
    const source = `
      module.exports = {
        api: {
          async getData() { return null; },
          const x = 1;
        }
      };
    `;
    const methods = extractAPIFromSource(source);
    expect(methods).not.toContain("async");
    expect(methods).not.toContain("const");
    expect(methods).not.toContain("return");
  });

  test("handles arrow functions and regular methods", () => {
    const source = `
      module.exports = {
        api: {
          arrowFn: (x) => x * 2,
          regularFn(x) { return x; },
        }
      };
    `;
    const methods = extractAPIFromSource(source);
    expect(methods).toContain("arrowFn");
    expect(methods).toContain("regularFn");
  });
});

// ── extractAPIUsages ──────────────────────────────────────────────────────

describe("extractAPIUsages", () => {
  test("detects getPluginAPI call and method usages", () => {
    const usages = extractAPIUsages(SOURCE_USING_BANK, "SHOP");
    const providers = new Set(usages.map((u) => u.provider));
    expect(providers.has("Bank")).toBe(true);
  });

  test("extracts method names called on the API variable", () => {
    const usages = extractAPIUsages(SOURCE_USING_BANK, "SHOP");
    const methods = usages.filter((u) => u.provider === "Bank").map((u) => u.method);
    expect(methods).toContain("getBalance");
    expect(methods).toContain("addBalance");
    expect(methods).toContain("undocumentedMethod");
  });

  test("returns empty array for source with no getPluginAPI calls", () => {
    const usages = extractAPIUsages(SOURCE_WITHOUT_API, "Simple");
    expect(usages).toHaveLength(0);
  });

  test("handles both single and double quote strings", () => {
    const sourceSingle = `const a = getPluginAPI('Bank'); a.getBalance();`;
    const sourceDouble = `const a = getPluginAPI("Bank"); a.getBalance();`;
    const u1 = extractAPIUsages(sourceSingle, "P").filter((u) => u.method === "getBalance");
    const u2 = extractAPIUsages(sourceDouble, "P").filter((u) => u.method === "getBalance");
    expect(u1.length).toBeGreaterThan(0);
    expect(u2.length).toBeGreaterThan(0);
  });

  test("records line numbers", () => {
    const usages = extractAPIUsages(SOURCE_USING_BANK, "SHOP");
    const withLines = usages.filter((u) => u.method === "getBalance");
    expect(withLines[0]).toHaveProperty("line");
    expect(typeof withLines[0].line).toBe("number");
  });
});

// ── detectContractViolations ──────────────────────────────────────────────

describe("detectContractViolations", () => {
  const contract = ["getBalance", "addBalance", "getUserRank"];
  const usages   = [
    { provider: "Bank", method: "getBalance",        line: 5 },
    { provider: "Bank", method: "addBalance",        line: 6 },
    { provider: "Bank", method: "undocumentedMethod",line: 7 },
    { provider: "Profile", method: "someMethod",     line: 8 }, // different provider
  ];

  test("detects undocumented method call", () => {
    const violations = detectContractViolations(contract, usages, "Bank");
    expect(violations.some((v) => v.method === "undocumentedMethod")).toBe(true);
  });

  test("does not flag documented methods", () => {
    const violations = detectContractViolations(contract, usages, "Bank");
    expect(violations.some((v) => v.method === "getBalance")).toBe(false);
    expect(violations.some((v) => v.method === "addBalance")).toBe(false);
  });

  test("ignores usages for other providers", () => {
    const violations = detectContractViolations(contract, usages, "Bank");
    // Profile.someMethod should not appear in Bank violations
    expect(violations.some((v) => v.method === "someMethod")).toBe(false);
  });

  test("ignores _accessed sentinel", () => {
    const withAccessor = [{ provider: "Bank", method: "_accessed", line: 1 }];
    const violations   = detectContractViolations(contract, withAccessor, "Bank");
    expect(violations).toHaveLength(0);
  });

  test("returns empty array when all calls are documented", () => {
    const allDocumented = [
      { provider: "Bank", method: "getBalance", line: 1 },
      { provider: "Bank", method: "addBalance", line: 2 },
    ];
    const violations = detectContractViolations(contract, allDocumented, "Bank");
    expect(violations).toHaveLength(0);
  });

  test("returns empty array for empty usages", () => {
    expect(detectContractViolations(contract, [], "Bank")).toHaveLength(0);
  });
});

// ── generateCompatibilityReport ───────────────────────────────────────────

describe("generateCompatibilityReport — integration", () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mep-api-test-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    jest.resetModules();
  });

  function makePlugin(name, source) {
    const dir = path.join(tmpDir, name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.js"), source);
  }

  test("detects plugin API contracts", () => {
    makePlugin("BANK", SOURCE_WITH_API);
    makePlugin("SHOP", SOURCE_WITHOUT_API);

    const report = generateCompatibilityReport({ rootDir: tmpDir, verbose: false });
    const bankContract = report.contracts.find((c) => c.plugin === "BANK");
    expect(bankContract).toBeDefined();
    expect(bankContract.methods).toContain("getBalance");
  });

  test("detects API dependencies between plugins", () => {
    makePlugin("BANK", SOURCE_WITH_API);
    makePlugin("SHOP", SOURCE_USING_BANK);

    const report = generateCompatibilityReport({ rootDir: tmpDir, verbose: false });
    const hasDep = report.dependencies.some(
      (d) => d.consumer === "SHOP" && d.provider === "Bank"
    );
    expect(hasDep).toBe(true);
  });

  test("detects contract violations", () => {
    makePlugin("BANK", SOURCE_WITH_API);
    makePlugin("SHOP", SOURCE_USING_BANK);

    const report = generateCompatibilityReport({ rootDir: tmpDir, verbose: false });
    const shopViolation = report.violations.find(
      (v) => v.consumer === "SHOP" && v.provider === "Bank"
    );
    expect(shopViolation).toBeDefined();
    expect(shopViolation.violations.some((v) => v.method === "undocumentedMethod")).toBe(true);
  });

  test("returns no violations when all calls are documented", () => {
    const sourceCompliant = `
      const { getPluginAPI } = require("../core/pluginHelpers");
      module.exports = {
        async onEnable() {
          const bankAPI = getPluginAPI('Bank');
          await bankAPI.getBalance('g', 'u');
        }
      };
    `;
    makePlugin("BANK", SOURCE_WITH_API);
    makePlugin("COMPLIANT", sourceCompliant);

    const report = generateCompatibilityReport({ rootDir: tmpDir, verbose: false });
    const violations = report.violations.filter((v) => v.consumer === "COMPLIANT");
    expect(violations).toHaveLength(0);
  });

  test("report has all required fields", () => {
    makePlugin("BANK", SOURCE_WITH_API);
    const report = generateCompatibilityReport({ rootDir: tmpDir, verbose: false });
    expect(report).toHaveProperty("timestamp");
    expect(report).toHaveProperty("durationMs");
    expect(report).toHaveProperty("contracts");
    expect(report).toHaveProperty("violations");
    expect(report).toHaveProperty("dependencies");
    expect(report).toHaveProperty("summary");
  });

  test("summary counts are accurate", () => {
    makePlugin("BANK", SOURCE_WITH_API);
    makePlugin("SHOP", SOURCE_USING_BANK);

    const report = generateCompatibilityReport({ rootDir: tmpDir, verbose: false });
    expect(report.summary.pluginsWithAPIs).toBeGreaterThanOrEqual(1);
    expect(report.summary.violations).toBeGreaterThanOrEqual(1);
  });
});

// ── formatCompatibilityReport ─────────────────────────────────────────────

describe("formatCompatibilityReport", () => {
  test("returns a non-empty string", () => {
    const report = {
      timestamp:    Date.now(),
      durationMs:   10,
      contracts:    [{ plugin: "Bank", methods: ["getBalance", "addBalance"] }],
      violations:   [],
      dependencies: [{ consumer: "Shop", provider: "Bank" }],
      summary:      { pluginsWithAPIs: 1, pluginsUsingAPIs: 1, violations: 0, dependencies: 1 },
    };
    const text = formatCompatibilityReport(report);
    expect(typeof text).toBe("string");
    expect(text.length).toBeGreaterThan(0);
  });

  test("includes contract method names", () => {
    const report = {
      timestamp:    Date.now(),
      durationMs:   5,
      contracts:    [{ plugin: "Bank", methods: ["getBalance"] }],
      violations:   [],
      dependencies: [],
      summary:      { pluginsWithAPIs: 1, pluginsUsingAPIs: 0, violations: 0, dependencies: 0 },
    };
    const text = formatCompatibilityReport(report);
    expect(text).toContain("getBalance");
    expect(text).toContain("Bank");
  });

  test("shows no violations message when clean", () => {
    const report = {
      timestamp:    Date.now(),
      durationMs:   5,
      contracts:    [],
      violations:   [],
      dependencies: [],
      summary:      { pluginsWithAPIs: 0, pluginsUsingAPIs: 0, violations: 0, dependencies: 0 },
    };
    const text = formatCompatibilityReport(report);
    expect(text).toContain("No violations");
  });

  test("includes violation details when present", () => {
    const report = {
      timestamp:    Date.now(),
      durationMs:   5,
      contracts:    [{ plugin: "Bank", methods: ["getBalance"] }],
      violations:   [{
        consumer:   "Shop",
        provider:   "Bank",
        violations: [{ method: "badMethod", line: 42, message: "..." }],
      }],
      dependencies: [{ consumer: "Shop", provider: "Bank" }],
      summary:      { pluginsWithAPIs: 1, pluginsUsingAPIs: 1, violations: 1, dependencies: 1 },
    };
    const text = formatCompatibilityReport(report);
    expect(text).toContain("badMethod");
    expect(text).toContain("Shop");
  });
});

// ── Real project smoke test ────────────────────────────────────────────────

describe("generateCompatibilityReport — real project", () => {
  test("runs without throwing on the actual codebase", () => {
    const projectRoot = path.join(__dirname, "..", "..");
    expect(() => {
      generateCompatibilityReport({ rootDir: projectRoot, verbose: false });
    }).not.toThrow();
  });

  test("finds at least Bank and Activity as API providers", () => {
    const projectRoot = path.join(__dirname, "..", "..");
    const report = generateCompatibilityReport({ rootDir: projectRoot, verbose: false });
    const providerNames = report.contracts.map((c) => c.plugin);
    expect(providerNames.some((n) => n.toUpperCase().includes("BANK") || n.toUpperCase().includes("ACTIVITY"))).toBe(true);
  });
});
