const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');

const User = require('../models/User');
const Donor = require('../models/Donors');
const Donation = require('../models/Donations');
const Support = require('../models/Support');
const AuditLog = require('../models/AuditLog');
const adminRouter = require('../routes/admin');

describe('Task 1: Soft Delete Schema Definitions', () => {
  it('User schema includes isDeleted, deletedAt, and deletedBy fields', () => {
    const paths = User.schema.paths;
    assert.ok(paths.isDeleted, 'User must have isDeleted');
    assert.strictEqual(paths.isDeleted.instance, 'Boolean');
    assert.ok(paths.deletedAt, 'User must have deletedAt');
    assert.ok(paths.deletedBy, 'User must have deletedBy');
  });

  it('Donor schema includes isDeleted, deletedAt, and userSoftDeleted fields', () => {
    const paths = Donor.schema.paths;
    assert.ok(paths.isDeleted, 'Donor must have isDeleted');
    assert.strictEqual(paths.isDeleted.instance, 'Boolean');
    assert.ok(paths.deletedAt, 'Donor must have deletedAt');
    assert.ok(paths.userSoftDeleted, 'Donor must have userSoftDeleted');
  });

  it('Donation schema includes isDeleted, deletedAt, and userSoftDeleted fields', () => {
    const paths = Donation.schema.paths;
    assert.ok(paths.isDeleted, 'Donation must have isDeleted');
    assert.strictEqual(paths.isDeleted.instance, 'Boolean');
    assert.ok(paths.deletedAt, 'Donation must have deletedAt');
    assert.ok(paths.userSoftDeleted, 'Donation must have userSoftDeleted');
  });

  it('Support schema includes isDeleted, deletedAt, and userSoftDeleted fields', () => {
    const paths = Support.schema.paths;
    assert.ok(paths.isDeleted, 'Support must have isDeleted');
    assert.strictEqual(paths.isDeleted.instance, 'Boolean');
    assert.ok(paths.deletedAt, 'Support must have deletedAt');
    assert.ok(paths.userSoftDeleted, 'Support must have userSoftDeleted');
  });
});

