const assert = require("assert");
const { validateFamilyImportRow, sanitizeFamilyPayload } = require("../controllers/familyImportController");

async function runTests() {
  console.log("Running Bulk Import Validator & Parser Tests...");

  // Test 1: Phone Validation & Normalization
  const validFamily = {
    familyName: "Ahmed Family",
    primaryPhone: "0911223344",
    registrationStatus: "verified",
    members: [
      {
        fullName: "Fatima Ahmed",
        gender: "female",
        ageGroup: "adult",
        age: 38,
        isFamilyHead: true,
        memberClassification: "single_mother",
      },
      {
        fullName: "Sara Ahmed",
        gender: "female",
        ageGroup: "child",
        age: 7,
        isOrphan: true,
        orphanType: "father",
        memberClassification: "orphan",
      },
    ],
  };

  const validationRes = validateFamilyImportRow(validFamily);
  assert.strictEqual(validationRes.isValid, true, "Valid family should pass validation");
  assert.strictEqual(validationRes.errors.length, 0, "No errors expected for valid family");
  console.log("✔ Test 1 Passed: Valid family passes validation");

  // Test 2: Invalid Phone Rejection
  const invalidPhoneFamily = {
    ...validFamily,
    primaryPhone: "12345678", // invalid Ethiopian format
  };
  const phoneRes = validateFamilyImportRow(invalidPhoneFamily);
  assert.strictEqual(phoneRes.isValid, false, "Invalid phone should fail validation");
  assert(phoneRes.errors.some((e) => e.includes("phone") || e.includes("Phone")), "Should report phone error");
  console.log("✔ Test 2 Passed: Invalid phone is rejected");

  // Test 3: Age-Group Classification Incompatibility
  const invalidAgeClassification = {
    ...validFamily,
    members: [
      {
        fullName: "Baby Ali",
        gender: "male",
        ageGroup: "child",
        age: 3,
        memberClassification: "single_mother", // illegal: single_mother cannot be child
      },
    ],
  };
  const ageRes = validateFamilyImportRow(invalidAgeClassification);
  assert.strictEqual(ageRes.isValid, false, "single_mother on child should fail validation");
  assert(ageRes.errors.some((e) => e.includes("single_mother")), "Should report single_mother age group conflict");
  console.log("✔ Test 3 Passed: Age-group classification constraint enforced");

  // Test 4: Sanitize & Sync Payload
  const sanitized = sanitizeFamilyPayload(validFamily);
  assert.strictEqual(sanitized.primaryPhone, "+251911223344", "Phone should be normalized to +251 format");
  assert.strictEqual(sanitized.isVerified, true, "isVerified should be true for verified status");
  assert(
    sanitized.familyClassification.includes("single_mother") && sanitized.familyClassification.includes("orphan"),
    "familyClassification should be automatically unioned"
  );
  console.log("✔ Test 4 Passed: Sanitization and classification unioning work as expected");

  console.log("\nALL BULK IMPORT TESTS PASSED SUCCESSFULLY! 🎉");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
