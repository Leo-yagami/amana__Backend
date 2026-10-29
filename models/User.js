const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  email: { 
    type: String, 
    required: true, 
    unique: true 
  },
  name: { type: String, required: true },
  phoneNumber: { type: String, unique: true, sparse: true },
  
  // Local auth fields
  password: { type: String }, // null for OAuth users
  authType: { 
    type: String, 
    enum: ['local', 'google'], 
    default: 'local' 
  },
  
  // OAuth fields
  googleId: { type: String, unique: true, sparse: true },
  avatar: { type: String },
  donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Donor' },

  // RBAC fields
  role: {
    type: String,
    enum: ['super_admin', 'admin', 'staff', 'donor'],
    default: 'donor'
  },
  permissions: {
    type: [String],
    default: []
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isDeleted: {
    type: Boolean,
    default: false,
    index: true
  },
  deletedAt: {
    type: Date,
    default: null
  },
  deletedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  lastLoginAt: {
    type: Date
  }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
