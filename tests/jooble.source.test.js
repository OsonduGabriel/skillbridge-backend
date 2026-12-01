import test from "node:test";
import assert from "node:assert/strict";

import {
  createJoobleSource,
  mapJoobleJob,
  mapJoobleType,
  mapJoobleWorkMode,
  readJoobleConfig,
  uniqueRoles,
  getJoobleSource,
} from "../src/services/sources/jooble.source.js";

const KEY = "SECRET-KEY-123";

const config = {
  apiKey: KEY,
  baseUrl: "https://jooble.example/api",
  location: "Nigeria",
  maxRequests: 40,
  resultsPerQuery: 20,
  maxAgeDays: 45,
};

const NOW = new Date("2026-11-28T10:00:00Z");

const goodJob = (overrides = {}) => ({
  id: 111,
  title: "Data <b>Analyst</b>",
  location: "Lagos",
  snippet: "Work with <b>SQL</b> &amp; Excel.",
  source: "jobberman.com",
  type: "Full-time",
  link: "https://ng.jooble.org/desc/111",
  company: "Acme Ltd",
  updated: "2026-11-20T00:00:00Z",
  ...overrides,
});

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => "application/json" },
  json: async () => body,
});

const makeSource = (fetchImpl, roles = ["Data Analyst"], extra = {}) =>
  createJoobleSource({
    config: { ...config, ...extra },
    fetchImpl,
    getRoles: async () => roles,
    now: () => NOW,
  });

test("maps a Jooble job and strips HTML", () => {
  const record = mapJoobleJob(goodJob(), { now: NOW });

  assert.equal(record.externalId, "111");
  assert.equal(record.title, "Data Analyst");
  assert.equal(record.description, "Work with SQL & Excel.");
  assert.equal(record.company, "Acme Ltd");
  assert.equal(record.type, "job");
  assert.equal(record.location, "Lagos");
  assert.equal(record.workMode, null);
  assert.equal(record.sourcePlatform, "jobberman.com (via Jooble)");
  assert.equal(record.applicationUrl, "https://ng.jooble.org/desc/111");
  assert.deepEqual(record.requiredSkills, []);
  assert.equal(record.deadline, null);
});

test("uses 'Jooble' when the original source is Jooble or missing", () => {
  assert.equal(
    mapJoobleJob(goodJob({ source: "jooble" }), { now: NOW }).sourcePlatform,
    "Jooble"
  );
  assert.equal(
    mapJoobleJob(goodJob({ source: "" }), { now: NOW }).sourcePlatform,
    "Jooble"
  );
});

test("skips jobs that cannot be used safely", () => {
  const bad = [
    goodJob({ id: "" }),
    goodJob({ title: "  " }),
    goodJob({ snippet: "" }),
    goodJob({ link: "" }),
    goodJob({ link: "ftp://example.com/job" }),
    goodJob({ link: "not a url" }),
    goodJob({ link: `https://example.com/${"a".repeat(600)}` }),
    goodJob({ updated: "2026-01-01T00:00:00Z" }),
    null,
    "text",
  ];

  for (const job of bad) {
    assert.equal(mapJoobleJob(job, { now: NOW }), null);
  }
});

test("uses a placeholder when the company is missing", () => {
  const record = mapJoobleJob(goodJob({ company: "" }), { now: NOW });
  assert.equal(record.company, "Company not listed");
});

test("keeps a job with no update date", () => {
  const record = mapJoobleJob(goodJob({ updated: undefined }), { now: NOW });
  assert.ok(record);
});

test("truncates overlong fields", () => {
  const record = mapJoobleJob(
    goodJob({
      title: "T".repeat(300),
      company: "C".repeat(300),
      location: "L".repeat(300),
    }),
    { now: NOW }
  );

  assert.equal(record.title.length, 200);
  assert.equal(record.company.length, 150);
  assert.equal(record.location.length, 150);
});

