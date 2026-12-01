// Run: node --experimental-test-module-mocks --test tests/roleFitMatch.test.js
// A match is 60% skills + 40% title fit with the user's career path, so a
// Product Manager is not shown 0% for a Product Manager job.
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const db = { matches: [], gap: null };

mock.module("../src/models/matching.model.js", {
  defaultExport: { findAll: async () => db.matches },
});
mock.module("../src/models/opportunity.model.js", { defaultExport: {} });
mock.module("../src/models/skillgap.model.js", {
  defaultExport: { findOne: async () => db.gap },
});

const { calculateMatch, getUserCareerMatches } = await import("../src/services/matching.service.js");
const { roleFitPercentage } = await import("../src/utils/matchRelevance.js");

const job = (over = {}) => ({
  title: "Product Manager",
  requiredSkills: ["Roadmapping", "SQL", "Figma", "Agile", "A/B testing"],
  preferredSkills: [],
  ...over,
});

test("role fit: all, some, or none of the career path's field words", () => {
  assert.equal(roleFitPercentage("Product Manager", "Senior Product Manager"), 100);
  assert.equal(roleFitPercentage("Product Manager", "Product Owner"), 100);
  assert.equal(roleFitPercentage("Product Manager", "Marketing Manager"), 0);
  assert.equal(roleFitPercentage("Machine Learning Engineer", "Learning Facilitator"), 50);
  assert.equal(roleFitPercentage("Manager", "Operations Manager"), 100);
  assert.equal(roleFitPercentage("", "Product Manager"), 0);
});

test("a Product Manager gets a percentage for a Product Manager job without its skills", () => {
  const match = calculateMatch(["Stakeholder management"], job(), "Product Manager");
  assert.equal(match.matchPercentage, 40);
  assert.match(match.explanation, /Your career path \(Product Manager\) matches this job's title/);
  assert.match(match.explanation, /None of the skills listed/);
});

test("skills and title fit add up: 3 of 5 skills + matching title = 76", () => {
  const match = calculateMatch(["SQL", "Figma", "Agile"], job(), "Product Manager");
  assert.equal(match.matchPercentage, 76);
});

test("no title fit and no skills is still 0", () => {
  const match = calculateMatch(["Stakeholder management"], job({ title: "Accountant" }), "Product Manager");
  assert.equal(match.matchPercentage, 0);
  assert.doesNotMatch(match.explanation, /career path/);
});

test("all skills but an unrelated title is 60, not 100", () => {
  const match = calculateMatch(
    ["Roadmapping", "SQL", "Figma", "Agile", "A/B testing"],
    job({ title: "Accountant" }),
    "Product Manager"
  );
  assert.equal(match.matchPercentage, 60);
});

test("a listing with no skills list is scored on the title only, and says so", () => {
  const match = calculateMatch(["SQL"], job({ requiredSkills: [] }), "Product Manager");
  assert.equal(match.matchPercentage, 40);
  assert.match(match.explanation, /based on the job title only/);

  const none = calculateMatch(["SQL"], job({ requiredSkills: [], title: "Accountant" }), "Product Manager");
  assert.equal(none.matchPercentage, 0);
  assert.match(none.explanation, /does not include enough skill details/);
});

test("without a career path the score is skills-only, as before", () => {
  const match = calculateMatch(["SQL", "Figma", "Agile"], job());
  assert.equal(match.matchPercentage, 60);
});

test("saved matches are re-scored on read and sorted by the new score", async () => {
  const saved = (id, opportunity, stored) => ({
    toJSON: () => ({ id, matchPercentage: stored, opportunity: { ...opportunity, workMode: "onsite", location: "Lagos" } }),
  });
  db.gap = { targetJobTitle: "Product Manager", currentSkills: ["Stakeholder management"] };
  db.matches = [
    saved("a", job({ title: "Accountant" }), 90),
    saved("b", job({ title: "Senior Product Manager" }), 0),
  ];

  const result = await getUserCareerMatches("u1");

  assert.deepEqual(result.map((m) => [m.id, m.matchPercentage]), [["b", 40], ["a", 0]]);
  assert.equal(result[0].isRelevant, true);
  assert.equal(result[0].isGoalMatch, true);
});
