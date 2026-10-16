const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { protect } = require("../middleware/authMiddleware");
const { authorizePermission } = require("../middleware/authorize");
const {
  commitBatch,
  startExtractionBatch,
  getExtractionStatus,
  downloadExtractionExcel,
} = require("../controllers/familyImportController");

const router = express.Router();

// Ensure uploads/forms directory exists
const uploadDir = path.join(__dirname, "../uploads/forms");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer storage for uploaded form photos
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `form-${unique}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB per photo
});

// Route 1: Batch Extraction (Upload Photos)
router.post(
  "/extract-batch",
  protect,
  authorizePermission("families:create"),
  upload.array("photos", 500),
  startExtractionBatch
);

// Route 2: Extraction Status & Progress Polling / SSE
router.get(
  "/extract-status/:jobId",
  protect,
  authorizePermission("families:create"),
  getExtractionStatus
);

// Route 3: Download Generated Excel (.xlsx)
router.get(
  "/extract-download/:jobId",
  protect,
  authorizePermission("families:create"),
  downloadExtractionExcel
);

// Route 4: Batch Commit to Database
router.post(
  "/commit-batch",
  protect,
  authorizePermission("families:create"),
  commitBatch
);

module.exports = router;
