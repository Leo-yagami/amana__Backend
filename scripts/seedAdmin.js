const mongoose = require('mongoose');
require('dotenv').config({ path: '../.env' });
const User = require('../models/User');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/amana_charity';

async function migrateUsers() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB');

    // 1. Set all current users to 'admin' role
    const updateResult = await User.updateMany(
      { role: { $exists: false } },
      { $set: { role: 'admin', isActive: true, permissions: [] } }
    );
    // If they already have a role (e.g. 'donor'), we should overwrite it to 'admin' as requested by user
    const updateAll = await User.updateMany(
      {},
      { $set: { role: 'admin' } }
    );
    console.log(`Updated ${updateAll.modifiedCount} users to admin role.`);

    // 2. Set jotaro@yahoo.com to super_admin
    const superAdminResult = await User.updateOne(
      { email: 'jotaro@yahoo.com' },
      { $set: { role: 'super_admin' } }
    );
    
    if (superAdminResult.modifiedCount > 0) {
      console.log('Successfully set jotaro@yahoo.com as super_admin.');
    } else {
      console.log('User jotaro@yahoo.com not found. Create them first if needed.');
    }

    console.log('Migration completed successfully.');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

migrateUsers();
