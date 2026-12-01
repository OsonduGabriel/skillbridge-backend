// Jobicy job source adapter.
//
// Reads remote jobs from Jobicy's free public API (no key needed),
// searching by the target roles of SkillBridge users, and keeps only
// jobs open to candidates in Nigeria (worldwide, Africa, EMEA or Nigeria).
//
// Terms: Jobicy asks API users to credit it and link to the original
// listing, so every job is labelled "Jobicy" and links to its Jobicy
// page. Read Jobicy's API terms before enabling this source. They may
// restrict passing jobs on to other aggregator sites.
//
// The adapter is OFF unless JOBICY_ENABLED=true.

import { extractSkills } from "../../utils/skillExtraction.js";
import {
  detectEligibility,
  detectSpecialType,
} from "../../utils/opportunityClassification.js";
import {
  loadTargetRolesFromDatabase,
  uniqueRoles,
} from "./targetRoles.js";

export const JOBICY_SOURCE_NAME = "jobicy";

const DEFAULT_API_URL = "https://jobicy.com/api/v2/remote-jobs";
const REQUEST_TIMEOUT_MS = 15_000;
const PAUSE_BETWEEN_REQUESTS_MS = 500;

// Jobicy's own "geo" filter slugs. Valid values are listed at
// https://jobicy.com/api/v2/remote-jobs?get=locations
const DEFAULT_GEOS = ["anywhere"];

// A job's own region text must equal one of these (ignoring case) to
// be kept, whatever the API filter returned.
const DEFAULT_ALLOWED_REGIONS = [
  "anywhere",
  "worldwide",
  "global",
  "africa",
  "emea",
  "nigeria",
];

const readInteger = (value, fallback, min, max) => {
  const parsed = Number.parseInt(value ?? "", 10);

  if (!Number.isInteger(parsed)) return fallback;

  return Math.min(Math.max(parsed, min), max);
};

const readList = (value, fallback) => {
  const list = (value || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return list.length ? list : fallback;
};

export const readJobicyConfig = (env = process.env) => ({
  enabled: (env.JOBICY_ENABLED || "").trim().toLowerCase() === "true",
  apiUrl: (env.JOBICY_API_URL || "").trim() || DEFAULT_API_URL,
  geos: readList(env.JOBICY_GEOS, DEFAULT_GEOS),
  allowedRegions: readList(
    env.JOBICY_ALLOWED_REGIONS,
    DEFAULT_ALLOWED_REGIONS
  ),
  maxRequests: readInteger(env.JOBICY_MAX_REQUESTS_PER_RUN, 20, 1, 60),
  countPerRequest: readInteger(env.JOBICY_COUNT_PER_REQUEST, 50, 1, 100),
  maxAgeDays: readInteger(env.JOBICY_MAX_AGE_DAYS, 45, 1, 365),
});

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
      /&(amp|lt|gt|quot|#39|apos|nbsp|#8217|#038);/g,
      (entity) =>
        ({ "&#8217;": "'", "&#038;": "&" })[entity] ??
        ENTITIES[entity] ??
        entity
    )
    .replace(/\s+/g, " ")
    .trim();
};

const truncate = (value, maxLength) =>
  value.length > maxLength ? value.slice(0, maxLength).trim() : value;

const pick = (object, names) => {
  for (const name of names) {
    const value = object?.[name];

    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }

  return undefined;
};

const toList = (value) => {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
  }

  return typeof value === "string"
    ? value
        .split(/[,;/]/)
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
};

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

export const mapJobicyType = (jobType, title = "") => {
  const text = `${toList(jobType).join(" ")} ${title}`.toLowerCase();

  if (/intern/.test(text)) return "internship";

  // Apprenticeship and volunteer are read from the title and type only.
  const special = detectSpecialType(toList(jobType).join(" "), title);

  if (special) return special;

  if (/(contract|freelance|temporary)/.test(text)) return "freelance";

  return "job";
};

// A job is open to our users when its region text names an allowed
// region. A missing region is unknown, so the job is not kept.
export const isOpenToRegions = (jobGeo, allowedRegions) => {
  const regions = toList(jobGeo);

  if (regions.length === 0) return false;

  return regions.some((region) =>
    allowedRegions.includes(region.toLowerCase())
  );
};

