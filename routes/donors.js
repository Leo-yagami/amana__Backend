const express = require('express');
const router = express.Router();
const Donor = require('../models/Donors');
const { sendDonorThankYouEmail } = require('../utils/mailer');
const { canSendThank } = require('../utils/thankPolicy');
const { protect } = require('../middleware/authMiddleware');
const { authorizePermission } = require('../middleware/authorize');

/**
 * POST /api/donors/:id/thank
 * Send gratitude and appreciation email to a ranked contributor
 */
router.post('/:id/thank', protect, authorizePermission('donors:read'), async (req, res) => {
  const { id } = req.params;

  try {
    const donor = await Donor.findById(id);
    if (!donor) {
      return res.status(404).json({ error: 'Donor not found' });
    }

    if (!donor.email || !donor.email.trim()) {
      return res.status(400).json({
        error: 'No email on file',
        message: `No email on file for ${donor.name}. Update their profile to send thanks.`,
        donorId: donor._id,
        hasEmail: false,
      });
    }

    const eligibility = canSendThank(donor);
    if (!eligibility.allowed) {
      return res.status(400).json({
        error: 'Thank-you not allowed',
        message: eligibility.reason,
      });
    }

    const total = donor.totalDonated || 0;
    const tier =
      total >= 50000 ? 'Diamond' :
      total >= 25000 ? 'Gold' :
      total >= 10000 ? 'Silver' :
      total >= 1000  ? 'Bronze' : 'Community Member';

    await sendDonorThankYouEmail({
      to: donor.email.trim(),
      name: donor.name,
      totalDonated: total,
      donationCount: donor.donationCount || 0,
      tier,
    });

    if (typeof donor.save === 'function') {
      donor.lastThankedAt = new Date();
      await donor.save();
    }

    return res.status(200).json({
      success: true,
      message: `Thank-you note delivered to ${donor.name}`,
      recipient: donor.email.trim(),
      thankedAt: new Date(),
    });
  } catch (error) {
    console.error('Error sending donor thank-you email:', error);
    return res.status(500).json({ error: 'Failed to send thank-you email' });
  }
});

module.exports = router;
