import test from "node:test";
import assert from "node:assert/strict";

import {
  createHimalayasSource,
  getHimalayasSource,
  isOpenToRegions,
  mapHimalayasJob,
  mapHimalayasType,
  readHimalayasConfig,
} from "../src/services/sources/himalayas.source.js";

const NOW = new Date("2026-11-28T10:00:00Z");
const SECONDS = (iso) => Math.floor(new Date(iso).getTime() / 1000);

const config = {
  enabled: true,
  apiUrl: "https://himalayas.example/jobs/api",
  maxPages: 10,
  maxAgeDays: 45,
  allowedRegions: ["nigeria", "cameroon", "africa", "emea", "worldwide", "anywhere", "global"],
};

const job = (overrides = {}) => ({
  guid: "https://himalayas.example/jobs/1",
  title: "Backend <b>Engineer</b>",
  companyName: "Acme",
  description: "<p>Build APIs with Node.js, PostgreSQL &amp; Docker.</p>",
  employmentType: "Full Time",
  locationRestrictions: [],
  applicationLink: "https://himalayas.example/jobs/1?utm_source=api",
  pubDate: SECONDS("2026-11-20T00:00:00Z"),
  expiryDate: SECONDS("2026-12-20T00:00:00Z"),
  ...overrides,
});

const page = (jobs, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => ({ jobs }),
});

const fullPage = (start) =>
  page(Array.from({ length: 20 }, (_, i) => job({ guid: `g-${start + i}` })));

const make = (fetchImpl, extra = {}) =>
  createHimalayasSource({
    config: { ...config, ...extra },
    fetchImpl,
    now: () => NOW,
    pause: async () => {},
  });

test("maps a Himalayas job", () => {
  const { record } = mapHimalayasJob(job(), { now: NOW });

  assert.equal(record.externalId, "https://himalayas.example/jobs/1");
  assert.equal(record.title, "Backend Engineer");
  assert.equal(record.company, "Acme");
  assert.equal(record.description, "Build APIs with Node.js, PostgreSQL & Docker.");
  assert.equal(record.type, "job");
  assert.equal(record.workMode, "remote");
  assert.equal(record.location, "Worldwide");
  assert.equal(record.sourcePlatform, "Himalayas");
  assert.equal(record.applicationUrl, "https://himalayas.example/jobs/1?utm_source=api");
  assert.deepEqual(record.requiredSkills, ["Node.js", "PostgreSQL", "Docker"]);
  assert.equal(record.deadline, "2026-12-20T00:00:00.000Z");
});

test("accepts other common field names and ISO dates", () => {
  const { record } = mapHimalayasJob(
    {
      id: 7,
      title: "Data Analyst",
      company: "Beta",
      description: "SQL and Python.",
      applyUrl: "https://example.com/apply",
      postedAt: "2026-11-25T00:00:00Z",
    },
    { now: NOW }
  );

  assert.equal(record.externalId, "7");
  assert.equal(record.company, "Beta");
  assert.equal(record.deadline, null);
});

test("region rules: empty and allowed regions pass, others do not", () => {
  const allowed = config.allowedRegions;

  assert.equal(isOpenToRegions([], allowed), true);
  assert.equal(isOpenToRegions(undefined, allowed), true);
  assert.equal(isOpenToRegions(["Nigeria"], allowed), true);
  assert.equal(isOpenToRegions(["United States", "Africa"], allowed), true);
  assert.equal(isOpenToRegions(["EMEA"], allowed), true);
  assert.equal(isOpenToRegions(["United States"], allowed), false);
  assert.equal(isOpenToRegions(["South Africa"], allowed), false);
  assert.equal(isOpenToRegions("Germany", allowed), false);
});

test("skips jobs for the wrong region, expired, old or unreadable", () => {
  const skip = (overrides, options = {}) =>
    mapHimalayasJob(job(overrides), { now: NOW, ...options }).skip;

  assert.equal(skip({ locationRestrictions: ["United States"] }), "region");
  assert.equal(skip({ expiryDate: SECONDS("2026-11-01T00:00:00Z") }), "expired");
  assert.equal(skip({ pubDate: SECONDS("2026-01-01T00:00:00Z") }), "old");
  assert.equal(skip({ title: "" }), "unreadable");
  assert.equal(skip({ description: "" }), "unreadable");
  assert.equal(skip({ applicationLink: "ftp://x.com" }), "unreadable");
  assert.equal(skip({ applicationLink: "" }), "unreadable");
  assert.equal(mapHimalayasJob(null, { now: NOW }).skip, "unreadable");
});

