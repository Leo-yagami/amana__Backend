'use strict';
const crypto = require('crypto');
const { Readable } = require('stream');
const mongoose = require('mongoose');
const { put } = require('@vercel/blob');

const { Proof, ProofCounter } = require('../models/Proof');
const Donor = require('../models/Donors');
const Donation = require('../models/Donations');
require('../models/Family');
require('../models/Event');
const { LEGAL_ENTITY, SETTLEMENT_INFO, NON_BENEFIT_CLAUSE } = require('../config/legalEntity');

const SECRET = process.env.PROOF_HMAC_SECRET;
if (!SECRET || SECRET.length < 32) {
  throw new Error('PROOF_HMAC_SECRET must be set (32+ chars)');
}

const TZ = 'Africa/Addis_Ababa';
const PREFIX = { 'single-receipt': 'AMN-REC', 'annual-statement': 'AMN-STMT' };

class HttpError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

/* ------------------------------------------------------------------ */
/* Crypto helpers                                                      */
/* ------------------------------------------------------------------ */

// Deterministic JSON: sorted keys, no undefined. Snapshot must hold only strings, numbers,
// booleans, null, arrays and plain objects (dates as ISO strings) so it round-trips through Mongo.
const canonicalize = (v) => {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalize).join(',')}]`;
  return `{${Object.keys(v)
    .filter((k) => v[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalize(v[k])}`)
    .join(',')}}`;
};

const hmacHex = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('hex');
const hashSnapshot = (snapshot) => hmacHex(canonicalize(snapshot));
const verifyTokenFor = (serial) =>
  crypto.createHmac('sha256', SECRET).update(`verify:${serial}`).digest('base64url').slice(0, 22);

const safeEqual = (a, b) => {
  const A = Buffer.from(String(a));
  const B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
};

/* ------------------------------------------------------------------ */
/* Dates, money, serials                                               */
/* ------------------------------------------------------------------ */

const yearOf = (date) =>
  Number(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric' }).format(date));

// Calendar year in Addis time. Ethiopia's fiscal year runs July 8 – July 7, so confirm with your
// accountant which one "tax year" means and change only this function if it isn't the calendar year.
const periodBounds = (taxYear) => {
  const y = Number(taxYear);
  return {
    start: new Date(`${y}-01-01T00:00:00+03:00`),
    end: new Date(`${y + 1}-01-01T00:00:00+03:00`),
  };
};

const fmtMoney = (amount, currency = 'ETB') => {
  const n = Number(amount || 0);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
};

const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: TZ });

// Not gapless: if the insert after this fails, the number is burned. For strictly gapless serials,
// allocate and insert inside one session.withTransaction (needs a replica set; Atlas has one).
const nextSerial = async (type, taxYear) => {
  const c = await ProofCounter.findOneAndUpdate(
    { _id: `${type}:${taxYear}` },
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );
  return `${PREFIX[type]}-${taxYear}-${String(c.seq).padStart(5, '0')}`;
};

/* ------------------------------------------------------------------ */
/* Snapshot                                                            */
/* ------------------------------------------------------------------ */

const formatPaymentMethod = (d) => {
  if (d.paymentMethod === 'cash') return 'Cash';
  if (d.paymentMethod === 'bank_transfer') return 'Bank Transfer';
  if (d.paymentMethod) return d.paymentMethod;
  return d.source === 'chapa' ? 'Chapa Online' : 'Bank Transfer';
};

const FX_RATES = {
  ETB: 1,
  USD: 137,
  EUR: 148,
  GBP: 173,
};

const shapeItem = (d) => {
  const raw = new Date(d.receivedAt || d.createdAt);
  const originalCurrency = d.originalCurrency ?? d.currency ?? null;
  const upperCurrency = String(originalCurrency || 'ETB').toUpperCase();
  const rawAmount = Number(d.amount || 0);
  const rate = d.originalAmount != null ? 1 : (FX_RATES[upperCurrency] || 1);
  const cents = Math.round(rawAmount * rate * 100);
  const originalAmount =
    d.originalAmount != null
      ? Number(d.originalAmount)
      : upperCurrency !== 'ETB'
      ? rawAmount
      : null;
  return {
    id: String(d._id),
    reference:
      (d.donationReference && String(d.donationReference).trim()) ||
      `DON-${String(d._id).slice(4, 11)}`,
    gatewayTxRef: d.tx_ref || d.txRef || d.transactionId || d.reference || null,
    rawDate: raw.toISOString(),
    amount: cents / 100,
    currency: 'ETB',
    originalAmount,
    originalCurrency,
    donationType: d.donationType === 'in_kind' ? 'In-Kind' : 'Monetary',
    paymentMethod: formatPaymentMethod(d),
    allocation:
      [
        d.familyId?.familyName || d.family?.familyName || d.familyName,
        d.eventId?.title || d.event?.title || d.eventTitle,
        d.beneficiary?.fullName || d.beneficiaryName,
      ]
        .filter(Boolean)
        .join(', ') || 'General Humanitarian Relief',
    status: d.status || 'received',
    taxDeductiblePercentage: 100,
    notes: d.notes || d.description || d.usageNote || null,
  };
};

const buildSnapshot = ({ type, serial, taxYear, issuedAt, donor, donations }) => {
  const items = donations
    .map(shapeItem)
    .sort((a, b) => (a.rawDate < b.rawDate ? 1 : -1)); // newest first, as the studio shows today
  return {
    schema: 1,
    type,
    serial,
    taxYear,
    periodLabel: `Tax Year ${taxYear}`,
    issuedAt: issuedAt.toISOString(),
    issuer: LEGAL_ENTITY,
    settlement: SETTLEMENT_INFO,
    statutoryClause: NON_BENEFIT_CLAUSE,
    benefactor: {
      name: donor.name || donor.fullName || 'Anonymous Benefactor',
      donorCode: donor.donorCode || 'DNR-GEN',
      donorType: donor.donorType || 'Individual',
      email: donor.email || null,
      phone: donor.phone || donor.phoneNumber || null,
      address: donor.address || null,
      tin: donor.tin || donor.taxId || null,
    },
    items,
  };
};

// Snapshot -> the ExportProofPayload shape the studio already renders.
// Formatting is derived here, so it isn't part of the hash but is fully determined by it.
const toExportPayload = (proof) => {
  const s = proof.snapshot;
  const items = s.items.map((i) => ({ ...i, date: fmtDate(i.rawDate) }));

  const sumCents = items.reduce((sum, i) => sum + Math.round(i.amount * 100), 0);
  const dedCents = items.reduce(
    (sum, i) => sum + Math.round(i.amount * 100 * ((i.taxDeductiblePercentage ?? 100) / 100)),
    0
  );
  const byCurrency = new Map();
  for (const i of items) {
    if (i.originalCurrency && i.originalAmount) {
      const c = String(i.originalCurrency).toUpperCase();
      byCurrency.set(c, (byCurrency.get(c) || 0) + Number(i.originalAmount));
    }
  }

  return {
    documentType: s.type,
    serialNumber: s.serial,
    issueDate: s.issuedAt,
    taxYear: s.taxYear,
    periodLabel: s.periodLabel,
    issuer: s.issuer,
    benefactor: s.benefactor,
    items,
    totals: {
      itemCount: items.length,
      totalStatutoryAmount: sumCents / 100,
      formattedTotalStatutory: fmtMoney(sumCents / 100, 'ETB'),
      totalTaxDeductibleAmount: dedCents / 100,
      formattedTaxDeductible: fmtMoney(dedCents / 100, 'ETB'),
      currencyBreakdowns: Array.from(byCurrency.entries()).map(([currency, totalOriginal]) => ({
        currency,
        totalOriginal,
        formatted: fmtMoney(totalOriginal, currency),
      })),
    },
    statutoryClause: s.statutoryClause,
    verificationHash: `0x${proof.snapshotHash.slice(0, 16).toUpperCase()}`,
    verificationUrl: `${s.issuer.verificationBaseUrl}/${encodeURIComponent(s.serial)}?t=${proof.verifyToken}`,
    settlementInfo: s.settlement,
    status: proof.status,
    hasPdf: Boolean(proof.pdf && proof.pdf.key),
  };
};

/* ------------------------------------------------------------------ */
/* Issue                                                               */
/* ------------------------------------------------------------------ */

const findLive = ({ type, donorId, taxYear, donationId }) =>
  type === 'single-receipt'
    ? Proof.findOne({ type, donationId, status: 'issued' })
    : Proof.findOne({ type, donorId, taxYear, status: 'issued' });

async function issueProof({ type, donorId, taxYear, donationId, supersedes, userId }) {
  if (!PREFIX[type]) throw new HttpError(400, 'bad_type');
  if (!mongoose.isValidObjectId(donorId)) throw new HttpError(400, 'bad_donor');
  if (type === 'single-receipt' && !mongoose.isValidObjectId(donationId)) {
    throw new HttpError(400, 'bad_donation');
  }
  if (type === 'annual-statement' && !/^\d{4}$/.test(String(taxYear))) {
    throw new HttpError(400, 'bad_tax_year');
  }

  const donor = await Donor.findById(donorId).lean();
  if (!donor) throw new HttpError(404, 'donor_not_found');

  // Collect donations from the DB. Never trust amounts sent by the client.
  let donations;
  if (type === 'single-receipt') {
    const d = await Donation.findOne({
      _id: donationId,
      donorId,
      status: 'received',
      isDeleted: { $ne: true },
    })
      .populate('familyId', 'familyName')
      .populate('eventId', 'title')
      .lean();
    if (!d) throw new HttpError(404, 'donation_not_found');
    taxYear = String(yearOf(new Date(d.receivedAt || d.createdAt)));
    donations = [d];
  } else {
    const { start, end } = periodBounds(taxYear);
    donations = await Donation.find({
      donorId,
      status: 'received',
      isDeleted: { $ne: true },
      $or: [
        { receivedAt: { $gte: start, $lt: end } },
        { receivedAt: null, createdAt: { $gte: start, $lt: end } },
      ],
    })
      .populate('familyId', 'familyName')
      .populate('eventId', 'title')
      .lean();
    // No silent fallback to "all years": an empty period is an error.
    if (donations.length === 0) throw new HttpError(422, 'no_donations_in_period');
  }

  // Idempotent: the same request returns the live proof instead of burning a new serial.
  const existing = await findLive({ type, donorId, taxYear, donationId });
  if (existing) return { proof: existing, created: false };

  let old = null;
  if (supersedes) {
    old = await Proof.findOne({ serial: supersedes });
    if (!old || old.status !== 'void' || String(old.donorId) !== String(donorId) || old.type !== type) {
      throw new HttpError(409, 'cannot_supersede');
    }
  }

  const serial = await nextSerial(type, taxYear);
  const issuedAt = new Date();
  const snapshot = buildSnapshot({ type, serial, taxYear, issuedAt, donor, donations });

  try {
    const proof = await Proof.create({
      serial,
      type,
      taxYear,
      donorId,
      donationId: type === 'single-receipt' ? donationId : undefined,
      issuedAt,
      issuedBy: userId,
      snapshot,
      snapshotHash: hashSnapshot(snapshot),
      verifyToken: verifyTokenFor(serial),
      supersedes: old ? old.serial : undefined,
      events: [{ at: issuedAt, action: 'issued', by: userId }],
    });
    if (old) {
      await Proof.updateOne(
        { _id: old._id, status: 'void' },
        {
          $set: { status: 'superseded' },
          $push: { events: { at: new Date(), action: 'superseded', by: userId, meta: { by: serial } } },
        }
      );
    }
    return { proof, created: true };
  } catch (err) {
    // Lost a race against another issue of the same proof: hand back the winner.
    if (err && err.code === 11000) {
      const winner = await findLive({ type, donorId, taxYear, donationId });
      if (winner) return { proof: winner, created: false };
    }
    throw err;
  }
}

/* ------------------------------------------------------------------ */
/* Read / void                                                         */
/* ------------------------------------------------------------------ */

async function getProof(serial) {
  const proof = await Proof.findOne({ serial });
  if (!proof) throw new HttpError(404, 'proof_not_found');
  return proof;
}

async function voidProof({ serial, reason, userId }) {
  if (!reason || String(reason).trim().length < 5) throw new HttpError(400, 'reason_required');
  const proof = await Proof.findOneAndUpdate(
    { serial, status: 'issued' },
    {
      $set: { status: 'void', void: { at: new Date(), by: userId, reason: String(reason).trim() } },
      $push: { events: { at: new Date(), action: 'voided', by: userId, meta: { reason: String(reason).trim() } } },
    },
    { new: true }
  );
  if (!proof) throw new HttpError(409, 'not_voidable');
  return proof;
}

/* ------------------------------------------------------------------ */
/* PDF: attach once, download forever                                  */
/* ------------------------------------------------------------------ */

// The PDF is still rendered in the browser (vectorPdfCompiler) from the ISSUED payload, then
// stored once. The server can't prove the bytes match the snapshot; the snapshot hash is the
// source of truth. Rendering the PDF server-side removes that gap.
async function attachPdf({ serial, buffer, userId }) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 100 || buffer.subarray(0, 5).toString() !== '%PDF-') {
    throw new HttpError(400, 'not_a_pdf');
  }
  const proof = await getProof(serial);
  if (proof.status !== 'issued') throw new HttpError(409, 'not_issued');
  if (proof.pdf && proof.pdf.key) throw new HttpError(409, 'pdf_already_attached');

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  // sha in the key: a losing racer can never overwrite the winner's object.
  const key = `proofs/${serial}/${sha256}.pdf`;
  const blob = await put(key, buffer, {
    access: 'public',
    contentType: 'application/pdf',
    addRandomSuffix: false,
  });

  const updated = await Proof.findOneAndUpdate(
    { serial, status: 'issued', 'pdf.key': { $exists: false } },
    {
      $set: { pdf: { key, url: blob.url, sha256, bytes: buffer.length, attachedAt: new Date() } },
      $push: { events: { at: new Date(), action: 'pdf_attached', by: userId, meta: { sha256 } } },
    },
    { new: true }
  );
  if (!updated) throw new HttpError(409, 'pdf_already_attached');
  return updated;
}

