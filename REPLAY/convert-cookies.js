/**
 * Convert Netscape cookie format to Cookie header format for REPLAY_FB_COOKIE
 * 
 * Usage:
 * 1. Save your cookies.txt file in this directory
 * 2. Run: node convert-cookies.js
 * 3. Copy the output to your .env file
 */

const fs = require('fs');
const path = require('path');

const cookiesFile = path.join(__dirname, 'cookies.txt');

if (!fs.existsSync(cookiesFile)) {
  console.error('Error: cookies.txt not found in REPLAY directory');
  console.error('Please save your exported cookies as "cookies.txt" in the REPLAY folder');
  process.exit(1);
}

const cookiesTxt = fs.readFileSync(cookiesFile, 'utf-8');
const lines = cookiesTxt.split('\n').filter(l => l && !l.startsWith('#'));

const cookies = lines
  .map(line => {
    const parts = line.split('\t');
    if (parts.length >= 7) {
      const name = parts[5].trim();
      const value = parts[6].trim();
      return `${name}=${value}`;
    }
    return null;
  })
  .filter(Boolean)
  .join('; ');

console.log('\n='.repeat(80));
console.log('Facebook Cookie Conversion Complete!');
console.log('='.repeat(80));
console.log('\nAdd this line to your .env file:\n');
console.log(`REPLAY_FB_COOKIE="${cookies}"`);
console.log('\n' + '='.repeat(80));
console.log('\nImportant:');
console.log('- Keep this cookie secret (do not commit to git)');
console.log('- Cookies typically expire after 1-2 weeks');
console.log('- Re-export fresh cookies when REPLAY logs show cookie failures');
console.log('='.repeat(80) + '\n');
