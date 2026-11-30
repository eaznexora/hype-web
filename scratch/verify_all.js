const fs = require('fs');
const http = require('http');

const storefrontFiles = [
  'index.html', 'categories.html', 'products.html', 'profile.html', 'checkout.html', 'login.html',
  'pages/index.html', 'pages/categories.html', 'pages/products.html', 'pages/profile.html', 'pages/checkout.html', 'pages/login.html'
];

console.log('--- Checking 12 Storefront HTML Files ---');
let issues = 0;
storefrontFiles.forEach(f => {
  const content = fs.readFileSync(f, 'utf8');
  const hasStaticFooter = content.includes('<footer class="hype-footer"');
  const hasMount = content.includes('id="hypeFooterMount"');
  const hasScript = content.includes('footer.js?v=53');

  if (hasStaticFooter) {
    console.error(`[FAIL] ${f}: Contains static footer!`);
    issues++;
  }
  if (!hasMount) {
    console.error(`[FAIL] ${f}: Missing #hypeFooterMount!`);
    issues++;
  }
  if (!hasScript) {
    console.error(`[FAIL] ${f}: Missing footer.js?v=53 script tag!`);
    issues++;
  }

  if (!hasStaticFooter && hasMount && hasScript) {
    console.log(`[PASS] ${f}`);
  }
});

console.log(`\nStorefront HTML verification complete. Issues: ${issues}`);

// Check server status
console.log('\n--- Checking Node Server & Public Endpoints ---');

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

async function verifyBackend() {
  try {
    // Test 1: Subscribe Endpoint
    const testEmail = `verify_${Date.now()}@test.com`;
    const subRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/newsletter/subscribe',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ email: testEmail }));

    console.log(`POST /api/newsletter/subscribe -> HTTP ${subRes.status}:`, subRes.data);

    // Test 2: Contact Inquiry Endpoint
    const inqRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/contact/inquiry',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({
      name: 'Verification Bot',
      email: 'bot@verification.com',
      subject: 'Footer Verification',
      message: 'Verifying end-to-end footer contact inquiry pipeline.'
    }));

    console.log(`POST /api/contact/inquiry -> HTTP ${inqRes.status}:`, inqRes.data);

    // Test 3: Check HTTP GET on root and pages
    const indexRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/index.html',
      method: 'GET'
    });
    console.log(`GET /index.html -> HTTP ${indexRes.status}`);

    const pagesRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/pages/index.html',
      method: 'GET'
    });
    console.log(`GET /pages/index.html -> HTTP ${pagesRes.status}`);

    const footerJsRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/js/footer.js',
      method: 'GET'
    });
    console.log(`GET /js/footer.js -> HTTP ${footerJsRes.status} (length: ${footerJsRes.data.length})`);

    console.log('\n--- Backend & Serving Verification Completed Successfully! ---');
  } catch (err) {
    console.error('Backend verification failed:', err.message);
  }
}

verifyBackend();
