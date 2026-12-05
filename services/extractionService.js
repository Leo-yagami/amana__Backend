const fs = require("fs");
const path = require("path");
const XLSX = require("xlsx");
const crypto = require("crypto");
const { normalizePhone, PHONE_REGEX } = require("../controllers/familyImportController");
const ExtractionJob = require("../models/ExtractionJob");

/**
 * Deterministically normalizes extracted Amharic intake form data.
 */
// PREVIOUS:
// function normalizeExtractedData(raw, fileName = "") {
function normalizeExtractedData(raw, fileName = "", fileUrl = "") {
  const flags = [];
  const rawFather = raw.father || {};
  const rawMother = raw.mother || {};
  const rawChildren = Array.isArray(raw.children) ? raw.children : [];
  const rawAddress = raw.address || {};
  const rawLiving = raw.livingConditions || {};

  const fatherName = String(rawFather.fullName || "").trim();
  const motherName = String(rawMother.fullName || "").trim();
  const isFatherDeceased = Boolean(rawFather.isDeceased || raw.isSingleMother || (!fatherName && motherName));

  let familyHead = "";
  let primaryPhone = "";
  let secondaryPhone = "";
  const members = [];
  const familyClasses = new Set();

  // 1. Process Father
  if (fatherName && !isFatherDeceased) {
    const fatherAge = typeof rawFather.age === "number" ? rawFather.age : parseInt(rawFather.age, 10) || 40;
    const fatherPhone = normalizePhone(rawFather.phone);
    primaryPhone = fatherPhone;
    familyHead = fatherName;

    const fClass = fatherAge >= 60 ? "old_age" : null;
    if (fClass) familyClasses.add(fClass);

    members.push({
      fullName: fatherName,
      gender: "male",
      age: fatherAge,
      ageGroup: "adult",
      isFamilyHead: true,
      relationshipToHead: "self",
      isOrphan: false,
      orphanType: "none",
      memberClassification: fClass,
      education: String(rawFather.education || ""),
      healthStatus: String(rawFather.healthStatus || "healthy"),
      occupation: String(rawFather.occupation || ""),
      monthlyIncome: Number(rawFather.monthlyIncome) || 0,
      notes: "Father / Male Head",
    });
  }

  // 2. Process Mother
  if (motherName) {
    const motherAge = typeof rawMother.age === "number" ? rawMother.age : parseInt(rawMother.age, 10) || 35;
    const motherPhone = normalizePhone(rawMother.phone);

    if (!primaryPhone) {
      primaryPhone = motherPhone;
      familyHead = motherName;
    } else {
      secondaryPhone = motherPhone;
    }

    const isMotherHead = isFatherDeceased || !fatherName;
    let mClass = null;
    if (isFatherDeceased) {
      mClass = "single_mother";
      familyClasses.add("single_mother");
    } else if (motherAge >= 60) {
      mClass = "old_age";
      familyClasses.add("old_age");
    }

    members.push({
      fullName: motherName,
      gender: "female",
      age: motherAge,
      ageGroup: "adult",
      isFamilyHead: isMotherHead,
      relationshipToHead: isMotherHead ? "self" : "spouse",
      isOrphan: false,
      orphanType: "none",
      memberClassification: mClass,
      education: String(rawMother.education || ""),
      healthStatus: String(rawMother.healthStatus || "healthy"),
      occupation: String(rawMother.occupation || ""),
      monthlyIncome: Number(rawMother.monthlyIncome) || 0,
      notes: isFatherDeceased ? "Single Mother / Female Head" : "Mother / Female Head",
    });
  }

  // 3. Process Children
  let extractedMales = 0;
  let extractedFemales = 0;

  rawChildren.forEach((c, idx) => {
    const cName = String(c.name || `Child #${idx + 1}`).trim();
    const cAge = typeof c.age === "number" ? c.age : parseInt(c.age, 10) || 5;
    const cAgeGroup = cAge < 13 ? "child" : cAge < 18 ? "teen" : "adult";
    const cGender = ["male", "female"].includes(c.gender) ? c.gender : "other";

    if (cGender === "male") extractedMales++;
    else if (cGender === "female") extractedFemales++;

    const isOrphan = isFatherDeceased;
    const orphanType = isFatherDeceased ? "father" : "none";
    let cClass = isOrphan && (cAgeGroup === "child" || cAgeGroup === "teen") ? "orphan" : null;
    if (cClass) familyClasses.add("orphan");

    members.push({
      fullName: cName,
      gender: cGender,
      age: cAge,
      ageGroup: cAgeGroup,
      isFamilyHead: false,
      relationshipToHead: "child",
      isOrphan,
      orphanType,
      memberClassification: cClass,
      education: String(c.grade || (c.inSchool ? "In school" : "")),
      healthStatus: String(c.healthStatus || "healthy"),
      occupation: "",
      monthlyIncome: 0,
      notes: c.quranSchool ? "Attends Quran school" : "",
    });
  });

  // 4. Living Conditions Triggers
  let housingStatus = "";
  if (rawLiving.isRenter) housingStatus = "rent";
  else if (rawLiving.isOwner) housingStatus = "own";
  else if (rawLiving.isSublet) housingStatus = "sublet";

  if (rawLiving.hasDisabledOrIll) {
    familyClasses.add("disabled_disease");
    if (members.length > 0) {
      // If someone has specified disability, mark them
      const target = members.find((m) => m.relationshipToHead !== "self") || members[0];
      target.memberClassification = "disabled_disease";
      target.healthStatus = rawLiving.illnessType || "Disabled / Chronic illness";
    }
  }

  if (rawLiving.hasElderly) {
    familyClasses.add("old_age");
  }

  // 5. Cross-Check Validation & Flagging
  const declaredTotal = raw.declaredChildrenCount !== undefined && raw.declaredChildrenCount !== null
    ? Number(raw.declaredChildrenCount)
    : null;
  const declaredMale = raw.declaredMaleCount !== undefined && raw.declaredMaleCount !== null
    ? Number(raw.declaredMaleCount)
    : null;
  const declaredFemale = raw.declaredFemaleCount !== undefined && raw.declaredFemaleCount !== null
    ? Number(raw.declaredFemaleCount)
    : null;

  if (declaredTotal !== null && declaredTotal !== rawChildren.length) {
    flags.push({
      code: "CHILD_COUNT_MISMATCH",
      message: `Declared ${declaredTotal} children, but extracted ${rawChildren.length} child rows`,
      severity: "warning",
    });
  }

  if (declaredMale !== null && declaredFemale !== null) {
    if (declaredMale !== extractedMales || declaredFemale !== extractedFemales) {
      flags.push({
        code: "GENDER_MISMATCH",
        message: `Header declared ${declaredMale}M/${declaredFemale}F vs extracted ${extractedMales}M/${extractedFemales}F`,
        severity: "warning",
      });
    }
  }

  if (!primaryPhone) {
    flags.push({
      code: "MISSING_PHONE",
      message: "No valid phone number found on intake form",
      severity: "warning",
    });
  } else if (!PHONE_REGEX.test(primaryPhone)) {
    flags.push({
      code: "INVALID_PHONE",
      message: `Phone number ${primaryPhone} fails Ethiopian phone validation`,
      severity: "warning",
    });
  }

  // Determine Row Status
  const hasErrors = flags.some((f) => f.severity === "error");
  const hasWarnings = flags.some((f) => f.severity === "warning");
  const status = hasErrors ? "failed" : hasWarnings ? "flagged" : "clean";

  // Family Key
  const familyKey = raw.formId || "FAM-" + crypto.randomBytes(3).toString("hex").toUpperCase();
  const familyName = familyHead ? `${familyHead} Family` : (raw.familyName || "Unknown Family");

  const familyPayload = {
    familyKey,
    familyName,
    familyHead,
    primaryPhone,
    secondaryPhone,
    address: [
      rawAddress.subCity ? `Sub-city: ${rawAddress.subCity}` : "",
      rawAddress.woreda ? `Woreda: ${rawAddress.woreda}` : "",
      rawAddress.landmark ? `Landmark: ${rawAddress.landmark}` : "",
      rawAddress.localMosque ? `Mosque: ${rawAddress.localMosque}` : "",
    ].filter(Boolean).join(", "),
    addressDetails: {
      subCity: String(rawAddress.subCity || ""),
      woreda: String(rawAddress.woreda || ""),
      landmark: String(rawAddress.landmark || ""),
      zone: String(rawAddress.zone || ""),
      block: String(rawAddress.block || ""),
      houseNumber: String(rawAddress.houseNumber || ""),
      localMosque: String(rawAddress.localMosque || ""),
    },
    housingStatus,
    monthlyRentAmount: Number(rawLiving.rentAmount) || 0,
    urgencyLevel: rawLiving.hasDisabledOrIll ? "high" : "medium",
    registrationStatus: status === "clean" ? "verified" : "pending",
    registrationType: "complete",
    isVerified: status === "clean",
    familyClassification: Array.from(familyClasses),
    members,
    // PREVIOUS:
    // description: `Imported from Amharic form photo (${fileName})`,
    // notes: flags.map((f) => f.message).join("; "),
    description: `Imported from Amharic form photo (${fileName})`,
    notes: flags.map((f) => f.message).join("; "),
    documents: fileUrl
      ? [
          {
            title: `Registration Form (${fileName || "Intake Photo"})`,
            url: fileUrl,
            uploadedAt: new Date(),
          },
        ]
      : [],
  };

  return {
    status,
    confidence: status === "clean" ? 1.0 : status === "flagged" ? 0.85 : 0.4,
    flags,
    family: familyPayload,
  };
}

