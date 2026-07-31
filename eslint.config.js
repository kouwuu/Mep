"use strict";

module.exports = [
  {
    files: ["**/*.js"],
    ignores: ["node_modules/**", "data/**", "logs/**", "coverage/**"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
    },
    rules: {
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
      "no-console": "off",
      "no-async-promise-executor": "error",
    },
  },
];
