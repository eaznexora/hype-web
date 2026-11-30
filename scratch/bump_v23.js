const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const dirs = [
  path.join(__dirname, '..', 'admin'),
  path.join(__dirname, '..'),
  path.join(__dirname, '..', 'pages')
];

let totalBumped = 0;

dirs.forEach(dir => {
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.html'));
  files.forEach(f => {
    const filePath = path.join(dir, f);
    let content = fs.readFileSync(filePath, 'utf8');
    let modified = false;
    if (content.includes('?v=22') || content.includes('?v=21')) {
      content = content.replace(/\?v=2[12]/g, '?v=23');
      modified = true;
    }
    if (modified) {
      fs.writeFileSync(filePath, content, 'utf8');
      console.log('Bumped to ?v=23 in: ' + path.relative(path.join(__dirname, '..'), filePath));
      totalBumped++;
    }
  });
});

console.log(`Total HTML files bumped to ?v=23: ${totalBumped}`);

const jsFiles = [
  'js/admin-sidebar.js',
  'js/admin.js',
  'js/add-product.js',
  'js/categories-admin.js',
  'js/homepage-banners.js',
  'js/attention-banners.js',
  'js/homepage-sections.js',
  'js/products-list.js',
  'js/search.js',
  'server/routes/admin.js'
];

jsFiles.forEach(f => {
  const fullPath = path.join(__dirname, '..', f);
  execSync(`node -c "${fullPath}"`, { stdio: 'inherit' });
  console.log('Syntax OK: ' + f);
});
