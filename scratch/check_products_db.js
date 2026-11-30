const dns = require('dns');
try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch (_) {}
const path = require('path');
const mongoose = require(path.resolve('server/node_modules/mongoose'));
require(path.resolve('server/node_modules/dotenv')).config({ path: path.resolve('server/.env') });

async function check() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to DB:', mongoose.connection.name);
  const Product = require(path.resolve('server/models/Product'));
  const prods = await Product.find().select('name slug seo images description').lean();
  console.log('Total Products in hype-ecommerce:', prods.length);
  console.log('Sample 3 Products:', JSON.stringify(prods.slice(0, 3), null, 2));
  await mongoose.disconnect();
}
check();
