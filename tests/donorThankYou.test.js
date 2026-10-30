const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');

const mailer = require('../utils/mailer');

describe('Task 1: Donor Thank-You Mailer Function', () => {
  let sentMails = [];

  beforeEach(() => {
    sentMails = [];
    mailer.transporter.sendMail = async (options) => {
      sentMails.push(options);
      return { messageId: 'mock-donor-msg-' + Date.now(), accepted: [options.to] };
    };
  });

  it('sendDonorThankYouEmail sends formatted appreciation email with stats & non-wrapping tier badge', async () => {
    assert.strictEqual(
      typeof mailer.sendDonorThankYouEmail,
      'function',
      'sendDonorThankYouEmail must be exported'
    );

    const result = await mailer.sendDonorThankYouEmail({
      to: 'dawit@example.com',
      name: 'Dawit Hailu',
      totalDonated: 50000,
      donationCount: 8,
      tier: 'Diamond',
    });

    assert.ok(result.messageId);
    assert.strictEqual(sentMails.length, 1);
    const mail = sentMails[0];

    assert.strictEqual(mail.to, 'dawit@example.com');
    assert.match(mail.subject, /gratitude/i);
    assert.match(mail.subject, /Dawit Hailu/);
    assert.match(mail.html, /Dawit Hailu/);
    assert.match(mail.html, /Diamond/);
    assert.match(mail.html, /50,000|50000/);
    assert.match(mail.html, /white-space:\s*nowrap/i, 'Badge must be non-wrapping');
    assert.match(mail.html, /nowrap/i, 'Cell must have nowrap protection');
    assert.match(mail.text, /Dawit Hailu/);
    assert.match(mail.text, /Diamond/);
  });
});
