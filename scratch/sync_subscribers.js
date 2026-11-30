const dns = require('dns');
try { dns.setServers(['8.8.8.8', '1.1.1.1']); } catch (_) {}
const path = require('path');
const mongoose = require(path.resolve('server/node_modules/mongoose'));
require(path.resolve('server/node_modules/dotenv')).config({ path: path.resolve('server/.env') });

const Inquiry = require(path.resolve('server/models/Inquiry'));
const Subscriber = require(path.resolve('server/models/Subscriber'));
const User = require(path.resolve('server/models/User'));
const Order = require(path.resolve('server/models/Order'));

async function sync() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to DB:', mongoose.connection.name);

  // Remove any legacy contact inquiries so the feed is 100% newsletter only
  const delContacts = await Inquiry.deleteMany({ type: { $ne: 'newsletter' } });
  console.log(`Purged ${delContacts.deletedCount} non-newsletter inquiries.`);

  // Get all subscribers
  const subs = await Subscriber.find().lean();
  console.log(`Found ${subs.length} subscribers.`);

  for (const s of subs) {
    const email = s.email.toLowerCase().trim();
    const user = await User.findOne({ email }).lean();
    const isRegisteredUser = !!user;

    const orders = await Order.find({
      $or: [
        ...(user ? [{ userId: user._id }] : []),
        { 'customer.email': email }
      ]
    }).lean();

    const ordersCount = orders.length;
    const totalSpent = orders.reduce((sum, o) => sum + (o.total || o.totalAmount || 0), 0);

    let savedAddress = { line1: '', line2: '', city: '', state: '', pincode: '' };
    if (user && Array.isArray(user.addresses) && user.addresses.length > 0) {
      const def = user.addresses.find(a => a.isDefault) || user.addresses[0];
      if (def) {
        savedAddress = {
          line1: def.line1 || '',
          line2: def.line2 || '',
          city: def.city || '',
          state: def.state || '',
          pincode: def.pincode || ''
        };
      }
    } else if (orders.length > 0 && orders[0].shippingAddress) {
      const sa = orders[0].shippingAddress;
      savedAddress = {
        line1: sa.line1 || '',
        line2: sa.line2 || '',
        city: sa.city || '',
        state: sa.state || '',
        pincode: sa.pincode || ''
      };
    }

    const name = (user && user.name) || s.name || (isRegisteredUser ? 'Registered Customer' : 'Newsletter Subscriber');
    const phone = (user && user.phone) || s.phone || '';

    // Upsert inquiry
    let inq = await Inquiry.findOne({ email, type: 'newsletter' });
    if (!inq) {
      inq = new Inquiry({
        type: 'newsletter',
        email,
        name,
        phone,
        subject: 'Newsletter Signup',
        message: 'Subscribed via Footer Stay in the Loop',
        source: 'Newsletter Signup',
        status: 'unread',
        isRegisteredUser,
        userId: user ? user._id : null,
        savedAddress,
        ordersCount,
        totalSpent,
        createdAt: s.subscribedAt || s.createdAt || new Date()
      });
      await inq.save();
      console.log(`Created newsletter inquiry for ${email}`);
    } else {
      inq.isRegisteredUser = isRegisteredUser;
      if (user) inq.userId = user._id;
      inq.name = name;
      inq.phone = phone;
      inq.savedAddress = savedAddress;
      inq.ordersCount = ordersCount;
      inq.totalSpent = totalSpent;
      await inq.save();
      console.log(`Updated newsletter inquiry for ${email}`);
    }
  }

  const finalInqs = await Inquiry.find().lean();
  console.log(`Final Newsletter Inquiries count: ${finalInqs.length}`);
  console.log(finalInqs.map(i => ({ email: i.email, name: i.name, isRegisteredUser: i.isRegisteredUser })));

  await mongoose.disconnect();
}

sync().catch(err => {
  console.error(err);
  process.exit(1);
});
