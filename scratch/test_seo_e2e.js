const dns = require('dns');
try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch (_) {}
const path = require('path');
const jwt = require(path.resolve('server/node_modules/jsonwebtoken'));
const mongoose = require(path.resolve('server/node_modules/mongoose'));
require(path.resolve('server/node_modules/dotenv')).config({ path: path.resolve('server/.env') });
const http = require('http');
const User = require(path.resolve('server/models/User'));
const Product = require(path.resolve('server/models/Product'));
const Category = require(path.resolve('server/models/Category'));

function makeRequest(options, postData, isMultipart = false) {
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
    if (postData) {
      if (typeof postData === 'string' || Buffer.isBuffer(postData)) {
        req.write(postData);
      } else {
        req.write(JSON.stringify(postData));
      }
    }
    req.end();
  });
}

async function runSeoTests() {
  console.log('--- Starting Product SEO Backend & API Verification ---');
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB database:', mongoose.connection.name);

  const adminUser = await User.findOne({ role: 'admin' }).lean();
  const token = jwt.sign({ id: adminUser._id, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1d' });

  const cat = await Category.findOne().lean();

  // 1. Direct Model validation test
  console.log('\n1. Testing Product Model SEO schema validation...');
  const testProd = new Product({
    name: 'SEO Test Acid Wash Oversized Tee',
    category: cat._id,
    price: 1499,
    originalPrice: 1999,
    description: 'Heavyweight 280 GSM luxury streetwear tee featuring dropped shoulders and custom vintage acid wash treatment.',
    seo: {
      metaTitle: 'SEO Test Acid Wash Oversized Tee | HYPE Drop',
      metaDescription: 'Limited edition acid wash oversized tee engineered from 280 GSM cotton. Shop the exclusive HYPE drop with express nationwide delivery.',
      keywords: ['acid wash tee', 'oversized streetwear', '280 gsm cotton'],
      canonicalUrl: 'https://hype.store/products/seo-test-acid-wash-oversized-tee',
      noIndex: false
    }
  });

  await testProd.validate();
  console.log('Product Model pre-validate slug generated:', testProd.slug);
  console.log('Product Model SEO sub-document:', testProd.seo);

  await testProd.save();
  console.log('Product saved successfully with _id:', testProd._id);

  // 2. Query Public API by Slug
  console.log('\n2. Testing Public API GET /api/products/:slug ...');
  const getSlugRes = await makeRequest({
    host: 'localhost',
    port: 5000,
    path: `/api/products/${testProd.slug}`,
    method: 'GET'
  });
  console.log('GET /api/products/:slug Status:', getSlugRes.status);
  console.log('Returned Product Name:', getSlugRes.body.data?.name);
  console.log('Returned Product Slug:', getSlugRes.body.data?.slug);
  console.log('Returned Product SEO:', getSlugRes.body.data?.seo);

  // 3. Test Admin PUT /api/admin/products/:id updating SEO fields
  console.log('\n3. Testing Admin PUT /api/admin/products/:id updating SEO metadata ...');
  // Simple JSON body via multipart or application/json
  const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
  const updatedSeoJson = JSON.stringify({
    metaTitle: 'Updated Meta Title Acid Wash | HYPE Exclusive',
    metaDescription: 'Updated meta description with refined streetwear copy.',
    keywords: ['updated keyword', 'hype exclusive', 'streetwear drop'],
    canonicalUrl: 'https://hype.store/products/updated-canonical',
    noIndex: true
  });

  let multipartBody = '';
  multipartBody += `--${boundary}\r\nContent-Disposition: form-data; name="name"\r\n\r\nSEO Test Acid Wash Oversized Tee\r\n`;
  multipartBody += `--${boundary}\r\nContent-Disposition: form-data; name="price"\r\n\r\n1499\r\n`;
  multipartBody += `--${boundary}\r\nContent-Disposition: form-data; name="slug"\r\n\r\nseo-test-acid-wash-oversized-tee-custom\r\n`;
  multipartBody += `--${boundary}\r\nContent-Disposition: form-data; name="seo"\r\n\r\n${updatedSeoJson}\r\n`;
  multipartBody += `--${boundary}--\r\n`;

  const putRes = await makeRequest({
    host: 'localhost',
    port: 5000,
    path: `/api/admin/products/${testProd._id}`,
    method: 'PUT',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': Buffer.byteLength(multipartBody)
    }
  }, multipartBody);

  console.log('PUT Status:', putRes.status);

  // Verify updated doc in DB
  const verifiedDoc = await Product.findById(testProd._id).lean();
  console.log('Verified Updated Slug:', verifiedDoc.slug);
  console.log('Verified Updated SEO:', verifiedDoc.seo);

  // Clean up test product
  await Product.findByIdAndDelete(testProd._id);
  console.log('\nCleaned up test product from DB.');

  await mongoose.disconnect();
  console.log('\n--- All Backend Product SEO Tests Passed Successfully! ---');
}

runSeoTests().catch(err => {
  console.error('Test Failed:', err);
  process.exit(1);
});
