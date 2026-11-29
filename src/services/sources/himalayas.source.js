// Himalayas job source adapter.
//
// Reads remote jobs from the free public Himalayas API (no key needed)
// and keeps only jobs a candidate in Nigeria or Cameroon can take.
//
// Terms: Himalayas asks API users to credit and link back to it, so
// every listing is labelled "Himalayas" and keeps Himalayas' own link.
// Read their API terms before enabling this source.
//
// The adapter is OFF unless HIMALAYAS_ENABLED=true.

import { extractSkills } from "../../utils/skillExtraction.js";

export const HIMALAYAS_SOURCE_NAME = "himalayas";

const DEFAULT_API_URL = "https://himalayas.app/jobs/api";
const PAGE_SIZE = 20;
const REQUEST_TIMEOUT_MS = 15_000;
const PAUSE_BETWEEN_PAGES_MS = 1_000;

// A restriction must equal one of these (ignoring case) for a job to be
// open to our users. "South Africa" is NOT "Africa".
const DEFAULT_ALLOWED_REGIONS = [
  "nigeria",
  "cameroon",
  "africa",
  "emea",
  "worldwide",
  "anywhere",
  "global",
];

const readInteger = (value, fallback, min, max) => {
  const parsed = Number.parseInt(value ?? "", 10);

  if (!Number.isInteger(parsed)) return fallback;

  return Math.min(Math.max(parsed, min), max);
};

export const readHimalayasConfig = (env = process.env) => {
  const regions = (env.HIMALAYAS_ALLOWED_REGIONS || "")
    .split(",")
    .map((region) => region.trim().toLowerCase())
    .filter(Boolean);

  return {
    enabled: (env.HIMALAYAS_ENABLED || "").trim().toLowerCase() === "true",
    apiUrl:
      (env.HIMALAYAS_API_URL || "").trim() || DEFAULT_API_URL,
    maxPages: readInteger(env.HIMALAYAS_MAX_PAGES, 10, 1, 25),
    maxAgeDays: readInteger(env.HIMALAYAS_MAX_AGE_DAYS, 45, 1, 365),
    allowedRegions: regions.length ? regions : DEFAULT_ALLOWED_REGIONS,
  };
};

// ---------- helpers ----------

const ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

