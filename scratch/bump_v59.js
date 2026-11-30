const fs = require('fs');
const path = require('path');

function findHtmlFiles(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      if (file !== 'node_modules' && file !== '.git' && file !== 'scratch') {
        results = results.concat(findHtmlFiles(fullPath));
      }
    } else if (file.endsWith('.html')) {
      results.push(fullPath);
    }
  });
  return results;
}

const htmlFiles = findHtmlFiles('.');
let totalReplaced = 0;
let fileCount = 0;

htmlFiles.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  const matches = content.match(/\?v=\d+/g) || [];
  if (matches.length > 0) {
    const updated = content.replace(/\?v=\d+/g, '?v=59');
    fs.writeFileSync(file, updated, 'utf8');
    totalReplaced += matches.length;
    fileCount++;
    console.log(`[BUMPED] ${file} (${matches.length} tags -> v=59)`);
  }
});

console.log(`\nSuccessfully bumped ${totalReplaced} tags across ${fileCount} files to ?v=59!`);
