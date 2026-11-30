// Safety checks for skills that AI reads from a job description.
//
// A skill is kept only when the supporting quote is really in the
// description and the quote names that skill. This reduces invented
// skills. It cannot prove that "required" or "preferred" is correct.

import { SKILL_DICTIONARY } from "./skillExtraction.js";

export const MAX_DESCRIPTION_CHARS = 8000;
const MAX_ENTRIES_CHECKED = 40;
const MAX_SKILLS = 15;
const MAX_NAME_CHARS = 50;
const MAX_NAME_WORDS = 5;
const MAX_QUOTE_CHARS = 300;
const LEVELS = ["required", "preferred"];

// Remove email addresses and phone numbers before text leaves SkillBridge.
export const removeContactDetails = (text) =>
  String(text ?? "")
    .replace(/[^\s<>()@,;:]+@[^\s<>()@,;:]+\.[a-z]{2,}/gi, "[email removed]")
    // Digits may be joined by a space, dot, hyphen or brackets, but not by
    // ". ", so the number after a sentence is left alone.
    .replace(/\+?\(?\d(?:(?:[.-]| - |\)? ?-?\(?)\d)+/g, (candidate) =>
      candidate.replace(/\D/g, "").length >= 9 ? "[phone removed]" : candidate
    );

// Compare text without caring about case, spacing or curly punctuation.
const simplify = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

const escapeRegExp = (value) =>
  value.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

// Whole-word search, so "SQL" is not found inside "MySQL".
const containsPhrase = (text, phrase) =>
  new RegExp(
    `(?<![a-z0-9+#])${escapeRegExp(phrase)}(?![a-z0-9+#])`
  ).test(text);

// Every known spelling of a skill points to its dictionary entry.
const knownSkills = new Map();

for (const [name, phrases] of SKILL_DICTIONARY) {
  const entry = {
    name,
    phrases: [...new Set([name, ...phrases].map(simplify))],
  };

  for (const phrase of entry.phrases) {
    if (!knownSkills.has(phrase)) knownSkills.set(phrase, entry);
  }
}

knownSkills.set("excel", knownSkills.get("microsoft excel"));

const quoteNamesSkill = (quote, originalQuote, name, entry) => {
  const phrases = entry ? entry.phrases : [simplify(name)];

  if (phrases.some((phrase) => containsPhrase(quote, phrase))) return true;

  // "Excel" alone counts only when capitalised, not "you will excel".
  return (
    entry?.name === "Microsoft Excel" && /\bExcel\b/.test(originalQuote)
  );
};

// Check one AI reply against the exact description that was sent.
export const validateSkillResult = (result, description) => {
  if (!result || !Array.isArray(result.skills)) {
    throw new TypeError("AI reply did not contain a skills list.");
  }

  const source = simplify(description);
  const accepted = new Map();
  const rejected = [];

  for (const item of result.skills.slice(0, MAX_ENTRIES_CHECKED)) {
    const name = typeof item?.name === "string" ? item.name.trim() : "";
    const originalQuote =
      typeof item?.quote === "string" ? item.quote.trim() : "";
    const quote = simplify(originalQuote);
    const level = item?.level;

    const reject = (reason) =>
      rejected.push({ name: name.slice(0, MAX_NAME_CHARS) || "(no name)", reason });

    if (
      !name ||
      name.length > MAX_NAME_CHARS ||
      name.split(/\s+/).length > MAX_NAME_WORDS
    ) {
      reject("not a short skill name");
      continue;
    }

    if (!LEVELS.includes(level)) {
      reject("not marked required or preferred");
      continue;
    }

    if (quote.length < 2 || quote.length > MAX_QUOTE_CHARS) {
      reject("quote missing or too long");
      continue;
    }

    if (!source.includes(quote)) {
      reject("quote is not in the description");
      continue;
    }

    const entry = knownSkills.get(simplify(name));

    if (!quoteNamesSkill(quote, originalQuote, name, entry)) {
      reject("quote does not name this skill");
      continue;
    }

    const finalName = entry ? entry.name : name;
    const key = finalName.toLowerCase();
    const existing = accepted.get(key);

    // If a skill appears twice, "required" wins.
    if (existing) {
      if (level === "required") existing.level = "required";
      continue;
    }

    if (accepted.size >= MAX_SKILLS) {
      reject(`over the limit of ${MAX_SKILLS} skills`);
      continue;
    }

    accepted.set(key, { name: finalName, level, quote: originalQuote });
  }

  const byLevel = (level) =>
    [...accepted.values()]
      .filter((skill) => skill.level === level)
      .map(({ name, quote }) => ({ name, quote }));

  return {
    required: byLevel("required"),
    preferred: byLevel("preferred"),
    rejected,
  };
};
