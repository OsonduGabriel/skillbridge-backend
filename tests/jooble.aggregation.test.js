// Checks that Jooble records pass the real aggregation validation.
// Database modules are mocked. Run with:
//   node --experimental-test-module-mocks --test tests/jooble.aggregation.test.js
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const upserts = [];

mock.module("../src/config/database.js", {
  defaultExport: {
    transaction: async (work) => work({}),
  },
});

mock.module("../src/models/opportunity.model.js", {
  namedExports: {
    OPPORTUNITY_TYPES: [
      "internship",
      "job",
      "graduate_program",
      "fellowship",
      "freelance",
    ],
    WORK_MODES: ["remote", "hybrid", "onsite"],
  },
  defaultExport: {
    upsert: async (values) => {
      upserts.push(values);
    },
  },
});

mock.module("../src/services/opportunity.service.js", {
  namedExports: {
    expireStaleOpportunities: async () => ({
      expired: 0,
      expiredByDeadline: 0,
      expiredAsStale: 0,
    }),
  },
});

const { aggregateOpportunities } = await import(
  "../src/services/opportunityAggregation.service.js"
);
const { createJoobleSource } = await import(
  "../src/services/sources/jooble.source.js"
);
const { createHimalayasSource } = await import(
  "../src/services/sources/himalayas.source.js"
);
const { createJobicySource } = await import(
  "../src/services/sources/jobicy.source.js"
);

const job = (id, overrides = {}) => ({
  id,
  title: "Data Analyst",
  location: "Lagos",
  snippet: "Work with SQL.",
  source: "jobberman.com",
  type: "Full-time",
  link: `https://ng.jooble.org/desc/${id}`,
  company: "Acme",
  updated: new Date().toISOString(),
  ...overrides,
});

const adapterWith = (jobs) =>
  createJoobleSource({
    config: {
      apiKey: "k",
      baseUrl: "https://jooble.example/api",
      location: "Nigeria",
      maxRequests: 40,
      resultsPerQuery: 20,
      maxAgeDays: 45,
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ jobs }),
    }),
    getRoles: async () => ["Data Analyst"],
  });

test("Jooble records pass aggregation validation and keep their source", async () => {
  upserts.length = 0;

  const result = await aggregateOpportunities([
    adapterWith([
      job(1),
      job(2, { company: "", type: "Internship", title: "Remote Data Intern" }),
      job(3, { location: "" }),
    ]),
  ]);

  assert.equal(result.sources[0].error, undefined);
  assert.equal(result.processed, 3);
  assert.deepEqual(result.successfulSnapshotSources, ["jooble-ng"]);

  assert.equal(upserts.length, 3);
  assert.equal(upserts[0].source, "aggregated");
  assert.equal(upserts[0].sourceName, "jooble-ng");
  assert.equal(upserts[0].externalId, "1");
  assert.equal(upserts[0].sourcePlatform, "jobberman.com (via Jooble)");
  assert.equal(upserts[0].status, "active");
  assert.deepEqual(upserts[0].requiredSkills, []);
  assert.equal(upserts[1].company, "Company not listed");
  assert.equal(upserts[1].type, "internship");
  assert.equal(upserts[1].workMode, "remote");
});

test("Himalayas records pass aggregation validation", async () => {
  upserts.length = 0;

  const adapter = createHimalayasSource({
    config: {
      apiUrl: "https://himalayas.example/jobs/api",
      maxPages: 2,
      maxAgeDays: 45,
      allowedRegions: ["worldwide", "nigeria"],
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        jobs: [
          {
            guid: "h-1",
            title: "Backend Engineer",
            companyName: "Acme",
            description: "<p>Node.js, PostgreSQL and Docker.</p>",
            employmentType: "Full Time",
            locationRestrictions: ["Nigeria"],
            applicationLink: "https://himalayas.app/jobs/h-1",
            pubDate: Math.floor(Date.now() / 1000),
            expiryDate: Math.floor(Date.now() / 1000) + 30 * 86400,
          },
        ],
      }),
    }),
    pause: async () => {},
  });

  const result = await aggregateOpportunities([adapter]);

  assert.equal(result.sources[0].error, undefined);
  assert.equal(result.processed, 1);
  assert.equal(upserts[0].sourceName, "himalayas");
  assert.equal(upserts[0].sourcePlatform, "Himalayas");
  assert.equal(upserts[0].workMode, "remote");
  // The aggregator stores skill names in lower case.
  assert.deepEqual(upserts[0].requiredSkills, ["node.js", "postgresql", "docker"]);
  assert.ok(upserts[0].deadline instanceof Date);
});

test("Jobicy records pass aggregation validation", async () => {
  upserts.length = 0;

  const adapter = createJobicySource({
    config: {
      apiUrl: "https://jobicy.example/api/v2/remote-jobs",
      geos: ["anywhere"],
      allowedRegions: ["anywhere", "nigeria"],
      maxRequests: 5,
      countPerRequest: 50,
      maxAgeDays: 45,
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        jobs: [
          {
            id: 55,
            url: "https://jobicy.com/jobs/55-analyst",
            jobTitle: "Data Analyst",
            companyName: "Acme",
            jobIndustry: ["Data Science"],
            jobType: ["Full-Time"],
            jobGeo: "Anywhere",
            jobDescription: "Use SQL, Python and Power BI.",
            pubDate: new Date().toISOString(),
          },
        ],
      }),
    }),
    getRoles: async () => ["Data Analyst"],
    pause: async () => {},
  });

  const result = await aggregateOpportunities([adapter]);

  assert.equal(result.sources[0].error, undefined);
  assert.equal(result.processed, 1);
  assert.equal(upserts[0].sourceName, "jobicy");
  assert.equal(upserts[0].sourcePlatform, "Jobicy");
  assert.equal(upserts[0].workMode, "remote");
  assert.deepEqual(upserts[0].requiredSkills, ["sql", "python", "power bi"]);
});
