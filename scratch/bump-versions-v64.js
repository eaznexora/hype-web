// Bump cache-busting version from current to ?v=64 across all HTML files
const fs = require('fs');
const path = require('path');

function getAllHtmlFiles(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(file => {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);
        if (stat && stat.isDirectory() && !filePath.includes('node_modules') && !filePath.includes('.git')) {
            results = results.concat(getAllHtmlFiles(filePath));
        } else if (file.endsWith('.html')) {
            results.push(filePath);
        }
    });
    return results;
}

const root = process.cwd();
const htmlFiles = getAllHtmlFiles(root);

let totalFixed = 0;
htmlFiles.forEach(filePath => {
    let content = fs.readFileSync(filePath, 'utf8');
    const before = content;

    // Replace ?v=XX with ?v=64 (versions 1-99)
    content = content.replace(/\?v=[0-9]{1,3}/g, '?v=64');

    if (content !== before) {
        fs.writeFileSync(filePath, content, 'utf8');
        const count = (before.match(/\?v=[0-9]{1,3}/g) || []).length;
        console.log('  Bumped', count, 'versions in:', filePath.replace(root, ''));
        totalFixed++;
    }
});

console.log('\nDone! Bumped', totalFixed, 'files to v64.');
