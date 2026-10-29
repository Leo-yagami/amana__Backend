const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
);

const supportSchema = new mongoose.Schema(
  {
    supportType: {
      type: String,
      required: true,
      enum: [
        "financial",
        "food",
        "clothing",
        "education",
        "medical",
        "housing",
        "other",
      ],
    },

    targetType: {
      type: String,
      required: true,
      enum: ["family", "beneficiary", "event"],
    },

    supportDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    // References
    familyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Family",
      default: null,
    },

    beneficiaryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Beneficiary",
      default: null,
    },

    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      default: null,
    },

    donorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Donor",
      default: null,
    },

    volunteerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Volunteer",
      default: null,
    },

    // Support details
    amountValue: {
      type: Number,
      default: null,
      min: 0,
    },

    currency: {
      type: String,
      default: "ETB",
      enum: ["ETB", "USD", "EUR"],
    },

    itemsProvided: {
      type: [itemSchema],
      default: [],
    },

    deliveredBy: {
      type: String,
      trim: true,
      default: "",
    },

    receivedBy: {
      type: String,
      trim: true,
      default: "",
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    notes: {
      type: String,
      trim: true,
      default: "",
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    userSoftDeleted: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

// Validate target consistency
supportSchema.pre("save", function (next) {
  if (this.targetType === "family" && !this.familyId) {
    return next(new Error("familyId is required when targetType is family"));
  }

  if (this.targetType === "beneficiary" && !this.beneficiaryId) {
    return next(
      new Error("beneficiaryId is required when targetType is beneficiary")
    );
  }

  if (this.targetType === "event" && !this.eventId) {
    return next(new Error("eventId is required when targetType is event"));
  }

  next();
});

const Support = mongoose.model("Support", supportSchema);

module.exports = Support;
