/**
 * DELVIANT/test-optimize.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Quick test script to verify URL optimization logic.
 */

"use strict";

const { optimizeCloudinaryUrl } = require("./src/cloudinaryService");

// Test cases
const tests = [
  {
    name: "Raw Cloudinary URL",
    input: "https://res.cloudinary.com/j3ugbsev/video/upload/Recrush_c34fcj.mp4",
    expected: "https://res.cloudinary.com/j3ugbsev/video/upload/f_auto,q_auto,w_1280/Recrush_c34fcj.mp4",
  },
  {
    name: "Already optimized URL",
    input: "https://res.cloudinary.com/j3ugbsev/video/upload/f_auto,q_auto,w_1280/Recrush_c34fcj.mp4",
    expected: "https://res.cloudinary.com/j3ugbsev/video/upload/f_auto,q_auto,w_1280/Recrush_c34fcj.mp4",
  },
  {
    name: "URL with old optimization (f_auto only)",
    input: "https://res.cloudinary.com/j3ugbsev/video/upload/f_auto/Recrush_c34fcj.mp4",
    expected: "https://res.cloudinary.com/j3ugbsev/video/upload/f_auto/Recrush_c34fcj.mp4",
  },
  {
    name: "Non-Cloudinary URL (Vimeo)",
    input: "https://vimeo.com/123456789",
    expected: "https://vimeo.com/123456789",
  },
  {
    name: "Cloudinary URL with folder",
    input: "https://res.cloudinary.com/demo/video/upload/v1234567890/samples/elephants.mp4",
    expected: "https://res.cloudinary.com/demo/video/upload/f_auto,q_auto,w_1280/v1234567890/samples/elephants.mp4",
  },
  {
    name: "Without resolution cap",
    input: "https://res.cloudinary.com/j3ugbsev/video/upload/Recrush_c34fcj.mp4",
    options: { capResolution: false },
    expected: "https://res.cloudinary.com/j3ugbsev/video/upload/f_auto,q_auto/Recrush_c34fcj.mp4",
  },
  {
    name: "Empty string",
    input: "",
    expected: "",
  },
  {
    name: "Null value",
    input: null,
    expected: null,
  },
];

console.log("🧪 Testing Cloudinary URL Optimization\n");
console.log("=".repeat(80));

let passed = 0;
let failed = 0;

for (const test of tests) {
  const result = optimizeCloudinaryUrl(test.input, test.options);
  const success = result === test.expected;

  if (success) {
    console.log(`✅ PASS: ${test.name}`);
    passed++;
  } else {
    console.log(`❌ FAIL: ${test.name}`);
    console.log(`   Input:    ${test.input}`);
    console.log(`   Expected: ${test.expected}`);
    console.log(`   Got:      ${result}`);
    failed++;
  }
}

console.log("=".repeat(80));
console.log(`\n📊 Results: ${passed} passed, ${failed} failed\n`);

if (failed === 0) {
  console.log("✨ All tests passed! URL optimization is working correctly.\n");
  process.exit(0);
} else {
  console.log("⚠️  Some tests failed. Please review the implementation.\n");
  process.exit(1);
}
