// Reads the data team's "Verified Jobs" worksheet (1 Dec 2026 layout) into
// Opportunity records. Pure functions only (no database, no ExcelJS), so they
// can be tested with plain arrays.
//
// Nothing is invented: skills come from the fixed dictionary (fewer than 2
// found means "no skills", so the job is unscored), eligibility only from
// the listing's own words, and the description only repeats what the sheet
// says about the listing.
import { extractSkills } from "../src/utils/skillExtraction.js";
import {
  detectEligibility,
  detectSpecialType,
} from "../src/utils/opportunityClassification.js";

export const VERIFIED_SHEET_NAME = "Verified Jobs";
export const VERIFIED_SOURCE_NAME = "HotNigerianJobs";

// A listing posted longer ago than this is imported as closed, so it never
// shows as an open job until someone confirms it.
export const MAX_AGE_DAYS = 45;

const REQUIRED_HEADERS = [
  "Job Title",
  "Company",
  "Sector",
  "Location",
  "Work Mode",
  "Posted",
  "Requirements (from listing)",
  "Verification",
  "Notes",
  "Posting Link",
];

const text = (value) => (value === null || value === undefined ? "" : String(value).trim());

const isoDate = (date) => date.toISOString().slice(0, 10);

const toDate = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  return null;
};

const normalizeWorkMode = (value) => {
  const mode = text(value).toLowerCase();

  if (mode.startsWith("on-site") || mode.startsWith("onsite")) return "onsite";
  if (mode.startsWith("remote")) return "remote";
  if (mode.startsWith("hybrid")) return "hybrid";

  // "Not stated" and anything else: the listing does not say.
  return null;
};

// "Posting opened in full: closes 31 Dec 2026" -> 2026-12-31. Only a date the
// sheet states in these words is used.
const deadlineFromNotes = (notes) => {
  const match = text(notes).match(/\bcloses\s+(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b/i);

  if (!match) return null;

  const date = new Date(`${match[1]} ${match[2]} ${match[3]} 00:00:00 UTC`);

  return Number.isNaN(date.getTime()) ? null : isoDate(date);
};

const validUrl = (value) => {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol);
  } catch {
    return false;
  }
};

// rows: array of arrays of plain cell values (strings, Dates, numbers).
export const parseVerifiedJobRows = (rows, { now = new Date() } = {}) => {
  const headerIndex = rows.findIndex(
    (row) => row.some((cell) => text(cell) === "Job Title") && row.some((cell) => text(cell) === "Posting Link"),
  );

  if (headerIndex === -1) {
    throw new Error('Could not find the "Job Title" / "Posting Link" header row.');
  }

  const headers = rows[headerIndex].map(text);
  const missing = REQUIRED_HEADERS.filter((header) => !headers.includes(header));

  if (missing.length) {
    throw new Error(`Workbook is missing required columns: ${missing.join(", ")}`);
  }

  const column = (header) => headers.indexOf(header);

  // "Reference date:" row near the top of the sheet.
  const referenceRow = rows.find((row) => text(row[0]).toLowerCase().startsWith("reference date"));
  const referenceDate = toDate(referenceRow?.[1]);

  const opportunities = [];
  const seen = new Set();
  const summary = { total: 0, closedAsOld: 0, withSkills: 0, withEligibility: 0 };

  rows.slice(headerIndex + 1).forEach((row, offset) => {
    const title = text(row[column("Job Title")]);

    if (!title) return;

    const rowNumber = headerIndex + offset + 2;
    const company = text(row[column("Company")]);
    const link = text(row[column("Posting Link")]);
    const requirements = text(row[column("Requirements (from listing)")]);
    const notes = text(row[column("Notes")]);
    const posted = toDate(row[column("Posted")]);

    if (!company) throw new Error(`Row ${rowNumber}: missing company.`);
    if (title.length > 200 || company.length > 150) throw new Error(`Row ${rowNumber}: overlong title or company name.`);
    if (!validUrl(link)) throw new Error(`Row ${rowNumber}: invalid posting link.`);

    const idMatch = link.match(/\/hotjobs\/(\d+)\//);

    if (!idMatch) throw new Error(`Row ${rowNumber}: the posting link has no HotNigerianJobs ID.`);

    const externalId = `hnj-${idMatch[1]}`;

    if (seen.has(externalId)) throw new Error(`Row ${rowNumber}: duplicate posting ${externalId}.`);
    seen.add(externalId);

    const ageDays = posted ? Math.floor((now.getTime() - posted.getTime()) / 86400000) : null;
    const tooOld = ageDays !== null && ageDays > MAX_AGE_DAYS;
    const openedInFull = text(row[column("Verification")]).toLowerCase().startsWith("opened");

    const requiredSkills = extractSkills(`${title}. ${requirements}`);
    const eligibility = detectEligibility(title, requirements);

    const description = [
      requirements ? `Requirements (from the listing): ${requirements}.` : null,
      `Listed on HotNigerianJobs${posted ? ` on ${isoDate(posted)}` : ""}. Open the posting for the full description and how to apply.`,
    ]
      .filter(Boolean)
      .join(" ");

    const verifiedOn = referenceDate ? isoDate(referenceDate) : null;

    opportunities.push({
      title,
      company,
      description,
      type: detectSpecialType(title) || "job",
      category: text(row[column("Sector")]) || null,
      location: text(row[column("Location")]) || null,
      workMode: normalizeWorkMode(row[column("Work Mode")]),
      applicationUrl: link,
      sourceUrl: link,
      sourcePlatform: VERIFIED_SOURCE_NAME,
      deadline: deadlineFromNotes(notes),
      postingDate: posted ? isoDate(posted) : null,
      verificationStatus: tooOld ? "Needs checking (over 45 days)" : openedInFull ? "Opened in full" : "Listed as active",
      verificationDate: verifiedOn,
      requiredSkills,
      preferredSkills: [],
      eligibility,
      status: tooOld ? "closed" : "active",
      source: "seed",
      sourceName: VERIFIED_SOURCE_NAME,
      externalId,
      lastSeenAt: null,
    });

    summary.total += 1;
    if (tooOld) summary.closedAsOld += 1;
    if (requiredSkills.length) summary.withSkills += 1;
    if (eligibility) summary.withEligibility += 1;
  });

  if (!opportunities.length) throw new Error("The Verified Jobs sheet contains no postings.");

  return { opportunities, summary };
};

// Plain values from an ExcelJS worksheet (hyperlink and formula cells too).
export const worksheetToRows = (worksheet) => {
  const rows = [];

  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const values = [];

    for (let column = 1; column <= worksheet.columnCount; column += 1) {
      const value = row.getCell(column).value;

      if (value && typeof value === "object" && !(value instanceof Date)) {
        values.push(value.hyperlink || value.result || value.text || "");
      } else {
        values.push(value);
      }
    }

    rows.push(values);
  });

  return rows;
};
