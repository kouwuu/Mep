"use strict";

/**
 * tests/unit/tools-localeValidator.test.js
 *
 * Unit tests for tools/localeValidator.js
 * Requirements: 7.3, 7.4, 7.6
 */

const path = require("path");
const fs   = require("fs");
const os   = require("os");

const {
  flattenKeys,
  compareKeys,
  checkPlaceholders,
  extractPlaceholders,
  validatePlugin,
  validateAllLocales,
  scanPluginsWithLocales,
  formatReport,
  LANGUAGES,
  REFERENCE,
} = require("../../tools/localeValidator");

// ── Helpers ────────────────────────────────────────────────────────────────

let tmpDir;

function makeLocaleDir(pluginDir, lang, content) {
  const localesDir = path.join(pluginDir, "locales");
  fs.mkdirSync(localesDir, { recursive: true });
  // Write as a CJS module
  const code = `"use strict";\nmodule.exports = ${JSON.stringify(content, null, 2)};\n`;
  fs.writeFileSync(path.join(localesDir, `${lang}.js`), code, "utf8");
}

function makePlugin(baseDir, name, locales = {}) {
  const pluginDir = path.join(baseDir, name);
  fs.mkdirSync(pluginDir, { recursive: true });
  fs.writeFileSync(path.join(pluginDir, "index.js"), `"use strict";`);
  for (const [lang, content] of Object.entries(locales)) {
    makeLocaleDir(pluginDir, lang, content);
  }
  return { name, path: pluginDir, localesDir: path.join(pluginDir, "locales") };
}

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mep-locale-test-"));
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  jest.resetModules();
});

// ── flattenKeys ────────────────────────────────────────────────────────────

describe("flattenKeys", () => {
  test("flattens a shallow object", () => {
    const obj = { a: "hello", b: "world" };
    expect(flattenKeys(obj)).toEqual({ a: "hello", b: "world" });
  });

  test("flattens nested objects with dot notation", () => {
    const obj = { a: { b: { c: "deep" } } };
    expect(flattenKeys(obj)).toEqual({ "a.b.c": "deep" });
  });

  test("handles mixed depth", () => {
    const obj = { top: "val", nested: { child: "child_val" } };
    const flat = flattenKeys(obj);
    expect(flat["top"]).toBe("val");
    expect(flat["nested.child"]).toBe("child_val");
  });

  test("converts non-string values to strings", () => {
    const obj = { count: 42, flag: true };
    const flat = flattenKeys(obj);
    expect(flat.count).toBe("42");
    expect(flat.flag).toBe("true");
  });

  test("handles empty object", () => {
    expect(flattenKeys({})).toEqual({});
  });

  test("does not include array values as nested objects", () => {
    const obj = { list: ["a", "b"] };
    const flat = flattenKeys(obj);
    expect(typeof flat.list).toBe("string"); // array.toString()
  });

  test("preserves placeholder variables in values", () => {
    const obj = { msg: "hello {name}" };
    const flat = flattenKeys(obj);
    expect(flat.msg).toBe("hello {name}");
  });

  test("produces deterministic output regardless of call order", () => {
    const obj = { z: "last", a: "first", m: { x: "nested" } };
    const first  = flattenKeys(obj);
    const second = flattenKeys(obj);
    expect(first).toEqual(second);
  });
});

// ── extractPlaceholders ────────────────────────────────────────────────────

describe("extractPlaceholders", () => {
  test("extracts single placeholder", () => {
    const vars = extractPlaceholders("hello {name}");
    expect(vars.has("name")).toBe(true);
  });

  test("extracts multiple placeholders", () => {
    const vars = extractPlaceholders("{a} and {b} and {c}");
    expect(vars.size).toBe(3);
    expect(vars.has("a")).toBe(true);
    expect(vars.has("b")).toBe(true);
    expect(vars.has("c")).toBe(true);
  });

  test("returns empty set for string with no placeholders", () => {
    expect(extractPlaceholders("plain string")).toEqual(new Set());
  });

  test("handles repeated same placeholder", () => {
    const vars = extractPlaceholders("{user} and {user}");
    expect(vars.size).toBe(1); // Set deduplicates
    expect(vars.has("user")).toBe(true);
  });

  test("handles adjacent placeholders", () => {
    const vars = extractPlaceholders("{a}{b}");
    expect(vars.has("a")).toBe(true);
    expect(vars.has("b")).toBe(true);
  });
});

// ── compareKeys ────────────────────────────────────────────────────────────

