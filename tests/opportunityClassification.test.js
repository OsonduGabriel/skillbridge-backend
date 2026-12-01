// Run: node --experimental-test-module-mocks --test tests/opportunityClassification.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {
  ELIGIBILITY_VALUES,
  detectEligibility,
  detectSpecialType,
} from "../src/utils/opportunityClassification.js";
import { readFileSync } from "node:fs";
import { mapJoobleType } from "../src/services/sources/jooble.source.js";
import { mapJobicyType } from "../src/services/sources/jobicy.source.js";

test("detects apprenticeship and volunteer from the title or type", () => {
  assert.equal(detectSpecialType("Full-time", "Electrical Apprentice"), "apprenticeship");
  assert.equal(detectSpecialType("", "Digital Apprenticeship Programme"), "apprenticeship");
  assert.equal(detectSpecialType("Volunteer", "Community Helper"), "volunteer");
  assert.equal(detectSpecialType("", "Volunteering Coordinator Role"), "volunteer");
});

test("does not read type words from anything but the text it is given", () => {
  assert.equal(detectSpecialType("Full-time", "Data Analyst"), null);
  assert.equal(detectSpecialType("Full-time", "Project Manager"), null);
  assert.equal(detectSpecialType(undefined, null), null);
});

test("reads NYSC corps members and fresh graduates", () => {
  assert.equal(detectEligibility("Open to NYSC corps members in Lagos"), "nysc");
  assert.equal(detectEligibility("Corpers welcome to apply"), "nysc");
  assert.equal(detectEligibility("Data Analyst", "We want fresh graduates"), "fresh_graduate");
  assert.equal(detectEligibility("Graduate Trainee, Operations"), "fresh_graduate");
  assert.equal(detectEligibility("Recent graduates can apply"), "fresh_graduate");
  assert.equal(detectEligibility("Graduate Programme 2027"), "fresh_graduate");
});

test("an NYSC requirement for employees is not an opening for corps members", () => {
  assert.equal(detectEligibility("Must have NYSC discharge certificate"), null);
  assert.equal(detectEligibility("NYSC exemption or completion required"), null);
});

test("unknown stays null and loose words do not match", () => {
  assert.equal(detectEligibility("Senior Engineer", "Five years of experience"), null);
  assert.equal(detectEligibility("A graduate degree is required"), null);
  assert.equal(detectEligibility(undefined, null, ""), null);
});

test("eligibility values are the two supported labels", () => {
  assert.deepEqual(ELIGIBILITY_VALUES, ["fresh_graduate", "nysc"]);
});

test("the model lists the new types and the eligibility column", () => {
  // Read as text: importing the model would open a database connection.
  const model = readFileSync(
    new URL("../src/models/opportunity.model.js", import.meta.url),
    "utf8"
  );
  for (const type of ["apprenticeship", "volunteer", "project"]) {
    assert.ok(model.includes(`"${type}"`), type);
  }
  assert.ok(/eligibility:\s*{/.test(model));
});

test("Jooble and Jobicy map the new types without changing the old ones", () => {
  assert.equal(mapJoobleType("", "Software Apprentice"), "apprenticeship");
  assert.equal(mapJoobleType("Volunteer", "Teaching Assistant"), "volunteer");
  assert.equal(mapJoobleType("", "Data Intern"), "internship");
  assert.equal(mapJoobleType("Contract", "Developer"), "freelance");
  assert.equal(mapJoobleType("", "Project Manager"), "job");
  assert.equal(mapJobicyType(["Full-Time"], "Design Apprentice"), "apprenticeship");
  assert.equal(mapJobicyType(["Volunteer"], "Mentor"), "volunteer");
  assert.equal(mapJobicyType(["Contract"], "Writer"), "freelance");
  assert.equal(mapJobicyType(["Full-Time"], "Analyst"), "job");
});
