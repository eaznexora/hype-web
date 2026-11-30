const fs = require('fs');
const http = require('http');
const path = require('path');

console.log('================================================================');
console.log('          HYPE FOOTER LOGO SCALE & v=55 VERIFICATION            ');
console.log('================================================================\n');

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  [PASS] ${message}`);
    passCount++;
  } else {
    console.error(`  [FAIL] ${message}`);
    failCount++;
  }
}

// 1. Verify CSS Logo Rules
console.log('1. Checking css/pages/style.css:');
const css = fs.readFileSync('css/pages/style.css', 'utf8');

assert(css.includes('height: 76px !important;') &&
       css.includes('max-width: 280px !important;') &&
       css.includes('.footer-brand-logo'),
  'Desktop logo rule: height 76px !important, max-width 280px !important');

assert(css.includes('height: 82px !important;') &&
       css.includes('max-width: 290px !important;') &&
       css.includes('margin: 0 auto !important;'),
  'Mobile logo rule: height 82px !important, max-width 290px !important, margin: 0 auto !important');

assert(css.includes('image-rendering: -webkit-optimize-contrast;'),
  'Crisp rendering: image-rendering: -webkit-optimize-contrast applied');

assert(css.includes('margin-top: 12px;') &&
       css.includes('margin-bottom: 22px;'),
  'Tagline spacing adjusted: margin-top: 12px, margin-bottom: 22px');

// 2. Verify HTML Cache Versions
console.log('\n2. Checking Cache Version Bump (?v=55):');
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
let nonV55Count = 0;
htmlFiles.forEach(f => {
  const content = fs.readFileSync(f, 'utf8');
  const nonV55 = content.match(/\?v=(?!55)\d+/g);
  if (nonV55) {
    nonV55Count += nonV55.length;
    console.error(`  Warning: ${f} has non-v55 tags:`, nonV55);
  }
});

assert(nonV55Count === 0, `All HTML files updated to ?v=55 (0 old tags remaining)`);

// 3. Live Server Check
console.log('\n3. Live Server Endpoint Check:');
function get(pathStr) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:5000${pathStr}`, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, data }));
    }).on('error', err => reject(err));
  });
}

(async function() {
  try {
    const resRoot = await get('/index.html');
    assert(resRoot.status === 200 && resRoot.data.includes('footer.js?v=55'),
      'GET /index.html returns HTTP 200 with footer.js?v=55');

    const resPages = await get('/pages/products.html');
    assert(resPages.status === 200 && resPages.data.includes('footer.js?v=55'),
      'GET /pages/products.html returns HTTP 200 with footer.js?v=55');

    const resCss = await get('/css/pages/style.css');
    assert(resCss.status === 200 && resCss.data.includes('76px !important') && resCss.data.includes('82px !important'),
      'GET /css/pages/style.css serves scaled logo definitions (76px desktop / 82px mobile)');

    console.log('\n================================================================');
    console.log(`VERIFICATION SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
    console.log('================================================================');

    if (failCount > 0) process.exit(1);
  } catch (e) {
    console.error('Server check error:', e.message);
    process.exit(1);
  }
})();
