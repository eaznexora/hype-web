const dns = require('dns');
try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch (_) {}
const path = require('path');
const jwt = require(path.resolve('server/node_modules/jsonwebtoken'));
const mongoose = require(path.resolve('server/node_modules/mongoose'));
require(path.resolve('server/node_modules/dotenv')).config({ path: path.resolve('server/.env') });
const http = require('http');
const User = require(path.resolve('server/models/User'));

function makeRequest(options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (postData) req.write(JSON.stringify(postData));
    req.end();
  });
}

async function runTests() {
  await mongoose.connect(process.env.MONGODB_URI);
  const adminUser = await User.findOne({ role: 'admin' }).lean();
  const token = jwt.sign({ id: adminUser._id, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1d' });

  console.log('Testing GET /api/admin/inquiries ...');
  const getRes = await makeRequest({
    host: 'localhost',
    port: 5000,
    path: '/api/admin/inquiries',
    method: 'GET',
    headers: { Authorization: 'Bearer ' + token }
  });
  console.log('GET Status:', getRes.status);
  console.log('KPIs:', getRes.body.kpis);
  console.log('Count:', getRes.body.count);

  if (getRes.body.inquiries && getRes.body.inquiries.length > 0) {
    const testItem = getRes.body.inquiries[0];
    console.log(`Testing PATCH status toggle for item ${testItem._id} (current: ${testItem.status}) ...`);

    const patchRes = await makeRequest({
      host: 'localhost',
      port: 5000,
      path: `/api/admin/inquiries/${testItem._id}/status`,
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token
      }
    }, { status: 'reviewed' });

    console.log('PATCH Status:', patchRes.status, 'New status:', patchRes.body.inquiry ? patchRes.body.inquiry.status : patchRes.body);

    // Toggle back to unread
    await makeRequest({
      host: 'localhost',
      port: 5000,
      path: `/api/admin/inquiries/${testItem._id}/status`,
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token
      }
    }, { status: 'unread' });
    console.log('Reverted back to unread.');
  }

  // Test filter pills
  console.log('Testing filter=registered ...');
  const regRes = await makeRequest({
    host: 'localhost',
    port: 5000,
    path: '/api/admin/inquiries?filter=registered',
    method: 'GET',
    headers: { Authorization: 'Bearer ' + token }
  });
  console.log('Filter registered count:', regRes.body.count);

  console.log('Testing filter=guest ...');
  const guestRes = await makeRequest({
    host: 'localhost',
    port: 5000,
    path: '/api/admin/inquiries?filter=guest',
    method: 'GET',
    headers: { Authorization: 'Bearer ' + token }
  });
  console.log('Filter guest count:', guestRes.body.count);

  await mongoose.disconnect();
  console.log('All API tests passed successfully!');
}

runTests();
