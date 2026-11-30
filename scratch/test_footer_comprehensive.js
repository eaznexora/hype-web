const fs = require('fs');
const path = require('path');
const http = require('http');

console.log('================================================================');
console.log('    HYPE STOREFRONT FOOTER COMPREHENSIVE VERIFICATION SUITE     ');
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
// 1. JS COMPONENT (js/footer.js) CODE & STRUCTURE ANALYSIS
// -----------------------------------------------------------------------------
console.log('1. Verifying js/footer.js Component Structure & Content:');
const footerJsPath = path.resolve('js/footer.js');
assert(fs.existsSync(footerJsPath), 'js/footer.js exists');
const footerJs = fs.readFileSync(footerJsPath, 'utf8');

assert(footerJs.includes("const isPagesDir = typeof window !== 'undefined' && window.location && window.location.pathname.includes('/pages/');"),
  'Dynamic path prefix resolution for root vs /pages/ is present');

assert(footerJs.includes('tapered-line-horizontal footer-top-line'),
  'Top tapered horizontal divider line rendered');

assert(footerJs.includes('tapered-line-horizontal footer-bottom-line'),
  'Bottom tapered horizontal divider line rendered');

assert(footerJs.includes('tapered-line-vertical desktop-divider'),
  'Desktop tapered vertical column dividers rendered');

assert(footerJs.includes('tapered-line-vertical mobile-links-divider'),
  'Mobile 3-column tapered vertical dividers rendered');

assert(footerJs.includes('tapered-flank-line'),
  'Mobile social header tapered flanking lines rendered');

// Verify columns
assert(footerJs.includes('footer-col-brand') && footerJs.includes('footer-newsletter-box'),
  'Brand logo and newsletter subscription form in Column 1');

assert(footerJs.includes('SHOP') && footerJs.includes('New Arrivals') && footerJs.includes('Sneakers'),
  'SHOP column rendered with catalog links');

assert(footerJs.includes('HELP') && footerJs.includes('Contact Us') && footerJs.includes('Size Guide'),
  'HELP column rendered with support links');

assert(footerJs.includes('ABOUT') && footerJs.includes('Privacy Policy') && footerJs.includes('Terms &amp; Conditions'),
  'ABOUT column rendered with legal links');

assert(!footerJs.includes('Our Story'),
  'Strictly NO "Our Story" in footer links');

// Verify social buttons & wrapping
assert(footerJs.includes('FOLLOW THE HYPE') &&
       footerJs.includes('aria-label="Instagram"') &&
       footerJs.includes('aria-label="Facebook"') &&
       footerJs.includes('aria-label="TikTok"') &&
       footerJs.includes('aria-label="YouTube"'),
  'All 4 social icons present (Instagram, Facebook, TikTok, YouTube)');

// Verify credit & NO payment icons
assert(footerJs.includes('CRAFTED BY') && footerJs.includes('https://eaznexora.com') && footerJs.includes('EAZ NEXORA'),
  '"CRAFTED BY EAZ NEXORA" credit linking to https://eaznexora.com');

assert(!footerJs.includes('visa-badge') && !footerJs.includes('mastercard') && !footerJs.includes('apple-pay') && !footerJs.includes('upi-badge'),
  'Zero payment badges present (VISA, Mastercard, Apple Pay, UPI completely removed)');

// Verify modals
assert(footerJs.includes('MODAL_CONTENT') &&
       footerJs.includes('contact:') &&
       footerJs.includes('faqs:') &&
       footerJs.includes('shipping:') &&
       footerJs.includes('sizeguide:') &&
       footerJs.includes('privacy:') &&
       footerJs.includes('terms:'),
  'All 6 informational modal templates registered');

// Verify mounting logic
assert(footerJs.includes("document.getElementById('hypeFooterMount')"),
  'Mounts cleanly into #hypeFooterMount container with auto-mount fallback');

// -----------------------------------------------------------------------------
// 2. CSS STYLING (css/pages/style.css) ANALYSIS
// -----------------------------------------------------------------------------
console.log('\n2. Verifying css/pages/style.css Styling Rules:');
const cssPath = path.resolve('css/pages/style.css');
const css = fs.readFileSync(cssPath, 'utf8');

assert(css.includes('.hype-footer {') &&
       css.includes('background: transparent !important;') &&
       css.includes('border: none !important;') &&
       css.includes('box-shadow: none !important;'),
  '.hype-footer background is transparent with zero box-shadow or border');

assert(css.includes('.hype-footer::before,\n.hype-footer::after {\n  display: none !important;\n}'),
  '.hype-footer glow pseudo-elements (::before, ::after) are disabled (display: none !important)');

assert(css.includes('.tapered-line-horizontal {') &&
       css.includes('clip-path: polygon(0% 50%, 50% 0%, 100% 50%, 50% 100%);'),
  '.tapered-line-horizontal has diamond/lens clip-path tapering to 0px at ends');

assert(css.includes('.tapered-line-vertical {') &&
       css.includes('clip-path: polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%);'),
  '.tapered-line-vertical has diamond/lens clip-path tapering to 0px at top/bottom');

