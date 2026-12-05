const { describe, it } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');

function generateOtp() {
  return crypto.randomInt(100000, 999999).toString();
}

function verifyOtpRecord(record, inputOtp) {
  if (!record) return { valid: false, error: 'Verification code not found or expired' };
  const now = new Date();
  if (record.expiresAt && now > record.expiresAt) {
    return { valid: false, error: 'Verification code has expired' };
  }
  if (record.otp !== inputOtp) {
    return { valid: false, error: 'Invalid verification code' };
  }
  return { valid: true };
}

describe('OTP Generation and Verification Flow', () => {
  it('generates a 6-digit numeric OTP string', () => {
    const code = generateOtp();
    assert.strictEqual(typeof code, 'string');
    assert.strictEqual(code.length, 6);
    assert.match(code, /^\d{6}$/);
  });

  it('generates distinct random codes across calls', () => {
    const codes = new Set();
    for (let i = 0; i < 50; i++) {
      codes.add(generateOtp());
    }
    // High probability of unique 6-digit codes
    assert.ok(codes.size > 45);
  });

  it('validates matching OTP within valid timeframe', () => {
    const record = {
      email: 'user@example.com',
      otp: '482910',
      expiresAt: new Date(Date.now() + 600000), // +10 mins
    };

    const result = verifyOtpRecord(record, '482910');
    assert.strictEqual(result.valid, true);
  });

  it('rejects incorrect OTP string', () => {
    const record = {
      email: 'user@example.com',
      otp: '482910',
      expiresAt: new Date(Date.now() + 600000),
    };

    const result = verifyOtpRecord(record, '123456');
    assert.strictEqual(result.valid, false);
    assert.match(result.error, /invalid verification code/i);
  });

  it('rejects expired OTP record', () => {
    const record = {
      email: 'user@example.com',
      otp: '482910',
      expiresAt: new Date(Date.now() - 5000), // 5 seconds in the past
    };

    const result = verifyOtpRecord(record, '482910');
    assert.strictEqual(result.valid, false);
    assert.match(result.error, /expired/i);
  });
});
