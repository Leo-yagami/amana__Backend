const { describe, it } = require('node:test');
const assert = require('node:assert');
const {
  extractEthiopianSubscriber,
  normalizeEthiopianPhone,
  getEthiopianPhoneVariants,
  isValidEthiopianPhone,
} = require('../utils/phoneUtils');

describe('Ethiopian Phone Utility', () => {
  it('extracts 9-digit subscriber core from local format (09XXXXXXXX)', () => {
    assert.strictEqual(extractEthiopianSubscriber('0968082964'), '968082964');
    assert.strictEqual(extractEthiopianSubscriber('0712345678'), '712345678');
  });

  it('extracts 9-digit subscriber core from international formats (+251...)', () => {
    assert.strictEqual(extractEthiopianSubscriber('+251968082964'), '968082964');
    assert.strictEqual(extractEthiopianSubscriber('+251 968 082 964'), '968082964');
    assert.strictEqual(extractEthiopianSubscriber('251968082964'), '968082964');
  });

  it('returns null for invalid or empty phone numbers', () => {
    assert.strictEqual(extractEthiopianSubscriber(''), null);
    assert.strictEqual(extractEthiopianSubscriber(null), null);
    assert.strictEqual(extractEthiopianSubscriber('12345'), null);
    assert.strictEqual(extractEthiopianSubscriber('0812345678'), null); // Only 7 or 9
  });

  it('normalizes to standard formats', () => {
    assert.strictEqual(normalizeEthiopianPhone('+251 968 082 964', 'local'), '0968082964');
    assert.strictEqual(normalizeEthiopianPhone('0968082964', 'international'), '+251968082964');
  });

  it('generates all equivalent database query variants for duplicate lookup', () => {
    const variants = getEthiopianPhoneVariants('+251 968 082 964');
    assert.ok(variants.includes('0968082964'));
    assert.ok(variants.includes('+251968082964'));
    assert.ok(variants.includes('+251 968082964'));
  });

  it('validates Ethiopian phone strings correctly', () => {
    assert.strictEqual(isValidEthiopianPhone('+251 968 082 964'), true);
    assert.strictEqual(isValidEthiopianPhone('0968082964'), true);
    assert.strictEqual(isValidEthiopianPhone('096808296'), false); // 8 digits
    assert.strictEqual(isValidEthiopianPhone('abcdefg'), false);
  });
});
