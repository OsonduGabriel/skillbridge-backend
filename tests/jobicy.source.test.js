import test from "node:test";
import assert from "node:assert/strict";

import {
  createJobicySource,
  getJobicySource,
  isOpenToRegions,
  mapJobicyJob,
  mapJobicyType,
  readJobicyConfig,
} from "../src/services/sources/jobicy.source.js";

const NOW = new Date("2026-11-28T10:00:00Z");

const config = {
  enabled: true,
  apiUrl: "https://jobicy.example/api/v2/remote-jobs",
  geos: ["anywhere"],
  allowedRegions: ["anywhere", "worldwide", "global", "africa", "emea", "nigeria"],
  maxRequests: 20,
  countPerRequest: 50,
  maxAgeDays: 45,
};

const job = (overrides = {}) => ({
  id: 101,
  url: "https://jobicy.com/jobs/101-data-analyst",
  jobTitle: "Data &amp; BI <b>Analyst</b>",
  companyName: "Acme",
  jobIndustry: ["Data Science"],
  jobType: ["Full-Time"],
  jobGeo: "Anywhere",
  jobLevel: "Junior",
  jobExcerpt: "Short excerpt",
  jobDescription: "<p>Use SQL, Python and Power BI to build dashboards.</p>",
  pubDate: "2026-11-20 09:00:00",
  ...overrides,
});

const response = (jobs, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => ({ jobs }),
});

const make = (fetchImpl, roles = ["Data Analyst"], extra = {}) =>
  createJobicySource({
    config: { ...config, ...extra },
    fetchImpl,
    getRoles: async () => roles,
    now: () => NOW,
    pause: async () => {},
  });

test("maps a Jobicy job", () => {
  const { record } = mapJobicyJob(job(), { now: NOW });

  assert.equal(record.externalId, "101");
  assert.equal(record.title, "Data & BI Analyst");
  assert.equal(record.company, "Acme");
  assert.equal(record.type, "job");
  assert.equal(record.workMode, "remote");
  assert.equal(record.location, "Anywhere");
  assert.equal(record.category, "Data Science");
  assert.equal(record.sourcePlatform, "Jobicy");
  assert.equal(record.applicationUrl, "https://jobicy.com/jobs/101-data-analyst");
  assert.deepEqual(record.requiredSkills, ["SQL", "Python", "Power BI"]);
  assert.equal(record.deadline, null);
});

test("region rules: only open regions are kept", () => {
  const allowed = config.allowedRegions;

  assert.equal(isOpenToRegions("Anywhere", allowed), true);
  assert.equal(isOpenToRegions(["USA", "Africa"], allowed), true);
  assert.equal(isOpenToRegions("EMEA", allowed), true);
  assert.equal(isOpenToRegions("USA", allowed), false);
  assert.equal(isOpenToRegions("South Africa", allowed), false);
  assert.equal(isOpenToRegions("", allowed), false);
  assert.equal(isOpenToRegions(undefined, allowed), false);
});

test("skips jobs for other regions, old or unreadable ones", () => {
  const skip = (overrides) => mapJobicyJob(job(overrides), { now: NOW }).skip;

  assert.equal(skip({ jobGeo: "USA" }), "region");
  assert.equal(skip({ jobGeo: "" }), "region");
  assert.equal(skip({ pubDate: "2026-01-01 00:00:00" }), "old");
  assert.equal(skip({ jobTitle: "" }), "unreadable");
  assert.equal(skip({ jobDescription: "", jobExcerpt: "" }), "unreadable");
  assert.equal(skip({ url: "ftp://x.com/a" }), "unreadable");
  assert.equal(mapJobicyJob(null, { now: NOW }).skip, "unreadable");
});

test("falls back to the excerpt and maps types", () => {
  const { record } = mapJobicyJob(
    job({ jobDescription: "", jobExcerpt: "Use SQL and Python." }),
    { now: NOW }
  );
  assert.equal(record.description, "Use SQL and Python.");

  assert.equal(mapJobicyType(["Internship"]), "internship");
  assert.equal(mapJobicyType("Contract"), "freelance");
  assert.equal(mapJobicyType(["Full-Time"]), "job");
});

