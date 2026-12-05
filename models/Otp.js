const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    index: true,
  },
  otp: {
    type: String,
    required: true,
  },
  type: {
    type: String,
    enum: ['signup', 'forgot-password'],
    required: true,
  },
  retrievalToken: {
    type: String,
    index: true,
    sparse: true,
  },
  // Auto-expire documents after 10 minutes (600 seconds)
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 600,
  },
});

// Ensure compound index for fast lookups by email + type
otpSchema.index({ email: 1, type: 1 });

module.exports = mongoose.model('Otp', otpSchema);