async function openPdf({ serial, userId }) {
  const proof = await getProof(serial);
  if (proof.status === 'void') throw new HttpError(410, 'proof_void');
  if (!proof.pdf || !proof.pdf.url) throw new HttpError(409, 'pdf_not_ready');

  const resp = await fetch(proof.pdf.url);
  if (!resp.ok || !resp.body) throw new HttpError(502, 'pdf_fetch_failed');

  await Proof.updateOne(
    { _id: proof._id },
    { $push: { events: { $each: [{ at: new Date(), action: 'downloaded', by: userId }], $slice: -200 } } }
  );
  return {
    stream: Readable.fromWeb(resp.body),
    bytes: proof.pdf.bytes,
    filename: `${serial}.pdf`,
  };
}

/* ------------------------------------------------------------------ */
/* Public verify                                                       */
/* ------------------------------------------------------------------ */

// Anyone with the QR link can call this, so it returns almost nothing and no donor PII.
// Unknown serial, wrong token and tampered snapshot all look the same from outside.
async function verifyPublic(serial, token) {
  const proof = await Proof.findOne({ serial }).lean();
  if (!proof || !safeEqual(proof.verifyToken, token || '')) return { valid: false };

  const intact = safeEqual(hashSnapshot(proof.snapshot), proof.snapshotHash);
  if (!intact) {
    console.error(`[proofs] SNAPSHOT TAMPERED serial=${serial}`); // wire this to your alerting
    return { valid: false };
  }

  const payload = toExportPayload(proof);
  return {
    valid: proof.status === 'issued',
    status: proof.status,
    serial: proof.serial,
    type: proof.type,
    taxYear: proof.taxYear,
    issuedAt: proof.issuedAt,
    issuer: proof.snapshot.issuer.name,
    total: payload.totals.formattedTotalStatutory,
  };
}

module.exports = {
  HttpError,
  issueProof,
  getProof,
  voidProof,
  attachPdf,
  openPdf,
  verifyPublic,
  toExportPayload,
};