assert(css.includes('.tapered-flank-line {') &&
       css.includes('clip-path: polygon(0% 50%, 50% 0%, 100% 50%, 50% 100%);'),
  '.tapered-flank-line has diamond/lens clip-path for mobile social flanks');

assert(css.includes('.footer-social-row {') &&
       css.includes('flex-wrap: nowrap !important;'),
  '.footer-social-row enforces flex-wrap: nowrap !important');

assert(css.includes('.footer-credit-box {') && css.includes('.footer-credit-link {') && css.includes('#E8C58E'),
  '.footer-credit-box and gold .footer-credit-link (#E8C58E) styled');

assert(css.includes('body:not(.left-handed-mode) .hype-footer.standalone-footer') &&
       css.includes('.left-handed-mode .hype-footer.standalone-footer'),
  'Mobile railing clearance rules support both right-handed and left-handed modes');

// -----------------------------------------------------------------------------
// 3. STOREFRONT HTML FILES (12 files)
// -----------------------------------------------------------------------------
console.log('\n3. Verifying All 12 Storefront HTML Pages:');
const storefrontFiles = [
  'index.html', 'categories.html', 'products.html', 'profile.html', 'checkout.html', 'login.html',
  'pages/index.html', 'pages/categories.html', 'pages/products.html', 'pages/profile.html', 'pages/checkout.html', 'pages/login.html'
];

storefrontFiles.forEach(f => {
  const content = fs.readFileSync(path.resolve(f), 'utf8');
  const hasMount = content.includes('id="hypeFooterMount"');
  const hasScript = content.includes('footer.js?v=53');
  const hasStaticFooter = content.includes('<footer class="hype-footer"');

  assert(hasMount && hasScript && !hasStaticFooter,
    `${f}: has #hypeFooterMount, loads footer.js?v=53, no hardcoded footer`);
});

// -----------------------------------------------------------------------------
// 4. CACHE VERSION BUMP TO v=53 (Across all project HTML files)
// -----------------------------------------------------------------------------
console.log('\n4. Verifying Cache Version Bump to v=53:');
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

const allHtml = findHtmlFiles('.');
let oldVersionsFound = 0;
allHtml.forEach(f => {
  const c = fs.readFileSync(f, 'utf8');
  const oldMatches = c.match(/\?v=(?!53)\d+/g);
  if (oldMatches) {
    oldVersionsFound += oldMatches.length;
    console.error(`  Warning: ${f} has old version tags:`, oldMatches);
  }
});
assert(oldVersionsFound === 0, `All HTML files updated to ?v=53 (old tags remaining: ${oldVersionsFound})`);

// -----------------------------------------------------------------------------
// 5. LIVE SERVER & API VERIFICATION
// -----------------------------------------------------------------------------
console.log('\n5. Verifying Live Node Server & Public Endpoints:');

function makeRequest(options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, data }));
    });
    req.on('error', err => reject(err));
    if (postData) req.write(postData);
    req.end();
  });
}

(async function() {
  try {
    // 5.1 Static file serving
    const resRoot = await makeRequest({ hostname: 'localhost', port: 5000, path: '/index.html', method: 'GET' });
    assert(resRoot.status === 200, 'GET /index.html returns HTTP 200');

    const resPages = await makeRequest({ hostname: 'localhost', port: 5000, path: '/pages/checkout.html', method: 'GET' });
    assert(resPages.status === 200, 'GET /pages/checkout.html returns HTTP 200');

    const resJs = await makeRequest({ hostname: 'localhost', port: 5000, path: '/js/footer.js', method: 'GET' });
    assert(resJs.status === 200 && resJs.data.includes('hypeFooterMount'), 'GET /js/footer.js returns HTTP 200 with footer component');

    // 5.2 Newsletter Subscription API
    const subEmail = `drop_vip_${Date.now()}@hypeclub.com`;
    const resSub = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/newsletter/subscribe',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ email: subEmail }));

    const subJson = JSON.parse(resSub.data);
    assert(resSub.status === 201 && subJson.success === true,
      `POST /api/newsletter/subscribe successfully subscribed (${subEmail})`);

    // 5.3 Duplicate Newsletter Subscription API
    const resSubDup = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/newsletter/subscribe',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ email: subEmail }));

    const subDupJson = JSON.parse(resSubDup.data);
    assert(resSubDup.status === 200 && subDupJson.alreadySubscribed === true,
      'POST /api/newsletter/subscribe handles duplicate email gracefully with alreadySubscribed: true');

    // 5.4 Contact Inquiry API
    const resInq = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/contact/inquiry',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({
      name: 'Elena Rostova',
      email: 'elena@voguehype.com',
      phone: '+91 98765 43210',
      subject: 'Collaboration Inquiry',
      message: 'Interested in partnering for the Winter 2026 drop.'
    }));

    const inqJson = JSON.parse(resInq.data);
    assert(resInq.status === 201 && inqJson.success === true && inqJson.inquiryId,
      `POST /api/contact/inquiry successfully recorded inquiry with ID: ${inqJson.inquiryId}`);

    console.log('\n================================================================');
    console.log(`VERIFICATION SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
    console.log('================================================================');

    if (failCount > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error('Server request failed:', err.message);
    process.exit(1);
  }
})();
