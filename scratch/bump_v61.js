const fs = require('fs');
const path = require('path');

const dirs = [
  path.resolve('.'),
  path.resolve('pages'),
  path.resolve('admin'),
];

let updatedCount = 0;

dirs.forEach(dir => {
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir);
  files.forEach(file => {
    if (file.endsWith('.html')) {
      const fullPath = path.join(dir, file);
      let content = fs.readFileSync(fullPath, 'utf8');
      const original = content;

      content = content.replace(/(\.css|\.js)\?v=\d+/g, '$1?v=61');

      if (content !== original) {
        fs.writeFileSync(fullPath, content, 'utf8');
        console.log(`Updated cache version in ${path.relative(path.resolve('.'), fullPath)}`);
        updatedCount++;
      }
    }
  });
});

console.log(`Successfully bumped cache version to v=61 across ${updatedCount} HTML files.`);
