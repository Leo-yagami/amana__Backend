const crypto = require("crypto");
const path = require("path");
const Family = require("../models/Family");

const PHONE_REGEX = /^(?:\+251|0)(?:9|7)\d{8}$/;

/**
 * Normalizes an Ethiopian phone number to +251 format.
 */
function normalizePhone(phone) {
  if (!phone) return "";
  let clean = String(phone).replace(/\s+/g, "").trim();
  if (clean.startsWith("0")) {
    clean = "+251" + clean.slice(1);
  }
  return clean;
}

/**
 * Validates a single family row against business rules.
 */
function validateFamilyImportRow(family) {
  const errors = [];
  const warnings = [];

  if (!family.familyName || !String(family.familyName).trim()) {
    errors.push("Family Name is required");
  }

  const phone = family.primaryPhone ? String(family.primaryPhone).replace(/\s+/g, "").trim() : "";
  if (!phone) {
    if (family.registrationStatus === "verified" || family.registrationType === "complete") {
      errors.push("Primary Phone is required for verified/complete registration");
    } else {
      warnings.push("Missing Primary Phone number");
    }
  } else if (!PHONE_REGEX.test(phone)) {
    errors.push(`Invalid Ethiopian phone format: ${phone}`);
  }

  const members = Array.isArray(family.members) ? family.members : [];
  if (family.registrationType !== "quick" && members.length === 0) {
    errors.push("At least one family member is required");
  }

  let headCount = 0;
  members.forEach((m, idx) => {
    const memName = m.fullName ? String(m.fullName).trim() : `Member #${idx + 1}`;
    if (!m.fullName || !String(m.fullName).trim()) {
      errors.push(`Member #${idx + 1} is missing Full Name`);
    }

    if (m.isFamilyHead) headCount++;

    const ageGroup = m.ageGroup || (m.age !== undefined && m.age !== null ? (m.age < 13 ? "child" : m.age < 18 ? "teen" : "adult") : "adult");

    // Age classification constraint checks
    if (m.memberClassification === "orphan") {
      if (ageGroup === "adult") {
        errors.push(`Member "${memName}": orphan classification is only allowed for children or teens`);
      }
    }

    if (m.memberClassification === "old_age") {
      if (ageGroup !== "adult") {
        errors.push(`Member "${memName}": old_age classification is only allowed for adults`);
      }
    }

    if (m.memberClassification === "single_mother") {
      if (ageGroup !== "adult" || m.gender === "male") {
        errors.push(`Member "${memName}": single_mother classification is only allowed for adult females`);
      }
    }
  });

  if (members.length > 0 && headCount > 1) {
    warnings.push(`${headCount} members are marked as family head; using first`);
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Sanitizes and normalizes family data before database insertion.
 */
function sanitizeFamilyPayload(family, defaultStatus = "hybrid") {
  const normPhone = normalizePhone(family.primaryPhone);
  const normSecPhone = normalizePhone(family.secondaryPhone);

  const members = (family.members || []).map((m, idx) => {
    const age = typeof m.age === "number" ? m.age : parseInt(m.age, 10) || null;
    let ageGroup = m.ageGroup;
    if (!ageGroup) {
      if (age !== null) {
        ageGroup = age < 13 ? "child" : age < 18 ? "teen" : "adult";
      } else {
        ageGroup = "adult";
      }
    }

    return {
      fullName: String(m.fullName || "").trim(),
      age,
      ageGroup,
      gender: ["male", "female", "other"].includes(m.gender) ? m.gender : "other",
      isFamilyHead: Boolean(m.isFamilyHead || (idx === 0 && !family.familyHead)),
      relationshipToHead: m.relationshipToHead || (idx === 0 ? "self" : "other"),
      isOrphan: Boolean(m.isOrphan),
      orphanType: ["none", "mother", "father", "both"].includes(m.orphanType) ? m.orphanType : "none",
      memberClassification: ["orphan", "disabled_disease", "old_age", "single_mother"].includes(m.memberClassification)
        ? m.memberClassification
        : null,
      education: String(m.education || "").trim(),
      healthStatus: String(m.healthStatus || "healthy").trim(),
      occupation: String(m.occupation || "").trim(),
      monthlyIncome: Number(m.monthlyIncome) || 0,
      photoUrl: String(m.photoUrl || "").trim(),
      notes: String(m.notes || "").trim(),
    };
  });

  // Calculate classifications union
  const memberClasses = members
    .map((m) => m.memberClassification)
    .filter(Boolean);
  const rawFamClasses = Array.isArray(family.familyClassification) ? family.familyClassification : [];
  const familyClassification = Array.from(new Set([...rawFamClasses, ...memberClasses]));

  // Status mapping
  let regStatus = family.registrationStatus || (family.isVerified ? "verified" : "pending");
  if (defaultStatus === "verified") regStatus = "verified";
  else if (defaultStatus === "pending") regStatus = "pending";

  const isVerified = regStatus === "verified";

  // Head of family resolution
  let familyHead = family.familyHead ? String(family.familyHead).trim() : "";
  if (!familyHead && members.length > 0) {
    const headMem = members.find((m) => m.isFamilyHead) || members[0];
    familyHead = headMem.fullName;
  }

  return {
    familyCode: family.familyCode || undefined, // Mongoose hook generates if undefined
    familyName: String(family.familyName || "").trim(),
    familyHead,
    primaryPhone: normPhone,
    secondaryPhone: normSecPhone,
    address: String(family.address || "").trim(),
    addressDetails: {
      subCity: String(family.addressDetails?.subCity || "").trim(),
      woreda: String(family.addressDetails?.woreda || "").trim(),
      landmark: String(family.addressDetails?.landmark || "").trim(),
      zone: String(family.addressDetails?.zone || "").trim(),
      block: String(family.addressDetails?.block || "").trim(),
      houseNumber: String(family.addressDetails?.houseNumber || "").trim(),
      localMosque: String(family.addressDetails?.localMosque || "").trim(),
    },
    housingStatus: ["rent", "own", "sublet", "other", ""].includes(family.housingStatus) ? family.housingStatus : "",
    monthlyRentAmount: Number(family.monthlyRentAmount) || 0,
    urgencyLevel: ["low", "medium", "high", "critical"].includes(family.urgencyLevel) ? family.urgencyLevel : "medium",
    registrationType: isVerified ? "complete" : (family.registrationType || "complete"),
    registrationStatus: regStatus,
    registrationCompleted: true,
    isVerified,
    verifiedAt: isVerified ? (family.verifiedAt || new Date()) : undefined,
    familyClassification,
    description: String(family.description || "").trim(),
    notes: String(family.notes || "").trim(),
    members,
    documents: Array.isArray(family.documents) ? family.documents : [],
  };
}

/**
 * Controller: Commit a batch of families (high performance chunked insert).
 */
async function commitBatch(req, res) {
  try {
    const { families = [], defaultStatus = "hybrid" } = req.body;

    if (!Array.isArray(families) || families.length === 0) {
      return res.status(400).json({ error: "No families provided in batch payload" });
    }

    const CHUNK_SIZE = 50;
    let insertedCount = 0;
    const failures = [];

    for (let i = 0; i < families.length; i += CHUNK_SIZE) {
      const chunk = families.slice(i, i + CHUNK_SIZE);
      const docsToInsert = [];

      for (const row of chunk) {
        const validation = validateFamilyImportRow(row);
        
        let rowStatus = defaultStatus;
        if (defaultStatus === "hybrid") {
          rowStatus = validation.isValid && validation.warnings.length === 0 ? "verified" : "pending";
        }

        const payload = sanitizeFamilyPayload(row, rowStatus);
        
        // Ensure family code
        if (!payload.familyCode) {
          payload.familyCode = "FAM-" + crypto.randomBytes(4).toString("hex").toUpperCase();
        }

        if (req.user && req.user._id) {
          payload.createdBy = req.user._id;
        }

        docsToInsert.push(payload);
      }

      try {
        const result = await Family.insertMany(docsToInsert, { ordered: false });
        insertedCount += result.length;
      } catch (insertErr) {
        // If some succeeded and some failed in unordered batch
        if (insertErr.insertedDocs) {
          insertedCount += insertErr.insertedDocs.length;
        }
        if (insertErr.writeErrors) {
          insertErr.writeErrors.forEach((w) => {
            failures.push({
              index: w.index,
              code: w.code,
              error: w.errmsg || insertErr.message,
            });
          });
        } else {
          failures.push({ error: insertErr.message });
        }
      }
    }

    return res.status(200).json({
      success: true,
      total: families.length,
      insertedCount,
      failedCount: families.length - insertedCount,
      failures,
    });
  } catch (err) {
    console.error("Batch commit error:", err);
    return res.status(500).json({ error: "Failed to process batch commit", details: err.message });
  }
}

/**
 * Controller: Start a batch extraction job from uploaded photos.
 */
async function startExtractionBatch(req, res) {
  try {
    const files = req.files || [];
    if (!Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ error: "No photo files uploaded for extraction" });
    }

    const ExtractionJob = require("../models/ExtractionJob");
    const { processExtractionJob } = require("../services/extractionService");

    const jobId = "JOB-" + crypto.randomBytes(4).toString("hex").toUpperCase();
    const items = files.map((file) => ({
      originalFileName: file.originalname,
      filePath: file.path,
      fileUrl: `/uploads/forms/${path.basename(file.path)}`,
      status: "pending",
      confidence: 1.0,
      flags: [],
      error: "",
    }));

    const newJob = await ExtractionJob.create({
      jobId,
      status: "queued",
      totalCount: items.length,
      processedCount: 0,
      cleanCount: 0,
      flaggedCount: 0,
      errorCount: 0,
      items,
      createdBy: req.user?._id || null,
    });

    // Run extraction asynchronously in background
    setImmediate(() => {
      processExtractionJob(jobId).catch((err) => {
        console.error(`Extraction background worker failed for ${jobId}:`, err);
      });
    });

    return res.status(202).json({
      success: true,
      jobId,
      totalCount: items.length,
      status: "queued",
    });
  } catch (err) {
    console.error("Start extraction batch error:", err);
    return res.status(500).json({ error: "Failed to start extraction job", details: err.message });
  }
}

