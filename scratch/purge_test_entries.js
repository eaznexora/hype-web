const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_) {}
const path = require('path');
const mongoose = require(path.resolve('server/node_modules/mongoose'));
require(path.resolve('server/node_modules/dotenv')).config({ path: path.resolve('server/.env') });

const Inquiry = require(path.resolve('server/models/Inquiry'));
const Subscriber = require(path.resolve('server/models/Subscriber'));

async function purge() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to DB:', mongoose.connection.name);

  // Criteria for test records
  const testEmailRegex = /^(verify_|guest_|inquiry_|reg_vip_|test_|bot@|elena@|drop_vip_)/i;
  const testNames = ['Ananya Roy', 'Kabir Singhania', 'Verification Bot', 'Elena Rostova', 'Aryan Sharma'];

  const inqBefore = await Inquiry.countDocuments();
  const subBefore = await Subscriber.countDocuments();
  console.log(`Before: Inquiries = ${inqBefore}, Subscribers = ${subBefore}`);

  // Delete test inquiries
  const delInq = await Inquiry.deleteMany({
    $or: [
      { email: testEmailRegex },
      { name: { $in: testNames } },
      { subject: /verification|drop inquiry|order tracking/i }
    ]
  });
  console.log(`Deleted ${delInq.deletedCount} test inquiry records.`);

  // Delete test subscribers
  const delSub = await Subscriber.deleteMany({
    $or: [
      { email: testEmailRegex },
      { name: { $in: testNames } }
    ]
  });
  console.log(`Deleted ${delSub.deletedCount} test subscriber records.`);

  const inqAfter = await Inquiry.countDocuments();
  const subAfter = await Subscriber.countDocuments();
  console.log(`After: Inquiries = ${inqAfter}, Subscribers = ${subAfter}`);

  // List remaining
  const remainingInq = await Inquiry.find().lean();
  console.log('Remaining Inquiries:', remainingInq.map(i => ({ email: i.email, name: i.name, type: i.type })));

  const remainingSub = await Subscriber.find().lean();
  console.log('Remaining Subscribers:', remainingSub.map(s => ({ email: s.email, name: s.name })));

  await mongoose.disconnect();
  console.log('Done!');
}

purge().catch(err => {
  console.error('Purge error:', err);
  process.exit(1);
});
