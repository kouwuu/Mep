"use strict";

const fs = require("fs");
const path = require("path");

function hasValidSemver(version) {
  return typeof version === "string" && /^\d+\.\d+\.\d+(-[\w.-]+)?$/.test(version);
}

function validatePluginShape(plugin, pluginName) {
  const errors = [];
  const warnings = [];

  if (!plugin || typeof plugin !== "object") {
    errors.push("Plugin must export an object.");
    return { errors, warnings };
  }
  if (!plugin.name || typeof plugin.name !== "string") errors.push("Missing required `name` string.");
  if (plugin.version && !hasValidSemver(plugin.version)) errors.push("`version` must follow semantic versioning.");
  if (plugin.minBotVersion && !hasValidSemver(plugin.minBotVersion)) errors.push("`minBotVersion` must follow semantic versioning.");
  if (plugin.dependencies && typeof plugin.dependencies !== "object") errors.push("`dependencies` must be an object.");

  const hasLegacyRun = typeof plugin.run === "function";
  const hasLifecycle = ["onLoad", "onEnable", "onDisable", "onUnload", "onReload"].some(
    (hook) => typeof plugin[hook] === "function"
  );
  if (!hasLegacyRun && !hasLifecycle) errors.push("Plugin must export `run(client)` or lifecycle hooks.");
  if (hasLegacyRun) warnings.push("Plugin uses deprecated `run()` method. Please migrate to `onLoad`/`onEnable`/`onDisable`/`onUnload` lifecycle hooks.");
  if (!plugin.version) warnings.push("Missing `version`; defaulting to 0.0.0.");
  if (!plugin.healthCheck) warnings.push("Missing `healthCheck`; plugin health will be unknown.");

  if (plugin.name && plugin.name.toLowerCase().replace(/\s/g, "") !== pluginName.toLowerCase().replace(/\s/g, "")) {
    warnings.push(`Plugin folder name "${pluginName}" differs from exported name "${plugin.name}".`);
  }

  return { errors, warnings };
}

function validateLocaleFiles(pluginPath, pluginName = "") {
  const errors = [];
  const warnings = [];

  // REPLAY is intentionally stateless and does not rely on localization.
  if (pluginName.toUpperCase() === "REPLAY") {
    return { errors, warnings };
  }

  // Enforce the contract: all plugins must ship these 3 locale files.
  const expected = [
    { lang: "en", file: "en.js" },
    { lang: "vi", file: "vi.js" },
    { lang: "de", file: "de.js" },
  ];

  const localesDir = path.join(pluginPath, "locales");
  for (const { lang, file } of expected) {
    const localePath = path.join(localesDir, file);
    if (!fs.existsSync(localePath)) {
      errors.push(`Missing required locale file locales/${file} for language "${lang}".`);
      continue;
    }

    try {
      const localeData = require(localePath);
      if (!localeData || typeof localeData !== "object" || Array.isArray(localeData)) {
        errors.push(`Locale file ${file} must export an object.`);
      }
    } catch (error) {
      errors.push(`Locale file ${file} failed to load: ${error.message}`);
    }
  }

  return { errors, warnings };
}


function validatePluginStructure(pluginDir) {
  const errors = [];
  const warnings = [];

  const requireFile = (filePath, label) => {
    if (!fs.existsSync(filePath)) errors.push(`Missing required file "${label}".`);
  };

  // Required root files
  requireFile(path.join(pluginDir, "index.js"), "index.js");

  // README.md and constants.js are optional.
  // Some plugins don't need shared constants or documentation at load time.
  // The validator should not block plugin loading for these files.

  // REPLAY is intentionally stateless and does not rely on localization.
  if (path.basename(pluginDir).toUpperCase() === "REPLAY") {
    return { errors, warnings };
  }

  // Required locales
  const localesDir = path.join(pluginDir, "locales");
  requireFile(localesDir, "locales/ directory");

  for (const lang of ["en", "vi", "de"]) {
    requireFile(path.join(localesDir, `${lang}.js`), `locales/${lang}.js`);
  }

  return { errors, warnings };
}


function validatePlugin(pluginDir, loadedNames = new Set()) {
  const name = path.basename(pluginDir);
  const details = {
    plugin: name,
    errors: [],
    warnings: [],
    suggestions: [],
  };

  const structure = validatePluginStructure(pluginDir);
  details.errors.push(...structure.errors);
  details.warnings.push(...structure.warnings);
  if (details.errors.length) return details;

  let plugin;
  try {
    plugin = require(path.join(pluginDir, "index.js"));
  } catch (error) {
    details.errors.push(`Failed to require plugin index.js: ${error.message}`);
    return details;
  }

  const shape = validatePluginShape(plugin, name);
  details.errors.push(...shape.errors);
  details.warnings.push(...shape.warnings);

  const locales = validateLocaleFiles(pluginDir, name);
  details.errors.push(...locales.errors);
  details.warnings.push(...locales.warnings);

  if (loadedNames.has(plugin.name || name)) details.errors.push("Plugin name conflict detected.");
  details.suggestions.push("Prefer lifecycle hooks over direct event registration where possible.");
  details.suggestions.push("Ensure command descriptions and localized strings are complete.");

  return details;
}

module.exports = {
  validatePlugin,
  validatePluginShape,
};