// Convert one Jobicy job into a SkillBridge record.
// Returns { record } or { skip: "reason" }.
export const mapJobicyJob = (
  job,
  {
    now = new Date(),
    maxAgeDays = 45,
    allowedRegions = DEFAULT_ALLOWED_REGIONS,
  } = {}
) => {
  if (!job || typeof job !== "object") return { skip: "unreadable" };

  const rawId = pick(job, ["id", "jobId", "jobSlug"]);
  const rawLink = pick(job, ["url", "link", "applicationLink"]);
  const title = truncate(
    cleanText(pick(job, ["jobTitle", "title"])),
    200
  );
  const description = cleanText(
    pick(job, ["jobDescription", "description", "jobExcerpt", "excerpt"])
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

  const geo = toList(pick(job, ["jobGeo", "geo", "location"]));

  if (!isOpenToRegions(geo, allowedRegions)) return { skip: "region" };

  const posted = parseDate(pick(job, ["pubDate", "postedAt", "datePosted"]));

  if (posted && now - posted > maxAgeDays * 24 * 60 * 60 * 1000) {
    return { skip: "old" };
  }

  const company = truncate(
    cleanText(pick(job, ["companyName", "company"])),
    150
  );

  const industries = toList(pick(job, ["jobIndustry", "industry"]));

  return {
    record: {
      externalId: id,
      title,
      company: company || "Company not listed",
      description,
      type: mapJobicyType(pick(job, ["jobType", "type"]), title),
      // Only when the title or description says so; otherwise null (unknown).
      eligibility: detectEligibility(title, description.slice(0, 4000)),
      category: industries.length
        ? truncate(industries.join(", "), 100)
        : null,
      location: truncate(geo.join(", "), 150),
      workMode: "remote",
      applicationUrl: link,
      sourcePlatform: "Jobicy",
      requiredSkills: extractSkills(
        `${title}. ${description.slice(0, 4000)}`
      ),
      preferredSkills: [],
      deadline: null,
    },
  };
};

// ---------- adapter ----------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const createJobicySource = ({
  config,
  fetchImpl = globalThis.fetch,
  getRoles = loadTargetRolesFromDatabase,
  now = () => new Date(),
  pause = () => sleep(PAUSE_BETWEEN_REQUESTS_MS),
} = {}) => {
  const settings = config ?? readJobicyConfig();

  const search = async ({ role, geo }) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response;

    try {
      const url = new URL(settings.apiUrl);
      url.searchParams.set("count", String(settings.countPerRequest));
      url.searchParams.set("geo", geo);

      // Jobicy accepts keywords of 3 to 50 characters.
      if (role && role.length >= 3) {
        url.searchParams.set("tag", role.slice(0, 50));
      }

      response = await fetchImpl(url.toString(), {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "SkillBridge/1.0",
        },
        signal: controller.signal,
      });
    } catch {
      throw new Error("Jobicy request failed or timed out.");
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 429) {
      throw new Error("Jobicy rate limit reached (429).");
    }

    if (!response.ok) {
      throw new Error(
        `Jobicy returned an unexpected status (${response.status}).`
      );
    }

    let body;

    try {
      body = await response.json();
    } catch {
      throw new Error("Jobicy returned an unreadable response.");
    }

    // An empty result may come back without a jobs list.
    return Array.isArray(body?.jobs) ? body.jobs : [];
  };

  return {
    sourceName: JOBICY_SOURCE_NAME,

    // Returns remote jobs open to the allowed regions.
    //
    // completeSnapshot is true only when every planned search succeeded,
    // so a cut-short run never expires existing listings.
    async fetch() {
      const roles = uniqueRoles(await getRoles());

      // One search per role and region, plus a general search per region.
      const planned = [
        ...roles.flatMap((role) =>
          settings.geos.map((geo) => ({ role, geo }))
        ),
        ...settings.geos.map((geo) => ({ role: "", geo })),
      ];

      const searches = planned.slice(0, settings.maxRequests);
      let completeSnapshot = planned.length <= settings.maxRequests;

      const records = new Map();
      const runTime = now();
      let seen = 0;
      let unreadable = 0;

      for (let index = 0; index < searches.length; index += 1) {
        if (index > 0) await pause();

        let jobs;

        try {
          jobs = await search(searches[index]);
        } catch (error) {
          if (index === 0) throw error;

          completeSnapshot = false;
          break;
        }

        for (const job of jobs) {
          seen += 1;

          const result = mapJobicyJob(job, {
            now: runTime,
            maxAgeDays: settings.maxAgeDays,
            allowedRegions: settings.allowedRegions,
          });

          if (result.skip === "unreadable") unreadable += 1;

          if (result.record && !records.has(result.record.externalId)) {
            records.set(result.record.externalId, result.record);
          }
        }
      }

      if (seen >= 5 && unreadable === seen) {
        throw new Error(
          `Jobicy returned ${seen} jobs but none had the expected fields. The API format may have changed.`
        );
      }

      return { records: [...records.values()], completeSnapshot };
    },

    normalize(record) {
      return { ...record };
    },
  };
};

// Return the adapter only when JOBICY_ENABLED=true.
export const getJobicySource = (env = process.env) => {
  const config = readJobicyConfig(env);

  if (!config.enabled) return null;

  return createJobicySource({ config });
};
