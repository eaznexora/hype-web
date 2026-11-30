const fs = require('fs');
const path = require('path');

const adminDir = path.join(__dirname, '..', 'admin');
const files = fs.readdirSync(adminDir).filter(f => f.endsWith('.html'));

files.forEach(f => {
  const filePath = path.join(adminDir, f);
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('?v=20')) {
    content = content.replace(/\?v=20/g, '?v=21');
    fs.writeFileSync(filePath, content, 'utf8');
    console.log('Bumped v20 -> v21 in admin/' + f);
  }
});

const jsFiles = [
  'js/admin-sidebar.js',
  'js/admin.js',
  'js/add-product.js',
  'js/categories-admin.js',
  'js/homepage-banners.js',
  'js/attention-banners.js',
  'js/homepage-sections.js'
];

const { execSync } = require('child_process');
jsFiles.forEach(f => {
  const fullPath = path.join(__dirname, '..', f);
  execSync(`node -c "${fullPath}"`, { stdio: 'inherit' });
  console.log('Syntax OK: ' + f);
});
