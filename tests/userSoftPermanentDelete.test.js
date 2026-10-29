const { describe, it } = require('node:test');
const assert = require('node:assert');

const User = require('../models/User');
const Donor = require('../models/Donors');
const Donation = require('../models/Donations');
const Support = require('../models/Support');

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
