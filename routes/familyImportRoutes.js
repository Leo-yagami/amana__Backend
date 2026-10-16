const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { authorizePermission } = require("../middleware/authorize");
const { commitBatch } = require("../controllers/familyImportController");

const router = express.Router();

// Route: POST /api/families/import/commit-batch
router.post(
  "/commit-batch",
  protect,
  authorizePermission("families:create"),
  commitBatch
);

module.exports = router;