/**
 * Controller: Get live status and progress of an extraction job.
 */
async function getExtractionStatus(req, res) {
  try {
    const { jobId } = req.params;
    const ExtractionJob = require("../models/ExtractionJob");
    const job = await ExtractionJob.findOne({ jobId });

    if (!job) {
      return res.status(404).json({ error: "Extraction job not found" });
    }

    return res.status(200).json({
      jobId: job.jobId,
      status: job.status,
      totalCount: job.totalCount,
      processedCount: job.processedCount,
      cleanCount: job.cleanCount,
      flaggedCount: job.flaggedCount,
      errorCount: job.errorCount,
      completedAt: job.completedAt,
      items: job.items,
    });
  } catch (err) {
    console.error("Get extraction status error:", err);
    return res.status(500).json({ error: "Failed to get extraction status", details: err.message });
  }
}

/**
 * Controller: Download the generated .xlsx workbook for a completed extraction job.
 */
async function downloadExtractionExcel(req, res) {
  try {
    const { jobId } = req.params;
    const ExtractionJob = require("../models/ExtractionJob");
    const { buildExcelWorkbookFromJob } = require("../services/extractionService");
    const XLSX = require("xlsx");

    const job = await ExtractionJob.findOne({ jobId });
    if (!job) {
      return res.status(404).json({ error: "Extraction job not found" });
    }

    const wb = buildExcelWorkbookFromJob(job);
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    res.setHeader("Content-Disposition", `attachment; filename="amana-family-import-${jobId}.xlsx"`);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    return res.send(buffer);
  } catch (err) {
    console.error("Download extraction Excel error:", err);
    return res.status(500).json({ error: "Failed to generate Excel download", details: err.message });
  }
}

module.exports = {
  PHONE_REGEX,
  normalizePhone,
  validateFamilyImportRow,
  sanitizeFamilyPayload,
  commitBatch,
  startExtractionBatch,
  getExtractionStatus,
  downloadExtractionExcel,
};
