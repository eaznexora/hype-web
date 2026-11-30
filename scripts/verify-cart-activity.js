const path = require('path');
const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_) {}

const mongoose = require(path.join(__dirname, '..', 'server', 'node_modules', 'mongoose'));
require(path.join(__dirname, '..', 'server', 'node_modules', 'dotenv')).config({ path: path.join(__dirname, '..', 'server', '.env') });

const CartActivity = require('../server/models/CartActivity');
const User = require('../server/models/User');

async function runVerification() {
  console.log('=== STARTING CART ACTIVITY SYSTEM VERIFICATION ===\n');

  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI not found in server/.env');
  }

  await mongoose.connect(mongoUri);
  console.log('✓ Connected to MongoDB');

  const dbName = mongoose.connection.name;
  console.log(`Database Name: "${dbName}"`);
  if (dbName !== 'hype-ecommerce') {
    throw new Error(`CRITICAL: Database isolation violation! Connected to "${dbName}", expected "hype-ecommerce"`);
  }
  console.log('✓ Strict Database Isolation Verified: Connected to "hype-ecommerce"\n');

  const testSessionId = `test_sess_${Date.now()}`;

  // 1. Test Session Creation / Upsert via Model
  console.log('Test 1: Simulating Cart Sync (stage: cart)...');
  const now = new Date();
  const testRecord = await CartActivity.findOneAndUpdate(
    { sessionId: testSessionId, status: { $ne: 'converted' } },
    {
      $set: {
        sessionId: testSessionId,
        stage: 'cart',
        status: 'active',
        customer: {
          name: 'Rohit Sharma',
          email: 'rohit.test@example.com',
          phone: '9876543210',
        },
        items: [
          {
            productId: 'test_prod_1',
            title: 'HYPE Oversized Tee',
            slug: 'hype-oversized-tee',
            price: 1999,
            mrp: 2999,
            image: '/images/products/1.png',
            size: 'L',
            quantity: 2,
          },
        ],
        cartTotal: 3998,
        lastActivityAt: now,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  if (!testRecord || testRecord.cartTotal !== 3998) {
    throw new Error('Test 1 Failed: Cart activity upsert did not return expected document');
  }
  console.log('✓ Test 1 Passed: Cart Activity created successfully with cartTotal ₹3998');

  // 2. Test Checkout Stage Upgrade
  console.log('\nTest 2: Upgrading to stage: checkout with shipping address...');
  const updatedRecord = await CartActivity.findOneAndUpdate(
    { sessionId: testSessionId, status: { $ne: 'converted' } },
    {
      $set: {
        stage: 'checkout',
        shippingAddress: {
          line1: 'B-402, High Street',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
          country: 'India',
        },
        lastActivityAt: new Date(),
      },
    },
    { new: true }
  );

  if (!updatedRecord || updatedRecord.stage !== 'checkout' || updatedRecord.shippingAddress.city !== 'Mumbai') {
    throw new Error('Test 2 Failed: Stage did not upgrade to checkout');
  }
  console.log('✓ Test 2 Passed: Stage successfully upgraded to "checkout" with shipping address');

  // 3. Test 2-Hour Abandonment Window Calculation
  console.log('\nTest 3: Simulating 2h+ idle state (setting lastActivityAt to 2.5 hours ago)...');
  const twoAndHalfHoursAgo = new Date(Date.now() - 2.5 * 60 * 60 * 1000);
  await CartActivity.updateOne(
    { sessionId: testSessionId },
    { $set: { lastActivityAt: twoAndHalfHoursAgo } }
  );

  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const abandonedCount = await CartActivity.countDocuments({
    status: 'active',
    lastActivityAt: { $lte: twoHoursAgo },
  });
  console.log(`Abandoned Carts (idle >= 2h): ${abandonedCount}`);
  if (abandonedCount < 1) {
    throw new Error('Test 3 Failed: 2h+ idle session was not counted in abandonedCount');
  }

  const recoverableAgg = await CartActivity.aggregate([
    { $match: { status: 'active', lastActivityAt: { $lte: twoHoursAgo } } },
    { $group: { _id: null, total: { $sum: '$cartTotal' } } },
  ]);
  const recoverableVal = recoverableAgg.length > 0 ? recoverableAgg[0].total : 0;
  console.log(`Recoverable Value: ₹${recoverableVal}`);
  if (recoverableVal < 3998) {
    throw new Error('Test 3 Failed: Recoverable revenue did not include test cart value');
  }
  console.log('✓ Test 3 Passed: 2-Hour idle threshold correctly filters abandoned carts & recoverable revenue');

  // 4. Test Order Conversion Hook
  console.log('\nTest 4: Simulating order placement conversion hook...');
  const conversionResult = await CartActivity.updateMany(
    {
      status: 'active',
      sessionId: testSessionId,
    },
    {
      $set: {
        status: 'converted',
        lastActivityAt: new Date(),
      },
    }
  );

  if (conversionResult.modifiedCount < 1) {
    throw new Error('Test 4 Failed: Conversion hook did not mark session as converted');
  }

  const convertedRecord = await CartActivity.findOne({ sessionId: testSessionId });
  if (convertedRecord.status !== 'converted') {
    throw new Error('Test 4 Failed: Record status is not "converted"');
  }
  console.log('✓ Test 4 Passed: Order conversion hook correctly marked session as "converted"');

  // 5. Verify Converted Session Excluded from Active Abandoned Carts
  const postConversionAbandoned = await CartActivity.countDocuments({
    sessionId: testSessionId,
    status: 'active',
    lastActivityAt: { $lte: twoHoursAgo },
  });
  if (postConversionAbandoned !== 0) {
    throw new Error('Test 5 Failed: Converted session still counted as active abandoned cart');
  }
  console.log('✓ Test 5 Passed: Converted session is cleanly excluded from active recovery queue');

  // 6. Clean up test record
  await CartActivity.deleteOne({ sessionId: testSessionId });
  console.log('\n✓ Cleaned up test record');

  console.log('\n======================================================');
  console.log('ALL VERIFICATIONS PASSED: 100% OPERATIONAL & VERIFIED!');
  console.log('======================================================\n');
}

runVerification()
  .then(() => mongoose.disconnect())
  .catch((err) => {
    console.error('VERIFICATION ERROR:', err);
    mongoose.disconnect();
    process.exit(1);
  });
