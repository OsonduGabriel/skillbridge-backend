// Jooble job source adapter (Nigeria key).
//
// Searches Jooble's official REST API for the target roles of
// SkillBridge users and returns real listings only.
//
// Security: the API key is read from the environment, is only used
// in the request URL and is never logged or put in an error message.

import { extractSkills } from "../../utils/skillExtraction.js";
import {
  detectEligibility,
  detectSpecialType,
} from "../../utils/opportunityClassification.js";
import {
  loadTargetRolesFromDatabase,
  uniqueRoles,
} from "./targetRoles.js";

export const JOOBLE_SOURCE_NAME = "jooble-ng";

const DEFAULT_BASE_URL = "https://jooble.org/api";
const DEFAULT_LOCATION = "Nigeria";
const REQUEST_TIMEOUT_MS = 10_000;

// Jooble's free plan allows 100 requests per day per key.
const MAX_REQUESTS_HARD_LIMIT = 100;

const readInteger = (value, fallback, min, max) => {
  const parsed = Number.parseInt(value ?? "", 10);

  if (!Number.isInteger(parsed)) return fallback;

  return Math.min(Math.max(parsed, min), max);
};

// Read adapter settings from environment variables.
export const readJoobleConfig = (env = process.env) => {
  // Keys are made of letters, digits and dashes. Copying a key from an
  // email or web page can add invisible characters (for example a
  // zero-width space) that make it invalid, so remove anything else.
  const apiKey = (env.JOOBLE_API_KEY_NG || "").replace(
    /[^A-Za-z0-9._~-]/g,
    ""
  );

  return {
    apiKey,
    baseUrl: (
      (env.JOOBLE_API_BASE_URL || "").trim() ||
      DEFAULT_BASE_URL
    ).replace(/\/+$/, ""),
    location:
      (env.JOOBLE_LOCATION || "").trim() || DEFAULT_LOCATION,
    maxRequests: readInteger(
      env.JOOBLE_MAX_REQUESTS_PER_RUN,
      40,
      1,
      MAX_REQUESTS_HARD_LIMIT
    ),
    resultsPerQuery: readInteger(
      env.JOOBLE_RESULTS_PER_QUERY,
      20,
      1,
      50
    ),
    maxAgeDays: readInteger(
      env.JOOBLE_MAX_AGE_DAYS,
      45,
      1,
      365
    ),
  };
};

// ---------- text helpers ----------

const ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

// Remove HTML tags and basic entities from provider text.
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
  value.length > maxLength
    ? value.slice(0, maxLength).trim()
    : value;

// Map Jooble's employment text to SkillBridge opportunity types.
export const mapJoobleType = (type, title = "") => {
  const text = `${type || ""} ${title}`.toLowerCase();

  if (/intern/.test(text)) return "internship";

  if (/(graduate|trainee) (programme|program|scheme)/.test(text)) {
    return "graduate_program";
  }

  if (/fellowship/.test(text)) return "fellowship";

  // Apprenticeship and volunteer are read from the title and type only.
  const special = detectSpecialType(type, title);

  if (special) return special;

  if (/(contract|freelance|temporary)/.test(text)) {
    return "freelance";
  }

  return "job";
};

// Only use a work mode when the title or location says so.
export const mapJoobleWorkMode = (title, location) => {
  const text = `${title || ""} ${location || ""}`.toLowerCase();

  if (/hybrid/.test(text)) return "hybrid";
  if (/(remote|work from home)/.test(text)) return "remote";

  return null;
};

const isHttpUrl = (value) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

// Convert one Jooble job into a SkillBridge record.
// Returns null when the job cannot be used safely.
export const mapJoobleJob = (
  job,
  { now = new Date(), maxAgeDays = 45 } = {}
) => {
  if (!job || typeof job !== "object") return null;

  const id =
    job.id !== undefined && job.id !== null
      ? String(job.id).trim()
      : "";

  const title = truncate(cleanText(job.title), 200);
  const description = cleanText(job.snippet);
  const link =
    typeof job.link === "string" ? job.link.trim() : "";

  if (
    !id ||
    id.length > 150 ||
    !title ||
    !description ||
    !link ||
    link.length > 500 ||
    !isHttpUrl(link)
  ) {
    return null;
  }

  // Skip listings that Jooble has not refreshed recently.
  if (job.updated) {
    const updated = new Date(job.updated);

    if (Number.isFinite(updated.getTime())) {
      const ageMs = now.getTime() - updated.getTime();

      if (ageMs > maxAgeDays * 24 * 60 * 60 * 1000) {
        return null;
      }
    }
  }

  const location = truncate(cleanText(job.location), 150);
  const originalSource = cleanText(job.source);

  const sourcePlatform =
    originalSource &&
    originalSource.toLowerCase() !== "jooble"
      ? truncate(`${originalSource} (via Jooble)`, 100)
      : "Jooble";

  return {
    externalId: id,
    title,
    company:
      truncate(cleanText(job.company), 150) ||
      "Company not listed",
    description,
    type: mapJoobleType(job.type, title),
    // Only when the title or snippet says so; otherwise null (unknown).
    eligibility: detectEligibility(title, description),
    category: null,
    location: location || null,
    workMode: mapJoobleWorkMode(title, location),
    applicationUrl: link,
    sourcePlatform,
    // Jooble provides no skill lists, so skills are read from the title
    // and snippet using a fixed dictionary. Fewer than two skills found
    // leaves the list empty and the job unscored.
    requiredSkills: extractSkills(`${title}. ${description}`),
    preferredSkills: [],
    deadline: null,
  };
};

