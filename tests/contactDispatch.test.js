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
    // Ensure reference code pill is strictly non-wrapping across lines
    assert.match(mail.html, /nowrap/i, 'Reference pill cell must have nowrap attribute or style');
    assert.match(mail.html, /white-space:\s*nowrap/i, 'Reference pill must have white-space: nowrap');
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
    // Ensure reference code pill and badge have nowrap styling
    assert.match(mail.html, /nowrap/i, 'Auto-reply reference pill cell must have nowrap');
    assert.match(mail.html, /white-space:\s*nowrap/i, 'Auto-reply reference pill must have white-space: nowrap');
  });
});

let contactRouter;
try {
  contactRouter = require('../routes/contact');
} catch (e) {
  contactRouter = null;
}

// Helper to simulate express req/res
async function executeContactRoute(body) {
  assert.ok(contactRouter, 'contactRouter must exist and be loadable');
  let statusCode = 200;
  let responseData = null;

  const req = { body };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    },
  };

  const layer = contactRouter.stack.find(
    (l) => l.route && (l.route.path === '/' || l.route.path === '') && l.route.methods.post
  );
  assert.ok(layer, 'POST / route must exist on contactRouter');
  const handler = layer.route.stack[layer.route.stack.length - 1].handle;
  await handler(req, res);
  return { status: statusCode, body: responseData };
}

describe('Task 2: Contact API Route (POST /api/contact)', () => {
  it('rejects submissions with missing or invalid fields (400)', async () => {
    // Missing name
    const res1 = await executeContactRoute({
      email: 'test@example.com',
      phone: '0911223344',
      message: 'Hello world',
    });
    assert.strictEqual(res1.status, 400);

    // Invalid email
    const res2 = await executeContactRoute({
      name: 'Abebe',
      email: 'invalid-email',
      phone: '0911223344',
      message: 'Hello world',
    });
    assert.strictEqual(res2.status, 400);

    // Empty message
    const res3 = await executeContactRoute({
      name: 'Abebe',
      email: 'test@example.com',
      phone: '0911223344',
      message: '',
    });
    assert.strictEqual(res3.status, 400);
  });

  it('processes valid dispatch, emails admin, sends auto-reply, and returns reference code (200)', async () => {
    const res = await executeContactRoute({
      name: 'Almaz Bekele',
      email: 'almaz@example.com',
      phone: '+251 91 123 4567',
      subcity: 'Kirkos',
      subject: 'Urgent Emergency Aid',
      message: 'Need urgent baby food formula and medical assistance.',
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.match(res.body.referenceCode, /^DISP-\d{6}$/);
    assert.ok(res.body.message);
  });
});
