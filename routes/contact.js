const express = require('express');
const router = express.Router();
const { sendContactDispatchEmail, sendContactAutoReplyEmail } = require('../utils/mailer');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/contact
 * Public dispatch endpoint for the contact form.
 * Dispatches notification to admin inbox and sends confirmation auto-reply to visitor.
 */
router.post('/', async (req, res) => {
  try {
    const { name, email, phone, subcity, subject, message } = req.body || {};

    // Validate required fields
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Name is required.' });
    }
    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }
    if (!phone || typeof phone !== 'string' || !phone.trim()) {
      return res.status(400).json({ error: 'Phone number is required.' });
    }
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message content is required.' });
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    const trimmedSubcity = (subcity && typeof subcity === 'string' && subcity.trim()) ? subcity.trim() : 'Not specified';
    const trimmedSubject = (subject && typeof subject === 'string' && subject.trim()) ? subject.trim() : 'General Inquiry';
    const trimmedMessage = message.trim();

    // Unique tracking reference code: DISP-XXXXXX (6 digits)
    const referenceCode = 'DISP-' + Math.floor(100000 + Math.random() * 900000);

    // 1. Deliver dispatch email to admin inbox (with replyTo set to visitor)
    await sendContactDispatchEmail({
      name: trimmedName,
      email: trimmedEmail,
      phone: trimmedPhone,
      subcity: trimmedSubcity,
      subject: trimmedSubject,
      message: trimmedMessage,
      referenceCode,
    });

    // 2. Deliver branded confirmation auto-reply to visitor (non-blocking)
    sendContactAutoReplyEmail({
      to: trimmedEmail,
      name: trimmedName,
      referenceCode,
      subject: trimmedSubject,
    }).catch((err) => {
      console.error('[Contact Route] Visitor confirmation auto-reply non-blocking error:', err.message);
    });

    return res.status(200).json({
      success: true,
      referenceCode,
      message: 'Your inquiry has been received and dispatched to our direct aid team.',
    });
  } catch (error) {
    console.error('[Contact Route] Error processing contact dispatch:', error);
    return res.status(500).json({
      error: 'Failed to dispatch inquiry. Please try again or reach out directly by phone.',
    });
  }
});

module.exports = router;
