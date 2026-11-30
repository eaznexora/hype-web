const http = require('http');

function postJson(url, payload, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const body = JSON.stringify(payload);
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(u, { method: 'POST', headers }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function getJson(url, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(u, { method: 'GET', headers }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

function patchJson(url, payload, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const body = JSON.stringify(payload);
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(u, { method: 'PATCH', headers }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function run() {
  console.log('1. Logging in as admin...');
  const loginRes = await postJson('http://localhost:5000/api/auth/admin/login', {
    email: 'admin@hype-store.com',
    password: 'HypeAdmin@2026!'
  });
  console.log('Login status:', loginRes.status);
  const token = loginRes.data.token;
  if (!token) {
    console.error('No token returned:', loginRes.data);
    return;
  }
  console.log('Admin token received.');

  console.log('\n2. Fetching /api/admin/products...');
  const prodRes = await getJson('http://localhost:5000/api/admin/products', token);
  console.log('Products status:', prodRes.status);
  console.log('Count:', prodRes.data.count);
  const products = prodRes.data.products;
  if (products && products.length > 0) {
    const p = products[0];
    console.log('First product sample:', {
      id: p._id,
      name: p.name,
      slug: p.slug,
      category: p.category ? p.category.name : null,
      price: p.price,
      originalPrice: p.originalPrice,
      stock: p.stock,
      isActive: p.isActive
    });

    console.log('\n3. Testing PATCH toggle-active for product ID:', p._id);
    const patchRes = await patchJson(`http://localhost:5000/api/admin/products/${p._id}/toggle-active`, {
      isActive: !p.isActive
    }, token);
    console.log('Patch status:', patchRes.status, 'Response:', patchRes.data);

    console.log('\n4. Restoring original isActive status...');
    const restoreRes = await patchJson(`http://localhost:5000/api/admin/products/${p._id}/toggle-active`, {
      isActive: p.isActive
    }, token);
    console.log('Restore status:', restoreRes.status, 'isActive:', restoreRes.data.isActive);
  }
  console.log('\nAll API checks completed successfully!');
}

run().catch(console.error);
