import test from "node:test";
import assert from "node:assert/strict";

import {
  extractSkills,
  SKILL_DICTIONARY,
} from "../src/utils/skillExtraction.js";

test("finds skills in order of appearance", () => {
  assert.deepEqual(
    extractSkills("Build dashboards in Power BI using Python and SQL."),
    ["Power BI", "Python", "SQL"]
  );
});

test("returns nothing when fewer than two skills are found", () => {
  assert.deepEqual(extractSkills("We use SQL daily."), []);
  assert.deepEqual(extractSkills("Great team and good pay."), []);
});

test("minimum can be lowered", () => {
  assert.deepEqual(extractSkills("We use SQL daily.", { minimum: 1 }), ["SQL"]);
});

test("does not find a skill inside another word", () => {
  const sqlFamily = extractSkills("MySQL and PostgreSQL experience");
  assert.deepEqual(sqlFamily, ["MySQL", "PostgreSQL"]);
  assert.ok(!sqlFamily.includes("SQL"));

  const web = extractSkills("JavaScript and Python", { minimum: 1 });
  assert.ok(web.includes("JavaScript"));
  assert.ok(!web.includes("Java"));
});

test("handles skills with symbols", () => {
  const skills = extractSkills("C++, C# and .NET developer using Node.js", { minimum: 1 });
  for (const name of ["C++", "C#", ".NET", "Node.js"]) assert.ok(skills.includes(name), name);
  assert.ok(!skills.includes("C"));
});

test("'excel' as an ordinary verb is not a skill", () => {
  assert.deepEqual(extractSkills("You will excel in this role", { minimum: 1 }), []);
  assert.deepEqual(
    extractSkills("Advanced Excel and SQL required"),
    ["Microsoft Excel", "SQL"]
  );
});

test("is case-insensitive, caps the list and ignores bad input", () => {
  assert.deepEqual(extractSkills("PYTHON and sql"), ["Python", "SQL"]);
  assert.equal(
    extractSkills("SQL Python Tableau Looker Pandas NumPy Docker Git Linux Redis MongoDB Kafka").length,
    10
  );
  assert.deepEqual(extractSkills(null), []);
  assert.deepEqual(extractSkills(""), []);
});

test("dictionary has no duplicate skill names", () => {
  const names = SKILL_DICTIONARY.map(([name]) => name);
  assert.equal(new Set(names).size, names.length);
});
