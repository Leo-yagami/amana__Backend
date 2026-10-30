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

const Donor = require('../models/Donors');

let donorRouter;
try {
  donorRouter = require('../routes/donors');
} catch (e) {
  donorRouter = null;
}

async function executeThankRoute(donorId) {
  assert.ok(donorRouter, 'donorRouter must exist and be loadable');
  let statusCode = 200;
  let responseData = null;

  const req = { params: { id: donorId } };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    },
    send(data) {
      responseData = data;
      return this;
    },
  };

  const layer = donorRouter.stack.find(
    (l) => l.route && (l.route.path === '/:id/thank' || l.route.path === '/thank') && l.route.methods.post
  );
  assert.ok(layer, 'POST /:id/thank route must exist on donorRouter');
  const handler = layer.route.stack[layer.route.stack.length - 1].handle;
  await handler(req, res);
  return { status: statusCode, body: responseData };
}

describe('Task 2: Donor Thank Route (POST /api/donors/:id/thank)', () => {
  it('returns 404 when target donor does not exist', async () => {
    const origFindById = Donor.findById;
    Donor.findById = async () => null;
    try {
      const res = await executeThankRoute('60c72b2f9b1d8b2bad000000');
      assert.strictEqual(res.status, 404);
      assert.match(res.body.error || res.body.message, /not found/i);
    } finally {
      Donor.findById = origFindById;
    }
  });

  it('returns 400 with hasEmail: false when donor lacks email address', async () => {
    const origFindById = Donor.findById;
    Donor.findById = async () => ({
      _id: '60c72b2f9b1d8b2bad000001',
      name: 'Abebe Bikila',
      email: '',
      phone: '+251911223344',
      totalDonated: 15000,
      donationCount: 3,
    });
    try {
      const res = await executeThankRoute('60c72b2f9b1d8b2bad000001');
      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.hasEmail, false);
      assert.match(res.body.message || res.body.error, /no.*email/i);
    } finally {
      Donor.findById = origFindById;
    }
  });

  it('delivers thank-you email and returns 200 when donor has valid email', async () => {
    let saved = false;
    let savedDonor = null;
    const origFindById = Donor.findById;
    Donor.findById = async () => {
      const doc = {
        _id: '60c72b2f9b1d8b2bad000002',
        name: 'Sara Tesfaye',
        email: 'sara@example.com',
        phone: '+251922334455',
        totalDonated: 30000,
        donationCount: 5,
        lastThankedAt: null,
        save: async function () {
          saved = true;
          savedDonor = this;
        },
      };
      return doc;
    };
    try {
      const res = await executeThankRoute('60c72b2f9b1d8b2bad000002');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.recipient, 'sara@example.com');
      assert.strictEqual(saved, true);
      assert.ok(savedDonor.lastThankedAt instanceof Date, 'donor.lastThankedAt must be a Date');
      assert.ok(res.body.thankedAt, 'response must include thankedAt timestamp');
    } finally {
      Donor.findById = origFindById;
    }
  });

  it('verifies lastThankedAt field is declared in Donor mongoose schema', () => {
    assert.ok(
      Donor.schema.paths.lastThankedAt,
      'Donor schema must declare lastThankedAt field to prevent Mongoose dropping it on save'
    );
    assert.strictEqual(
      Donor.schema.paths.lastThankedAt.instance,
      'Date',
      'lastThankedAt must be Date instance'
    );
  });
});
