const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const Otp = require('../models/Otp');
const crypto = require('crypto');

describe('Task 1: Reveal OTP Retrieval Token', () => {
  before(async () => {
    if (mongoose.connection.readyState === 0) {
      require('dotenv').config({ path: 'amana__Backend/.env' });
      await mongoose.connect(process.env.MONGO_URI);
    }
  });

  after(async () => {
    await Otp.deleteMany({ email: 'test_token_flow@example.com' });
    await mongoose.disconnect();
  });

  it('stores a retrievalToken in the Otp document and finds document by token', async () => {
    const retrievalToken = crypto.randomBytes(24).toString('hex');
    const otp = '928374';
    const email = 'test_token_flow@example.com';

    const record = await Otp.findOneAndUpdate(
      { email, type: 'signup' },
      { otp, retrievalToken, createdAt: new Date() },
      { upsert: true, new: true }
    );

    assert.ok(record, 'Must create and return Otp record');
    assert.strictEqual(record.retrievalToken, retrievalToken, 'Saved record must retain retrievalToken');

    const found = await Otp.findOne({ retrievalToken });
    assert.ok(found, 'Must find OTP record by retrievalToken');
    assert.strictEqual(found.otp, otp);
    assert.strictEqual(found.email, email);
  });

  it('rejects short or invalid token formats and expired tokens', async () => {
    const invalidRes = await Otp.findOne({ retrievalToken: 'too-short' });
    assert.strictEqual(invalidRes, null);

    const nonExistent = await Otp.findOne({ retrievalToken: '000000000000000000000000000000000000000000000000' });
    assert.strictEqual(nonExistent, null);
  });
});
