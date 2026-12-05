const { describe, it } = require('node:test');
const assert = require('node:assert');
const { canSendThank, MS_IN_DAY, MS_IN_MONTH } = require('../utils/thankPolicy');
const mailer = require('../utils/mailer');
const Donor = require('../models/Donors');

mailer.transporter.sendMail = async (options) => ({
  messageId: 'mock-policy-msg-' + Date.now(),
  accepted: [options.to],
});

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

describe('Donor Thank-You Policy: Anti-Spam & Milestone Rules', () => {
  const now = new Date('2026-10-31T12:00:00Z').getTime();

  it('rejects petty donation (< 1,000 ETB) without special badge', () => {
    const pettyDonor = {
      name: 'Small Giver',
      totalDonated: 250, // 250 ETB is below Bronze threshold
      lastThankedAt: null,
      badges: [],
    };

    const result = canSendThank(pettyDonor, now);
    assert.strictEqual(result.allowed, false);
    assert.match(result.reason, /recognition milestone|Bronze tier/i);
  });

  it('allows first thank-you once donor reaches Bronze tier milestone (1,000 ETB)', () => {
    const bronzeDonor = {
      name: 'Bronze Giver',
      totalDonated: 1200,
      lastThankedAt: null,
      badges: [],
    };

    const result = canSendThank(bronzeDonor, now);
    assert.strictEqual(result.allowed, true);
  });

  it('allows first thank-you if donor has a special badge regardless of amount', () => {
    const badgeDonor = {
      name: 'Champion',
      totalDonated: 500,
      lastThankedAt: null,
      badges: [{ name: 'Community Hero', earnedAt: new Date(now - MS_IN_DAY) }],
    };

    const result = canSendThank(badgeDonor, now);
    assert.strictEqual(result.allowed, true);
  });

  it('rejects thank-you within 30-day monthly cooldown when no new badge earned', () => {
    const thankedRecently = {
      name: 'Regular Giver',
      totalDonated: 15000,
      lastThankedAt: new Date(now - 10 * MS_IN_DAY), // thanked 10 days ago
      badges: [],
    };

    const result = canSendThank(thankedRecently, now);
    assert.strictEqual(result.allowed, false);
    assert.match(result.reason, /cooldown active/i);
  });

  it('allows thank-you within 30-day window if a new badge was awarded after lastThankedAt', () => {
    const lastThanked = new Date(now - 10 * MS_IN_DAY);
    const newBadgeEarned = new Date(now - 2 * MS_IN_DAY); // 2 days ago (after last thank)

    const newlyBadged = {
      name: 'Rising Star',
      totalDonated: 20000,
      lastThankedAt: lastThanked,
      badges: [{ name: 'Major Impact Partner', earnedAt: newBadgeEarned }],
    };

    const result = canSendThank(newlyBadged, now);
    assert.strictEqual(result.allowed, true);
    assert.strictEqual(result.reason, 'New badge earned');
  });

  it('allows thank-you when 30-day monthly cooldown has elapsed', () => {
    const cooledOff = {
      name: 'Faithful Supporter',
      totalDonated: 25000,
      lastThankedAt: new Date(now - 35 * MS_IN_DAY), // 35 days ago
      badges: [],
    };

    const result = canSendThank(cooledOff, now);
    assert.strictEqual(result.allowed, true);
  });

  it('allows thank-you on annual anniversary milestone after cooldown', () => {
    const anniversaryDonor = {
      name: 'Longtime Partner',
      totalDonated: 5000,
      firstDonatedAt: new Date(now - 365 * MS_IN_DAY), // 1 year anniversary
      lastThankedAt: new Date(now - 310 * MS_IN_DAY),  // last thanked 10 months ago
      badges: [],
    };

    const result = canSendThank(anniversaryDonor, now);
    assert.strictEqual(result.allowed, true);
    assert.strictEqual(result.reason, 'Annual anniversary milestone');
  });
});

describe('POST /api/donors/:id/thank Policy Enforcement in Route', () => {
  it('returns 400 when donor has only petty donations (< 1,000 ETB)', async () => {
    const origFindById = Donor.findById;
    Donor.findById = async () => ({
      _id: '60c72b2f9b1d8b2bad000010',
      name: 'Petty Giver',
      email: 'petty@example.com',
      totalDonated: 150, // 150 ETB
      lastThankedAt: null,
      badges: [],
    });

    try {
      const res = await executeThankRoute('60c72b2f9b1d8b2bad000010');
      assert.strictEqual(res.status, 400);
      assert.match(res.body.message || res.body.error, /milestone|Bronze/i);
    } finally {
      Donor.findById = origFindById;
    }
  });

  it('returns 400 with cooldown message when thanked within 30 days', async () => {
    const origFindById = Donor.findById;
    Donor.findById = async () => ({
      _id: '60c72b2f9b1d8b2bad000011',
      name: 'Fast Sender',
      email: 'fast@example.com',
      totalDonated: 20000,
      lastThankedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), // 5 days ago
      badges: [],
    });

    try {
      const res = await executeThankRoute('60c72b2f9b1d8b2bad000011');
      assert.strictEqual(res.status, 400);
      assert.match(res.body.message || res.body.error, /cooldown active/i);
    } finally {
      Donor.findById = origFindById;
    }
  });

  it('returns 200 when donor earned a new badge despite being inside 30-day window', async () => {
    let saved = false;
    const origFindById = Donor.findById;
    Donor.findById = async () => ({
      _id: '60c72b2f9b1d8b2bad000012',
      name: 'Badged Hero',
      email: 'hero@example.com',
      totalDonated: 50000,
      lastThankedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 days ago
      badges: [{ name: 'Diamond Milestone', earnedAt: new Date() }], // fresh badge!
      save: async function () {
        saved = true;
      },
    });

    try {
      const res = await executeThankRoute('60c72b2f9b1d8b2bad000012');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(saved, true);
    } finally {
      Donor.findById = origFindById;
    }
  });
});