test("maps employment types", () => {
  assert.equal(mapJoobleType("Internship"), "internship");
  assert.equal(mapJoobleType("Full-time", "Software Intern"), "internship");
  assert.equal(mapJoobleType("Contract"), "freelance");
  assert.equal(mapJoobleType("Full-time", "Graduate Trainee Programme"), "graduate_program");
  assert.equal(mapJoobleType("Full-time"), "job");
  assert.equal(mapJoobleType(undefined), "job");
});

test("maps work mode only from title or location", () => {
  assert.equal(mapJoobleWorkMode("Remote Data Analyst", "Lagos"), "remote");
  assert.equal(mapJoobleWorkMode("Analyst", "Hybrid, Lagos"), "hybrid");
  assert.equal(mapJoobleWorkMode("Analyst", "Lagos"), null);
});

test("uniqueRoles removes duplicates and bad values", () => {
  assert.deepEqual(
    uniqueRoles(["Data Analyst", " data  analyst ", "", "x", null, 5, "QA Engineer"]),
    ["Data Analyst", "QA Engineer"]
  );
});

test("reads configuration with safe defaults and limits", () => {
  const defaults = readJoobleConfig({});
  assert.equal(defaults.apiKey, "");
  assert.equal(defaults.baseUrl, "https://jooble.org/api");
  assert.equal(defaults.location, "Nigeria");
  assert.equal(defaults.maxRequests, 40);

  const custom = readJoobleConfig({
    JOOBLE_API_KEY_NG: " abc ",
    JOOBLE_API_BASE_URL: "https://ng.jooble.org/api/",
    JOOBLE_MAX_REQUESTS_PER_RUN: "5000",
    JOOBLE_RESULTS_PER_QUERY: "abc",
  });
  assert.equal(custom.apiKey, "abc");
  assert.equal(custom.baseUrl, "https://ng.jooble.org/api");
  assert.equal(custom.maxRequests, 100);
  assert.equal(custom.resultsPerQuery, 20);
});

test("adapter is disabled without a key", () => {
  assert.equal(getJoobleSource({}), null);
  assert.equal(getJoobleSource({ JOOBLE_API_KEY_NG: "  " }), null);
  assert.ok(getJoobleSource({ JOOBLE_API_KEY_NG: "k" }));
});

test("fetch sends the right request and returns a complete snapshot", async () => {
  const calls = [];
  const source = makeSource(async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ jobs: [goodJob()] });
  });

  const result = await source.fetch();

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `https://jooble.example/api/${KEY}`);
  assert.equal(calls[0].options.method, "POST");
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    keywords: "Data Analyst",
    location: "Nigeria",
    page: 1,
    ResultOnPage: 20,
  });
  assert.equal(result.records.length, 1);
  assert.equal(result.completeSnapshot, true);
  assert.equal(source.sourceName, "jooble-ng");
});

test("removes duplicate jobs found by different roles", async () => {
  const source = makeSource(
    async () => jsonResponse({ jobs: [goodJob()] }),
    ["Data Analyst", "BI Analyst"]
  );

  const result = await source.fetch();
  assert.equal(result.records.length, 1);
  assert.equal(result.completeSnapshot, true);
});

test("returns an incomplete snapshot when roles exceed the request cap", async () => {
  let count = 0;
  const source = makeSource(
    async () => {
      count += 1;
      return jsonResponse({ jobs: [goodJob({ id: count })] });
    },
    ["A role", "B role", "C role"],
    { maxRequests: 2 }
  );

  const result = await source.fetch();
  assert.equal(count, 2);
  assert.equal(result.completeSnapshot, false);
});

test("no roles means no requests and no expiry", async () => {
  let called = false;
  const source = makeSource(async () => {
    called = true;
    return jsonResponse({ jobs: [] });
  }, []);

  const result = await source.fetch();
  assert.equal(called, false);
  assert.deepEqual(result, { records: [], completeSnapshot: false });
});

