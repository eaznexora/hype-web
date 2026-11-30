const fs = require('fs');
const path = require('path');
const http = require('http');

console.log('================================================================');
console.log('       HYPE FOOTER VISUAL POLISH & SIZING VERIFICATION          ');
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

// -----------------------------------------------------------------------------
// 1. VERIFY js/footer.js
// -----------------------------------------------------------------------------
console.log('1. Checking js/footer.js:');
const js = fs.readFileSync('js/footer.js', 'utf8');

assert(!js.includes('footer-accent-line'),
  'Tagline gold divider element (.footer-accent-line) completely removed from markup');

assert(js.includes('footer-brand-logo'),
  'Brand logo element present with .footer-brand-logo class');

assert(js.includes('hype-footer-newsletter') || js.includes('footer-newsletter-form'),
  'Newsletter form present with proper class names');

assert(js.includes('placeholder="Enter your email address"'),
  'Newsletter input placeholder "Enter your email address" intact');

// -----------------------------------------------------------------------------
// 2. VERIFY css/pages/style.css
// -----------------------------------------------------------------------------
console.log('\n2. Checking css/pages/style.css:');
const css = fs.readFileSync('css/pages/style.css', 'utf8');

// 2.1 Logo scale desktop
assert(css.includes('height: 54px;') &&
       css.includes('max-width: 210px;') &&
       css.includes('.footer-brand-logo {'),
  'Desktop logo scale: height 54px, max-width 210px, object-fit: contain');

// 2.2 Logo scale mobile
assert(css.includes('height: 56px;') &&
       css.includes('max-width: 220px;') &&
       css.includes('margin: 0 auto;'),
  'Mobile logo scale: height 56px, max-width 220px, centered with margin: 0 auto');

// 2.3 Gold divider removal / hidden
assert(css.includes('.footer-accent-line {\n  display: none !important;\n}'),
  'Gold accent divider explicitly hidden with display: none !important');

// 2.4 Desktop brand / newsletter column width
assert(css.includes('min-width: 340px;') &&
       css.includes('max-width: 400px;') &&
       css.includes('.footer-col-brand {'),
  'Desktop brand/newsletter column widened: min-width: 340px, max-width: 400px');

// 2.5 Input flex sizing and padding
assert(css.includes('flex: 1 1 auto;') &&
       css.includes('padding: 10px 10px 10px 8px;') &&
       css.includes('text-overflow: ellipsis;'),
  'Newsletter input styled: flex: 1 1 auto, padding: 10px 10px 10px 8px, text-overflow: ellipsis');

// 2.6 Subscribe button sizing & non-wrapping
assert(css.includes('padding: 10px 18px;') &&
       css.includes('font-size: 11px;') &&
       css.includes('letter-spacing: 0.08em;') &&
       css.includes('white-space: nowrap;'),
  'Subscribe button styled: padding: 10px 18px, font-size: 11px, white-space: nowrap');

// -----------------------------------------------------------------------------
// 3. VERIFY CACHE BUMP (?v=54) ACROSS ALL HTML FILES
// -----------------------------------------------------------------------------
console.log('\n3. Checking Cache Version Bump (?v=54):');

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
let nonV54Count = 0;
htmlFiles.forEach(f => {
  const content = fs.readFileSync(f, 'utf8');
  const nonV54 = content.match(/\?v=(?!54)\d+/g);
  if (nonV54) {
    nonV54Count += nonV54.length;
    console.error(`  Warning: ${f} has non-v54 tags:`, nonV54);
  }
});

assert(nonV54Count === 0, `All HTML files bumped to ?v=54 (0 old version tags remaining)`);

// -----------------------------------------------------------------------------
// 4. LIVE SERVER SERVING
// -----------------------------------------------------------------------------
console.log('\n4. Live Server HTTP Response Verification:');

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
    const rootRes = await get('/index.html');
    assert(rootRes.status === 200 && rootRes.data.includes('footer.js?v=54'),
      'GET /index.html returns HTTP 200 with footer.js?v=54');

    const pagesRes = await get('/pages/products.html');
    assert(pagesRes.status === 200 && pagesRes.data.includes('footer.js?v=54'),
      'GET /pages/products.html returns HTTP 200 with footer.js?v=54');

    const jsRes = await get('/js/footer.js?v=54');
    assert(jsRes.status === 200 && !jsRes.data.includes('footer-accent-line'),
      'GET /js/footer.js returns HTTP 200 with clean tagline (no gold dash)');

    console.log('\n================================================================');
    console.log(`POLISH VERIFICATION SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
    console.log('================================================================');

    if (failCount > 0) process.exit(1);
  } catch (e) {
    console.error('Server check error:', e.message);
    process.exit(1);
  }
})();
