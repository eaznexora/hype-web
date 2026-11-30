const path = require('path');
const mongoose = require(path.resolve('server/node_modules/mongoose'));
require(path.resolve('server/node_modules/dotenv')).config({ path: path.resolve('server/.env') });

async function check() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to DB:', mongoose.connection.name);
  const Inquiry = require('./server/models/Inquiry');
  const Subscriber = require('./server/models/Subscriber');
  const inqCount = await Inquiry.countDocuments();
  const subCount = await Subscriber.countDocuments();
  console.log('Inquiry count:', inqCount, 'Subscriber count:', subCount);
  const samples = await Inquiry.find().limit(3).lean();
  console.log('Inquiry samples:', samples);
  await mongoose.disconnect();
}
check();
