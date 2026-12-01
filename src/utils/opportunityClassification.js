// Conservative reading of listing text for two things SkillBridge can show:
//  - an apprenticeship or volunteer type (from the title or employment type)
//  - whether the listing says it is open to fresh graduates or NYSC corps members
//
// Nothing is guessed: no match means "unknown" (null), never "not eligible".

export const ELIGIBILITY_VALUES = ["fresh_graduate", "nysc"];

const clean = (value) =>
  typeof value === "string" ? value.toLowerCase().replace(/\s+/g, " ") : "";

// Type words are read from the title and employment type only, because a
// description can mention volunteers or apprentices without the listing
// being one ("work with our volunteers").
export const detectSpecialType = (...parts) => {
  const text = clean(parts.filter(Boolean).join(" "));

  if (/\bapprentice(s|ship|ships)?\b/.test(text)) return "apprenticeship";
  if (/\bvolunteer(s|ing)?\b/.test(text)) return "volunteer";

  return null;
};

// "NYSC discharge certificate" or "NYSC exemption" is a requirement for
// employees who finished service, not an opening for corps members.
const nyscMentionIsOpening = (text) => {
  if (/\b(corps ?members?|corpers?)\b/.test(text)) return true;

  const pattern = /\bnysc\b/g;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    const after = text.slice(match.index + 4, match.index + 40);

    if (!/(discharge|exemption|certificate|completed|completion)/.test(after)) {
      return true;
    }
  }

  return false;
};

export const detectEligibility = (...parts) => {
  const text = clean(parts.filter(Boolean).join(" "));

  if (!text) return null;

  if (nyscMentionIsOpening(text)) return "nysc";

  if (
    /\b(fresh|freshly) graduates?\b/.test(text) ||
    /\brecent graduates?\b/.test(text) ||
    /\bgraduate trainees?\b/.test(text) ||
    /\bgraduates? (programme|program|scheme|internship)\b/.test(text)
  ) {
    return "fresh_graduate";
  }

  return null;
};
