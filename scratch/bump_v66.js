const fs = require('fs');
const path = require('path');

function getAllHtmlFiles(dir) {
    let results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory() && !['node_modules', '.git', 'scratch'].includes(entry.name)) {
            results = results.concat(getAllHtmlFiles(full));
        } else if (entry.isFile() && entry.name.endsWith('.html')) {
            results.push(full);
        }
    }
    return results;
}

const root = path.resolve(__dirname, '..');
const files = getAllHtmlFiles(root);
let changed = 0;

for (const f of files) {
    const before = fs.readFileSync(f, 'utf8');
    const after = before.replace(/\?v=\d{1,3}/g, '?v=66');
    if (after !== before) {
        fs.writeFileSync(f, after, 'utf8');
        const count = (before.match(/\?v=\d{1,3}/g) || []).length;
        console.log(`  ✓ ${path.relative(root, f)} (${count} refs)`);
        changed++;
    }
}
console.log(`\nBumped ${changed} files to ?v=66`);