test("a rejected key fails the run without exposing the key", async () => {
  const source = makeSource(async () => jsonResponse({}, 403));

  await assert.rejects(source.fetch(), (error) => {
    assert.match(error.message, /403/);
    assert.ok(!error.message.includes(KEY));
    return true;
  });
});

test("a limit error after some results keeps them but never expires anything", async () => {
  let count = 0;
  const source = makeSource(
    async () => {
      count += 1;
      return count === 1
        ? jsonResponse({ jobs: [goodJob()] })
        : jsonResponse({}, 429);
    },
    ["Data Analyst", "QA Engineer"]
  );

  const result = await source.fetch();
  assert.equal(result.records.length, 1);
  assert.equal(result.completeSnapshot, false);
});

test("a limit error on the first request is reported", async () => {
  const source = makeSource(async () => jsonResponse({}, 429));
  await assert.rejects(source.fetch(), /limit/);
});

test("network failures and bad JSON are reported without the key", async () => {
  const failing = makeSource(async () => {
    throw new Error(`connect failed to https://x/api/${KEY}`);
  });

  await assert.rejects(failing.fetch(), (error) => {
    assert.ok(!error.message.includes(KEY));
    return true;
  });

  const badJson = makeSource(async () => ({
    ok: true,
    status: 200,
    json: async () => {
      throw new SyntaxError("bad");
    },
  }));

  await assert.rejects(badJson.fetch(), /unreadable/);
});

test("a response with no jobs array gives an empty complete result", async () => {
  const source = makeSource(async () => jsonResponse({ totalCount: 0 }));
  const result = await source.fetch();
  assert.deepEqual(result, { records: [], completeSnapshot: true });
});

test("normalize returns a copy", () => {
  const source = makeSource(async () => jsonResponse({ jobs: [] }));
  const record = { externalId: "1" };
  const copy = source.normalize(record);
  assert.deepEqual(copy, record);
  assert.notEqual(copy, record);
});

test("reads skills from the title and snippet", () => {
  const record = mapJoobleJob(
    goodJob({ snippet: "Build dashboards with Power BI, SQL and Python." }),
    { now: NOW }
  );

  assert.deepEqual(record.requiredSkills, ["Power BI", "SQL", "Python"]);
  assert.deepEqual(record.preferredSkills, []);
});

test("a single skill leaves the job without a skill list", () => {
  const record = mapJoobleJob(goodJob({ snippet: "We use SQL." }), { now: NOW });
  assert.deepEqual(record.requiredSkills, []);
});

test("removes invisible characters from the key", () => {
  const dirty = `abc-123\u200B-def\u00A0\uFEFF `;
  assert.equal(readJoobleConfig({ JOOBLE_API_KEY_NG: dirty }).apiKey, "abc-123-def");
});

test("sends an honest user agent", async () => {
  let options;
  const source = makeSource(async (url, opts) => {
    options = opts;
    return jsonResponse({ jobs: [] });
  });

  await source.fetch();
  assert.equal(options.headers["User-Agent"], "SkillBridge/1.0");
});

test("a bot-check web page is not reported as a rejected key", async () => {
  const source = makeSource(async () => ({
    ok: false,
    status: 403,
    headers: { get: () => "text/html; charset=UTF-8" },
    json: async () => {
      throw new SyntaxError("not json");
    },
  }));

  await assert.rejects(source.fetch(), (error) => {
    assert.match(error.message, /bot check/);
    assert.ok(!/rejected the API key/.test(error.message));
    assert.ok(!error.message.includes(KEY));
    return true;
  });
});

test("sets eligibility only when the listing says so", () => {
  const open = mapJoobleJob(goodJob({ snippet: "Open to fresh graduates and NYSC corps members." }), { now: NOW });
  assert.equal(open.eligibility, "nysc");

  const unknown = mapJoobleJob(goodJob(), { now: NOW });
  assert.equal(unknown.eligibility, null);
});
