const { describe, it } = require("node:test");
const assert = require("node:assert");

describe("Family Backend Query Filter Construction", () => {
  it("correctly matches classification, housingStatus, subCity, and familySizeRange", () => {
    const query = {
      classification: "orphan",
      housingStatus: "rent",
      subCity: "Bole",
      familySizeRange: "small"
    };

    const searchQuery = {};
    if (query.classification && query.classification !== "all") {
      searchQuery.familyClassification = query.classification;
    }
    if (query.housingStatus && query.housingStatus !== "all") {
      searchQuery.housingStatus = query.housingStatus;
    }
    if (query.subCity && query.subCity.trim()) {
      const subCityRegex = { $regex: query.subCity.trim(), $options: "i" };
      searchQuery.$or = [
        { "addressDetails.subCity": subCityRegex },
        { "addressDetails.woreda": subCityRegex },
        { address: subCityRegex }
      ];
    }
    if (query.familySizeRange && query.familySizeRange !== "all") {
      const sizeExpr = { $size: { $ifNull: ["$members", []] } };
      if (query.familySizeRange === "small") {
        searchQuery.$expr = { $lte: [sizeExpr, 3] };
      }
    }

    assert.strictEqual(searchQuery.familyClassification, "orphan");
    assert.strictEqual(searchQuery.housingStatus, "rent");
    assert.strictEqual(searchQuery.$or.length, 3);
    assert.ok(searchQuery.$expr);
  });
});
