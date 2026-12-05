const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false, // Now optional, for general CRUD
    },
    entityType: {
      type: String,
      required: false, // e.g., 'Family', 'Donation', 'Donor'
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: false,
    },
    entityName: {
      type: String,
      default: "",
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    previousValue: {
      type: mongoose.Schema.Types.Mixed, // Can store old role or old status
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed, // Can store new role or new status
    },
    snapshot: {
      type: mongoose.Schema.Types.Mixed, // Stored document state for undo/rollback
    },
    isReversible: {
      type: Boolean,
      default: true,
    },
    isReversed: {
      type: Boolean,
      default: false,
    },
    reversedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    reversedAt: {
      type: Date,
    },
    reversalReason: {
      type: String,
      default: "",
    },
    reversalLogId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuditLog",
    },
    ipAddress: {
      type: String,
      default: "",
    },
    userAgent: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("AuditLog", auditLogSchema);
