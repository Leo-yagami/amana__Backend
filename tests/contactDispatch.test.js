const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');

const mailer = require('../utils/mailer');

describe('Task 1: Contact Mailer Functions', () => {
  let sentMails = [];

  beforeEach(() => {
    sentMails = [];
    mailer.transporter.sendMail = async (options) => {
      sentMails.push(options);
      return { messageId: 'mock-msg-' + Date.now(), accepted: [options.to] };
    };
  });

  it('sendContactDispatchEmail sends formatted email to admin with replyTo set to visitor email', async () => {
    assert.strictEqual(
      typeof mailer.sendContactDispatchEmail,
      'function',
      'sendContactDispatchEmail must be exported'
    );

    const result = await mailer.sendContactDispatchEmail({
      name: 'Almaz Bekele',
      email: 'almaz@example.com',
      phone: '+251911234567',
      subcity: 'Kirkos',
      subject: 'Direct Family Referral',
      message: 'Need urgent assistance for vulnerable family in Woreda 03.',
      referenceCode: 'DISP-847291',
    });

    assert.ok(result.messageId);
    assert.strictEqual(sentMails.length, 1);
    const mail = sentMails[0];

    assert.strictEqual(mail.to, process.env.CONTACT_EMAIL || process.env.SMTP_USER);
    assert.strictEqual(mail.replyTo, 'almaz@example.com');
    assert.match(mail.subject, /DISP-847291/);
    assert.match(mail.subject, /Direct Family Referral/);
    assert.match(mail.html, /Almaz Bekele/);
    assert.match(mail.html, /\+251911234567/);
    assert.match(mail.html, /Kirkos/);
    assert.match(mail.html, /Need urgent assistance for vulnerable family/);
  });

  it('sendContactAutoReplyEmail sends branded confirmation to visitor with reference code', async () => {
    assert.strictEqual(
      typeof mailer.sendContactAutoReplyEmail,
      'function',
      'sendContactAutoReplyEmail must be exported'
    );

    const result = await mailer.sendContactAutoReplyEmail({
      to: 'almaz@example.com',
      name: 'Almaz Bekele',
      referenceCode: 'DISP-847291',
      subject: 'Direct Family Referral',
    });

    assert.ok(result.messageId);
    assert.strictEqual(sentMails.length, 1);
    const mail = sentMails[0];

    assert.strictEqual(mail.to, 'almaz@example.com');
    assert.match(mail.subject, /DISP-847291/);
    assert.match(mail.html, /DISP-847291/);
    assert.match(mail.html, /Almaz/);
  });
});