test("shows restrictions as the location", () => {
  const { record } = mapHimalayasJob(
    job({ locationRestrictions: ["Nigeria", "Ghana"] }),
    { now: NOW }
  );
  assert.equal(record.location, "Nigeria, Ghana");
});

test("maps employment types", () => {
  assert.equal(mapHimalayasType("Internship"), "internship");
  assert.equal(mapHimalayasType("Contract"), "freelance");
  assert.equal(mapHimalayasType("Full Time"), "job");
  assert.equal(mapHimalayasType(""), "job");
});

test("fewer than two skills leaves the job unscored", () => {
  const { record } = mapHimalayasJob(
    job({ description: "We use Python daily." , title: "Engineer"}),
    { now: NOW }
  );
  assert.deepEqual(record.requiredSkills, []);
});

test("config is off by default and reads limits safely", () => {
  assert.equal(readHimalayasConfig({}).enabled, false);
  assert.equal(readHimalayasConfig({ HIMALAYAS_ENABLED: "TRUE" }).enabled, true);
  assert.equal(readHimalayasConfig({ HIMALAYAS_MAX_PAGES: "999" }).maxPages, 25);
  assert.equal(readHimalayasConfig({ HIMALAYAS_MAX_PAGES: "x" }).maxPages, 10);
  assert.deepEqual(
    readHimalayasConfig({ HIMALAYAS_ALLOWED_REGIONS: " Nigeria, Ghana " }).allowedRegions,
    ["nigeria", "ghana"]
  );
  assert.equal(getHimalayasSource({}), null);
  assert.ok(getHimalayasSource({ HIMALAYAS_ENABLED: "true" }));
});

test("requests pages with limit, offset and an honest user agent", async () => {
  const calls = [];
  const source = make(async (url, options) => {
    calls.push({ url: new URL(url), options });
    return calls.length === 1 ? fullPage(0) : page([job({ guid: "last" })]);
  });

  const result = await source.fetch();

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url.searchParams.get("limit"), "20");
  assert.equal(calls[0].url.searchParams.get("offset"), "0");
  assert.equal(calls[1].url.searchParams.get("offset"), "20");
  assert.equal(calls[0].options.headers["User-Agent"], "SkillBridge/1.0");
  assert.equal(result.records.length, 21);
  assert.equal(result.completeSnapshot, true);
  assert.equal(source.sourceName, "himalayas");
});

test("stops at the page cap", async () => {
  let calls = 0;
  const source = make(async () => {
    calls += 1;
    return fullPage(calls * 20);
  }, { maxPages: 3 });

  const result = await source.fetch();
  assert.equal(calls, 3);
  assert.equal(result.records.length, 60);
});

test("filters by region while paging", async () => {
  const source = make(async () =>
    page([
      job({ guid: "a" }),
      job({ guid: "b", locationRestrictions: ["United States"] }),
      job({ guid: "c", locationRestrictions: ["Nigeria"] }),
    ])
  );

  const result = await source.fetch();
  assert.deepEqual(result.records.map((r) => r.externalId), ["a", "c"]);
});

test("a first-page failure is reported", async () => {
  await assert.rejects(make(async () => page([], 429)).fetch(), /rate limit/);
  await assert.rejects(make(async () => page([], 500)).fetch(), /unexpected status/);
  await assert.rejects(
    make(async () => { throw new Error("network"); }).fetch(),
    /failed or timed out/
  );
});

test("a later failure keeps results but never expires anything", async () => {
  let calls = 0;
  const source = make(async () => {
    calls += 1;
    return calls === 1 ? fullPage(0) : page([], 429);
  });

  const result = await source.fetch();
  assert.equal(result.records.length, 20);
  assert.equal(result.completeSnapshot, false);
});

test("an unreadable or unexpected response is reported", async () => {
  await assert.rejects(
    make(async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("x"); } })).fetch(),
    /unreadable/
  );
  await assert.rejects(
    make(async () => ({ ok: true, status: 200, json: async () => ({ data: [] }) })).fetch(),
    /no jobs list/
  );
});

test("reports a changed API format when no job can be read", async () => {
  const odd = Array.from({ length: 6 }, (_, i) => ({ foo: i }));
  await assert.rejects(make(async () => page(odd)).fetch(), /format may have changed/);
});

test("an empty result is fine", async () => {
  const result = await make(async () => page([])).fetch();
  assert.deepEqual(result, { records: [], completeSnapshot: true });
});