describe("compareKeys", () => {
  test("returns empty arrays when keys match exactly", () => {
    const ref  = { a: "1", b: "2" };
    const lang = { a: "1", b: "2" };
    const { missing, unused } = compareKeys(ref, lang);
    expect(missing).toHaveLength(0);
    expect(unused).toHaveLength(0);
  });

  test("detects keys missing in target language", () => {
    const ref  = { a: "1", b: "2", c: "3" };
    const lang = { a: "1" };
    const { missing } = compareKeys(ref, lang);
    expect(missing).toContain("b");
    expect(missing).toContain("c");
  });

  test("detects unused keys in target language", () => {
    const ref  = { a: "1" };
    const lang = { a: "1", extra: "x" };
    const { unused } = compareKeys(ref, lang);
    expect(unused).toContain("extra");
  });

  test("reports all missing keys, not just the first", () => {
    const ref  = { a: "1", b: "2", c: "3", d: "4" };
    const lang = {};
    const { missing } = compareKeys(ref, lang);
    expect(missing).toHaveLength(4);
  });

  test("handles empty reference (no keys required)", () => {
    const { missing, unused } = compareKeys({}, { x: "extra" });
    expect(missing).toHaveLength(0);
    expect(unused).toContain("x");
  });
});

// ── checkPlaceholders ─────────────────────────────────────────────────────

describe("checkPlaceholders", () => {
  test("returns empty array when all placeholders match", () => {
    const ref  = { msg: "hello {name}" };
    const lang = { msg: "hola {name}" };
    expect(checkPlaceholders(ref, lang)).toHaveLength(0);
  });

  test("detects placeholder missing in target", () => {
    const ref  = { msg: "hi {user} and {count}" };
    const lang = { msg: "hi {user}" }; // {count} missing
    const issues = checkPlaceholders(ref, lang);
    expect(issues).toHaveLength(1);
    expect(issues[0].key).toBe("msg");
    expect(issues[0].missingInTarget).toContain("count");
  });

  test("detects extra placeholder in target", () => {
    const ref  = { msg: "hi {user}" };
    const lang = { msg: "hi {user} extra {bonus}" };
    const issues = checkPlaceholders(ref, lang);
    expect(issues).toHaveLength(1);
    expect(issues[0].extraInTarget).toContain("bonus");
  });

  test("skips keys not present in target (those are missing keys, not placeholder issues)", () => {
    const ref  = { msg: "hi {user}", other: "only in en" };
    const lang = { msg: "hi {user}" }; // 'other' is missing, not a placeholder issue
    const issues = checkPlaceholders(ref, lang);
    expect(issues).toHaveLength(0);
  });

  test("handles strings with no placeholders cleanly", () => {
    const ref  = { msg: "plain string" };
    const lang = { msg: "translated plain" };
    expect(checkPlaceholders(ref, lang)).toHaveLength(0);
  });
});

// ── validatePlugin ─────────────────────────────────────────────────────────

describe("validatePlugin", () => {
  test("passes for complete identical locales", () => {
    const plugin = makePlugin(tmpDir, "GOOD", {
      en: { greeting: { hello: "hello {name}" } },
      vi: { greeting: { hello: "xin chao {name}" } },
      de: { greeting: { hello: "hallo {name}" } },
    });
    const result = validatePlugin(plugin);
    expect(result.valid).toBe(true);
    expect(result.missingKeys).toEqual({});
    expect(Object.keys(result.placeholderIssues)).toHaveLength(0);
  });

  test("fails and reports missing keys in vi and de", () => {
    const plugin = makePlugin(tmpDir, "INCOMPLETE", {
      en: { a: "one", b: "two", c: "three" },
      vi: { a: "mot" },                        // missing b, c
      de: { a: "ein", b: "zwei" },             // missing c
    });
    const result = validatePlugin(plugin);
    expect(result.valid).toBe(false);
    expect(result.missingKeys.vi).toContain("b");
    expect(result.missingKeys.vi).toContain("c");
    expect(result.missingKeys.de).toContain("c");
    expect(result.missingKeys.de).not.toContain("b");
  });

  test("reports missing locale file", () => {
    const plugin = makePlugin(tmpDir, "PARTIAL", {
      en: { key: "value" },
      vi: { key: "gia tri" },
      // de is missing entirely
    });
    const result = validatePlugin(plugin);
    expect(result.missingFiles).toContain("de");
  });

  test("returns error when English locale is missing", () => {
    const plugin = makePlugin(tmpDir, "NO_EN", {
      vi: { key: "value" },
      de: { key: "wert" },
    });
    const result = validatePlugin(plugin);
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/English/i);
  });

  test("detects placeholder inconsistencies", () => {
    const plugin = makePlugin(tmpDir, "PH_MISMATCH", {
      en: { msg: "hi {user} you have {count} items" },
      vi: { msg: "xin chao {user} ban co {items} mon" }, // {count} → {items}
      de: { msg: "hallo {user} du hast {count} artikel" },
    });
    const result = validatePlugin(plugin);
    expect(result.valid).toBe(false);
    expect(result.placeholderIssues.vi).toHaveLength(1);
    expect(result.placeholderIssues.vi[0].missingInTarget).toContain("count");
    expect(result.placeholderIssues.vi[0].extraInTarget).toContain("items");
  });

  test("detects unused keys in target language", () => {
    const plugin = makePlugin(tmpDir, "UNUSED", {
      en: { a: "one" },
      vi: { a: "mot", extra: "dư" },
      de: { a: "ein" },
    });
    const result = validatePlugin(plugin);
    expect(result.unusedKeys.vi).toContain("extra");
    // Unused keys are warnings, not errors — valid can still be true
  });
});

