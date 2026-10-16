const assert = require("assert");
const mongoose = require("mongoose");
const Family = require("../models/Family");

async function runTests() {
  console.log("Running Family Schema Tests...");

  // Test 1: familyClassification is Array, not String
  const familySchemaPaths = Family.schema.paths;
  assert.strictEqual(
    familySchemaPaths["familyClassification"].instance,
    "Array",
    "familyClassification must be an Array"
  );
  console.log("✔ Test 1 Passed: familyClassification is Array");

  // Test 2: Verify new fields exist on FamilySchema
  assert(familySchemaPaths["secondaryPhone"], "secondaryPhone must exist on FamilySchema");
  assert(familySchemaPaths["address"], "address must exist on FamilySchema");
  assert(familySchemaPaths["addressDetails.subCity"], "addressDetails.subCity must exist");
  assert(familySchemaPaths["housingStatus"], "housingStatus must exist");
  assert(familySchemaPaths["monthlyRentAmount"], "monthlyRentAmount must exist");
  assert(familySchemaPaths["description"], "description must exist");
  console.log("✔ Test 2 Passed: Structured family fields exist");

  // Test 3: Verify new fields exist on MemberSchema
  const memberSchema = Family.schema.path("members").schema;
  assert(memberSchema.paths["age"], "age must exist on MemberSchema");
  assert(memberSchema.paths["isFamilyHead"], "isFamilyHead must exist on MemberSchema");
  assert(memberSchema.paths["relationshipToHead"], "relationshipToHead must exist on MemberSchema");
  assert(memberSchema.paths["education"], "education must exist on MemberSchema");
  assert(memberSchema.paths["healthStatus"], "healthStatus must exist on MemberSchema");
  assert(memberSchema.paths["occupation"], "occupation must exist on MemberSchema");
  assert(memberSchema.paths["monthlyIncome"], "monthlyIncome must exist on MemberSchema");
  assert(memberSchema.paths["notes"], "notes must exist on MemberSchema");
  console.log("✔ Test 3 Passed: Structured member fields exist");

  // Test 4: Verify pre-validate hook syncs familyClassification from members
  const testDoc = new Family({
    familyCode: "FAM-TEST001",
    familyName: "Test Family",
    primaryPhone: "0911223344",
    registrationType: "complete",
    registrationStatus: "verified",
    members: [
      {
        fullName: "Child 1",
        ageGroup: "child",
        age: 8,
        gender: "male",
        isOrphan: true,
        orphanType: "father",
        memberClassification: "orphan",
      },
      {
        fullName: "Mother 1",
        ageGroup: "adult",
        age: 35,
        gender: "female",
        memberClassification: "single_mother",
      },
    ],
  });

  await testDoc.validate();
  assert.strictEqual(testDoc.isVerified, true, "isVerified should be true when registrationStatus is verified");
  assert(
    testDoc.familyClassification.includes("orphan") && testDoc.familyClassification.includes("single_mother"),
    "familyClassification must be automatically synced with members' classifications"
  );
  console.log("✔ Test 4 Passed: Automatic bidirectional classification sync & isVerified hook");

  // Test 5: Verify statics exist
  assert(typeof Family.countMemberClassifications === "function", "countMemberClassifications static must exist");
  assert(typeof Family.getFamiliesPageStats === "function", "getFamiliesPageStats static must exist");
  console.log("✔ Test 5 Passed: Statics countMemberClassifications and getFamiliesPageStats exist");

  console.log("\nALL TESTS PASSED SUCCESSFULLY! 🎉");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
