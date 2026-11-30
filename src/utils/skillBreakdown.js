// Builds the "skill breakdown" stored with a CV skill-gap analysis:
//  - importance: each required skill labelled required, preferred or nice to have
//  - partial: required skills the CV only partly shows, with a quote from the CV
//  - transferable: skills the user has that help with a skill they are missing
//
// The AI only suggests these labels. Everything is checked here so nothing is
// invented: skills must already be in the user's own lists, a quote must be
// words that really appear in the CV text, and anything unclear is dropped
// (an unlabelled required skill stays "required").

export const IMPORTANCE_LEVELS = ["required", "preferred", "nice_to_have"];

const MAX_ITEMS = 10;
const MIN_EVIDENCE_LENGTH = 4;
const MAX_EVIDENCE_LENGTH = 160;

const defaultKey = (skill) =>
  String(skill)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9+#]/g, "");

const squash = (text) =>
  String(text).toLowerCase().replace(/\s+/g, " ").trim();

const asArray = (value) => (Array.isArray(value) ? value : []);

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const readName = (value) =>
  typeof value === "string" ? value.trim() : "";

// Map of comparison key -> the skill name as the user sees it.
const byKey = (names, getKey) => {
  const map = new Map();

  for (const name of asArray(names)) {
    if (typeof name !== "string") continue;
    const key = getKey(name);
    if (key && !map.has(key)) map.set(key, name);
  }

  return map;
};

const normalizeLevel = (value) => {
  if (typeof value !== "string") return null;

  const level = value.trim().toLowerCase().replace(/[\s-]+/g, "_");

  return IMPORTANCE_LEVELS.includes(level) ? level : null;
};

const cleanEvidence = (value) => {
  if (typeof value !== "string") return "";

  return value
    .trim()
    .replace(/^["'\u201C\u201D\u2018\u2019]+|["'\u201C\u201D\u2018\u2019]+$/g, "")
    .trim();
};

export const buildSkillBreakdown = (
  raw,
  { currentSkills, requiredSkills, resumeText, getKey = defaultKey } = {}
) => {
  const source = isPlainObject(raw) ? raw : {};
  const current = byKey(currentSkills, getKey);
  const required = byKey(requiredSkills, getKey);

  const missing = new Map(
    [...required].filter(([key]) => !current.has(key))
  );

  // 1. Importance. Every required skill gets a label; the default is
  // "required", so a missing or unclear label never hides a requirement.
  const labelled = new Map();

  for (const item of asArray(source.skill_importance)) {
    if (!isPlainObject(item)) continue;

    const key = getKey(readName(item.skill));
    const level = normalizeLevel(item.level);

    if (key && level && required.has(key) && !labelled.has(key)) {
      labelled.set(key, level);
    }
  }

  const importance = [...required].map(([key, skill]) => ({
    skill,
    level: labelled.get(key) || "required",
  }));

  // 2. Partly shown. Only a missing required skill, and only with a quote
  // that really appears in the CV text.
  const cvText =
    typeof resumeText === "string" && resumeText.trim()
      ? squash(resumeText)
      : "";

  const partial = [];
  const partialKeys = new Set();

  for (const item of asArray(source.partially_demonstrated)) {
    if (partial.length >= MAX_ITEMS) break;
    if (!isPlainObject(item) || !cvText) continue;

    const key = getKey(readName(item.skill));
    const evidence = cleanEvidence(item.evidence);

    if (
      !key ||
      !missing.has(key) ||
      partialKeys.has(key) ||
      evidence.length < MIN_EVIDENCE_LENGTH ||
      evidence.length > MAX_EVIDENCE_LENGTH ||
      !cvText.includes(squash(evidence))
    ) {
      continue;
    }

    partialKeys.add(key);
    partial.push({ skill: missing.get(key), evidence });
  }

  // 3. Transferable. A skill the user has, linked to a skill they miss.
  const transferable = [];
  const seenPairs = new Set();

  for (const item of asArray(source.transferable_skills)) {
    if (transferable.length >= MAX_ITEMS) break;
    if (!isPlainObject(item)) continue;

    const skillKey = getKey(readName(item.skill));
    const targetKey = getKey(readName(item.helps_with));
    const pair = `${skillKey}>${targetKey}`;

    if (
      !skillKey ||
      !targetKey ||
      skillKey === targetKey ||
      !current.has(skillKey) ||
      !missing.has(targetKey) ||
      seenPairs.has(pair)
    ) {
      continue;
    }

    seenPairs.add(pair);
    transferable.push({
      skill: current.get(skillKey),
      helpsWith: missing.get(targetKey),
    });
  }

  return { version: 1, importance, partial, transferable };
};

// After the user edits their skills: keep the labels, but drop partial and
// transferable entries that no longer make sense. Needs no CV text because
// the quotes were checked when the analysis was made.
export const refreshSkillBreakdown = (
  breakdown,
  { currentSkills, requiredSkills, getKey = defaultKey } = {}
) => {
  if (!isPlainObject(breakdown)) return null;

  const current = byKey(currentSkills, getKey);
  const required = byKey(requiredSkills, getKey);

  const missing = new Map(
    [...required].filter(([key]) => !current.has(key))
  );

  const labelled = new Map();

  for (const item of asArray(breakdown.importance)) {
    if (!isPlainObject(item)) continue;

    const key = getKey(readName(item.skill));
    const level = normalizeLevel(item.level);

    if (key && level && !labelled.has(key)) labelled.set(key, level);
  }

  const importance = [...required].map(([key, skill]) => ({
    skill,
    level: labelled.get(key) || "required",
  }));

  const partial = asArray(breakdown.partial)
    .filter(isPlainObject)
    .map((item) => ({
      key: getKey(readName(item.skill)),
      evidence: cleanEvidence(item.evidence),
    }))
    .filter(({ key, evidence }) => key && evidence && missing.has(key))
    .map(({ key, evidence }) => ({ skill: missing.get(key), evidence }));

  const transferable = asArray(breakdown.transferable)
    .filter(isPlainObject)
    .map((item) => ({
      skillKey: getKey(readName(item.skill)),
      targetKey: getKey(readName(item.helpsWith)),
    }))
    .filter(
      ({ skillKey, targetKey }) =>
        skillKey && targetKey && current.has(skillKey) && missing.has(targetKey)
    )
    .map(({ skillKey, targetKey }) => ({
      skill: current.get(skillKey),
      helpsWith: missing.get(targetKey),
    }));

  return { version: 1, importance, partial, transferable };
};