/**
 * Builds the compiled .xlsx workbook matching amana-family-import-template.xlsx
 */
function buildExcelWorkbookFromJob(job) {
  // 1. Guidelines Sheet
  const guidelines = [
    ["AMĀNA (HopeBridge) — Bulk Family Import Template (OCR Generated)", ""],
    ["Job ID", job.jobId || "N/A"],
    ["Generated At", new Date().toISOString()],
    ["Total Forms Extracted", job.items ? job.items.length : 0],
    ["", ""],
    ["SHEET INSTRUCTIONS", ""],
    ["1. Families", "Contains household details. Rows marked 'YES' in 'Needs Review' should be inspected."],
    ["2. Members", "Contains all household individuals mapped by 'Family Key'."],
    ["", ""],
    ["ALLOWED CLASSIFICATIONS", "orphan, disabled_disease, old_age, single_mother"],
  ];
  const wsGuidelines = XLSX.utils.aoa_to_sheet(guidelines);
  wsGuidelines["!cols"] = [{ wch: 28 }, { wch: 80 }];

  // 2. Families Sheet
  const famHeaders = [
    "Needs Review",
    "Review Reasons",
    "Family Key",
    "Family Name",
    "Phone Number",
    "Secondary Phone",
    "Family Head",
    "Urgency Level",
    "Registration Status",
    "Registration Type",
    "Sub-city",
    "Woreda",
    "Landmark",
    "Zone",
    "Block",
    "House No",
    "Local Mosque",
    "Housing Status",
    "Monthly Rent (ETB)",
    "Family Classification",
    "Address",
    "Description",
    "Notes",
  ];

  const famRows = (job.items || []).map((item) => {
    const f = item.extractedData || {};
    const addr = f.addressDetails || {};
    const needsReview = item.status === "flagged" || item.status === "failed" ? "YES" : "NO";
    const reasons = (item.flags || []).map((fl) => fl.message).join(" | ");

    return [
      needsReview,
      reasons,
      f.familyKey || "",
      f.familyName || "",
      f.primaryPhone || "",
      f.secondaryPhone || "",
      f.familyHead || "",
      f.urgencyLevel || "medium",
      f.registrationStatus || "pending",
      f.registrationType || "complete",
      addr.subCity || "",
      addr.woreda || "",
      addr.landmark || "",
      addr.zone || "",
      addr.block || "",
      addr.houseNumber || "",
      addr.localMosque || "",
      f.housingStatus || "",
      f.monthlyRentAmount || 0,
      Array.isArray(f.familyClassification) ? f.familyClassification.join(", ") : "",
      f.address || "",
      f.description || "",
      f.notes || "",
    ];
  });

  const wsFamilies = XLSX.utils.aoa_to_sheet([famHeaders, ...famRows]);
  wsFamilies["!cols"] = famHeaders.map((h) => ({ wch: Math.max(12, h.length + 3) }));

  // 3. Members Sheet
  const memHeaders = [
    "Family Key",
    "Full Name",
    "Gender",
    "Age",
    "Age Group",
    "Relationship to Head",
    "Is Family Head",
    "Is Orphan",
    "Orphan Type",
    "Member Classification",
    "Education",
    "Health Status",
    "Occupation",
    "Monthly Income (ETB)",
    "Notes",
  ];

  const memRows = [];
  (job.items || []).forEach((item) => {
    const f = item.extractedData || {};
    const famKey = f.familyKey || "";
    (f.members || []).forEach((m) => {
      memRows.push([
        famKey,
        m.fullName || "",
        m.gender || "other",
        m.age !== null && m.age !== undefined ? m.age : "",
        m.ageGroup || "adult",
        m.relationshipToHead || "other",
        m.isFamilyHead ? "yes" : "no",
        m.isOrphan ? "yes" : "no",
        m.orphanType || "none",
        m.memberClassification || "",
        m.education || "",
        m.healthStatus || "",
        m.occupation || "",
        m.monthlyIncome || 0,
        m.notes || "",
      ]);
    });
  });

  const wsMembers = XLSX.utils.aoa_to_sheet([memHeaders, ...memRows]);
  wsMembers["!cols"] = memHeaders.map((h) => ({ wch: Math.max(12, h.length + 3) }));

  // Assemble Workbook
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsGuidelines, "Guidelines");
  XLSX.utils.book_append_sheet(wb, wsFamilies, "Families");
  XLSX.utils.book_append_sheet(wb, wsMembers, "Members");

  return wb;
}

