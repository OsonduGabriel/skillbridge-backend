// Decide whether a scored opportunity is close enough to suggest to a user.
// A suggestion needs enough matching skills, a job title related to the
// user's target role, AND a location the user can work from.
// SkillBridge's main users are in Nigeria.

export const MINIMUM_MATCH_PERCENTAGE = 40;

// Words that describe level or job family but not the field of work.
const GENERIC_TITLE_WORDS = new Set([
  "a", "an", "and", "of", "the", "in", "for", "to",
  "junior", "senior", "lead", "principal", "head", "chief", "mid",
  "entry", "level", "graduate", "intern", "internship", "trainee",
  "assistant", "associate",
  "analyst", "engineer", "engineering", "developer", "development",
  "specialist", "manager", "management", "officer", "coordinator",
  "consultant", "supervisor", "executive", "administrator", "designer",
  "technician", "scientist", "strategist",
  "digital", "technology", "tech", "professional",
]);

// Treat common spellings of the same field as one word.
const PHRASES = [
  [/\bfront[\s-]*end\b/g, "frontend"],
  [/\bback[\s-]*end\b/g, "backend"],
  [/\bfull[\s-]*stack\b/g, "fullstack"],
  [/\bcyber[\s-]*security\b/g, "cybersecurity"],
  [/\bdev[\s-]*ops\b/g, "devops"],
  [/\bml\b/g, "machine learning"],
  [/\bartificial intelligence\b/g, "ai"],
];

const titleWords = (title) => {
  if (typeof title !== "string") return [];

  const text = PHRASES.reduce(
    (value, [pattern, replacement]) => value.replace(pattern, replacement),
    title.toLowerCase()
  );

  return text.split(/[^a-z0-9+#]+/).filter(Boolean);
};

export const isRelatedTitle = (targetJobTitle, opportunityTitle) => {
  const targetWords = titleWords(targetJobTitle);
  const jobWords = new Set(titleWords(opportunityTitle));

  if (targetWords.length === 0 || jobWords.size === 0) return false;

  const fieldWords = targetWords.filter(
    (word) => !GENERIC_TITLE_WORDS.has(word)
  );

  // A target made only of general words must appear in full.
  if (fieldWords.length === 0) {
    return targetWords.every((word) => jobWords.has(word));
  }

  return fieldWords.some((word) => jobWords.has(word));
};

// How much of the user's career-path title appears in the job's title, 0 to
// 100. It uses the same field words as isRelatedTitle: a title that shares
// none of them scores 0, one that shares all of them scores 100.
// "Product Manager" against "Senior Product Manager" is 100; against
// "Marketing Manager" it is 0.
export const roleFitPercentage = (targetJobTitle, opportunityTitle) => {
  const targetWords = titleWords(targetJobTitle);
  const jobWords = new Set(titleWords(opportunityTitle));

  if (targetWords.length === 0 || jobWords.size === 0) return 0;

  const fieldWords = targetWords.filter(
    (word) => !GENERIC_TITLE_WORDS.has(word)
  );

  const words = fieldWords.length === 0 ? targetWords : fieldWords;
  const found = words.filter((word) => jobWords.has(word)).length;

  // A target made only of general words must appear in full.
  if (fieldWords.length === 0) return found === words.length ? 100 : 0;

  return Math.round((found / words.length) * 100);
};

// ---------- location ----------

const NIGERIAN_PLACES = [
  "nigeria", "ng", "lagos", "abuja", "fct", "port harcourt", "kano",
  "ibadan", "kaduna", "enugu", "benin city", "owerri", "abeokuta", "jos",
  "ilorin", "warri", "uyo", "calabar", "akure", "asaba", "onitsha",
  "maiduguri", "sokoto", "yola", "minna", "bauchi", "makurdi", "lekki",
  "ikeja", "victoria island", "ikoyi", "surulere", "yaba", "ogun", "oyo",
  "anambra", "kwara",
];

// Words that mean a remote job is open to people anywhere in Africa or
// the world.
const OPEN_REGION_WORDS = [
  "global", "worldwide", "anywhere", "international", "africa", "emea",
  "west africa",
];

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const containsPhrase = (text, phrases) =>
  phrases.some((phrase) =>
    new RegExp(`(^|[^a-z])${escape(phrase)}([^a-z]|$)`).test(text)
  );

// Can a candidate in Nigeria take this job?
// - Remote jobs: yes when no place is named, or the place is Nigeria,
//   Africa or "worldwide". A remote job tied to another country is no.
// - On-site and hybrid jobs: only when the place is in Nigeria.
// When no work mode and no location are known, the job is kept.
export const isLocationOpenToNigeria = ({ workMode, location } = {}) => {
  const text = typeof location === "string" ? location.toLowerCase() : "";
  const place = text.trim();
  const inNigeria = containsPhrase(place, NIGERIAN_PLACES);

  if (!workMode && !place) return true;

  if (workMode === "remote") {
    // "South Africa" is one country, not "Africa". The word "remote"
    // itself names no place.
    const named = place
      .replace(/south africa/g, "southafrica")
      .replace(/\bremote\b/g, " ")
      .trim();

    return (
      !named ||
      inNigeria ||
      containsPhrase(named, OPEN_REGION_WORDS)
    );
  }

  return inNigeria;
};

// What the Opportunities page needs to order listings: close matches first,
// then other jobs that fit the user's goal, then other usable jobs.
export const describeMatch = (details) => ({
  isRelevant: isRelevantMatch({ ...details, checkLocation: true }),
  isGoalMatch: isRelatedTitle(
    details.targetJobTitle,
    details.opportunityTitle
  ),
  isOpenToNigeria: isLocationOpenToNigeria(details),
});

export const isRelevantMatch = ({
  matchPercentage,
  targetJobTitle,
  opportunityTitle,
  workMode,
  location,
  checkLocation = false,
}) =>
  matchPercentage >= MINIMUM_MATCH_PERCENTAGE &&
  isRelatedTitle(targetJobTitle, opportunityTitle) &&
  (!checkLocation || isLocationOpenToNigeria({ workMode, location }));
