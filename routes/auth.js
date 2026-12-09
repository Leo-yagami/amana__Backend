const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const { protect } = require('../middleware/authMiddleware');
const { computeUserPermissions } = require('../middleware/authorize');
const Donor = require('../models/Donors')
const Donation = require('../models/Donations')

const crypto = require('crypto');
const Otp = require('../models/Otp');
const { sendOtpEmail } = require('../utils/mailer');
const {
  getEthiopianPhoneVariants,
  isValidEthiopianPhone,
  normalizeEthiopianPhone,
} = require('../utils/phoneUtils');

const router = express.Router();

// @route   POST /api/auth/register
// @desc    Register new user
router.post('/signup', async (req, res) => {
  try {
    const {fullName, email, password } = req.body;

    const userExists = await User.findOne({ email });

    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }


    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({
      name: fullName,
      email,
      password: hashedPassword,
      authType: 'local'
    });

    // Create / find Donor record 
    const payload = {
      name: user.name,
      email: user.email,
      donorType: 'Individual',
      notes: 'logged in from sign up page'
    };

    let donor = await Donor.findOne({ email: payload.email });
    if (!donor) {
      donor = await Donor.create({ ...payload, userId: user._id });
      user.donorId = donor._id;
      await user.save();
    } else {
      if (!user.donorId) {
        user.donorId = donor._id;
        await user.save();
      }
      if (!donor.userId) {
        donor.userId = user._id;
        await donor.save();
      }
    }

    const token = generateToken(res, user._id, user.name, user.email);
    
    res.status(201).json({
      _id: user._id,
      fullName: user.name,
      email: user.email,
      phoneNumber: user.phoneNumber,
      authType: user.authType,
      avatar: user.avatar,
      donorId: user.donorId || null,
      role: user.role,
      permissions: computeUserPermissions(user),
      token
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   POST /api/auth/login
// @desc    Authenticate user & get token
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    
    if (user && (await bcrypt.compare(password, user.password))) {
      // Check if account has been disabled / deactivated
      if (user.isDeleted === true || user.isActive === false) {
        return res.status(403).json({
          message: 'Your account has been deactivated. Please contact an administrator.',
          code: 'ACCOUNT_DISABLED'
        });
      }

      // Ensure a Donor record exists for this user
      const donorPayload = {
        name: user.name,
        email: user.email,
        donorType: 'Individual',
        notes: 'auto-created on login'
      };
      let existingDonor = await Donor.findOne({ email: user.email });
      if (!existingDonor) {
        existingDonor = await Donor.create({ ...donorPayload, userId: user._id });
      } else if (!existingDonor.userId) {
        existingDonor.userId = user._id;
        await existingDonor.save();
      }
      if (!user.donorId) {
        user.donorId = existingDonor._id;
        await user.save();
      }

      const token = generateToken(res, user._id, user.name, user.email);
      
      res.json({
        _id: user._id,
        fullName: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        authType: user.authType,
        avatar: user.avatar,
        donorId: user.donorId || null,
        role: user.role,
        permissions: computeUserPermissions(user),
        token
      });
    } else {
      res.status(401).json({ message: 'Invalid email or password' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @route   POST /api/auth/logout
// @desc    Logout user / clear cookie
router.post('/logout', (req, res) => {
  res.cookie('token', '', {
    httpOnly: true,
    expires: new Date(0)
  });
  res.json({ message: 'Logged out successfully' });
});

// @route   GET /api/auth/me
// @desc    Get current user (used by React to rehydrate state)
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    res.json({
      _id: user._id,
      fullName: user.name,
      email: user.email,
      phoneNumber: user.phoneNumber,
      authType: user.authType,
      avatar: user.avatar,
      donorId: user.donorId || null,
      role: user.role,
      permissions: computeUserPermissions(user)
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/auth/me
// @desc    Update user profile (name, email, phoneNumber, avatar)
// @access  Private
router.put('/me', protect, async (req, res) => {
  try {
    const { name, email, phoneNumber, avatar } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Google OAuth users cannot modify name, email, or password
    if (user.authType === 'google') {
      if (name && name !== user.name) {
        return res.status(400).json({ message: 'Google OAuth users cannot modify their name' });
      }
      if (email && email !== user.email) {
        return res.status(400).json({ message: 'Google OAuth users cannot modify their email' });
      }
    }

    // Check if email is already taken by another user or donor
    if (email && email !== user.email) {
      const existingUser = await User.findOne({ email });
      if (existingUser) {
        return res.status(400).json({ message: 'Email is already in use' });
      }
      const existingDonor = await Donor.findOne({ email, _id: { $ne: user.donorId } });
      if (existingDonor) {
        return res.status(400).json({ message: 'Email is already in use' });
      }
      user.email = email;
    }

    // Check if phoneNumber is already taken by another user or donor
    if (phoneNumber && phoneNumber !== user.phoneNumber) {
      const existingUser = await User.findOne({ phoneNumber });
      if (existingUser) {
        return res.status(400).json({ message: 'Phone number is already in use' });
      }
      const existingDonor = await Donor.findOne({ phone: phoneNumber, _id: { $ne: user.donorId } });
      if (existingDonor) {
        return res.status(400).json({ message: 'Phone number is already in use' });
      }
      user.phoneNumber = phoneNumber;
    }

    // Update fields if provided
    if (name) user.name = name;
    if (avatar) user.avatar = avatar;

    await user.save();

    // Sync changes to linked Donor record and past Donations
    if (user.donorId) {
      const donorUpdates = {};
      if (name) donorUpdates.name = name;
      if (phoneNumber) donorUpdates.phone = phoneNumber;
      if (avatar) donorUpdates.avatar = avatar;
      if (Object.keys(donorUpdates).length > 0) {
        await Donor.findByIdAndUpdate(user.donorId, donorUpdates);
      }
      // Keep denormalized donorName in sync on all past donations
      if (name) {
        await Donation.updateMany({ donorId: user.donorId }, { donorName: name });
      }
    }

    res.json({
      _id: user._id,
      fullName: user.name,
      email: user.email,
      phoneNumber: user.phoneNumber,
      authType: user.authType,
      avatar: user.avatar,
      donorId: user.donorId || null,
      role: user.role,
      permissions: computeUserPermissions(user)
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Email or phone number already in use' });
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/auth/change-password
// @desc    Change user password (local auth only)
// @access  Private
router.post('/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Google OAuth users cannot change password
    if (user.authType === 'google') {
      return res.status(400).json({ message: 'Google OAuth users cannot change password' });
    }

    // Verify current password
    if (!user.password) {
      return res.status(400).json({ message: 'No password set for this account' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/auth/signup-otp
// @desc    Dispatch 6-digit OTP to user's real email for signup verification
router.post('/signup-otp', async (req, res) => {
  try {
    const { email, fullName, phoneNumber } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Email address is required' });
    }

    if (phoneNumber && !isValidEthiopianPhone(phoneNumber)) {
      return res.status(400).json({ message: 'Please provide a valid Ethiopian mobile number' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const phoneVariants = phoneNumber ? getEthiopianPhoneVariants(phoneNumber) : [];

    // Check if account or phone already exists concurrently across User and Donor
    const [existingUserEmail, existingDonorEmail, existingUserPhone, existingDonorPhone] = await Promise.all([
      User.findOne({ email: normalizedEmail }),
      Donor.findOne({ email: normalizedEmail }),
      phoneVariants.length > 0 ? User.findOne({ phoneNumber: { $in: phoneVariants } }) : null,
      phoneVariants.length > 0 ? Donor.findOne({ phone: { $in: phoneVariants } }) : null,
    ]);

    if (existingUserEmail || existingDonorEmail) {
      return res.status(400).json({ message: 'User with this email already exists' });
    }

    if (existingUserPhone || existingDonorPhone) {
      return res.status(400).json({ message: 'Phone number is already registered' });
    }

    // Generate random cryptographic 6-digit OTP and 24-byte secure retrieval token
    const otp = crypto.randomInt(100000, 999999).toString();
    const retrievalToken = crypto.randomBytes(24).toString('hex');

    // Store in Otp collection via single atomic upsert (10m TTL)
    await Otp.findOneAndUpdate(
      { email: normalizedEmail, type: 'signup' },
      { otp, retrievalToken, createdAt: new Date() },
      { upsert: true, new: true }
    );

    // Dispatch authentic branded HTML email to user's real inbox asynchronously via warm SMTP pool
    sendOtpEmail({
      to: normalizedEmail,
      otp,
      type: 'signup',
      name: fullName || 'there',
      retrievalToken,
    }).catch(err => {
      console.error(`[Auth Mailer Error] Failed to deliver signup OTP to ${normalizedEmail}:`, err.message);
    });

    res.json({ message: 'Verification code sent to your email' });
  } catch (error) {
    console.error('[Auth OTP Error] signup-otp failed:', error);
    res.status(500).json({ message: 'Failed to send verification code. Please check your email configuration.' });
  }
});

// @route   POST /api/auth/verify-signup
// @desc    Verify 6-digit OTP and complete user registration in database
router.post('/verify-signup', async (req, res) => {
  try {
    const { email, otp, fullName, password, phoneNumber } = req.body;
    if (!email || !otp || !password || !fullName) {
      return res.status(400).json({ message: 'All required fields must be provided' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Verify OTP against Otp collection
    const otpRecord = await Otp.findOne({ email: normalizedEmail, type: 'signup' });
    if (!otpRecord) {
      return res.status(400).json({ message: 'Verification code has expired or was not requested. Please request a new code.' });
    }

    // Strict 10-minute (600s) expiration check
    const isExpired = Date.now() - new Date(otpRecord.createdAt).getTime() > 600 * 1000;
    if (isExpired) {
      await Otp.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({ message: 'Verification code has expired. Please request a new code.' });
    }

    if (otpRecord.otp !== otp) {
      return res.status(400).json({ message: 'Invalid verification code' });
    }

    // Check if user already exists
    const userExists = await User.findOne({ email: normalizedEmail });
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const normalizedPhone = phoneNumber ? normalizeEthiopianPhone(phoneNumber, 'local') : undefined;
    const phoneVariants = phoneNumber ? getEthiopianPhoneVariants(phoneNumber) : [];

    let user = null;
    try {
      user = await User.create({
        name: fullName,
        email: normalizedEmail,
        password: hashedPassword,
        phoneNumber: normalizedPhone || undefined,
        authType: 'local',
      });

      // Check if an existing Donor matches this email OR phone number variants
      let donor = await Donor.findOne({
        $or: [
          { email: normalizedEmail },
          ...(phoneVariants.length > 0 ? [{ phone: { $in: phoneVariants } }] : []),
        ],
      });

      if (donor) {
        if (!donor.userId) {
          donor.userId = user._id;
        }
        if (!donor.phone && normalizedPhone) {
          donor.phone = normalizedPhone;
        }
        await donor.save();
      } else {
        donor = await Donor.create({
          name: user.name,
          email: user.email,
          donorType: 'Individual',
          notes: 'logged in from verified sign up',
          phone: normalizedPhone || undefined,
          userId: user._id,
        });
      }

      user.donorId = donor._id;
      await user.save();
    } catch (creationError) {
      if (user && user._id) {
        await User.deleteOne({ _id: user._id }).catch(e => console.error('[Rollback Error] Cleanup failed:', e));
      }
      throw creationError;
    }

    // Delete used OTP
    await Otp.deleteOne({ _id: otpRecord._id });

    const token = generateToken(res, user._id, user.name, user.email);

    res.status(201).json({
      _id: user._id,
      fullName: user.name,
      email: user.email,
      phoneNumber: user.phoneNumber,
      authType: user.authType,
      avatar: user.avatar,
      donorId: user.donorId || null,
      role: user.role,
      permissions: computeUserPermissions(user),
      token,
    });
  } catch (error) {
    console.error('[Auth OTP Error] verify-signup failed:', error);
    res.status(500).json({ message: error.message || 'Server error during signup verification' });
  }
});

// @route   POST /api/auth/forgot-password
// @desc    Dispatch 6-digit OTP for password recovery
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Email address is required' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail }).select('name authType').lean();
    if (!user) {
      return res.status(404).json({ message: 'No account found with this email address' });
    }

    if (user.authType === 'google') {
      return res.status(400).json({ message: 'This account uses Google Sign-In. Please sign in with Google.' });
    }

    // Generate random 6-digit OTP and 24-byte secure retrieval token
    const otp = crypto.randomInt(100000, 999999).toString();
    const retrievalToken = crypto.randomBytes(24).toString('hex');

    // Store in Otp collection via single atomic upsert (10m TTL)
    await Otp.updateOne(
      { email: normalizedEmail, type: 'forgot-password' },
      { $set: { otp, retrievalToken, createdAt: new Date() } },
      { upsert: true }
    );

    // Dispatch recovery email asynchronously via warm SMTP pool
    sendOtpEmail({
      to: normalizedEmail,
      otp,
      type: 'forgot-password',
      name: user.name,
      retrievalToken,
    }).catch(err => {
      console.error(`[Auth Mailer Error] Failed to deliver recovery OTP to ${normalizedEmail}:`, err.message);
    });

    res.json({ message: 'Verification code sent to your email' });
  } catch (error) {
    console.error('[Auth OTP Error] forgot-password failed:', error);
    res.status(500).json({ message: 'Failed to send recovery code. Please try again.' });
  }
});

// @route   GET /api/auth/reveal-otp/:token
// @desc    Retrieve OTP securely for single-purpose copy display
router.get('/reveal-otp/:token', async (req, res) => {
  try {
    const { token } = req.params;
    if (!token || typeof token !== 'string' || token.length < 16) {
      return res.status(400).json({ message: 'Invalid or missing verification token' });
    }

    const record = await Otp.findOne({ retrievalToken: token }).lean();
    if (!record) {
      return res.status(404).json({ message: 'Verification link expired or not found' });
    }

    // Calculate remaining TTL (10 minutes = 600s)
    const now = Date.now();
    const created = new Date(record.createdAt).getTime();
    const elapsedSec = Math.floor((now - created) / 1000);
    const expiresInSeconds = Math.max(0, 600 - elapsedSec);

    res.json({
      otp: record.otp,
      type: record.type,
      expiresInSeconds,
      email: record.email,
    });
  } catch (error) {
    console.error('[Auth OTP Error] reveal-otp failed:', error);
    res.status(500).json({ message: 'Failed to retrieve verification code' });
  }
});

// @route   POST /api/auth/verify-otp
// @desc    Verify 6-digit OTP before allowing password reset
router.post('/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      return res.status(400).json({ message: 'Email and verification code are required' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const otpRecord = await Otp.findOne({ email: normalizedEmail, type: 'forgot-password' });

    if (!otpRecord) {
      return res.status(400).json({ message: 'Verification code has expired or was not requested' });
    }

    // Strict 10-minute (600s) expiration check
    const isExpired = Date.now() - new Date(otpRecord.createdAt).getTime() > 600 * 1000;
    if (isExpired) {
      await Otp.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({ message: 'Verification code has expired. Please request a new code.' });
    }

    if (otpRecord.otp !== otp) {
      return res.status(400).json({ message: 'Invalid verification code' });
    }

    res.json({ verified: true });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error' });
  }
});

// @route   POST /api/auth/reset-password
// @desc    Reset user password using verified OTP
router.post('/reset-password', async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: 'Email, code, and new password are required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters long' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const otpRecord = await Otp.findOne({ email: normalizedEmail, type: 'forgot-password' });

    if (!otpRecord || otpRecord.otp !== otp) {
      return res.status(400).json({ message: 'Invalid or expired verification code' });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    // Consume OTP so it cannot be reused
    await Otp.deleteOne({ _id: otpRecord._id });

    res.json({ success: true, message: 'Password reset successfully' });
  } catch (error) {
    console.error('[Auth OTP Error] reset-password failed:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
});

module.exports = router;