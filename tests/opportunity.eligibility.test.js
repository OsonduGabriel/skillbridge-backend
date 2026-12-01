// Run: node --experimental-test-module-mocks --test tests/opportunity.eligibility.test.js
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const state = { where: null, created: null };

mock.module("../src/models/opportunity.model.js", {
  defaultExport: {
    findAndCountAll: async ({ where }) => {
      state.where = where;
      return { rows: [], count: 0 };
    },
    create: async (values) => {
      state.created = values;
      return values;
    },
  },
});

const { listOpportunities, createOpportunity } = await import(
  "../src/services/opportunity.service.js"
);

const base = {
  title: "Trainee",
  company: "Acme",
  description: "Role",
  type: "apprenticeship",
  applicationUrl: "https://example.com/apply",
};

const conditionsOf = (where) => where[Object.getOwnPropertySymbols(where)[0]];

test("the eligibility filter is added only when asked for", async () => {
  await listOpportunities({});
  assert.ok(!conditionsOf(state.where).some((c) => "eligibility" in c));

  await listOpportunities({ eligibility: "nysc" });
  assert.ok(conditionsOf(state.where).some((c) => c.eligibility === "nysc"));
});

test("a new opportunity keeps eligibility, and unknown is saved as null", async () => {
  await createOpportunity({ ...base, eligibility: "fresh_graduate" });
  assert.equal(state.created.eligibility, "fresh_graduate");
  assert.equal(state.created.type, "apprenticeship");

  await createOpportunity({ ...base });
  assert.equal(state.created.eligibility, null);
});