// ── validateAllLocales ─────────────────────────────────────────────────────

describe("validateAllLocales", () => {
  test("returns report with summary", () => {
    makePlugin(tmpDir, "ALPHA", {
      en: { x: "en" }, vi: { x: "vi" }, de: { x: "de" },
    });
    makePlugin(tmpDir, "BETA", {
      en: { y: "en" }, vi: { y: "vi" },
    });
    const report = validateAllLocales({ rootDir: tmpDir, verbose: false });
    expect(report).toHaveProperty("summary");
    expect(report.summary.total).toBe(2);
    expect(report).toHaveProperty("results");
    expect(report).toHaveProperty("durationMs");
    expect(report).toHaveProperty("timestamp");
  });

  test("counts passing and failing plugins correctly", () => {
    makePlugin(tmpDir, "PASS", {
      en: { a: "1" }, vi: { a: "1" }, de: { a: "1" },
    });
    makePlugin(tmpDir, "FAIL", {
      en: { a: "1", b: "2" }, vi: { a: "1" }, de: { a: "1" }, // b missing
    });
    const report = validateAllLocales({ rootDir: tmpDir, verbose: false });
    expect(report.summary.passed).toBe(1);
    expect(report.summary.failed).toBe(1);
  });

  test("ignores directories without locales folder", () => {
    // Plugin with no locales dir
    const pluginDir = path.join(tmpDir, "NO_LOCALES");
    fs.mkdirSync(pluginDir);
    fs.writeFileSync(path.join(pluginDir, "index.js"), "");

    const report = validateAllLocales({ rootDir: tmpDir, verbose: false });
    expect(report.summary.total).toBe(0);
  });

  test("runs on actual project and produces valid report structure", () => {
    const projectRoot = path.join(__dirname, "..", "..");
    const report = validateAllLocales({ rootDir: projectRoot, verbose: false });
    expect(report.summary.total).toBeGreaterThan(0);
    expect(Array.isArray(report.results)).toBe(true);
    for (const result of report.results) {
      expect(result).toHaveProperty("plugin");
      expect(result).toHaveProperty("valid");
      expect(result).toHaveProperty("missingKeys");
    }
  });
});

// ── formatReport ──────────────────────────────────────────────────────────

describe("formatReport", () => {
  test("returns a non-empty string", () => {
    makePlugin(tmpDir, "P1", { en: { k: "v" }, vi: { k: "v" }, de: { k: "v" } });
    const report = validateAllLocales({ rootDir: tmpDir, verbose: false });
    const text = formatReport(report);
    expect(typeof text).toBe("string");
    expect(text.length).toBeGreaterThan(0);
  });

  test("includes plugin name for failed plugins", () => {
    makePlugin(tmpDir, "BROKEN_PLUGIN", {
      en: { a: "1", b: "2" },
      vi: { a: "1" },
      de: { a: "1" },
    });
    const report = validateAllLocales({ rootDir: tmpDir, verbose: false });
    const text = formatReport(report);
    expect(text).toContain("BROKEN_PLUGIN");
    expect(text).toContain("b");
  });

  test("includes summary line", () => {
    makePlugin(tmpDir, "P2", { en: { x: "1" }, vi: { x: "1" }, de: { x: "1" } });
    const report = validateAllLocales({ rootDir: tmpDir, verbose: false });
    const text = formatReport(report);
    expect(text).toMatch(/\d+\/\d+ passed/);
  });
});

// ── scanPluginsWithLocales ─────────────────────────────────────────────────

describe("scanPluginsWithLocales", () => {
  test("returns only directories with a locales/ folder", () => {
    makePlugin(tmpDir, "HAS_LOCALES", { en: { k: "v" } });
    const noLocalesDir = path.join(tmpDir, "NO_LOCALES");
    fs.mkdirSync(noLocalesDir);
    fs.writeFileSync(path.join(noLocalesDir, "index.js"), "");

    const plugins = scanPluginsWithLocales(tmpDir);
    const names = plugins.map((p) => p.name);
    expect(names).toContain("HAS_LOCALES");
    expect(names).not.toContain("NO_LOCALES");
  });

  test("returns sorted results", () => {
    makePlugin(tmpDir, "ZEBRA",  { en: { k: "v" } });
    makePlugin(tmpDir, "ALPHA",  { en: { k: "v" } });
    const plugins = scanPluginsWithLocales(tmpDir);
    const names = plugins.map((p) => p.name);
    expect(names).toEqual([...names].sort());
  });
});

// ── Constants ──────────────────────────────────────────────────────────────

describe("constants", () => {
  test("LANGUAGES includes en, vi, de", () => {
    expect(LANGUAGES).toContain("en");
    expect(LANGUAGES).toContain("vi");
    expect(LANGUAGES).toContain("de");
  });

  test("REFERENCE is 'en'", () => {
    expect(REFERENCE).toBe("en");
  });
});
