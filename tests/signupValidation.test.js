const { describe, it, beforeEach, after } = require('node:test');
const assert = require('node:assert');

// Mock mailer before loading auth routes to avoid SMTP network connections
require.cache[require.resolve('../utils/mailer')] = {
  exports: {
    sendOtpEmail: async () => ({ messageId: 'mock-id' }),
  },
};

const User = require('../models/User');
const Donor = require('../models/Donors');
const Otp = require('../models/Otp');
const authRouter = require('../routes/auth');

// Extract the signup-otp route handler
const signupOtpLayer = authRouter.stack.find(
  (layer) => layer.route && layer.route.path === '/signup-otp' && layer.route.methods.post
);
if (!signupOtpLayer) {
  throw new Error('Could not find POST /signup-otp route on authRouter');
}
const signupOtpHandler = signupOtpLayer.route.stack[0].handle;

// Helper to simulate express req/res
async function executeSignupOtp(body) {
  let statusCode = 200;
  let responseData = null;

  const req = { body };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    },
  };

  await signupOtpHandler(req, res);
  return { status: statusCode, body: responseData };
}

describe('Signup OTP Validation & Duplicate Detection', () => {
  let mockUsers = [];
  let mockDonors = [];
  let mockOtps = [];

  const originalUserFindOne = User.findOne;
  const originalDonorFindOne = Donor.findOne;
  const originalOtpFindOneAndUpdate = Otp.findOneAndUpdate;

  beforeEach(() => {
    mockUsers = [];
    mockDonors = [];
    mockOtps = [];

    User.findOne = async (query) => {
      if (query.email) {
        return mockUsers.find((u) => u.email === query.email) || null;
      }
      if (query.phoneNumber?.$in) {
        return mockUsers.find((u) => query.phoneNumber.$in.includes(u.phoneNumber)) || null;
      }
      if (query.phoneNumber) {
        return mockUsers.find((u) => u.phoneNumber === query.phoneNumber) || null;
      }
      return null;
    };

    Donor.findOne = async (query) => {
      if (query.email) {
        return mockDonors.find((d) => d.email === query.email) || null;
      }
      if (query.phone?.$in) {
        return mockDonors.find((d) => query.phone.$in.includes(d.phone)) || null;
      }
      if (query.phone) {
        return mockDonors.find((d) => d.phone === query.phone) || null;
      }
      return null;
    };

    Otp.findOneAndUpdate = async (filter, update) => {
      mockOtps.push({ ...filter, ...update });
      return { ...filter, ...update };
    };
  });

  after(() => {
    User.findOne = originalUserFindOne;
    Donor.findOne = originalDonorFindOne;
    Otp.findOneAndUpdate = originalOtpFindOneAndUpdate;
  });

  it('rejects invalid Ethiopian phone numbers before checking DB with clear message', async () => {
    const invalidPhones = ['12345', 'abcdefgh', '0812345678', '+1234567890'];

    for (const phone of invalidPhones) {
      const res = await executeSignupOtp({
        email: 'test@example.com',
        fullName: 'Test User',
        phoneNumber: phone,
      });

      assert.strictEqual(
        res.status,
        400,
        `Expected status 400 for invalid phone "${phone}", got ${res.status}`
      );
      assert.strictEqual(
        res.body.message,
        'Please provide a valid Ethiopian mobile number'
      );
    }
  });

  it('detects duplicate across variants when Donor has phone "0968082964" and signup receives "+251 968 082 964"', async () => {
    mockDonors.push({
      _id: 'donor-1',
      name: 'Existing Donor',
      email: 'donor@example.com',
      phone: '0968082964',
    });

    const res = await executeSignupOtp({
      email: 'newuser@example.com',
      fullName: 'New User',
      phoneNumber: '+251 968 082 964',
    });

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.message, 'Phone number is already registered');
  });

  it('detects duplicate across variants when Donor has phone "0968082964" and signup receives "+251968082964"', async () => {
    mockDonors.push({
      _id: 'donor-1',
      name: 'Existing Donor',
      email: 'donor@example.com',
      phone: '0968082964',
    });

    const res = await executeSignupOtp({
      email: 'newuser@example.com',
      fullName: 'New User',
      phoneNumber: '+251968082964',
    });

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.message, 'Phone number is already registered');
  });

  it('detects duplicate across variants when User has phone "0968082964" and signup receives "+251 968 082 964"', async () => {
    mockUsers.push({
      _id: 'user-1',
      name: 'Existing User',
      email: 'user@example.com',
      phoneNumber: '0968082964',
    });

    const res = await executeSignupOtp({
      email: 'newuser2@example.com',
      fullName: 'New User 2',
      phoneNumber: '+251 968 082 964',
    });

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.message, 'Phone number is already registered');
  });

  it('detects duplicate when Donor exists with the same email', async () => {
    mockDonors.push({
      _id: 'donor-2',
      name: 'Existing Donor Email',
      email: 'existing-donor@example.com',
      phone: '0911000000',
    });

    const res = await executeSignupOtp({
      email: 'existing-donor@example.com',
      fullName: 'New User',
      phoneNumber: '0977112233',
    });

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.message, 'User with this email already exists');
  });

  it('passes duplicate validation and generates OTP given a non-existent phone number and email', async () => {
    const res = await executeSignupOtp({
      email: 'fresh@example.com',
      fullName: 'Fresh User',
      phoneNumber: '+251 968 082 964',
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.message, 'Verification code sent to your email');
    assert.strictEqual(mockOtps.length, 1);
    assert.strictEqual(mockOtps[0].email, 'fresh@example.com');
  });
});
