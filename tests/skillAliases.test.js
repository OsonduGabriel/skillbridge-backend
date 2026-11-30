// Checks that skill names written differently still match each other.
import test, { mock } from "node:test";
import assert from "node:assert/strict";

for (const name of ["matching", "opportunity", "skillgap"]) {
  mock.module(`../src/models/${name}.model.js`, {
    defaultExport: {},
  });
}

const { normalizeSkill, calculateMatch } = await import(
  "../src/services/matching.service.js"
);

test("alternative names normalize to the same skill", () => {
  const same = [
    ["Excel", "Microsoft Excel"],
    ["Excel", "MS Excel"],
    ["AWS", "Amazon Web Services"],
    ["GCP", "Google Cloud"],
    ["TypeScript", "TS"],
    ["Kubernetes", "K8s"],
    ["REST API", "REST APIs"],
    ["Vue", "Vue.js"],
    ["Git", "GitHub"],
  ];

  for (const [a, b] of same) {
    assert.equal(normalizeSkill(a), normalizeSkill(b), `${a} / ${b}`);
  }
});

test("existing aliases and distinct skills are unchanged", () => {
  assert.equal(normalizeSkill("Node.js"), "nodejs");
  assert.equal(normalizeSkill("React"), "reactjs");
  assert.equal(normalizeSkill("PostgreSQL"), "postgresql");
  assert.notEqual(normalizeSkill("Java"), normalizeSkill("JavaScript"));
  assert.notEqual(normalizeSkill("SQL"), normalizeSkill("MySQL"));
});

test("a Jooble-style skill list scores against CV skills", () => {
  const match = calculateMatch(["SQL", "Microsoft Excel", "Python"], {
    requiredSkills: ["SQL", "Excel", "Power BI"],
    preferredSkills: [],
  });

  assert.equal(match.matchPercentage, 67);
  // Names now follow the listing's wording, not the comparison key.
  assert.deepEqual(match.matchedSkills, ["SQL", "Excel"]);
});
