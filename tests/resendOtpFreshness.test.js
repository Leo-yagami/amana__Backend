const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const Otp = require('../models/Otp');
const crypto = require('crypto');

describe('Resend OTP Freshness & Invalidation', () => {
  const testEmail = 'freshness_test@example.com';

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      require('dotenv').config({ path: 'amana__Backend/.env' });
      await mongoose.connect(process.env.MONGO_URI);
    }
  });

  after(async () => {
    await Otp.deleteMany({ email: testEmail });
    await mongoose.disconnect();
  });

  it('generates a fresh OTP and new retrievalToken on resend, invalidating the previous code', async () => {
    // Initial request
    const firstOtp = crypto.randomInt(100000, 999999).toString();
    const firstToken = crypto.randomBytes(24).toString('hex');
    const firstDate = new Date(Date.now() - 5000); // 5s ago

    await Otp.findOneAndUpdate(
      { email: testEmail, type: 'signup' },
      { otp: firstOtp, retrievalToken: firstToken, createdAt: firstDate },
      { upsert: true, new: true }
    );

    const firstLookup = await Otp.findOne({ email: testEmail, type: 'signup' });
    assert.strictEqual(firstLookup.otp, firstOtp);
    assert.strictEqual(firstLookup.retrievalToken, firstToken);

    // User clicks "Resend Code"
    const secondOtp = crypto.randomInt(100000, 999999).toString();
    const secondToken = crypto.randomBytes(24).toString('hex');
    const secondDate = new Date();

    await Otp.findOneAndUpdate(
      { email: testEmail, type: 'signup' },
      { otp: secondOtp, retrievalToken: secondToken, createdAt: secondDate },
      { upsert: true, new: true }
    );

    // Verify atomic overwrite
    const secondLookup = await Otp.findOne({ email: testEmail, type: 'signup' });
    assert.strictEqual(secondLookup.otp, secondOtp, 'New OTP must overwrite the old one');
    assert.strictEqual(secondLookup.retrievalToken, secondToken, 'New retrievalToken must overwrite the old one');
    assert.notStrictEqual(secondLookup.otp, firstOtp, 'New OTP must be freshly generated');
    assert.notStrictEqual(secondLookup.retrievalToken, firstToken, 'New token must differ from old token');

    // Attempting to lookup using the old firstToken MUST return null (invalidated)
    const oldTokenLookup = await Otp.findOne({ retrievalToken: firstToken });
    assert.strictEqual(oldTokenLookup, null, 'Previous retrieval link must be dead/invalidated immediately');
  });
});
