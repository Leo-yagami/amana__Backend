const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function run() {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 30000, family: 4 });
  const Donor = require('../models/Donors');

  console.log('Testing Donor.aggregate limit 100...');
  console.time('Donor.aggregate limit 100');
  const res = await Donor.aggregate([
    { $match: { isDeleted: { $ne: true } } },
    { $facet: {
        metadata: [{ $count: 'total' }],
        data: [{ $sort: { registeredAt: -1 } }, { $skip: 0 }, { $limit: 100 }]
      }
    }
  ]);
  console.timeEnd('Donor.aggregate limit 100');
  console.log('Records returned:', res[0]?.data?.length);

  // Compare with a projected/lean query for dropdown selection:
  console.log('\nTesting Donor.find projected (_id, name, donorCode)...');
  console.time('Donor.find projected');
  const quick = await Donor.find({ isDeleted: { $ne: true } })
    .select('_id name donorCode')
    .sort({ name: 1 })
    .limit(100)
    .lean();
  console.timeEnd('Donor.find projected');
  console.log('Records returned:', quick.length);

  await mongoose.disconnect();
}

run().catch(console.error);
