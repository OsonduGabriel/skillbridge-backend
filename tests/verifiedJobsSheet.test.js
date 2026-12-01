// Run: node --test tests/verifiedJobsSheet.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { parseVerifiedJobRows } from "../scripts/verifiedJobsSheet.js";

const HEADER = ["#", "Job Title", "Company", "Sector", "Location", "Work Mode", "Posted", "Days", "Requirements (from listing)", "Verification", "Notes", "Posting Link"];
const now = new Date("2026-12-01T00:00:00Z");

const sheet = (...jobs) => [
  ["Verified Jobs", null],
  ["Reference date:", new Date("2026-11-30T00:00:00Z")],
  [],
  HEADER,
  ...jobs,
];

const job = (over = {}) => {
  const base = {
    title: "Data Analyst", company: "Acme Ltd", sector: "Data & Analytics", location: "Abuja",
    mode: "On-site", posted: new Date("2026-11-27T00:00:00Z"),
    req: "Experience with SQL, Power BI and Python for reporting", verification: "Listed as active on page, 30 Nov 2026",
    notes: null, link: "https://www.hotnigerianjobs.com/hotjobs/999215/data-analyst-at-acme.html", ...over,
  };
  return [1, base.title, base.company, base.sector, base.location, base.mode, base.posted, null, base.req, base.verification, base.notes, base.link];
};

test("maps a normal row", () => {
  const { opportunities, summary } = parseVerifiedJobRows(sheet(job()), { now });
  const o = opportunities[0];
  assert.equal(o.externalId, "hnj-999215");
  assert.equal(o.sourceName, "HotNigerianJobs");
  assert.equal(o.type, "job");
  assert.equal(o.workMode, "onsite");
  assert.equal(o.status, "active");
  assert.equal(o.postingDate, "2026-11-27");
  assert.equal(o.verificationDate, "2026-11-30");
  assert.equal(o.verificationStatus, "Listed as active");
  assert.equal(o.applicationUrl, o.sourceUrl);
  assert.ok(o.requiredSkills.length >= 2, "SQL, Power BI and Python are read from the requirements");
  assert.equal(summary.total, 1);
});

test("fewer than 2 skills means no skills (unscored), never a guess", () => {
  const { opportunities } = parseVerifiedJobRows(sheet(job({ req: "3+ years as Data Analyst; must be Abuja-based" })), { now });
  assert.deepEqual(opportunities[0].requiredSkills, []);
});

test("work mode: Not stated is unknown, Remote and Hybrid are read", () => {
  const rows = sheet(
    job({ mode: "Not stated", link: "https://x.test/hotjobs/1/a.html" }),
    job({ mode: "Remote", link: "https://x.test/hotjobs/2/a.html" }),
    job({ mode: "Hybrid", link: "https://x.test/hotjobs/3/a.html" }),
  );
  const modes = parseVerifiedJobRows(rows, { now }).opportunities.map((o) => o.workMode);
  assert.deepEqual(modes, [null, "remote", "hybrid"]);
});

test("a listing posted over 45 days ago is imported as closed", () => {
  const { opportunities, summary } = parseVerifiedJobRows(sheet(job({ posted: new Date("2026-10-01T00:00:00Z") })), { now });
  assert.equal(opportunities[0].status, "closed");
  assert.match(opportunities[0].verificationStatus, /Needs checking/);
  assert.equal(summary.closedAsOld, 1);
});

test("deadline is read only when the notes say 'closes <date>'", () => {
  const a = parseVerifiedJobRows(sheet(job({ notes: "Posting opened in full: closes 31 Dec 2026; apply by emailing CV" })), { now });
  assert.equal(a.opportunities[0].deadline, "2026-12-31");
  const b = parseVerifiedJobRows(sheet(job({ notes: "Consultancy" })), { now });
  assert.equal(b.opportunities[0].deadline, null);
});

test("eligibility and special types come only from the listing's words", () => {
  const e = parseVerifiedJobRows(sheet(job({ req: "Fresh graduates welcome. SQL and Python" })), { now });
  assert.equal(e.opportunities[0].eligibility, "fresh_graduate");
  const n = parseVerifiedJobRows(sheet(job()), { now });
  assert.equal(n.opportunities[0].eligibility, null);
  const a = parseVerifiedJobRows(sheet(job({ title: "Data Apprenticeship Programme" })), { now });
  assert.equal(a.opportunities[0].type, "apprenticeship");
});

test("bad rows stop the import with the row number", () => {
  assert.throws(() => parseVerifiedJobRows(sheet(job({ link: "not a url" })), { now }), /Row 5: invalid posting link/);
  assert.throws(() => parseVerifiedJobRows(sheet(job({ link: "https://x.test/jobs/5" })), { now }), /no HotNigerianJobs ID/);
  assert.throws(() => parseVerifiedJobRows(sheet(job(), job()), { now }), /duplicate posting hnj-999215/);
  assert.throws(() => parseVerifiedJobRows([["nothing"]], { now }), /header row/);
});