const cleanText = (value) => {
  if (typeof value !== "string") return "";

  return value
    .replace(/<[^>]*>/g, " ")
    .replace(
      /&(amp|lt|gt|quot|#39|apos|nbsp);/g,
      (entity) => ENTITIES[entity] ?? entity
    )
    .replace(/\s+/g, " ")
    .trim();
};

const truncate = (value, maxLength) =>
  value.length > maxLength ? value.slice(0, maxLength).trim() : value;

// First non-empty value among possible field names.
const pick = (object, names) => {
  for (const name of names) {
    const value = object?.[name];

    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }

  return undefined;
};

// Accepts ISO text, milliseconds or Unix seconds.
const parseDate = (value) => {
  if (value === undefined || value === null || value === "") return null;

  const date =
    typeof value === "number"
      ? new Date(value < 1e12 ? value * 1000 : value)
      : new Date(value);

  return Number.isFinite(date.getTime()) ? date : null;
};

const isHttpUrl = (value) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

const toList = (value) => {
  if (Array.isArray(value)) {
    return value
      .filter((item) => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return typeof value === "string" && value.trim()
    ? [value.trim()]
    : [];
};

export const mapHimalayasType = (employmentType, title = "") => {
  const text = `${employmentType || ""} ${title}`.toLowerCase();

  if (/intern/.test(text)) return "internship";
  if (/(contract|freelance|temporary)/.test(text)) return "freelance";

  return "job";
};

// Empty restrictions mean the job is open worldwide.
export const isOpenToRegions = (restrictions, allowedRegions) => {
  const list = toList(restrictions);

  if (list.length === 0) return true;

  return list.some((restriction) =>
    allowedRegions.includes(restriction.toLowerCase())
  );
};

// Convert one Himalayas job into a SkillBridge record.
// Returns { record } or { skip: "reason" }.
export const mapHimalayasJob = (
  job,
  { now = new Date(), maxAgeDays = 45, allowedRegions = DEFAULT_ALLOWED_REGIONS } = {}
) => {
  if (!job || typeof job !== "object") return { skip: "unreadable" };

  const rawId = pick(job, ["guid", "id", "slug"]);
  const rawLink = pick(job, ["applicationLink", "applyUrl", "url", "link"]);
  const title = truncate(cleanText(pick(job, ["title"])), 200);
  const description = cleanText(
    pick(job, ["description", "excerpt", "snippet"])
  );
  const link = typeof rawLink === "string" ? rawLink.trim() : "";
  const id = rawId !== undefined ? String(rawId).trim() : link;

  if (
    !id ||
    id.length > 255 ||
    !title ||
    !description ||
    !link ||
    link.length > 500 ||
    !isHttpUrl(link)
  ) {
    return { skip: "unreadable" };
  }

  const restrictions = toList(job.locationRestrictions);

  if (!isOpenToRegions(restrictions, allowedRegions)) {
    return { skip: "region" };
  }

  const expiry = parseDate(pick(job, ["expiryDate", "expiresAt", "validThrough"]));

  if (expiry && expiry < now) return { skip: "expired" };

  const posted = parseDate(pick(job, ["pubDate", "postedAt", "datePosted"]));

  if (posted && now - posted > maxAgeDays * 24 * 60 * 60 * 1000) {
    return { skip: "old" };
  }

  const company = truncate(
    cleanText(pick(job, ["companyName", "company"])),
    150
  );

  const employmentType = pick(job, ["employmentType", "type"]);

  return {
    record: {
      externalId: id,
      title,
      company: company || "Company not listed",
      description,
      type: mapHimalayasType(
        typeof employmentType === "string" ? employmentType : "",
        title
      ),
      category: null,
      location: truncate(
        restrictions.length ? restrictions.join(", ") : "Worldwide",
        150
      ),
      workMode: "remote",
      applicationUrl: link,
      sourcePlatform: "Himalayas",
      // Skills come from the title and the start of the description.
      requiredSkills: extractSkills(
        `${title}. ${description.slice(0, 4000)}`
      ),
      preferredSkills: [],
      deadline: expiry ? expiry.toISOString() : null,
    },
  };
};

// ---------- adapter ----------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const createHimalayasSource = ({
  config,
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
  pause = () => sleep(PAUSE_BETWEEN_PAGES_MS),
} = {}) => {
  const settings = config ?? readHimalayasConfig();

  const fetchPage = async (page) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response;

    try {
      const url = new URL(settings.apiUrl);
      url.searchParams.set("limit", String(PAGE_SIZE));
      url.searchParams.set("offset", String(page * PAGE_SIZE));

      response = await fetchImpl(url.toString(), {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "SkillBridge/1.0",
        },
        signal: controller.signal,
      });
    } catch {
      throw new Error("Himalayas request failed or timed out.");
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 429) {
      throw new Error("Himalayas rate limit reached (429).");
    }

    if (!response.ok) {
      throw new Error(
        `Himalayas returned an unexpected status (${response.status}).`
      );
    }

    let body;

    try {
      body = await response.json();
    } catch {
      throw new Error("Himalayas returned an unreadable response.");
    }

    if (!Array.isArray(body?.jobs)) {
      throw new Error(
        "Himalayas response had no jobs list. The API format may have changed."
      );
    }

    return body.jobs;
  };

  return {
    sourceName: HIMALAYAS_SOURCE_NAME,

    // Returns remote jobs open to the allowed regions.
    //
    // completeSnapshot is true only when every planned page was read, so
    // a run that is cut short never expires existing listings.
    async fetch() {
      const records = new Map();
      const runTime = now();
      let seen = 0;
      let unreadable = 0;
      let completeSnapshot = true;

      for (let page = 0; page < settings.maxPages; page += 1) {
        if (page > 0) await pause();

        let jobs;

        try {
          jobs = await fetchPage(page);
        } catch (error) {
          if (page === 0) throw error;

          completeSnapshot = false;
          break;
        }

        for (const job of jobs) {
          seen += 1;

          const result = mapHimalayasJob(job, {
            now: runTime,
            maxAgeDays: settings.maxAgeDays,
            allowedRegions: settings.allowedRegions,
          });

          if (result.skip === "unreadable") unreadable += 1;

          if (result.record && !records.has(result.record.externalId)) {
            records.set(result.record.externalId, result.record);
          }
        }

        // A short page means there are no more jobs.
        if (jobs.length < PAGE_SIZE) break;
      }

      // Every job was unreadable: field names probably changed.
      if (seen >= 5 && unreadable === seen) {
        throw new Error(
          `Himalayas returned ${seen} jobs but none had the expected fields. The API format may have changed.`
        );
      }

      return { records: [...records.values()], completeSnapshot };
    },

    normalize(record) {
      return { ...record };
    },
  };
};

// Return the adapter only when HIMALAYAS_ENABLED=true.
export const getHimalayasSource = (env = process.env) => {
  const config = readHimalayasConfig(env);

  if (!config.enabled) return null;

  return createHimalayasSource({ config });
};
