// Run: node --experimental-test-module-mocks --test tests/matching.explanation.test.js
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const state = { gap: null, opportunities: [] };

const model = (path, value, namedExports) =>
  mock.module(new URL(path, import.meta.url).href, {
    defaultExport: value,
    ...(namedExports ? { namedExports } : {}),
  });

model("../src/models/matching.model.js", {
  destroy: async () => 0,
  findAll: async () => [],
  findOrCreate: async ({ defaults }) => [{ toJSON: () => defaults, update: async () => {} }, true],
});
model("../src/models/opportunity.model.js", { findAll: async () => state.opportunities });
model("../src/models/skillgap.model.js", { findOne: async () => state.gap }, {
  SKILL_GAP_CAREER_STAGES: ["Student", "Entry", "Mid", "Senior", "Pivot"],
});

const { generateCareerMatches } = await import("../src/services/matching.service.js");

// The title shares no words with the user's career path, so these tests keep
// checking the skills wording and the skills part (60%) of the score only. Title fit is covered in
// tests/roleFitMatch.test.js.
const job = (requiredSkills, preferredSkills = []) => ({
  id: "o1",
  title: "Warehouse Operations Lead",
  workMode: "remote",
  location: "Anywhere",
  requiredSkills,
  preferredSkills,
  toJSON() {
    return { id: this.id, title: this.title };
  },
});

const matchFor = async (userSkills, requiredSkills, preferredSkills) => {
  state.gap = { targetJobTitle: "Backend Developer", currentSkills: userSkills };
  state.opportunities = [job(requiredSkills, preferredSkills)];
  const [match] = await generateCareerMatches("user-1");
  return match;
};

test("explanation names the skills the user has, then what to develop", async () => {
  const match = await matchFor(
    ["JavaScript", "Node.js"],
    ["JavaScript", "Node.js", "SQL", "Docker"]
  );
  assert.equal(
    match.explanation,
    "You have JavaScript and Node.js, which this role asks for. To strengthen your fit, develop SQL and Docker."
  );
  assert.equal(match.matchPercentage, 30); // 50% skills * 0.6, no title fit
});

test("skill names use the listing's wording, not the comparison key", async () => {
  const match = await matchFor(["nodejs", "data analysis"], ["Node.js", "Data Analysis", "Power BI"]);
  assert.deepEqual(match.matchedSkills, ["Node.js", "Data Analysis"]);
  assert.deepEqual(match.missingSkills, ["Power BI"]);
  assert.match(match.explanation, /Node\.js and Data Analysis/);
  assert.doesNotMatch(match.explanation, /nodejs|dataanalysis|powerbi/);
});

test("all required skills met: says so and offers preferred skills", async () => {
  const match = await matchFor(["Python", "SQL"], ["Python", "SQL"], ["Docker"]);
  assert.equal(
    match.explanation,
    "You have every skill this role requires: Python and SQL. Preferred skills you could add: Docker."
  );
});

test("no overlap: says none of the listed skills are in the user's skills", async () => {
  const match = await matchFor(["Excel", "Word"], ["Python", "SQL"]);
  assert.equal(
    match.explanation,
    "None of the skills listed for this role are in your skills yet. To strengthen your fit, develop Python and SQL."
  );
  assert.equal(match.matchPercentage, 0);
});

test("long lists are shortened", async () => {
  const match = await matchFor(["A1"], ["A1", "B2", "C3", "D4", "E5", "F6", "G7"]);
  assert.match(match.explanation, /develop B2, C3, D4, E5 and 2 more\./);
});

test("a listing with no skills is unscored and makes no match claim", async () => {
  const match = await matchFor(["JavaScript"], [], []);
  assert.match(match.explanation, /does not include enough skill details/);
  assert.deepEqual(match.matchedSkills, []);
  assert.deepEqual(match.missingSkills, []);
  assert.doesNotMatch(match.explanation, /every skill|You have all/);
});

test("with no title fit, skills carry 60% of the score", async () => {
  const match = await matchFor(["A1", "B2"], ["A1", "B2", "C3", "D4"], ["E5", "F6"]);
  assert.equal(match.matchPercentage, 24); // (2/4 * 80 + 0/2 * 20) * 0.6
});
