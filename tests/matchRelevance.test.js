import test from "node:test";
import assert from "node:assert/strict";

import {
  isLocationOpenToNigeria,
  describeMatch,
  isRelevantMatch,
} from "../src/utils/matchRelevance.js";

const open = (workMode, location) =>
  isLocationOpenToNigeria({ workMode, location });

test("on-site and hybrid jobs must be in Nigeria", () => {
  assert.equal(open("onsite", "Lagos, NG"), true);
  assert.equal(open("hybrid", "Port Harcourt"), true);
  assert.equal(open("onsite", "Abuja, Nigeria"), true);
  assert.equal(open("onsite", "London, UK"), false);
  assert.equal(open("hybrid", "Bangalore"), false);
  assert.equal(open("onsite", "Kigali, RW"), false);
  assert.equal(open("hybrid", "Multiple"), false);
});

test("on-site job with no place cannot be confirmed", () => {
  assert.equal(open("onsite", ""), false);
  assert.equal(open("onsite", null), false);
});

test("remote jobs: open, Nigeria or Africa pass; other countries do not", () => {
  assert.equal(open("remote", ""), true);
  assert.equal(open("remote", "Remote"), true);
  assert.equal(open("remote", "Global"), true);
  assert.equal(open("remote", "Worldwide"), true);
  assert.equal(open("remote", "Anywhere"), true);
  assert.equal(open("remote", "Africa"), true);
  assert.equal(open("remote", "EMEA"), true);
  assert.equal(open("remote", "Nigeria"), true);
  assert.equal(open("remote", "Nigeria, Ghana"), true);
  assert.equal(open("remote", "USA"), false);
  assert.equal(open("remote", "Remote, USA"), false);
  assert.equal(open("remote", "South Africa"), false);
});

test("a job with no work mode and no place is kept", () => {
  assert.equal(open(undefined, ""), true);
  assert.equal(isLocationOpenToNigeria(), true);
});

test("isRelevantMatch only checks location when asked", () => {
  const base = {
    matchPercentage: 72,
    targetJobTitle: "Data Analyst",
    opportunityTitle: "Junior Data Analyst",
    workMode: "onsite",
    location: "London, UK",
  };

  assert.equal(isRelevantMatch(base), true);
  assert.equal(isRelevantMatch({ ...base, checkLocation: true }), false);
  assert.equal(
    isRelevantMatch({ ...base, location: "Lagos, NG", checkLocation: true }),
    true
  );
});

test("score and title rules still apply", () => {
  const base = {
    targetJobTitle: "Data Analyst",
    opportunityTitle: "Data Analyst",
    workMode: "remote",
    location: "Global",
    checkLocation: true,
  };

  assert.equal(isRelevantMatch({ ...base, matchPercentage: 39 }), false);
  assert.equal(isRelevantMatch({ ...base, matchPercentage: 40 }), true);
  assert.equal(
    isRelevantMatch({ ...base, matchPercentage: 90, opportunityTitle: "Chef" }),
    false
  );
});

test("describeMatch separates goal fit, location and close match", () => {
  const base = {
    matchPercentage: 20,
    targetJobTitle: "Product Manager",
    opportunityTitle: "Senior Product Manager",
    workMode: "remote",
    location: "Global",
  };

  assert.deepEqual(describeMatch(base), {
    isRelevant: false,
    isGoalMatch: true,
    isOpenToNigeria: true,
  });
  assert.deepEqual(describeMatch({ ...base, matchPercentage: 80, location: "USA" }), {
    isRelevant: false,
    isGoalMatch: true,
    isOpenToNigeria: false,
  });
  assert.deepEqual(describeMatch({ ...base, matchPercentage: 80, opportunityTitle: "Chef" }), {
    isRelevant: false,
    isGoalMatch: false,
    isOpenToNigeria: true,
  });
  assert.equal(describeMatch({ ...base, matchPercentage: 40 }).isRelevant, true);
});