test("config is off by default and reads limits safely", () => {
  assert.equal(readJobicyConfig({}).enabled, false);
  assert.equal(readJobicyConfig({ JOBICY_ENABLED: "true" }).enabled, true);
  assert.equal(readJobicyConfig({ JOBICY_MAX_REQUESTS_PER_RUN: "9999" }).maxRequests, 60);
  assert.deepEqual(readJobicyConfig({ JOBICY_GEOS: "Anywhere, EMEA" }).geos, ["anywhere", "emea"]);
  assert.equal(getJobicySource({}), null);
  assert.ok(getJobicySource({ JOBICY_ENABLED: "true" }));
});

test("searches each role plus a general search, with tag, geo and count", async () => {
  const urls = [];
  const source = make(
    async (url, options) => {
      urls.push({ url: new URL(url), options });
      return response([job({ id: urls.length })]);
    },
    ["Data Analyst", "QA Engineer"]
  );

  const result = await source.fetch();

  assert.equal(urls.length, 3);
  assert.equal(urls[0].url.searchParams.get("tag"), "Data Analyst");
  assert.equal(urls[0].url.searchParams.get("geo"), "anywhere");
  assert.equal(urls[0].url.searchParams.get("count"), "50");
  assert.equal(urls[1].url.searchParams.get("tag"), "QA Engineer");
  assert.equal(urls[2].url.searchParams.get("tag"), null);
  assert.equal(urls[0].options.headers["User-Agent"], "SkillBridge/1.0");
  assert.equal(result.records.length, 3);
  assert.equal(result.completeSnapshot, true);
  assert.equal(source.sourceName, "jobicy");
});

test("runs one general search when there are no roles", async () => {
  let calls = 0;
  const source = make(async () => {
    calls += 1;
    return response([job()]);
  }, []);

  const result = await source.fetch();
  assert.equal(calls, 1);
  assert.equal(result.records.length, 1);
});

test("removes duplicates and keeps only open regions", async () => {
  const source = make(
    async () => response([job(), job({ id: 2, jobGeo: "USA" })]),
    ["Data Analyst", "BI Analyst"]
  );

  const result = await source.fetch();
  assert.deepEqual(result.records.map((r) => r.externalId), ["101"]);
});

test("a request cap leaves the snapshot incomplete", async () => {
  let calls = 0;
  const source = make(
    async () => {
      calls += 1;
      return response([job({ id: calls })]);
    },
    ["A role", "B role", "C role"],
    { maxRequests: 2 }
  );

  const result = await source.fetch();
  assert.equal(calls, 2);
  assert.equal(result.completeSnapshot, false);
});

test("failures: first search throws, later ones keep results", async () => {
  await assert.rejects(make(async () => response([], 429)).fetch(), /rate limit/);
  await assert.rejects(make(async () => response([], 500)).fetch(), /unexpected status/);
  await assert.rejects(
    make(async () => { throw new Error("network"); }).fetch(),
    /failed or timed out/
  );

  let calls = 0;
  const partial = await make(
    async () => {
      calls += 1;
      return calls === 1 ? response([job()]) : response([], 429);
    },
    ["Data Analyst"]
  ).fetch();

  assert.equal(partial.records.length, 1);
  assert.equal(partial.completeSnapshot, false);
});

test("bad JSON is reported and a missing jobs list is empty", async () => {
  await assert.rejects(
    make(async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("x"); } })).fetch(),
    /unreadable/
  );

  const empty = await make(async () => ({ ok: true, status: 200, json: async () => ({ jobCount: 0 }) })).fetch();
  assert.deepEqual(empty, { records: [], completeSnapshot: true });
});

test("reports a changed API format when no job can be read", async () => {
  const odd = Array.from({ length: 6 }, (_, i) => ({ foo: i }));
  await assert.rejects(make(async () => response(odd)).fetch(), /format may have changed/);
});

test("sets eligibility only when the listing says so", () => {
  const open = mapJobicyJob(
    job({ jobDescription: "<p>Graduate trainee role. Use SQL and Python.</p>" }),
    { now: NOW }
  ).record;
  assert.equal(open.eligibility, "fresh_graduate");

  assert.equal(mapJobicyJob(job(), { now: NOW }).record.eligibility, null);
});
