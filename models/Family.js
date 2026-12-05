const mongoose = require("mongoose");
const crypto = require("crypto");

const phoneRegex = /^(?:\+251|0)(?:9|7)\d{8}$/;

const MemberSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },

    // ===== NEW STRUCTURED FIELDS (replaces dropped form fields) =====
    age: { type: Number, default: null }, // exact age in years from paper form
    isFamilyHead: { type: Boolean, default: false },
    relationshipToHead: {
      type: String,
      enum: ["self", "spouse", "child", "parent", "sibling", "other"],
      default: "other",
    },
    education: { type: String, default: "" },
    healthStatus: { type: String, default: "healthy" },
    occupation: { type: String, default: "" },
    monthlyIncome: { type: Number, default: 0 },
    notes: { type: String, default: "" },

    // age as category choice from frontend
    ageGroup: { type: String, enum: ["child", "teen", "adult"], required: true },

    gender: { type: String, enum: ["male", "female", "other"], default: "other" },

    // keep orphan flow as requested (relevant for child/teen; can still store for all)
    isOrphan: { type: Boolean, default: false },
    orphanType: { type: String, enum: ["none", "mother", "father", "both"], default: "none" },

    photoUrl: { type: String, default: "" },
    memberClassification: {
      type: String,
      enum: ["orphan", "disabled_disease", "old_age", "single_mother"],
      default: null,
    },
  },
  { _id: false }
);

const DocumentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const FamilySchema = new mongoose.Schema(
  {
    familyCode: { type: String, required: true, unique: true, index: true },
    familyName: { type: String, required: true, trim: true },
    familyHead: { type: String, required: false, trim: true },
    primaryPhone: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator: (v) => phoneRegex.test(v),
        message: "Invalid phone format",
      },
    },

    // ===== NEW STRUCTURED FIELDS (replaces dropped form fields) =====
    secondaryPhone: { type: String, trim: true, default: "" },
    address: { type: String, default: "" },
    addressDetails: {
      subCity: { type: String, default: "" },
      woreda: { type: String, default: "" },
      landmark: { type: String, default: "" },
      zone: { type: String, default: "" },
      block: { type: String, default: "" },
      houseNumber: { type: String, default: "" },
      localMosque: { type: String, default: "" },
    },
    housingStatus: {
      type: String,
      enum: ["rent", "own", "sublet", "other", ""],
      default: "",
    },
    monthlyRentAmount: { type: Number, default: 0 },
    description: { type: String, default: "" },

    urgencyLevel: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "medium",
    },

    // ===== OLD DUPLICATE FIELD (commented out for restoration) =====
    // familyClassification: {
    //   type: String,
    //   enum: ["orphan", "disabled_disease", "old_age", "single_mother", ""],
    //   default: "",
    // },

    // family-level verification (you already use this concept)
    isVerified: { type: Boolean, default: false },

    // ===== OLD (commented) =====
    // registrationStatus: {
    //   type: String,
    //   enum: ["incomplete", "pending", "verified"],
    //   default: function(){
    //     return this.registrationType === "quick"? "incomplete" : "pending";
    //   },
    // },

    registrationStatus: {
      type: String,
      enum: ["incomplete", "pending", "verified", "rejected"],
      default: function(){
        return this.registrationType === "quick"? "incomplete" : "pending";
      },
    },

    // Classification(s) when verified: orphan, disabled_disease, old_age, single_mother
    familyClassification: {
      type: [String],
      enum: ["orphan", "disabled_disease", "old_age", "single_mother"],
      default: [],
    },

    verifiedBy: { type: String, default: "" },
    verifiedAt: { type: Date },

    notes: { type: String, default: "" },

    //quick registration fields
    registrationCompleted: {type: Boolean, default: true},

    registrationType: {type: String, default: "complete"},

    // embedded members
    members: {
      type: [MemberSchema],
      default: [],
      validate: {
        validator: function (arr) {
          if (this.registrationType === "quick") return true;
          return Array.isArray(arr) && arr.length > 0;
        },
        message: "At least one family member is required",
      },
    },

    // support tracking (optional)
    lastSupportedAt: { type: Date },

    // documents backing up additional details
    documents: {
      type: [DocumentSchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

// Generates something like: FAM-7K3D9Q2A
function makeFamilyCode() {
  return "FAM-" + crypto.randomBytes(4).toString("hex").toUpperCase();
}

FamilySchema.pre("validate", async function () {
  const head = this.familyHead;
  const hasHead = Boolean(
    head &&
    typeof head === "string" &&
    head.trim() &&
    head.trim().toLowerCase() !== "unknown head" &&
    head.trim().toLowerCase() !== "n/a"
  );

  if (!hasHead) {
    if (this.registrationStatus === "verified") {
      throw new Error("Cannot verify a family without a family head. Please add a family head first.");
    }
    this.registrationStatus = "incomplete";
    this.isVerified = false;
  } else {
    // 1. Sync isVerified with registrationStatus
    if (this.registrationStatus === "verified") {
      this.isVerified = true;
      if (!this.verifiedAt) {
        this.verifiedAt = new Date();
      }
    } else if (this.registrationStatus === "pending" || this.registrationStatus === "incomplete" || this.registrationStatus === "rejected") {
      this.isVerified = false;
    }
  }

  // 2. Automatically sync familyClassification from members[].memberClassification
  if (Array.isArray(this.members) && this.members.length > 0) {
    const memberClasses = this.members
      .map((m) => m.memberClassification)
      .filter((c) => ["orphan", "disabled_disease", "old_age", "single_mother"].includes(c));

    const existingClasses = Array.isArray(this.familyClassification) ? this.familyClassification : [];
    const combined = Array.from(new Set([...existingClasses, ...memberClasses]));
    this.familyClassification = combined;
  }

  // Only generate on create / when missing
  if (this.familyCode) return;

  // Try a few times to avoid collisions
  for (let i = 0; i < 10; i++) {
    const code = makeFamilyCode();

    // Check uniqueness
    const exists = await this.constructor.exists({ familyCode: code });
    if (!exists) {
      this.familyCode = code;
      return;
    }
  }

  // If we somehow couldn't generate a unique code
  throw new Error("Failed to generate unique familyCode");
});

/**
 * Stats needed by Families.tsx
 */
FamilySchema.statics.countTotal = function () {
  return this.countDocuments({});
};

FamilySchema.statics.countVerified = function () {
  return this.countDocuments({ registrationStatus: "verified" });
};

FamilySchema.statics.countPending = function () {
  return this.countDocuments({ registrationStatus: "pending" });
};

FamilySchema.statics.countIncomplete = function () {
  return this.countDocuments({ registrationStatus: "incomplete" });
};

// Urgent in your Families.tsx = high OR critical
FamilySchema.statics.countUrgent = function () {
  return this.countDocuments({ urgencyLevel: { $in: ["high", "critical"] } });
};

// If you specifically need critical-only as well:
FamilySchema.statics.countCritical = function () {
  return this.countDocuments({ urgencyLevel: "critical" });
};

// Classification statics
FamilySchema.statics.countByClassification = function () {
  return this.aggregate([
    { $match: { registrationStatus: "verified", familyClassification: { $ne: [], $exists: true } } },
    { $unwind: "$familyClassification" },
    { $group: { _id: "$familyClassification", count: { $sum: 1 } } },
  ]);
};

// Global member-level classification counts across verified families
FamilySchema.statics.countMemberClassifications = function () {
  return this.aggregate([
    { $match: { registrationStatus: "verified" } },
    { $unwind: "$members" },
    { $match: { "members.memberClassification": { $in: ["orphan", "disabled_disease", "old_age", "single_mother"] } } },
    { $group: { _id: "$members.memberClassification", count: { $sum: 1 } } },
  ]);
};

FamilySchema.statics.countOrphan = function () {
  return this.countDocuments({ registrationStatus: "verified", familyClassification: "orphan" });
};

FamilySchema.statics.countDisabledDisease = function () {
  return this.countDocuments({ registrationStatus: "verified", familyClassification: "disabled_disease" });
};

FamilySchema.statics.countOldAge = function () {
  return this.countDocuments({ registrationStatus: "verified", familyClassification: "old_age" });
};

FamilySchema.statics.countSingleMother = function () {
  return this.countDocuments({ registrationStatus: "verified", familyClassification: "single_mother" });
};

// One-call helper to get everything at once
FamilySchema.statics.getFamiliesPageStats = async function () {
  const [total, verified, pending, incomplete, urgent, classifications, memberClassifications] = await Promise.all([
    this.countTotal(),
    this.countVerified(),
    this.countPending(),
    this.countIncomplete(),
    this.countUrgent(),
    this.countByClassification(),
    this.countMemberClassifications(),
  ]);

  const classMap = {};
  if (Array.isArray(classifications)) {
    classifications.forEach(c => { classMap[c._id] = c.count; });
  }

  const memberClassMap = {};
  let totalVerifiedMembers = 0;
  if (Array.isArray(memberClassifications)) {
    memberClassifications.forEach(c => {
      memberClassMap[c._id] = c.count;
      totalVerifiedMembers += c.count;
    });
  }

  return {
    total, verified, pending, incomplete, urgent,
    classifications: {
      orphan: classMap["orphan"] || 0,
      disabled_disease: classMap["disabled_disease"] || 0,
      old_age: classMap["old_age"] || 0,
      single_mother: classMap["single_mother"] || 0,
    },
    memberClassifications: {
      orphan: memberClassMap["orphan"] || 0,
      disabled_disease: memberClassMap["disabled_disease"] || 0,
      old_age: memberClassMap["old_age"] || 0,
      single_mother: memberClassMap["single_mother"] || 0,
      totalMembers: totalVerifiedMembers,
    },
  };
};

module.exports = mongoose.model("Family", FamilySchema);