/**
 * Worker pool processor for ExtractionJob
 */
async function processExtractionJob(jobId) {
  try {
    const job = await ExtractionJob.findOne({ jobId });
    if (!job) return;

    job.status = "processing";
    await job.save();

    const pendingItems = job.items.filter((i) => i.status === "pending");
    const CONCURRENCY = 4;

    for (let i = 0; i < pendingItems.length; i += CONCURRENCY) {
      const slice = pendingItems.slice(i, i + CONCURRENCY);

      await Promise.all(
        slice.map(async (item) => {
          try {
            // In development or if API key not supplied, use heuristic image parsing or fallback
            let rawData = null;
            if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) {
              rawData = await callGeminiVisionApi(item.filePath);
            }

            if (!rawData) {
              // Heuristic / Mock sample fallback for local testing
              rawData = generateHeuristicFormData(item.originalFileName);
            }

            // PREVIOUS:
            // const normalized = normalizeExtractedData(rawData, item.originalFileName);
            const normalized = normalizeExtractedData(rawData, item.originalFileName, item.fileUrl);
            item.status = normalized.status;
            item.confidence = normalized.confidence;
            item.flags = normalized.flags;
            item.extractedData = normalized.family;
            item.rawAiResponse = rawData;

            if (normalized.status === "clean") job.cleanCount++;
            else if (normalized.status === "flagged") job.flaggedCount++;
            else job.errorCount++;
          } catch (err) {
            item.status = "failed";
            item.error = err.message;
            job.errorCount++;
          } finally {
            job.processedCount++;
          }
        })
      );

      // Checkpoint progress to MongoDB
      await job.save();
    }

    job.status = "completed";
    job.completedAt = new Date();
    await job.save();
  } catch (err) {
    console.error("Job processor error:", err);
    await ExtractionJob.updateOne({ jobId }, { status: "failed" });
  }
}

