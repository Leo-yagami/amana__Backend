const mongoose = require("mongoose");

const FlagSchema = new mongoose.Schema(
  {
    code: { type: String, required: true },
    message: { type: String, required: true },
    severity: { type: String, enum: ["warning", "error"], default: "warning" },
  },
  { _id: false }
);

const ExtractionItemSchema = new mongoose.Schema(
  {
    originalFileName: { type: String, required: true },
    filePath: { type: String, default: "" },
    fileUrl: { type: String, default: "" },
    status: {
      type: String,
      enum: ["pending", "clean", "flagged", "failed"],
      default: "pending",
    },
    confidence: { type: Number, default: 1.0 },
    extractedData: { type: mongoose.Schema.Types.Mixed, default: null },
    flags: { type: [FlagSchema], default: [] },
    error: { type: String, default: "" },
    rawAiResponse: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: true }
);

const ExtractionJobSchema = new mongoose.Schema(
  {
    jobId: { type: String, required: true, unique: true, index: true },
    status: {
      type: String,
      enum: ["queued", "processing", "completed", "failed"],
      default: "queued",
    },
    totalCount: { type: Number, default: 0 },
    processedCount: { type: Number, default: 0 },
    cleanCount: { type: Number, default: 0 },
    flaggedCount: { type: Number, default: 0 },
    errorCount: { type: Number, default: 0 },
    items: { type: [ExtractionItemSchema], default: [] },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ExtractionJob", ExtractionJobSchema);
