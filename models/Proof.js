'use strict';
const mongoose = require('mongoose');

const proofCounterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false }
);

const proofEventSchema = new mongoose.Schema(
  {
    at: { type: Date, required: true, default: Date.now },
    action: { type: String, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    meta: { type: mongoose.Schema.Types.Mixed },
  },
  { _id: false }
);

const proofSchema = new mongoose.Schema(
  {
    serial: { type: String, required: true, unique: true, index: true },
    type: {
      type: String,
      enum: ['single-receipt', 'annual-statement'],
      required: true,
    },
    taxYear: { type: String, required: true },
    donorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Donor',
      required: true,
      index: true,
    },
    donationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Donation',
    },
    status: {
      type: String,
      enum: ['issued', 'void', 'superseded'],
      default: 'issued',
      required: true,
      index: true,
    },
    issuedAt: { type: Date, required: true },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    snapshotHash: { type: String, required: true },
    verifyToken: { type: String, required: true },
    supersedes: { type: String },
    void: {
      at: { type: Date },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reason: { type: String },
    },
    pdf: {
      key: { type: String },
      url: { type: String },
      sha256: { type: String },
      bytes: { type: Number },
      attachedAt: { type: Date },
    },
    events: { type: [proofEventSchema], default: [] },
  },
  { timestamps: true }
);

// One live issued proof per single donation
proofSchema.index(
  { type: 1, donationId: 1 },
  {
    unique: true,
    partialFilterExpression: { type: 'single-receipt', status: 'issued' },
  }
);

// One live issued annual statement per donor + taxYear
proofSchema.index(
  { type: 1, donorId: 1, taxYear: 1 },
  {
    unique: true,
    partialFilterExpression: { type: 'annual-statement', status: 'issued' },
  }
);

const ProofCounter =
  mongoose.models.ProofCounter || mongoose.model('ProofCounter', proofCounterSchema);
const Proof = mongoose.models.Proof || mongoose.model('Proof', proofSchema);

module.exports = { Proof, ProofCounter };