/**
 * Gemini Vision API caller with structured prompt
 */
async function callGeminiVisionApi(filePath) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey || !fs.existsSync(filePath)) return null;

  const buffer = fs.readFileSync(filePath);
  const base64Image = buffer.toString("base64");

  const prompt = `You are an expert Amharic document translator and OCR specialist for Ethiopian humanitarian intake forms.
Transcribe and transliterate all handwritten Amharic fields into the following structured JSON format:
{
  "formId": "string (e.g. from መለያ ቁጥር)",
  "father": {
    "fullName": "transliterated English name (e.g. from የአባወራ ሙሉ ስም)",
    "phone": "Ethiopian phone (from የአባወራ ስልክ)",
    "age": number (from የአባወራ እድሜ),
    "isDeceased": boolean (if marked as deceased on form or notes)
  },
  "mother": {
    "fullName": "transliterated English name (from የእማወራ ሙሉ ስም)",
    "phone": "Ethiopian phone (from የእማወራ ስልክ)",
    "age": number (from የእማወራ እድሜ)
  },
  "declaredChildrenCount": number (from የልጆች ብዛት),
  "declaredMaleCount": number (from ወንድ),
  "declaredFemaleCount": number (from ሴት),
  "children": [
    {
      "name": "transliterated English name (from ስም)",
      "age": number (from እድሜ),
      "gender": "male" or "female",
      "inSchool": boolean,
      "grade": "string (e.g. Grade 1 from የክፍል ደረጃ)"
    }
  ],
  "address": {
    "subCity": "string (from ክ/ከተማ)",
    "woreda": "string (from ወረዳ)",
    "landmark": "string (from ልዩ የሰፈሩ ስም)",
    "zone": "string (from ቀጠና)",
    "block": "string (from ብሎክ)",
    "houseNumber": "string (from የቤት ቁጥር)",
    "localMosque": "string (from የአካባቢው መስጂድ ስም)"
  },
  "livingConditions": {
    "isRenter": boolean (from ቤት ተከራይ),
    "isOwner": boolean (from ቤት ያለው),
    "isSublet": boolean (from ቤት የሚከራይ),
    "rentAmount": number (from የኪራይ መጠን),
    "hasDisabledOrIll": boolean (from ቤት ውስጥ አካል ጉዳተኛ ወይም የታመመ አለ),
    "illnessType": "string",
    "hasElderly": boolean (from ቤት ውስጥ አዛውንት አለ)
  }
}
Return ONLY valid raw JSON with no markdown fences.`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inlineData: { mimeType: "image/jpeg", data: base64Image } },
          ],
        },
      ],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini Vision API error: ${response.status} ${response.statusText}`);
  }

  const json = await response.json();
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  return text ? JSON.parse(text) : null;
}

/**
 * Heuristic generator for testing when API key is offline
 */
function generateHeuristicFormData(fileName) {
  const hash = crypto.createHash("md5").update(fileName).digest("hex");
  const num = parseInt(hash.slice(0, 4), 16);
  
  return {
    formId: "FORM-" + hash.slice(0, 6).toUpperCase(),
    father: {
      fullName: "Shamsu Ketemaw",
      phone: "0920815925",
      age: 40,
    },
    mother: {
      fullName: "Amina Jemal",
      phone: "0970220719",
      age: 35,
    },
    declaredChildrenCount: 4,
    declaredMaleCount: 2,
    declaredFemaleCount: 2,
    children: [
      { name: "Ismael", age: 8, gender: "male", inSchool: true, grade: "Grade 1" },
      { name: "Riana Abdu", age: 6, gender: "female" },
      { name: "Kusey", age: 3, gender: "male" },
      { name: "Yasin", age: 3, gender: num % 2 === 0 ? "male" : "female" },
    ],
    address: {
      subCity: "Kolfe",
      woreda: "13",
      landmark: "Near Hamza Mosque Bridge River",
      zone: "2",
      block: "1",
      houseNumber: "New",
      localMosque: "Hamza",
    },
    livingConditions: {
      isRenter: true,
      rentAmount: 2500,
      hasDisabledOrIll: false,
      hasElderly: false,
    },
  };
}

module.exports = {
  normalizeExtractedData,
  buildExcelWorkbookFromJob,
  processExtractionJob,
  callGeminiVisionApi,
};
