// Run: node --experimental-test-module-mocks --test tests/skillgap.review.test.js
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const state = { gap: null, lookups: [] };

const makeGap = (overrides = {}) => {
  const gap = {
    id: "gap-1",
    userId: "user-1",
    status: "completed",
    currentSkills: ["JavaScript", "Node.js"],
    requiredSkills: ["JavaScript", "Node.js", "SQL", "Docker"],
    missingSkills: ["SQL", "Docker"],
    analysisResult: { profile_summary: "Summary", identified_skills: ["JavaScript", "Node.js"] },
    ...overrides,
  };
  gap.update = async (values) => Object.assign(gap, values);
  return gap;
};

mock.module(new URL("../src/models/skillgap.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: async ({ where }) => {
      state.lookups.push(where);
      return state.gap && where.id === state.gap.id && where.userId === state.gap.userId
        ? state.gap
        : null;
    },
  },
  namedExports: { SKILL_GAP_CAREER_STAGES: ["Student", "Entry", "Mid", "Senior", "Pivot"] },
});
mock.module(new URL("../src/models/cv.model.js", import.meta.url).href, {
  defaultExport: { findOne: async () => null },
});

const { reviewSkillGapSkills } = await import("../src/services/skillgap.service.js");

const review = (skills, id = "gap-1", user = "user-1") =>
  reviewSkillGapSkills(id, user, { currentSkills: skills });

test("removing a skill adds it back to the gaps", async () => {
  state.gap = makeGap();
  const gap = await review(["JavaScript"]);
  assert.deepEqual(gap.currentSkills, ["JavaScript"]);
  assert.deepEqual(gap.missingSkills, ["Node.js", "SQL", "Docker"]);
  assert.deepEqual(gap.analysisResult.skill_gaps, gap.missingSkills);
  assert.deepEqual(gap.analysisResult.identified_skills, ["JavaScript"]);
  assert.equal(gap.status, "completed");
});

test("an added skill closes a gap and is recorded as added by the user", async () => {
  state.gap = makeGap();
  const gap = await review(["JavaScript", "Node.js", "sql"]);
  assert.deepEqual(gap.missingSkills, ["Docker"]);
  assert.deepEqual(gap.analysisResult.user_added_skills, ["sql"]);
  assert.equal(gap.analysisResult.skills_reviewed_by_user, true);
  assert.equal(gap.analysisResult.profile_summary, "Summary");
});

test("a skill the CV reading found is not marked as added, even after removal and re-adding", async () => {
  state.gap = makeGap();
  await review(["JavaScript"]);
  const gap = await review(["JavaScript", "Node.js", "SQL"]);
  assert.deepEqual(gap.analysisResult.user_added_skills, ["SQL"]);
  assert.deepEqual(gap.analysisResult.original_identified_skills, ["JavaScript", "Node.js"]);
});

test("duplicates and spelling variants are removed", async () => {
  state.gap = makeGap();
  const gap = await review(["  JavaScript ", "javascript", "Node.js", "NodeJS", "Data   Analysis", "!!!"]);
  assert.deepEqual(gap.currentSkills, ["JavaScript", "Node.js", "Data Analysis"]);
});

test("required skills and the roadmap inputs are not changed", async () => {
  state.gap = makeGap();
  const gap = await review(["Rust"]);
  assert.deepEqual(gap.requiredSkills, ["JavaScript", "Node.js", "SQL", "Docker"]);
});

test("another user's analysis is not found", async () => {
  state.gap = makeGap();
  assert.equal(await review(["JavaScript"], "gap-1", "someone-else"), null);
  assert.deepEqual(state.gap.currentSkills, ["JavaScript", "Node.js"]);
});

test("an unfinished analysis is refused with 409", async () => {
  state.gap = makeGap({ status: "pending" });
  await assert.rejects(review(["JavaScript"]), (error) => error.statusCode === 409);
});

test("bad input is refused with 400 and nothing is saved", async () => {
  state.gap = makeGap();
  for (const bad of [undefined, "JavaScript", [1], [""], ["x".repeat(101)], Array.from({ length: 101 }, (_, i) => `skill ${i}`)]) {
    await assert.rejects(
      reviewSkillGapSkills("gap-1", "user-1", { currentSkills: bad }),
      (error) => error.statusCode === 400,
      JSON.stringify(bad)?.slice(0, 30)
    );
  }
  assert.deepEqual(state.gap.currentSkills, ["JavaScript", "Node.js"]);
});

test("editing skills refreshes the skill breakdown", async () => {
  state.gap = makeGap({
    analysisResult: {
      profile_summary: "Summary",
      identified_skills: ["JavaScript", "Node.js"],
      skill_breakdown: {
        version: 1,
        importance: [
          { skill: "JavaScript", level: "required" },
          { skill: "Node.js", level: "required" },
          { skill: "SQL", level: "required" },
          { skill: "Docker", level: "preferred" },
        ],
        partial: [{ skill: "SQL", evidence: "wrote a few queries" }],
        transferable: [{ skill: "Node.js", helpsWith: "Docker" }],
      },
    },
  });
  const gap = await review(["JavaScript", "sql"]);
  const breakdown = gap.analysisResult.skill_breakdown;
  assert.deepEqual(breakdown.partial, []);
  assert.deepEqual(breakdown.transferable, []);
  assert.equal(breakdown.importance.find((i) => i.skill === "Docker").level, "preferred");
});

test("an analysis without a breakdown does not get one when skills are edited", async () => {
  state.gap = makeGap();
  const gap = await review(["JavaScript"]);
  assert.equal("skill_breakdown" in gap.analysisResult, false);
});

test("changing the skills flags the roadmap as outdated", async () => {
  state.gap = makeGap();
  const gap = await review(["JavaScript", "Node.js", "SQL"]);
  assert.equal(gap.analysisResult.roadmap_outdated, true);
});

test("saving the same skills does not flag the roadmap", async () => {
  state.gap = makeGap();
  const gap = await review(["node.js", "JavaScript"]);
  assert.equal("roadmap_outdated" in gap.analysisResult, false);
});

test("the flag stays set when a later save changes nothing", async () => {
  state.gap = makeGap();
  await review(["JavaScript"]);
  const gap = await review(["JavaScript"]);
  assert.equal(gap.analysisResult.roadmap_outdated, true);
});
