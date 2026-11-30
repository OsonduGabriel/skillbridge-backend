// Run: node --experimental-test-module-mocks --test tests/skillBreakdown.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSkillBreakdown,
  refreshSkillBreakdown,
} from "../src/utils/skillBreakdown.js";

const currentSkills = ["Excel", "Research", "Communication"];
const requiredSkills = ["Excel", "SQL", "Power BI", "Statistics", "Data Visualization"];
const resumeText =
  "Research Assistant, 8 months.\nBuilt weekly reports in Excel and wrote a few\nbasic SQL queries for a class project.";

const build = (raw, extra = {}) =>
  buildSkillBreakdown(raw, { currentSkills, requiredSkills, resumeText, ...extra });

test("importance labels are kept and every required skill gets one", () => {
  const result = build({
    skill_importance: [
      { skill: "SQL", level: "required" },
      { skill: "Power BI", level: "preferred" },
      { skill: "Data Visualization", level: "nice-to-have" },
    ],
  });
  const level = (name) => result.importance.find((i) => i.skill === name).level;
  assert.equal(result.importance.length, requiredSkills.length);
  assert.equal(level("Power BI"), "preferred");
  assert.equal(level("Data Visualization"), "nice_to_have");
  assert.equal(level("Statistics"), "required");
});

test("unknown skills and invalid levels are ignored; the default stays required", () => {
  const result = build({
    skill_importance: [
      { skill: "Kubernetes", level: "preferred" },
      { skill: "SQL", level: "whenever" },
      "SQL",
      null,
    ],
  });
  assert.equal(result.importance.length, requiredSkills.length);
  assert.ok(result.importance.every((i) => i.level === "required"));
  assert.ok(!result.importance.some((i) => i.skill === "Kubernetes"));
});

test("a partly shown skill needs an exact quote from the CV", () => {
  const result = build({
    partially_demonstrated: [
      { skill: "SQL", evidence: "basic SQL queries for a class project" },
      { skill: "Power BI", evidence: "built Power BI dashboards" },
    ],
  });
  assert.deepEqual(result.partial, [
    { skill: "SQL", evidence: "basic SQL queries for a class project" },
  ]);
});

test("the quote check ignores case, line breaks and surrounding quote marks", () => {
  const result = build({
    partially_demonstrated: [
      { skill: "sql", evidence: "\u201CWrote a few basic sql queries\u201D" },
    ],
  });
  assert.equal(result.partial.length, 1);
  assert.equal(result.partial[0].skill, "SQL");
});

test("a partly shown skill must be a required skill the user does not already have", () => {
  const result = build({
    partially_demonstrated: [
      { skill: "Excel", evidence: "Built weekly reports in Excel" },
      { skill: "Docker", evidence: "Research Assistant" },
    ],
  });
  assert.deepEqual(result.partial, []);
});

test("without CV text no partly shown skill is kept", () => {
  const result = buildSkillBreakdown(
    { partially_demonstrated: [{ skill: "SQL", evidence: "basic SQL queries" }] },
    { currentSkills, requiredSkills }
  );
  assert.deepEqual(result.partial, []);
});

test("evidence that is too short or too long is dropped", () => {
  const long = "x".repeat(161);
  const result = buildSkillBreakdown(
    {
      partially_demonstrated: [
        { skill: "SQL", evidence: "SQL" },
        { skill: "Power BI", evidence: long },
      ],
    },
    { currentSkills, requiredSkills, resumeText: `SQL ${long}` }
  );
  assert.deepEqual(result.partial, []);
});

test("a transferable skill must be one the user has and help with a skill they miss", () => {
  const result = build({
    transferable_skills: [
      { skill: "Research", helps_with: "Statistics" },
      { skill: "Python", helps_with: "SQL" },
      { skill: "Excel", helps_with: "Communication" },
      { skill: "Communication", helps_with: "Communication" },
      { skill: "Research", helps_with: "Statistics" },
    ],
  });
  assert.deepEqual(result.transferable, [{ skill: "Research", helpsWith: "Statistics" }]);
});

test("missing, wrong-shaped or null AI output gives a safe empty breakdown", () => {
  for (const raw of [undefined, null, "text", 5, [], { partially_demonstrated: "x", transferable_skills: {}, skill_importance: 3 }]) {
    const result = build(raw);
    assert.deepEqual(result.partial, []);
    assert.deepEqual(result.transferable, []);
    assert.equal(result.importance.length, requiredSkills.length);
    assert.ok(result.importance.every((i) => i.level === "required"));
  }
});

test("each list is capped at 10 entries", () => {
  const many = Array.from({ length: 15 }, (_, i) => `Skill ${i}`);
  const result = buildSkillBreakdown(
    {
      partially_demonstrated: many.map((skill) => ({ skill, evidence: "used skill briefly" })),
      transferable_skills: many.map((skill) => ({ skill: "Excel", helps_with: skill })),
    },
    { currentSkills: ["Excel"], requiredSkills: ["Excel", ...many], resumeText: "I used skill briefly." }
  );
  assert.equal(result.partial.length, 10);
  assert.equal(result.transferable.length, 10);
});

test("spelling variants match through the supplied key function", () => {
  const getKey = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^node$/, "nodejs");
  const result = buildSkillBreakdown(
    { skill_importance: [{ skill: "NodeJS", level: "preferred" }] },
    { currentSkills: [], requiredSkills: ["Node.js"], resumeText: "x", getKey }
  );
  assert.deepEqual(result.importance, [{ skill: "Node.js", level: "preferred" }]);
});

// --- refreshing after the user edits their skills ---

const saved = () =>
  build({
    skill_importance: [{ skill: "Power BI", level: "preferred" }],
    partially_demonstrated: [{ skill: "SQL", evidence: "basic SQL queries for a class project" }],
    transferable_skills: [{ skill: "Research", helps_with: "Statistics" }],
  });

test("adding the skill removes it from the partly shown list", () => {
  const result = refreshSkillBreakdown(saved(), {
    currentSkills: [...currentSkills, "sql"],
    requiredSkills,
  });
  assert.deepEqual(result.partial, []);
  assert.equal(result.importance.find((i) => i.skill === "Power BI").level, "preferred");
});

test("removing a skill drops the transferable entries that relied on it", () => {
  const result = refreshSkillBreakdown(saved(), {
    currentSkills: ["Excel", "Communication"],
    requiredSkills,
  });
  assert.deepEqual(result.transferable, []);
  assert.equal(result.partial.length, 1);
});

test("removing a skill the user had makes it a gap without inventing a label", () => {
  const result = refreshSkillBreakdown(saved(), {
    currentSkills: ["Research", "Communication"],
    requiredSkills,
  });
  assert.equal(result.importance.find((i) => i.skill === "Excel").level, "required");
  assert.equal(result.transferable.length, 1);
});

test("adding the target skill drops a transferable entry that helped with it", () => {
  const result = refreshSkillBreakdown(saved(), {
    currentSkills: [...currentSkills, "Statistics"],
    requiredSkills,
  });
  assert.deepEqual(result.transferable, []);
});

test("an older analysis with no breakdown stays without one", () => {
  for (const old of [undefined, null, "x", []]) {
    assert.equal(refreshSkillBreakdown(old, { currentSkills, requiredSkills }), null);
  }
});