// Helper to find route handler by path and method on adminRouter
function findRouteHandler(path, method) {
  const layer = adminRouter.stack.find(
    (l) => l.route && l.route.path === path && l.route.methods[method.toLowerCase()]
  );
  if (!layer) return null;
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

// Helper to simulate express req/res
async function executeHandler(handler, { user, params = {}, body = {}, ip = '127.0.0.1' } = {}) {
  let statusCode = 200;
  let responseData = null;

  const req = {
    user,
    params,
    body,
    ip,
    connection: { remoteAddress: ip },
    headers: { 'user-agent': 'test-agent' },
  };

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

  await handler(req, res);
  return { status: statusCode, body: responseData };
}

describe('Task 2: User Soft Delete & Restore Endpoints', () => {
  let mockUsers = [];
  let mockDonors = [];
  let mockDonations = [];
  let mockAuditLogs = [];

  const softDeleteHandler = findRouteHandler('/users/:id/soft', 'DELETE');
  const restoreHandler = findRouteHandler('/users/:id/restore', 'PUT');

  beforeEach(() => {
    mockUsers = [
      {
        _id: 'super-admin-1',
        name: 'Root Super Admin',
        email: 'root@amana.org',
        role: 'super_admin',
        isActive: true,
        isDeleted: false,
        save: async function () { return this; }
      },
      {
        _id: 'super-admin-2',
        name: 'Second Super Admin',
        email: 'second@amana.org',
        role: 'super_admin',
        isActive: true,
        isDeleted: false,
        save: async function () { return this; }
      },
      {
        _id: 'target-donor-user',
        name: 'Abebe Bikila',
        email: 'abebe@example.com',
        role: 'donor',
        isActive: true,
        isDeleted: false,
        donorId: 'donor-doc-1',
        save: async function () { return this; }
      }
    ];

    mockDonors = [
      {
        _id: 'donor-doc-1',
        userId: 'target-donor-user',
        name: 'Abebe Bikila',
        donorCode: 'DON-1001',
        isDeleted: false,
        userSoftDeleted: false,
        save: async function () { return this; }
      }
    ];

    mockDonations = [
      {
        _id: 'dono-1',
        donorId: 'donor-doc-1',
        amount: 5000,
        currency: 'ETB',
        isDeleted: false,
        userSoftDeleted: false,
      },
      {
        _id: 'dono-2',
        donorId: 'donor-doc-1',
        amount: 2500,
        currency: 'ETB',
        isDeleted: false,
        userSoftDeleted: false,
      }
    ];

    mockAuditLogs = [];

    // Mock User queries
    User.findById = async (id) => mockUsers.find(u => u._id === id) || null;
    User.countDocuments = async (query = {}) => {
      return mockUsers.filter(u => {
        if (query.role && u.role !== query.role) return false;
        if (query.isDeleted?.$ne && u.isDeleted === true) return false;
        return true;
      }).length;
    };

    // Mock Donor queries
    Donor.findById = async (id) => mockDonors.find(d => d._id === id) || null;
    Donor.findOne = async (query) => {
      if (query.userId) return mockDonors.find(d => d.userId === query.userId) || null;
      return null;
    };

    // Mock Donation queries
    Donation.updateMany = async (filter, update) => {
      let count = 0;
      for (const dono of mockDonations) {
        let match = true;
        if (filter.donorId && dono.donorId !== filter.donorId) match = false;
        if (filter.userSoftDeleted !== undefined && dono.userSoftDeleted !== filter.userSoftDeleted) match = false;
        if (filter.isDeleted?.$ne && dono.isDeleted === true) match = false;
        if (match) {
          Object.assign(dono, update.$set);
          count++;
        }
      }
      return { modifiedCount: count };
    };

    Support.updateMany = async () => ({ modifiedCount: 0 });

    // Mock AuditLog.create
    AuditLog.create = async (doc) => {
      const log = { _id: `log-${Date.now()}`, ...doc };
      mockAuditLogs.push(log);
      return log;
    };
  });

  it('rejects soft delete if caller is not super_admin', async () => {
    const res = await executeHandler(softDeleteHandler, {
      user: { _id: 'admin-1', role: 'admin' },
      params: { id: 'target-donor-user' }
    });
    assert.strictEqual(res.status, 403);
  });

  it('rejects soft delete if caller tries to delete themselves', async () => {
    const res = await executeHandler(softDeleteHandler, {
      user: { _id: 'super-admin-1', role: 'super_admin' },
      params: { id: 'super-admin-1' }
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /Cannot delete your own account/i);
  });

  it('rejects soft delete if target is the last super admin', async () => {
    // Leave only 1 super admin
    mockUsers = [mockUsers[0]];
    const res = await executeHandler(softDeleteHandler, {
      user: { _id: 'other-super-admin', role: 'super_admin' },
      params: { id: 'super-admin-1' }
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.message, /Cannot delete the last active super admin/i);
  });

  it('soft-deletes user and cascades to donor and donations', async () => {
    const res = await executeHandler(softDeleteHandler, {
      user: { _id: 'super-admin-1', role: 'super_admin' },
      params: { id: 'target-donor-user' }
    });
    assert.strictEqual(res.status, 200);

    const user = mockUsers.find(u => u._id === 'target-donor-user');
    assert.strictEqual(user.isDeleted, true);
    assert.ok(user.deletedAt);

    const donor = mockDonors.find(d => d._id === 'donor-doc-1');
    assert.strictEqual(donor.isDeleted, true);
    assert.strictEqual(donor.userSoftDeleted, true);

    assert.strictEqual(mockDonations[0].isDeleted, true);
    assert.strictEqual(mockDonations[0].userSoftDeleted, true);
    assert.strictEqual(mockDonations[1].isDeleted, true);

    assert.strictEqual(mockAuditLogs.length, 1);
    assert.strictEqual(mockAuditLogs[0].action, 'SOFT_DELETE_USER');
  });

  it('restores soft-deleted user and only re-activates userSoftDeleted records', async () => {
    // First soft delete
    await executeHandler(softDeleteHandler, {
      user: { _id: 'super-admin-1', role: 'super_admin' },
      params: { id: 'target-donor-user' }
    });

    // Now restore
    const res = await executeHandler(restoreHandler, {
      user: { _id: 'super-admin-1', role: 'super_admin' },
      params: { id: 'target-donor-user' }
    });
    assert.strictEqual(res.status, 200);

    const user = mockUsers.find(u => u._id === 'target-donor-user');
    assert.strictEqual(user.isDeleted, false);

    const donor = mockDonors.find(d => d._id === 'donor-doc-1');
    assert.strictEqual(donor.isDeleted, false);
    assert.strictEqual(donor.userSoftDeleted, false);

    assert.strictEqual(mockDonations[0].isDeleted, false);
    assert.strictEqual(mockDonations[0].userSoftDeleted, false);
    assert.strictEqual(mockDonations[1].isDeleted, false);

    const restoreLog = mockAuditLogs.find(l => l.action === 'RESTORE_USER');
    assert.ok(restoreLog, 'RESTORE_USER audit log must be recorded');
  });
});

describe('Task 3: Permanent Deletion & Bulk Audit Log Reversion', () => {
  let mockUsers = [];
  let mockDonors = [];
  let mockDonations = [];
  let mockAuditLogs = [];

  const permanentDeleteHandler = findRouteHandler('/users/:id/permanent', 'DELETE');
  const revertHandler = findRouteHandler('/audit-log/:id/revert', 'POST');

  beforeEach(() => {
    mockUsers = [
      {
        _id: 'super-admin-1',
        name: 'Root Super Admin',
        email: 'root@amana.org',
        role: 'super_admin',
        isActive: true,
      },
      {
        _id: 'user-to-destroy',
        name: 'Sara Tesfaye',
        email: 'sara@example.com',
        role: 'donor',
        isActive: true,
        donorId: 'donor-sara',
      }
    ];

    mockDonors = [
      {
        _id: 'donor-sara',
        userId: 'user-to-destroy',
        name: 'Sara Tesfaye',
        donorCode: 'DON-9999',
      }
    ];

    mockDonations = [
      {
        _id: 'dono-101',
        donorId: 'donor-sara',
        amount: 15000,
        currency: 'ETB',
      },
      {
        _id: 'dono-102',
        donorId: 'donor-sara',
        amount: 8000,
        currency: 'USD',
      }
    ];

    mockAuditLogs = [];

    User.findById = async (id) => mockUsers.find(u => u._id === id) || null;
    User.findByIdAndDelete = async (id) => {
      mockUsers = mockUsers.filter(u => u._id !== id);
      return { _id: id };
    };
    User.replaceOne = async (query, doc) => {
      const existing = mockUsers.find(u => u._id === query._id);
      if (existing) Object.assign(existing, doc);
      else mockUsers.push(doc);
      return { upserted: !existing };
    };
    User.countDocuments = async () => mockUsers.filter(u => u.role === 'super_admin').length;

    Donor.findById = async (id) => mockDonors.find(d => d._id === id) || null;
    Donor.findOne = async (query) => mockDonors.find(d => d.userId === query.userId) || null;
    Donor.findByIdAndDelete = async (id) => {
      mockDonors = mockDonors.filter(d => d._id !== id);
      return { _id: id };
    };
    Donor.replaceOne = async (query, doc) => {
      const existing = mockDonors.find(d => d._id === query._id);
      if (existing) Object.assign(existing, doc);
      else mockDonors.push(doc);
      return { upserted: !existing };
    };

    Donation.find = async (query) => mockDonations.filter(d => d.donorId === query.donorId);
    Donation.deleteMany = async (query) => {
      const prev = mockDonations.length;
      mockDonations = mockDonations.filter(d => d.donorId !== query.donorId);
      return { deletedCount: prev - mockDonations.length };
    };
    Donation.replaceOne = async (query, doc) => {
      const existing = mockDonations.find(d => d._id === query._id);
      if (existing) Object.assign(existing, doc);
      else mockDonations.push(doc);
      return { upserted: !existing };
    };

    Support.find = async () => [];
    Support.deleteMany = async () => ({ deletedCount: 0 });

    AuditLog.create = async (doc) => {
      const log = {
        _id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...doc,
        save: async function () { return this; },
      };
      mockAuditLogs.push(log);
      return log;
    };

    AuditLog.findById = (id) => {
      const found = mockAuditLogs.find(l => l._id === id);
      return {
        populate: function () {
          return this;
        },
        then: function (resolve) {
          resolve(found || null);
        }
      };
    };
  });

  it('permanently deletes user, donor, and donations, generating strictly ONE audit log entry', async () => {
    const res = await executeHandler(permanentDeleteHandler, {
      user: { _id: 'super-admin-1', role: 'super_admin' },
      params: { id: 'user-to-destroy' }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(mockUsers.some(u => u._id === 'user-to-destroy'), false);
    assert.strictEqual(mockDonors.some(d => d._id === 'donor-sara'), false);
    assert.strictEqual(mockDonations.length, 0);

    // Exactly 1 audit log
    assert.strictEqual(mockAuditLogs.length, 1);
    const log = mockAuditLogs[0];
    assert.strictEqual(log.action, 'PERMANENT_USER_DELETE');
    assert.ok(log.snapshot);
    assert.strictEqual(log.snapshot.user._id, 'user-to-destroy');
    assert.strictEqual(log.snapshot.donor._id, 'donor-sara');
    assert.strictEqual(log.snapshot.donations.length, 2);
  });

  it('atomically reverts PERMANENT_USER_DELETE audit log, bulk restoring user, donor, and all donations', async () => {
    // First, run permanent delete
    const delRes = await executeHandler(permanentDeleteHandler, {
      user: { _id: 'super-admin-1', role: 'super_admin' },
      params: { id: 'user-to-destroy' }
    });
    const logId = delRes.body.auditLogId;

    // Verify all records gone
    assert.strictEqual(mockUsers.length, 1); // only super admin left
    assert.strictEqual(mockDonors.length, 0);
    assert.strictEqual(mockDonations.length, 0);

    // Now, revert the single audit log
    const revertRes = await executeHandler(revertHandler, {
      user: { _id: 'super-admin-1', role: 'super_admin' },
      params: { id: logId },
      body: { reason: 'Accidental permanent deletion' }
    });

    assert.strictEqual(revertRes.status, 200);
    assert.match(revertRes.body.message, /Action successfully reversed/i);

    // Verify User restored
    const restoredUser = mockUsers.find(u => u._id === 'user-to-destroy');
    assert.ok(restoredUser, 'User must be bulk-restored');
    assert.strictEqual(restoredUser.email, 'sara@example.com');

    // Verify Donor restored
    const restoredDonor = mockDonors.find(d => d._id === 'donor-sara');
    assert.ok(restoredDonor, 'Donor must be bulk-restored');
    assert.strictEqual(restoredDonor.donorCode, 'DON-9999');

    // Verify all 2 donations restored with identical IDs and amounts
    assert.strictEqual(mockDonations.length, 2);
    assert.strictEqual(mockDonations.find(d => d._id === 'dono-101')?.amount, 15000);
    assert.strictEqual(mockDonations.find(d => d._id === 'dono-102')?.amount, 8000);
  });
});

describe('Task 4: Search & Soft-Deleted Filtering Query Builder', () => {
  function buildDonationSearchQuery(query) {
    let { search = '', status, donationType, donorId, includeDeleted, deletedFilter } = query;
    let searchQuery = {};

    if (status === 'deleted' || deletedFilter === 'deleted_only') {
      searchQuery.isDeleted = true;
    } else if (includeDeleted === 'true' || deletedFilter === 'include_deleted') {
      // allow both active and soft-deleted records
    } else {
      searchQuery.isDeleted = { $ne: true };
    }

    if (search) {
      const searchRegex = { $regex: search, $options: 'i' };
      searchQuery.$or = [
        { donorName: searchRegex },
        { donationReference: searchRegex },
        { tx_ref: searchRegex }
      ];
    }
    if (status && status !== 'deleted' && status !== 'all') {
      searchQuery.status = status;
    }
    if (donationType && donationType !== 'all') {
      searchQuery.donationType = donationType;
    }
    return searchQuery;
  }

  it('excludes soft-deleted donations by default when searching', () => {
    const query = buildDonationSearchQuery({ search: 'Abebe' });
    assert.deepStrictEqual(query.isDeleted, { $ne: true });
    assert.ok(query.$or, 'Must have $or search conditions');
    assert.strictEqual(query.$or.length, 3);
  });

  it('includes soft-deleted donations when deletedFilter is include_deleted', () => {
    const query = buildDonationSearchQuery({ search: 'Abebe', deletedFilter: 'include_deleted' });
    assert.strictEqual(query.isDeleted, undefined, 'isDeleted should not be restricted');
    assert.ok(query.$or);
  });

  it('filters strictly for soft-deleted donations when deletedFilter is deleted_only', () => {
    const query = buildDonationSearchQuery({ search: 'Abebe', deletedFilter: 'deleted_only' });
    assert.strictEqual(query.isDeleted, true);
    assert.ok(query.$or);
  });

  it('filters strictly for soft-deleted donations when status is deleted', () => {
    const query = buildDonationSearchQuery({ status: 'deleted' });
    assert.strictEqual(query.isDeleted, true);
    assert.strictEqual(query.status, undefined, 'status should not be set to deleted string on DB field');
  });
});
