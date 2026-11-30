const dns = require('dns');
try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch (_) {}
const path = require('path');
const jwt = require(path.resolve('server/node_modules/jsonwebtoken'));
const mongoose = require(path.resolve('server/node_modules/mongoose'));
require(path.resolve('server/node_modules/dotenv')).config({ path: path.resolve('server/.env') });
const http = require('http');
const User = require(path.resolve('server/models/User'));

async function test() {
  await mongoose.connect(process.env.MONGODB_URI);
  const adminUser = await User.findOne({ role: 'admin' }).lean();
  console.log('Found Admin User:', adminUser.email, adminUser._id);

  const token = jwt.sign({ id: adminUser._id, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1d' });

  const req = http.request({
    host: 'localhost',
    port: 5000,
    path: '/api/admin/inquiries',
    headers: { Authorization: 'Bearer ' + token }
  }, res => {
    let data = '';
    res.on('data', c => data += c);
    res.on('end', async () => {
      console.log('STATUS:', res.statusCode);
      console.log('RESPONSE:', JSON.stringify(JSON.parse(data), null, 2));
      await mongoose.disconnect();
    });
  });
  req.end();
}
test();
