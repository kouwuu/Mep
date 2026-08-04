const fs = require('fs');
const path = require('path');

const rootDir = path.join(__dirname, '..');
const IGNORE_DIRS = ['node_modules', '.git', '.idea', 'data', 'logs', 'tools'];
const ALL_FILES = [];

function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        if (entry.isDirectory()) {
            if (IGNORE_DIRS.includes(entry.name)) continue;
            walk(path.join(dir, entry.name));
        } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.ts'))) {
            ALL_FILES.push(path.join(dir, entry.name));
        }
    }
}
walk(rootDir);

const exportsMap = new Map();

for (const file of ALL_FILES) {
    const content = fs.readFileSync(file, 'utf8');
    
    const modExpMatch = content.match(/module\.exports\s*=\s*\{([^}]+)\}/);
    if (modExpMatch) {
        const exported = modExpMatch[1].split(',').map(s => s.trim().split(':')[0].trim());
        for (const exp of exported) {
            if (exp && !exp.includes(' ') && !exp.startsWith('/')) {
                if (!exportsMap.has(exp)) exportsMap.set(exp, []);
                exportsMap.get(exp).push(file);
            }
        }
    }
    
    const dirExpRegex = /exports\.([a-zA-Z0-9_]+)\s*=/g;
    let match;
    while ((match = dirExpRegex.exec(content)) !== null) {
        const exp = match[1];
        if (!exportsMap.has(exp)) exportsMap.set(exp, []);
        exportsMap.get(exp).push(file);
    }
}

const COMMON = ['Client', 'MessageEmbed', 'start', 'stop', 'init', 'handler', 'run', 'execute', 'default', 'commands', 'name', 'description', 'get', 'set', 'initialize', 'close'];

console.log("Analyzing usages...");
for (const [expName, files] of exportsMap.entries()) {
    if (COMMON.includes(expName) || expName.length < 3) continue;
    
    let usedElsewhere = false;
    for (const file of ALL_FILES) {
        if (files.includes(file)) continue;
        
        const content = fs.readFileSync(file, 'utf8');
        try {
            const regex = new RegExp(`\\b${expName}\\b`);
            if (regex.test(content)) {
                usedElsewhere = true;
                break;
            }
        } catch (e) {
            // Ignore invalid regexes
        }
    }
    if (!usedElsewhere) {
        const relFiles = files.map(f => path.relative(rootDir, f)).join(', ');
        console.log(`[Unused Export] '${expName}' from ${relFiles}`);
    }
}

console.log("\nScanning for dead code and TODOs...");
for (const file of ALL_FILES) {
    const content = fs.readFileSync(file, 'utf8');
    const relFile = path.relative(rootDir, file);
    
    if (content.includes('require(\'sharp\')')) {
        if (!content.match(/sharp\(/) && !content.match(/sharp\./)) {
            console.log(`[Stale Import] 'sharp' required but not used in ${relFile}`);
        }
    }
    if (content.includes('require(\'axios\')') && !content.includes('axios.')) {
        console.log(`[Stale Import] 'axios' required but not used in ${relFile}`);
    }
    
    const lines = content.split('\n');
    for (let i=0; i<lines.length; i++) {
        const line = lines[i];
        if (line.includes('TODO:') || line.includes('FIXME:')) {
            console.log(`[TODO] ${relFile}:${i+1} - ${line.trim()}`);
        }
    }
}
