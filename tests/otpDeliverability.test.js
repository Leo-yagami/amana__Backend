const { describe, it } = require('node:test');
const assert = require('node:assert');
const { buildOtpEmailPayload } = require('../utils/mailer');

describe('Task 1: OTP Email Deliverability & Anti-Spam Heuristics', () => {
  const sampleSignup = {
    to: 'testuser@example.com',
    otp: '739201',
    type: 'signup',
    name: 'Abebe',
  };

  const sampleForgot = {
    to: 'testuser@example.com',
    otp: '518290',
    type: 'forgot-password',
    name: 'Sara',
  };

  it('builds a brand-first subject line that avoids raw number spam triggers for signup', () => {
    const payload = buildOtpEmailPayload(sampleSignup);
    assert.strictEqual(payload.subject, 'Amana verification code: 739201');
    assert.strictEqual(payload.subject.startsWith('739201'), false, 'Subject must not start with raw numbers');
  });

  it('builds a brand-first subject line for password reset', () => {
    const payload = buildOtpEmailPayload(sampleForgot);
    assert.strictEqual(payload.subject, 'Amana password reset code: 518290');
    assert.strictEqual(payload.subject.startsWith('518290'), false);
  });

  it('does NOT include Auto-Submitted headers that trigger Outlook/Exchange junk sorting', () => {
    const payload = buildOtpEmailPayload(sampleSignup);
    assert.strictEqual(payload.headers && payload.headers['Auto-Submitted'], undefined, 'Auto-Submitted header must not be set');
    assert.strictEqual(payload.headers && payload.headers['X-Auto-Response-Suppress'], undefined, 'X-Auto-Response-Suppress must not be set');
  });

  it('does NOT include fake urgency headers (X-Priority: 1, urgent) that trigger spam heuristics', () => {
    const payload = buildOtpEmailPayload(sampleSignup);
    assert.strictEqual(payload.headers && payload.headers['X-Priority'], undefined, 'X-Priority must not be set to urgent/1');
    assert.strictEqual(payload.headers && payload.headers['Priority'], undefined, 'Priority header must not be forced');
    assert.strictEqual(payload.headers && payload.headers['Importance'], undefined, 'Importance header must not be forced');
  });

  it('does NOT leak localhost URLs into email when in production mode without explicit override', () => {
    const originalEnv = process.env.NODE_ENV;
    const originalOverride = process.env.ALLOW_LOCALHOST_EMAIL_LINKS;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.ALLOW_LOCALHOST_EMAIL_LINKS;
      const payload = buildOtpEmailPayload(sampleSignup);
      assert.strictEqual(/localhost/i.test(payload.html), false, 'HTML body must not contain localhost links in production');
      assert.strictEqual(/localhost/i.test(payload.text), false, 'Plain text body must not contain localhost links in production');
    } finally {
      process.env.NODE_ENV = originalEnv;
      if (originalOverride) process.env.ALLOW_LOCALHOST_EMAIL_LINKS = originalOverride;
    }
  });

  const sampleSignupWithToken = {
    to: 'testuser@example.com',
    otp: '739201',
    type: 'signup',
    name: 'Abebe',
    retrievalToken: 'a1b2c3d4e5f6789012345678',
  };

  const sampleForgotWithToken = {
    to: 'testuser@example.com',
    otp: '518290',
    type: 'forgot-password',
    name: 'Sara',
    retrievalToken: 'fedcba098765432112345678',
  };

  it('renders a dedicated "View Security Code" link without exposing raw 6-digit codes in email body or subject', () => {
    const payload = buildOtpEmailPayload(sampleSignupWithToken);
    assert.strictEqual(payload.subject.includes('739201'), false, 'Subject must not reveal raw code');
    assert.strictEqual(payload.html.includes('739201'), false, 'HTML must not reveal raw code');
    assert.strictEqual(payload.text.includes('739201'), false, 'Plaintext must not reveal raw code');
    assert.match(payload.html, /security-code\?token=a1b2c3d4e5f6789012345678/, 'Must link to security-code with token');
    assert.match(payload.html, /View Security Code/i, 'Must render View Security Code button');
  });

  it('attaches BCC when sending to SMTP_USER to prevent Gmail inbox skip on self-send', () => {
    const originalUser = process.env.SMTP_USER;
    try {
      process.env.SMTP_USER = 'testuser@example.com';
      const payload = buildOtpEmailPayload(sampleSignup);
      assert.strictEqual(payload.bcc, 'testuser@example.com', 'BCC must be set to recipient when self-sending to prevent Gmail skipping inbox');
    } finally {
      process.env.SMTP_USER = originalUser;
    }
  });

  it('does NOT contain raw inline SVG tags that break in Gmail and Outlook', () => {
    const payload = buildOtpEmailPayload(sampleSignup);
    assert.strictEqual(/<svg[^>]*>/i.test(payload.html), false, 'Email HTML must not contain raw SVG tags');
  });

  it('does NOT contain zero-pixel or opacity zero hidden text CSS in the HTML template', () => {
    const payload = buildOtpEmailPayload(sampleSignup);
    assert.strictEqual(/opacity:\s*0/i.test(payload.html), false, 'HTML must not use opacity: 0 hidden text');
    assert.strictEqual(/font-size:\s*1px/i.test(payload.html), false, 'HTML must not use font-size: 1px hidden text');
    assert.strictEqual(/max-height:\s*0px/i.test(payload.html), false, 'HTML must not use max-height: 0px hidden text');
  });

  it('provides a clean, synchronized plain-text alternative body', () => {
    const payload = buildOtpEmailPayload(sampleSignup);
    assert.ok(payload.text, 'Must provide text version');
    assert.match(payload.text, /739201/);
    assert.match(payload.text, /Amana/);
  });

  it('renders a bulletproof 6-digit OTP code block with 1-tap select CSS', () => {
    const payload = buildOtpEmailPayload(sampleSignup);
    assert.match(payload.html, /739201/, 'Email HTML must display the OTP code');
    assert.match(payload.html, /user-select:\s*all/i, 'OTP digits must have user-select: all for 1-tap select');
    assert.match(payload.html, /letter-spacing/i, 'OTP digits must have clear letter spacing');
  });
});