// ---------- search roles ----------

// Shared with other sources. Re-exported for existing imports.
export { uniqueRoles };

// ---------- adapter ----------

// Build the adapter. Dependencies can be replaced in tests.
export const createJoobleSource = ({
  config,
  fetchImpl = globalThis.fetch,
  getRoles = loadTargetRolesFromDatabase,
  now = () => new Date(),
} = {}) => {
  const settings = config ?? readJoobleConfig();

  // Search Jooble once for a role. Never includes the key in errors.
  const searchRole = async (role) => {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS
    );

    let response;

    try {
      response = await fetchImpl(
        `${settings.baseUrl}/${encodeURIComponent(settings.apiKey)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            "User-Agent": "SkillBridge/1.0",
          },
          body: JSON.stringify({
            keywords: role,
            location: settings.location,
            page: 1,
            ResultOnPage: settings.resultsPerQuery,
          }),
          signal: controller.signal,
        }
      );
    } catch {
      throw new Error("Jooble request failed or timed out.");
    } finally {
      clearTimeout(timer);
    }

    const contentType =
      response.headers?.get?.("content-type") || "";

    // Jooble's website sits behind a bot check that returns a web page
    // instead of JSON. That is not the same as a rejected key.
    if (/html/i.test(contentType)) {
      throw new Error(
        "Jooble's website returned a web page instead of data (bot check). The key may be fine. Try again later or contact Jooble support."
      );
    }

    if (response.status === 403) {
      throw new Error(
        "Jooble rejected the API key (403). Check JOOBLE_API_KEY_NG and JOOBLE_API_BASE_URL."
      );
    }

    if (response.status === 429) {
      throw new Error(
        "Jooble daily request limit reached (429)."
      );
    }

    if (!response.ok) {
      throw new Error(
        `Jooble returned an unexpected status (${response.status}).`
      );
    }

    let body;

    try {
      body = await response.json();
    } catch {
      throw new Error("Jooble returned an unreadable response.");
    }

    return Array.isArray(body?.jobs) ? body.jobs : [];
  };

  return {
    sourceName: JOOBLE_SOURCE_NAME,

    // Returns real Jooble listings for users' target roles.
    //
    // completeSnapshot is true only when every target role was
    // searched successfully in this run, so a cut-short run never
    // causes existing listings to expire.
    async fetch() {
      const roles = uniqueRoles(await getRoles());

      if (roles.length === 0) {
        return { records: [], completeSnapshot: false };
      }

      const searchedRoles = roles.slice(0, settings.maxRequests);
      let completeSnapshot = roles.length <= settings.maxRequests;

      const records = new Map();
      const runTime = now();

      for (const role of searchedRoles) {
        let jobs;

        try {
          jobs = await searchRole(role);
        } catch (error) {
          // Nothing collected: report the problem to the caller.
          if (records.size === 0) throw error;

          // Keep what was collected, but do not expire anything.
          completeSnapshot = false;
          break;
        }

        for (const job of jobs) {
          const record = mapJoobleJob(job, {
            now: runTime,
            maxAgeDays: settings.maxAgeDays,
          });

          if (record && !records.has(record.externalId)) {
            records.set(record.externalId, record);
          }
        }
      }

      return {
        records: [...records.values()],
        completeSnapshot,
      };
    },

    // Records are already in the normalized structure.
    normalize(record) {
      return { ...record };
    },
  };
};

// Return the adapter when a key is configured, otherwise null.
export const getJoobleSource = (env = process.env) => {
  const config = readJoobleConfig(env);

  if (!config.apiKey) return null;

  return createJoobleSource({ config });
};
