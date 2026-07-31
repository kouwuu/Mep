const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dirs = fs.readdirSync(root, { withFileTypes: true })
  .filter(dirent => dirent.isDirectory())
  .map(dirent => dirent.name);

for (const dir of dirs) {
  const indexPath = path.join(root, dir, 'index.js');
  if (!fs.existsSync(indexPath)) continue;

  let content = fs.readFileSync(indexPath, 'utf8');
  const originalContent = content;

  // 1. Fix Database Initialized
  content = content.replace(/console\.log\("\[(.*?)\] (?:✅ )?Database initialized\.?"\);/g, 'console.log("[$1] 🗄️ Database ready.");');
  content = content.replace(/🗄️  Database ready\./g, '🗄️ Database ready.');

  // 2. Fix Plugin ready/loaded
  content = content.replace(/console\.log\("\[(.*?)\] (?:✅ )?Plugin (?:enabled and ready|ready|enabled|loaded successfully|loaded)\.?"\);/g, 'console.log("[$1] ✅ Ready");');
  
  // 3. Fix ✅ Plugin ready -> ✅ Ready
  content = content.replace(/✅ Plugin ready/g, '✅ Ready');

  if (dir === 'EMOJI THIEF') {
    content = content.replace(/console\.log\("\[EMOJI THIEF\] ✅ Loaded"\);\s*/g, '');
  }
  
  if (dir === 'GUIDE') {
    content = content.replace(/console\.log\("\[Guide\] Plugin loaded\. The gremlin is ready\."\);\s*/g, '');
    content = content.replace(/console\.log\("\[Guide\] Enabling Guide plugin\.\.\."\);\s*/g, '');
  }

  if (dir === 'LOCKET') {
    content = content.replace(/console\.log\("\[Locket\] Interaction handler registered"\);\s*/g, '');
  }

  if (dir === 'ASSISTANT') {
    content = content.replace(/console\.log\("\[LOADER\] ✓ AI Persona loaded \(semi-autonomous mode\)"\);/g, 'console.log("[Assistant] ✅ Ready — semi-autonomous mode");');
  }

  if (dir === 'BULLETIN') {
    content = content.replace(/console\.log\("\[BULLETIN\] Initializing\.\.\."\);\s*/g, '');
  }
  
  if (dir === 'STARFISHING') {
    content = content.replace(/console\.log\("\[Starfishing\] onLoad started"\);\s*/g, '');
    content = content.replace(/console\.log\("\[Starfishing\] onEnable started"\);\s*/g, '');
    content = content.replace(/console\.log\("\[Starfishing\] interactionCreate listener attached"\);\s*/g, '');
  }

  // Name capitalizations
  content = content.replace(/\[HAPPY BIRTHDAY\]/g, '[Happy Birthday]');
  content = content.replace(/\[CASINO\]/g, '[Casino]');
  content = content.replace(/\[EMOJI THIEF\]/g, '[EmojiThief]');

  if (content !== originalContent) {
    fs.writeFileSync(indexPath, content, 'utf8');
    console.log(`Updated ${dir}/index.js`);
  }
}
g