const assert = require("assert");
const { normalizeExtractedData, buildExcelWorkbookFromJob } = require("../services/extractionService");

async function runTests() {
  console.log("Running Amharic Intake Form Extraction & Normalization Tests...");

  // Test 1: Full normalization of sample photographed form data (photo_2026-07-24_23-34-51.jpg)
  const rawSampleData = {
    formId: "FORM-COLFE-001",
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
      { name: "Yasin", age: 3, gender: "male" }, // Note: 3 males vs 2 declared -> should flag gender mismatch warning!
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
      hasDisabledOrIll: false,
      hasElderly: false,
    },
  };

  const normalized = normalizeExtractedData(rawSampleData, "photo_2026-07-24_23-34-51.jpg");

  // Assert Family Head assignment (Traditional Household Rule)
  assert.strictEqual(normalized.family.familyHead, "Shamsu Ketemaw", "Father should be designated familyHead");
  assert.strictEqual(normalized.family.primaryPhone, "+251920815925", "Father phone should be primaryPhone");
  assert.strictEqual(normalized.family.secondaryPhone, "+251970220719", "Mother phone should be secondaryPhone");
  assert.strictEqual(normalized.family.housingStatus, "rent", "Renter checkbox should map to 'rent'");

  // Assert Member properties
  const members = normalized.family.members;
  assert.strictEqual(members.length, 6, "Total members should be 6 (father + mother + 4 children)");
  
  const fatherMem = members.find((m) => m.fullName === "Shamsu Ketemaw");
  assert.strictEqual(fatherMem.isFamilyHead, true, "Father should have isFamilyHead: true");
  assert.strictEqual(fatherMem.ageGroup, "adult", "Father age 40 should map to adult");

  const motherMem = members.find((m) => m.fullName === "Amina Jemal");
  assert.strictEqual(motherMem.relationshipToHead, "spouse", "Mother relationship should be spouse");

  const childMem = members.find((m) => m.fullName === "Ismael");
  assert.strictEqual(childMem.ageGroup, "child", "Age 8 should map to child");
  assert.strictEqual(childMem.education, "Grade 1", "Grade 1 should be recorded");

  // Assert Flagging on gender mismatch (Header 2M/2F vs Extracted 3M/1F)
  assert.strictEqual(normalized.status, "flagged", "Row should be flagged due to gender mismatch");
  assert(
    normalized.flags.some((f) => f.code === "GENDER_MISMATCH"),
    "Flags should contain GENDER_MISMATCH warning"
  );
  console.log("✔ Test 1 Passed: Normalization, household head assignment, and soft validation flagging");

  // Test 2: Deceased/Missing Father (Single Mother + Orphan Trigger)
  const singleMotherData = {
    formId: "FORM-KIRKOS-002",
    father: {
      fullName: "",
      isDeceased: true,
    },
    mother: {
      fullName: "Fatima Mohammed",
      phone: "0911223344",
      age: 38,
    },
    declaredChildrenCount: 2,
    declaredMaleCount: 1,
    declaredFemaleCount: 1,
    children: [
      { name: "Bilal", age: 9, gender: "male" },
      { name: "Muna", age: 6, gender: "female" },
    ],
    livingConditions: {
      isRenter: true,
      hasDisabledOrIll: false,
      hasElderly: false,
    },
  };

  const smNorm = normalizeExtractedData(singleMotherData, "single_mother.jpg");
  assert.strictEqual(smNorm.family.familyHead, "Fatima Mohammed", "Mother should be family head when father deceased");
  assert(
    smNorm.family.familyClassification.includes("single_mother") && smNorm.family.familyClassification.includes("orphan"),
    "Family classification should include single_mother and orphan"
  );
  const smMother = smNorm.family.members.find((m) => m.fullName === "Fatima Mohammed");
  assert.strictEqual(smMother.memberClassification, "single_mother", "Mother should have memberClassification: single_mother");

  const smChild = smNorm.family.members.find((m) => m.fullName === "Bilal");
  assert.strictEqual(smChild.isOrphan, true, "Child should have isOrphan: true");
  assert.strictEqual(smChild.orphanType, "father", "Orphan type should be father");
  assert.strictEqual(smChild.memberClassification, "orphan", "Child should have memberClassification: orphan");
  assert.strictEqual(smNorm.status, "clean", "Pristine row should be marked clean");
  console.log("✔ Test 2 Passed: Single mother and orphan triggers work deterministically");

  // Test 3: Excel Generation Test
  const mockJob = {
    jobId: "JOB-TEST-001",
    items: [
      {
        originalFileName: "photo1.jpg",
        status: normalized.status,
        flags: normalized.flags,
        extractedData: normalized.family,
      },
      {
        originalFileName: "photo2.jpg",
        status: smNorm.status,
        flags: smNorm.flags,
        extractedData: smNorm.family,
      },
    ],
  };

  const workbook = buildExcelWorkbookFromJob(mockJob);
  assert(workbook.SheetNames.includes("Guidelines"), "Workbook must contain Guidelines sheet");
  assert(workbook.SheetNames.includes("Families"), "Workbook must contain Families sheet");
  assert(workbook.SheetNames.includes("Members"), "Workbook must contain Members sheet");
  console.log("✔ Test 3 Passed: Excel workbook generation builds Guidelines, Families, and Members sheets");

  console.log("\nALL EXTRACTION & NORMALIZATION TESTS PASSED! 🎉");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
