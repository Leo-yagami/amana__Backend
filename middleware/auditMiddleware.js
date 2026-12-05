const AuditLog = require('../models/AuditLog');
const Family = require('../models/Family');
const Donation = require('../models/Donations');
const Donor = require('../models/Donors');
const Event = require('../models/Event');
const Support = require('../models/Support');

const modelsMap = {
  Family,
  Donation,
  Donor,
  Event,
  Support,
};

const extractEntityName = (entityType, doc) => {
  if (!doc) return "";
  switch (entityType) {
    case 'Family':
      return doc.familyName || doc.familyHead || doc.familyCode || "";
    case 'Donor':
      return doc.fullName || doc.name || doc.phone || "";
    case 'Donation':
      return doc.donationReference || (doc.amount ? `${doc.amount} ${doc.currency || 'ETB'}` : "") || "";
    case 'Event':
      return doc.title || doc.eventName || "";
    case 'Support':
      return doc.supportType || doc.description || "";
    default:
      return doc.name || doc.title || "";
  }
};

const auditMiddleware = async (req, res, next) => {
  if (!['POST', 'PUT', 'DELETE'].includes(req.method)) {
    return next();
  }

  // Parse path to guess entity
  const pathParts = req.path.split('/').filter(Boolean); // e.g. ['api', 'families', '123']
  let entityType = null;
  let actionType = null;
  let entityId = null;

  if (pathParts[0] === 'api') {
    const resource = pathParts[1];
    switch (resource) {
      case 'families': entityType = 'Family'; break;
      case 'donations': entityType = 'Donation'; break;
      case 'donors': entityType = 'Donor'; break;
      case 'events': entityType = 'Event'; break;
      case 'support-history': entityType = 'Support'; break;
      default:
        return next();
    }

    if (req.method === 'POST') actionType = 'CREATE';
    if (req.method === 'PUT') actionType = 'UPDATE';
    if (req.method === 'DELETE') actionType = 'DELETE';

    if (pathParts[2] && pathParts[2] !== 'bulk') {
      entityId = pathParts[2];
    }
  } else {
    return next();
  }

  const Model = modelsMap[entityType];

  // If PUT or DELETE and we have entityId, fetch the pre-mutation snapshot for rollback
  let preSnapshot = null;
  let preEntityName = "";
  if (Model && entityId && ['PUT', 'DELETE'].includes(req.method)) {
    try {
      preSnapshot = await Model.findById(entityId).lean();
      if (preSnapshot) {
        preEntityName = extractEntityName(entityType, preSnapshot);
      }
    } catch (err) {
      // quiet fallback
    }
  }

  // Intercept response to capture created/updated document ID and name
  let responseBody = null;
  const originalJson = res.json;
  res.json = function (body) {
    responseBody = body;
    return originalJson.apply(this, arguments);
  };
  const originalSend = res.send;
  res.send = function (body) {
    if (typeof body === 'string') {
      try {
        responseBody = JSON.parse(body);
      } catch (e) {}
    } else if (body && typeof body === 'object') {
      responseBody = body;
    }
    return originalSend.apply(this, arguments);
  };

  res.on('finish', async () => {
    if (!req.user || res.statusCode < 200 || res.statusCode >= 300) {
      return;
    }

    try {
      let finalEntityId = entityId;
      let finalEntityName = preEntityName;
      let snapshot = preSnapshot;
      let previousValue = null;
      let newValue = null;

      if (actionType === 'CREATE') {
        if (responseBody) {
          finalEntityId = responseBody._id || responseBody.id || null;
          finalEntityName = extractEntityName(entityType, responseBody) || (req.body ? extractEntityName(entityType, req.body) : "");
          snapshot = responseBody;
          newValue = finalEntityName || "Created";
        }
      } else if (actionType === 'DELETE') {
        snapshot = preSnapshot;
        previousValue = finalEntityName || "Deleted";
      } else if (actionType === 'UPDATE') {
        snapshot = preSnapshot;
        if (responseBody) {
          finalEntityName = extractEntityName(entityType, responseBody) || preEntityName;
        }
        previousValue = "Previous State";
        newValue = "Updated State";
      }

      const action = `${actionType}_${entityType.toUpperCase()}`;

      await AuditLog.create({
        action,
        entityType,
        entityId: finalEntityId,
        entityName: finalEntityName,
        performedBy: req.user._id,
        snapshot,
        previousValue,
        newValue,
        ipAddress: req.ip || req.connection.remoteAddress,
        userAgent: req.headers['user-agent'] || ""
      });
    } catch (err) {
      console.error('Audit Log Error:', err);
    }
  });

  next();
};

module.exports = auditMiddleware;
