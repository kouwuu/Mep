const fs = require('fs');
const path = require('path');

const rootDir = path.join(__dirname, '..');
const pluginsDirs = fs.readdirSync(rootDir, { withFileTypes: true })
    .filter(dirent => dirent.isDirectory() && /^[A-Z\s]+$/.test(dirent.name))
    .map(dirent => dirent.name);

let report = [];

function analyzeFile(filePath) {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');
    const relativePath = path.relative(rootDir, filePath);
    
    // 1. Check for deprecated
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.toLowerCase().includes('deprecated')) {
            report.push(`[DEPRECATED] ${relativePath}:${i + 1} - ${line.trim()}`);
        }
    }
    
    // 2. Check for stale functions (empty functions)
    const emptyFuncRegex = /(function\s+\w+\s*\([^)]*\)\s*\{\s*\}|\([^)]*\)\s*=>\s*\{\s*\})/g;
    let match;
    while ((match = emptyFuncRegex.exec(content)) !== null) {
        const lineNum = content.substring(0, match.index).split('\n').length;
        report.push(`[STALE FUNCTION] Empty function found in ${relativePath}:${lineNum}`);
    }
    
    // Check for "TODO" or "FIXME" as sometimes they represent stale/unfinished code
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.includes('TODO:') || line.includes('FIXME:')) {
            report.push(`[STALE/TODO] ${relativePath}:${i + 1} - ${line.trim()}`);
        }
    }

    // 3. Unused requires
    const requireRegex = /const\s+(?:\{[^}]+\}|[a-zA-Z0-9_]+)\s*=\s*require\(['"]([^'"]+)['"]\)/g;
    let reqMatch;
    while ((reqMatch = requireRegex.exec(content)) !== null) {
        const varMatch = content.substring(match ? match.index : 0, reqMatch.index + reqMatch[0].length).match(/const\s+([^=]+)\s*=/);
        if (varMatch) {
            const varNameStr = varMatch[1].trim();
            // Simplify: if the variable is not used anywhere else in the file
            if (varNameStr.startsWith('{')) {
                const vars = varNameStr.replace(/[{}]/g, '').split(',').map(v => v.trim().split(':')[0].trim());
                for (const v of vars) {
                    const usageRegex = new RegExp(`\\b${v}\\b`, 'g');
                    const matches = content.match(usageRegex);
                    if (matches && matches.length === 1) { // Only the require statement
                        report.push(`[UNUSED CODE] Variable '${v}' from require is unused in ${relativePath}`);
                    }
                }
            } else {
                const usageRegex = new RegExp(`\\b${varNameStr}\\b`, 'g');
                const matches = content.match(usageRegex);
                if (matches && matches.length === 1) {
                    report.push(`[UNUSED CODE] Variable '${varNameStr}' from require is unused in ${relativePath}`);
                }
            }
        }
    }
}

function walk(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        if (entry.isDirectory()) {
            if (entry.name === 'locales' || entry.name === 'docs') continue;
            walk(path.join(dir, entry.name));
        } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.ts'))) {
            analyzeFile(path.join(dir, entry.name));
        }
    }
}

console.log("Analyzing plugin folders...");
for (const plugin of pluginsDirs) {
    walk(path.join(rootDir, plugin));
}

console.log("\n--- Analysis Report ---");
if (report.length === 0) {
    console.log("No deprecated, stale, or unused code found in plugins.");
} else {
    report.forEach(r => console.log(r));
}
