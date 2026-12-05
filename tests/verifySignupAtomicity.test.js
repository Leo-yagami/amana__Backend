const { describe, it, beforeEach, after } = require('node:test');
const assert = require('node:assert');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key';

// Mock mailer before loading auth routes
require.cache[require.resolve('../utils/mailer')] = {
  exports: {
    sendOtpEmail: async () => ({ messageId: 'mock-id' }),
  },
};

const User = require('../models/User');
const Donor = require('../models/Donors');
const Otp = require('../models/Otp');
const authRouter = require('../routes/auth');

// Extract the verify-signup route handler
const verifySignupLayer = authRouter.stack.find(
  (layer) => layer.route && layer.route.path === '/verify-signup' && layer.route.methods.post
);
if (!verifySignupLayer) {
  throw new Error('Could not find POST /verify-signup route on authRouter');
}
const verifySignupHandler = verifySignupLayer.route.stack[0].handle;

// Helper to simulate express req/res
async function executeVerifySignup(body) {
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
    cookie() {
      return this;
    },
  };

  await verifySignupHandler(req, res);
  return { status: statusCode, body: responseData };
}

describe('Atomic User-Donor Registration & Rollback in verify-signup', () => {
  let mockUsers = [];
  let mockDonors = [];
  let mockOtps = [];

  const originalUserFindOne = User.findOne;
  const originalUserCreate = User.create;
  const originalUserDeleteOne = User.deleteOne;
  const originalDonorFindOne = Donor.findOne;
  const originalDonorCreate = Donor.create;
  const originalOtpFindOne = Otp.findOne;
  const originalOtpDeleteOne = Otp.deleteOne;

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

    User.create = async (doc) => {
      const newUser = {
        _id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'donor',
        permissions: [],
        ...doc,
        save: async function () {
          const idx = mockUsers.findIndex((u) => u._id === this._id);
          if (idx !== -1) mockUsers[idx] = this;
          return this;
        },
      };
      mockUsers.push(newUser);
      return newUser;
    };

    User.deleteOne = async (query) => {
      const initialLength = mockUsers.length;
      mockUsers = mockUsers.filter((u) => {
        if (query._id && u._id === query._id) return false;
        return true;
      });
      return { deletedCount: initialLength - mockUsers.length };
    };

    Donor.findOne = async (query) => {
      if (query.$or) {
        for (const condition of query.$or) {
          if (condition.email) {
            const found = mockDonors.find((d) => d.email === condition.email);
            if (found) return found;
          }
          if (condition.phone?.$in) {
            const found = mockDonors.find((d) => condition.phone.$in.includes(d.phone));
            if (found) return found;
          }
          if (condition.phone) {
            const found = mockDonors.find((d) => d.phone === condition.phone);
            if (found) return found;
          }
        }
        return null;
      }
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

    Donor.create = async (doc) => {
      const newDonor = {
        _id: `donor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        donorType: 'Individual',
        ...doc,
        save: async function () {
          const idx = mockDonors.findIndex((d) => d._id === this._id);
          if (idx !== -1) mockDonors[idx] = this;
          return this;
        },
      };
      mockDonors.push(newDonor);
      return newDonor;
    };

    Otp.findOne = async (query) => {
      return mockOtps.find((o) => o.email === query.email && o.type === query.type) || null;
    };

    Otp.deleteOne = async (query) => {
      mockOtps = mockOtps.filter((o) => o._id !== query._id);
      return { deletedCount: 1 };
    };
  });

  after(() => {
    User.findOne = originalUserFindOne;
    User.create = originalUserCreate;
    User.deleteOne = originalUserDeleteOne;
    Donor.findOne = originalDonorFindOne;
    Donor.create = originalDonorCreate;
    Otp.findOne = originalOtpFindOne;
    Otp.deleteOne = originalOtpDeleteOne;
  });

  it('stores canonical normalized phone number (09XXXXXXXX) on both User and Donor', async () => {
    mockOtps.push({
      _id: 'otp-1',
      email: 'alex@example.com',
      otp: '654321',
      type: 'signup',
    });

    const res = await executeVerifySignup({
      email: 'alex@example.com',
      otp: '654321',
      fullName: 'Alex Kebede',
      password: 'SecurePassword123',
      phoneNumber: '+251 968 082 964',
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(mockUsers.length, 1);
    assert.strictEqual(mockUsers[0].phoneNumber, '0968082964');
    assert.strictEqual(mockDonors.length, 1);
    assert.strictEqual(mockDonors[0].phone, '0968082964');
    assert.strictEqual(mockUsers[0].donorId, mockDonors[0]._id);
  });

  it('links newly verified User to existing Donor matching phone number variants without duplicate crash', async () => {
    // Existing donor with phone in local format and different/legacy email
    const existingDonor = {
      _id: 'donor-existing-1',
      name: 'Legacy Donor',
      email: 'old-record@example.com',
      phone: '0968082964',
      donorType: 'Individual',
      userId: null,
      save: async function () {
        return this;
      },
    };
    mockDonors.push(existingDonor);

    mockOtps.push({
      _id: 'otp-2',
      email: 'new-account@example.com',
      otp: '112233',
      type: 'signup',
    });

    const res = await executeVerifySignup({
      email: 'new-account@example.com',
      otp: '112233',
      fullName: 'New Account Name',
      password: 'SecurePassword123',
      phoneNumber: '+251 968 082 964', // Matches existingDonor's phone across variants
    });

    assert.strictEqual(res.status, 201);
    // Should NOT create a duplicate donor
    assert.strictEqual(mockDonors.length, 1);
    // User should be linked to existing donor
    assert.strictEqual(mockUsers[0].donorId, 'donor-existing-1');
    assert.strictEqual(existingDonor.userId, mockUsers[0]._id);
  });

  it('links newly verified User to existing Donor matching email and updates missing phone', async () => {
    // Existing donor created offline with email only
    const existingDonor = {
      _id: 'donor-existing-email',
      name: 'Email Only Donor',
      email: 'same-email@example.com',
      phone: null,
      donorType: 'Individual',
      userId: null,
      save: async function () {
        return this;
      },
    };
    mockDonors.push(existingDonor);

    mockOtps.push({
      _id: 'otp-3',
      email: 'same-email@example.com',
      otp: '445566',
      type: 'signup',
    });

    const res = await executeVerifySignup({
      email: 'same-email@example.com',
      otp: '445566',
      fullName: 'Full Name',
      password: 'Password123',
      phoneNumber: '+251 91 122 3344',
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(mockDonors.length, 1);
    assert.strictEqual(existingDonor.userId, mockUsers[0]._id);
    assert.strictEqual(existingDonor.phone, '0911223344');
    assert.strictEqual(mockUsers[0].donorId, 'donor-existing-email');
  });

  it('rolls back (deletes) created User if an error occurs during donor creation/linking', async () => {
    mockOtps.push({
      _id: 'otp-4',
      email: 'rollback-test@example.com',
      otp: '998877',
      type: 'signup',
    });

    // Simulate unexpected DB error during Donor.create
    Donor.create = async () => {
      throw new Error('Database connection failed during donor creation');
    };

    const res = await executeVerifySignup({
      email: 'rollback-test@example.com',
      otp: '998877',
      fullName: 'Rollback User',
      password: 'Password123',
      phoneNumber: '+251 968 082 964',
    });

    // verify-signup should return 500 error
    assert.strictEqual(res.status, 500);
    // User creation should have been rolled back so no orphaned user is left
    assert.strictEqual(mockUsers.length, 0);
  });
});
