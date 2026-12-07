'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');

const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/authorize');
const svc = require('../services/proofService');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const staff = [protect, authorizeRoles('admin', 'staff')];

/* ------------------------------------------------------------------ */
/* Authenticated: mount at /api/proofs                                 */
/* ------------------------------------------------------------------ */

const proofsRouter = express.Router();

// Issue (idempotent). 201 = new proof, 200 = the live proof that already existed.
// body: { type, donorId, taxYear }                 for 'annual-statement'
//       { type, donorId, donationId }              for 'single-receipt'
//       { ...either, supersedes: '<void serial>' } to replace a voided proof
proofsRouter.post(
  '/issue',
  ...staff,
  wrap(async (req, res) => {
    const { type, donorId, taxYear, donationId, supersedes } = req.body || {};
    const { proof, created } = await svc.issueProof({
      type,
      donorId,
      taxYear,
      donationId,
      supersedes,
      userId: req.user._id,
    });
    res.status(created ? 201 : 200).json({ created, proof: svc.toExportPayload(proof) });
  })
);

// Rehydrate an issued proof (history list, reopening the studio). Same payload shape as issue.
proofsRouter.get(
  '/:serial',
  ...staff,
  wrap(async (req, res) => {
    const proof = await svc.getProof(req.params.serial);
    res.json({ proof: svc.toExportPayload(proof) });
  })
);

// Store the PDF once. The browser renders it from the issued payload, then uploads the bytes.
proofsRouter.put(
  '/:serial/pdf',
  ...staff,
  express.raw({ type: 'application/pdf', limit: '8mb' }),
  wrap(async (req, res) => {
    const proof = await svc.attachPdf({ serial: req.params.serial, buffer: req.body, userId: req.user._id });
    res.json({ proof: svc.toExportPayload(proof) });
  })
);

// Download the stored bytes. Never recompiled, so serial, date and content never change.
proofsRouter.get(
  '/:serial/pdf',
  ...staff,
  wrap(async (req, res, next) => {
    const { stream, bytes, filename } = await svc.openPdf({ serial: req.params.serial, userId: req.user._id });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    if (bytes) res.setHeader('Content-Length', String(bytes));
    stream.on('error', next);
    stream.pipe(res);
  })
);

// Void with a reason. Then issue again with { supersedes: serial } to correct it.
proofsRouter.post(
  '/:serial/void',
  protect,
  authorizeRoles('admin'),
  wrap(async (req, res) => {
    const proof = await svc.voidProof({
      serial: req.params.serial,
      reason: req.body && req.body.reason,
      userId: req.user._id,
    });
    res.json({ proof: svc.toExportPayload(proof) });
  })
);

/* ------------------------------------------------------------------ */
/* Public: mount at /api/verify, no auth                               */
/* ------------------------------------------------------------------ */

// Render sits behind a proxy: app.set('trust proxy', 1) or every client shares one rate-limit bucket.
const verifyLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const verifyRouter = express.Router();

// GET /api/verify/AMN-STMT-2026-00012?t=<verifyToken>   (the QR code opens your frontend page,
// which calls this). Always 200; the body says valid or not.
verifyRouter.get(
  '/:serial',
  verifyLimiter,
  wrap(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await svc.verifyPublic(req.params.serial, String(req.query.t || '')));
  })
);

module.exports = { proofsRouter, verifyRouter };
