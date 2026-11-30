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

      // Replace ?v=59 or ?v=\d+ with ?v=60 on js/css assets
      content = content.replace(/(\.css|\.js)\?v=\d+/g, '$1?v=60');

      if (content !== original) {
        fs.writeFileSync(fullPath, content, 'utf8');
        console.log(`Updated cache version in ${path.relative(path.resolve('.'), fullPath)}`);
        updatedCount++;
      }
    }
  });
});

console.log(`Successfully bumped cache version to v=60 across ${updatedCount} HTML files.`);
