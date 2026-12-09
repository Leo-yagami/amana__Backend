const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { authorizePermission } = require('../middleware/authorize');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const Family = require('../models/Family');
const Donation = require('../models/Donations');
const Donor = require('../models/Donors');
const Event = require('../models/Event');
const Support = require('../models/Support');

const router = express.Router();

// All admin routes require 'users:manage' permission
router.use(protect);
router.use(authorizePermission('users:manage'));

// @route   GET /api/admin/users
// @desc    Get all users (including soft-deleted for super admin visibility)
router.get('/users', async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
});

// @route   PUT /api/admin/users/:id/role
// @desc    Update user role
router.put('/users/:id/role', async (req, res) => {
  try {
    const { role } = req.body;
    if (!['super_admin', 'admin', 'staff', 'donor'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // Admins cannot edit super_admins
    if (user.role === 'super_admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ message: 'Forbidden: Cannot modify a super admin' });
    }

    // Prevent removing the last super_admin or oneself from super_admin (safeguard)
    if (user.role === 'super_admin' && role !== 'super_admin') {
      const superAdminCount = await User.countDocuments({ role: 'super_admin', isDeleted: { $ne: true } });
      if (superAdminCount <= 1) {
        return res.status(400).json({ message: 'Cannot demote the last super admin' });
      }
    }

    const previousRole = user.role;
    user.role = role;
    await user.save();

    // Log the change
    await AuditLog.create({
      action: 'ROLE_CHANGE',
      targetUserId: user._id,
      entityType: 'User',
      entityId: user._id,
      entityName: user.name || user.email,
      performedBy: req.user._id,
      previousValue: previousRole,
      newValue: role,
      snapshot: { role: previousRole },
      ipAddress: req.ip || req.connection.remoteAddress
    });

    res.json({ message: 'User role updated', user: { _id: user._id, role: user.role } });
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
});

// @route   PUT /api/admin/users/:id/status
// @desc    Toggle user active status
router.put('/users/:id/status', async (req, res) => {
  try {
    const { isActive } = req.body;
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // Admins cannot edit super_admins
    if (user.role === 'super_admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ message: 'Forbidden: Cannot modify a super admin' });
    }

    // Prevent disabling oneself
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot disable your own account' });
    }

    const previousStatus = user.isActive;
    user.isActive = isActive;
    await user.save();

    // Log the change
    await AuditLog.create({
      action: 'STATUS_CHANGE',
      targetUserId: user._id,
      entityType: 'User',
      entityId: user._id,
      entityName: user.name || user.email,
      performedBy: req.user._id,
      previousValue: previousStatus,
      newValue: isActive,
      snapshot: { isActive: previousStatus },
      ipAddress: req.ip || req.connection.remoteAddress
    });

    res.json({ message: 'User status updated', user: { _id: user._id, isActive: user.isActive } });
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
});

// @route   DELETE /api/admin/users/:id/soft
// @desc    Soft-delete user and suppress linked records
router.delete('/users/:id/soft', async (req, res) => {
  try {
    if (req.user.role !== 'super_admin') {
      return res.status(403).json({ message: 'Forbidden: Only super admin can delete users' });
    }

    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot delete your own account' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.role === 'super_admin') {
      const superAdminCount = await User.countDocuments({ role: 'super_admin', isDeleted: { $ne: true } });
      if (superAdminCount <= 1) {
        return res.status(400).json({ message: 'Cannot delete the last active super admin' });
      }
    }

    const previousState = {
      isDeleted: user.isDeleted,
      isActive: user.isActive,
    };

    user.isDeleted = true;
    user.isActive = false;
    user.deletedAt = new Date();
    user.deletedBy = req.user._id;
    await user.save();

    // Find linked Donor if any
    let linkedDonor = null;
    if (user.donorId) {
      linkedDonor = await Donor.findById(user.donorId);
    }
    if (!linkedDonor) {
      linkedDonor = await Donor.findOne({ userId: user._id });
    }
    if (!linkedDonor && user.email) {
      linkedDonor = await Donor.findOne({ email: String(user.email).toLowerCase() });
    }

    let affectedDonationsCount = 0;
    let affectedSupportsCount = 0;

    if (linkedDonor) {
      linkedDonor.isDeleted = true;
      linkedDonor.userSoftDeleted = true;
      linkedDonor.deletedAt = new Date();
      await linkedDonor.save();

      const donationRes = await Donation.updateMany(
        { donorId: linkedDonor._id, isDeleted: { $ne: true } },
        { $set: { isDeleted: true, userSoftDeleted: true, deletedAt: new Date() } }
      );
      affectedDonationsCount = donationRes.modifiedCount || 0;

      const supportRes = await Support.updateMany(
        { donorId: linkedDonor._id, isDeleted: { $ne: true } },
        { $set: { isDeleted: true, userSoftDeleted: true, deletedAt: new Date() } }
      );
      affectedSupportsCount = supportRes.modifiedCount || 0;
    }

    const log = await AuditLog.create({
      action: 'SOFT_DELETE_USER',
      targetUserId: user._id,
      entityType: 'User',
      entityId: user._id,
      entityName: user.name || user.email,
      performedBy: req.user._id,
      previousValue: previousState,
      newValue: { isDeleted: true },
      snapshot: {
        wasDonor: !!linkedDonor,
        donorId: linkedDonor?._id,
        affectedDonationsCount,
        affectedSupportsCount,
      },
      isReversible: true,
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers?.['user-agent'] || '',
    });

    res.json({
      message: 'User soft-deleted successfully',
      user: {
        _id: user._id,
        isDeleted: user.isDeleted,
        deletedAt: user.deletedAt,
      },
      log,
    });
  } catch (error) {
    console.error('Soft delete error:', error);
    res.status(500).json({ message: error.message || 'Server Error' });
  }
});

// @route   PUT /api/admin/users/:id/restore
// @desc    Restore soft-deleted user and reactivate linked records
router.put('/users/:id/restore', async (req, res) => {
  try {
    if (req.user.role !== 'super_admin') {
      return res.status(403).json({ message: 'Forbidden: Only super admin can restore users' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.isDeleted = false;
    user.deletedAt = null;
    user.deletedBy = null;
    await user.save();

    let linkedDonor = null;
    if (user.donorId) {
      linkedDonor = await Donor.findById(user.donorId);
    }
    if (!linkedDonor) {
      linkedDonor = await Donor.findOne({ userId: user._id });
    }

    let restoredDonationsCount = 0;
    let restoredSupportsCount = 0;

    if (linkedDonor) {
      if (linkedDonor.userSoftDeleted) {
        linkedDonor.isDeleted = false;
        linkedDonor.userSoftDeleted = false;
        linkedDonor.deletedAt = null;
        await linkedDonor.save();
      }

      const donationRes = await Donation.updateMany(
        { donorId: linkedDonor._id, userSoftDeleted: true },
        { $set: { isDeleted: false, userSoftDeleted: false, deletedAt: null } }
      );
      restoredDonationsCount = donationRes.modifiedCount || 0;

      const supportRes = await Support.updateMany(
        { donorId: linkedDonor._id, userSoftDeleted: true },
        { $set: { isDeleted: false, userSoftDeleted: false, deletedAt: null } }
      );
      restoredSupportsCount = supportRes.modifiedCount || 0;
    }

    const log = await AuditLog.create({
      action: 'RESTORE_USER',
      targetUserId: user._id,
      entityType: 'User',
      entityId: user._id,
      entityName: user.name || user.email,
      performedBy: req.user._id,
      previousValue: { isDeleted: true },
      newValue: { isDeleted: false },
      snapshot: {
        donorId: linkedDonor?._id,
        restoredDonationsCount,
        restoredSupportsCount,
      },
      isReversible: true,
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers?.['user-agent'] || '',
    });

    res.json({
      message: 'User restored successfully',
      user: {
        _id: user._id,
        isDeleted: user.isDeleted,
      },
      log,
    });
  } catch (error) {
    console.error('Restore error:', error);
    res.status(500).json({ message: error.message || 'Server Error' });
  }
});

// @route   DELETE /api/admin/users/:id/permanent
// @desc    Permanently delete user and all associated records with single bulk audit log
router.delete('/users/:id/permanent', async (req, res) => {
  try {
    if (req.user.role !== 'super_admin') {
      return res.status(403).json({ message: 'Forbidden: Only super admin can permanently delete users' });
    }

    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot delete your own account' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.role === 'super_admin') {
      const superAdminCount = await User.countDocuments({ role: 'super_admin' });
      if (superAdminCount <= 1) {
        return res.status(400).json({ message: 'Cannot delete the last super admin' });
      }
    }

    // Find linked Donor
    let linkedDonor = null;
    if (user.donorId) {
      linkedDonor = await Donor.findById(user.donorId);
    }
    if (!linkedDonor) {
      linkedDonor = await Donor.findOne({ userId: user._id });
    }

    // Find all linked Donations and Supports
    let linkedDonations = [];
    let linkedSupports = [];
    if (linkedDonor) {
      linkedDonations = await Donation.find({ donorId: linkedDonor._id });
      linkedSupports = await Support.find({ donorId: linkedDonor._id });
    }

    // Prepare unified snapshot
    const userObj = user.toObject ? user.toObject() : { ...user };
    const donorObj = linkedDonor ? (linkedDonor.toObject ? linkedDonor.toObject() : { ...linkedDonor }) : null;
    const donationsObj = linkedDonations.map((d) => (d.toObject ? d.toObject() : { ...d }));
    const supportsObj = linkedSupports.map((s) => (s.toObject ? s.toObject() : { ...s }));

    const bulkSnapshot = {
      user: userObj,
      donor: donorObj,
      donations: donationsObj,
      supports: supportsObj,
    };

    // Delete all from DB
    await User.findByIdAndDelete(user._id);
    if (linkedDonor) {
      await Donor.findByIdAndDelete(linkedDonor._id);
      await Donation.deleteMany({ donorId: linkedDonor._id });
      await Support.deleteMany({ donorId: linkedDonor._id });
    }

    // Create single audit log entry
    const auditLog = await AuditLog.create({
      action: 'PERMANENT_USER_DELETE',
      targetUserId: user._id,
      entityType: 'User',
      entityId: user._id,
      entityName: user.name || user.email,
      performedBy: req.user._id,
      previousValue: {
        name: user.name,
        email: user.email,
        role: user.role,
        donorCode: linkedDonor?.donorCode || null,
        donationsCount: linkedDonations.length,
        supportsCount: linkedSupports.length,
      },
      newValue: 'Permanently deleted user and all associated records',
      snapshot: bulkSnapshot,
      isReversible: true,
      ipAddress: req.ip || req.connection?.remoteAddress,
      userAgent: req.headers?.['user-agent'] || '',
    });

    res.json({
      message: 'User and all associated records permanently deleted',
      deletedCounts: {
        users: 1,
        donors: linkedDonor ? 1 : 0,
        donations: linkedDonations.length,
        supports: linkedSupports.length,
      },
      auditLogId: auditLog._id,
      auditLog,
    });
  } catch (error) {
    console.error('Permanent delete error:', error);
    res.status(500).json({ message: error.message || 'Server Error' });
  }
});

// @route   GET /api/admin/audit-log
// @desc    Get RBAC audit logs
router.get('/audit-log', async (req, res) => {
  try {
    const logs = await AuditLog.find()
      .populate('targetUserId', 'name email role')
      .populate('performedBy', 'name email role')
      .populate('reversedBy', 'name email role')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
});

// @route   POST /api/admin/audit-log/:id/revert
// @desc    Revert an action recorded in an audit log
router.post('/audit-log/:id/revert', async (req, res) => {
  try {
    const { reason } = req.body;

    // Caller must be super_admin or admin
    if (req.user.role !== 'super_admin' && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: Insufficient privileges to reverse audit actions' });
    }

    const log = await AuditLog.findById(req.params.id).populate('performedBy', 'name email role');
    if (!log) {
      return res.status(404).json({ message: 'Audit log entry not found' });
    }

    if (log.isReversed) {
      return res.status(400).json({ message: 'This action has already been reversed' });
    }

    if (log.isReversible === false || log.action === 'REVERT_ACTION') {
      return res.status(400).json({ message: 'This action cannot be reversed' });
    }

    // Role hierarchy rules:
    // Admin cannot revert super_admin actions
    // Admin cannot revert actions by another admin (can only revert staff, donor, or own actions)
    if (req.user.role === 'admin') {
      const performer = log.performedBy;
      if (performer) {
        if (performer.role === 'super_admin') {
          return res.status(403).json({ message: 'Forbidden: Admins cannot revert actions performed by a Super Admin' });
        }
        if (performer.role === 'admin' && performer._id.toString() !== req.user._id.toString()) {
          return res.status(403).json({ message: 'Forbidden: Admins cannot revert actions performed by other Admins' });
        }
      }
    }

    // Execute reversal depending on action
    const action = log.action;
    let details = '';

    if (action === 'ROLE_CHANGE') {
      const targetUser = await User.findById(log.targetUserId || log.entityId);
      if (!targetUser) {
        return res.status(404).json({ message: 'Target user not found' });
      }
      if (targetUser.role === 'super_admin' && req.user.role !== 'super_admin') {
        return res.status(403).json({ message: 'Forbidden: Cannot modify a super admin' });
      }
      if (targetUser.role === 'super_admin' && log.previousValue !== 'super_admin') {
        const superAdminCount = await User.countDocuments({ role: 'super_admin' });
        if (superAdminCount <= 1) {
          return res.status(400).json({ message: 'Cannot demote the last super admin' });
        }
      }
      targetUser.role = log.previousValue;
      await targetUser.save();
      details = `Restored role of ${targetUser.name || targetUser.email} to ${log.previousValue}`;
    } else if (action === 'STATUS_CHANGE') {
      const targetUser = await User.findById(log.targetUserId || log.entityId);
      if (!targetUser) {
        return res.status(404).json({ message: 'Target user not found' });
      }
      if (targetUser.role === 'super_admin' && req.user.role !== 'super_admin') {
        return res.status(403).json({ message: 'Forbidden: Cannot modify a super admin' });
      }
      targetUser.isActive = log.previousValue;
      await targetUser.save();
      details = `Restored status of ${targetUser.name || targetUser.email} to ${log.previousValue ? 'Active' : 'Inactive'}`;
    } else if (action === 'SOFT_DELETE_USER') {
      const targetUser = await User.findById(log.targetUserId || log.entityId);
      if (!targetUser) {
        return res.status(404).json({ message: 'Target user not found' });
      }
      targetUser.isDeleted = false;
      targetUser.deletedAt = null;
      targetUser.deletedBy = null;
      await targetUser.save();

      let linkedDonor = null;
      if (targetUser.donorId) {
        linkedDonor = await Donor.findById(targetUser.donorId);
      }
      if (!linkedDonor) {
        linkedDonor = await Donor.findOne({ userId: targetUser._id });
      }

      if (linkedDonor) {
        if (linkedDonor.userSoftDeleted) {
          linkedDonor.isDeleted = false;
          linkedDonor.userSoftDeleted = false;
          linkedDonor.deletedAt = null;
          await linkedDonor.save();
        }
        await Donation.updateMany(
          { donorId: linkedDonor._id, userSoftDeleted: true },
          { $set: { isDeleted: false, userSoftDeleted: false, deletedAt: null } }
        );
        await Support.updateMany(
          { donorId: linkedDonor._id, userSoftDeleted: true },
          { $set: { isDeleted: false, userSoftDeleted: false, deletedAt: null } }
        );
      }
      details = `Restored soft-deleted user ${targetUser.name || targetUser.email} and all associated records`;
    } else if (action === 'PERMANENT_USER_DELETE') {
      if (!log.snapshot || !log.snapshot.user) {
        return res.status(400).json({ message: 'Cannot reverse permanent deletion: missing snapshot' });
      }
      const { user: userSnap, donor: donorSnap, donations: donationsSnap = [], supports: supportsSnap = [] } = log.snapshot;

      // Restore user
      await User.replaceOne({ _id: userSnap._id }, userSnap, { upsert: true });

      // Restore donor if existed
      if (donorSnap && donorSnap._id) {
        await Donor.replaceOne({ _id: donorSnap._id }, donorSnap, { upsert: true });
      }

      // Restore donations
      if (donationsSnap.length > 0) {
        for (const dono of donationsSnap) {
          await Donation.replaceOne({ _id: dono._id }, dono, { upsert: true });
        }
      }

      // Restore supports
      if (supportsSnap.length > 0) {
        for (const supp of supportsSnap) {
          await Support.replaceOne({ _id: supp._id }, supp, { upsert: true });
        }
      }

      details = `Bulk restored user ${userSnap.name || userSnap.email}, donor profile, and ${donationsSnap.length} donation records`;
    } else {
      // Determine model from entityType or action string
      let entityType = log.entityType;
      if (!entityType && action.includes('_')) {
        const rawType = action.split('_')[1];
        if (rawType === 'FAMILY') entityType = 'Family';
        else if (rawType === 'DONATION') entityType = 'Donation';
        else if (rawType === 'DONOR') entityType = 'Donor';
        else if (rawType === 'EVENT') entityType = 'Event';
        else if (rawType === 'SUPPORT') entityType = 'Support';
      }

      const models = {
        Family,
        Donation,
        Donor,
        Event,
        Support,
      };

      const Model = models[entityType];
      if (!Model) {
        return res.status(400).json({ message: `Reversal not supported for entity type: ${entityType || 'unknown'}` });
      }

      if (action.startsWith('CREATE_')) {
        // Reversal of create is deleting the created entity
        if (log.entityId) {
          await Model.findByIdAndDelete(log.entityId);
          details = `Deleted ${entityType} record (${log.entityName || log.entityId})`;
        } else {
          return res.status(400).json({ message: 'Cannot reverse creation: missing entity ID' });
        }
      } else if (action.startsWith('DELETE_')) {
        // Reversal of delete is restoring from snapshot
        if (!log.snapshot) {
          return res.status(400).json({ message: 'Cannot reverse deletion: no snapshot preserved' });
        }
        const restoreData = { ...log.snapshot };
        if (log.entityId && !restoreData._id) {
          restoreData._id = log.entityId;
        }
        await Model.create(restoreData);
        details = `Restored deleted ${entityType} record (${log.entityName || log.entityId})`;
      } else if (action.startsWith('UPDATE_')) {
        // Reversal of update is replacing/updating with snapshot
        if (!log.snapshot) {
          return res.status(400).json({ message: 'Cannot reverse update: no snapshot preserved' });
        }
        await Model.replaceOne({ _id: log.entityId }, log.snapshot, { upsert: true });
        details = `Restored ${entityType} record (${log.entityName || log.entityId}) to prior state`;
      } else {
        return res.status(400).json({ message: `Unsupported action reversal: ${action}` });
      }
    }

    // Mark original log as reversed
    log.isReversed = true;
    log.reversedBy = req.user._id;
    log.reversedAt = new Date();
    log.reversalReason = reason || '';

    // Create REVERT_ACTION audit log entry
    const reversalLog = await AuditLog.create({
      action: 'REVERT_ACTION',
      entityType: log.entityType || 'AuditLog',
      entityId: log.entityId || log._id,
      entityName: log.entityName || `Log #${log._id.toString().slice(-6)}`,
      targetUserId: log.targetUserId,
      performedBy: req.user._id,
      previousValue: `Reversed: ${log.action}`,
      newValue: details || `Rolled back action ${log.action}`,
      isReversible: false,
      reversalReason: reason || '',
      ipAddress: req.ip || req.connection.remoteAddress,
      userAgent: req.headers['user-agent'] || ''
    });

    log.reversalLogId = reversalLog._id;
    await log.save();

    const updatedLog = await AuditLog.findById(log._id)
      .populate('targetUserId', 'name email role')
      .populate('performedBy', 'name email role')
      .populate('reversedBy', 'name email role');

    res.json({
      message: 'Action successfully reversed',
      log: updatedLog,
      reversalLog
    });
  } catch (error) {
    console.error('Reversal Error:', error);
    res.status(500).json({ message: error.message || 'Server Error while reversing action' });
  }
});

module.exports = router;
