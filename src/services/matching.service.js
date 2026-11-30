
import { Op } from "sequelize";

import Matching from "../models/matching.model.js";
import Opportunity from "../models/opportunity.model.js";
import SkillGap from "../models/skillgap.model.js";
import { describeMatch } from "../utils/matchRelevance.js";

// Create an error with an HTTP status code.
const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Normalize skill names to handle common variations.
const normalizeSkill = (skill) => {
  if (typeof skill !== "string") {
    return "";
  }

  const normalized = skill
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9+#]/g, "");

  const aliases = {
    express: "expressjs",
    expressjs: "expressjs",
    react: "reactjs",
    reactjs: "reactjs",
    node: "nodejs",
    nodejs: "nodejs",
    postgres: "postgresql",
    postgresql: "postgresql",
    js: "javascript",
    javascript: "javascript",
    html5: "html",
    html: "html",
    css3: "css",
    css: "css",
    // Common alternative names for the same skill.
    microsoftexcel: "excel",
    msexcel: "excel",
    microsoftpowerbi: "powerbi",
    amazonwebservices: "aws",
    googlecloud: "gcp",
    googlecloudplatform: "gcp",
    microsoftazure: "azure",
    ts: "typescript",
    k8s: "kubernetes",
    mongo: "mongodb",
    vue: "vuejs",
    angularjs: "angular",
    angular: "angular",
    restapis: "restapi",
    restfulapi: "restapi",
    restfulapis: "restapi",
    ml: "machinelearning",
    dataanalytics: "dataanalysis",
    github: "git",
    gitlab: "git",
    customerservice: "customersupport",
  };

  return aliases[normalized] || normalized;
};

// Validate and normalize a list of skills.
const normalizeSkills = (skills = []) => {
  if (!Array.isArray(skills)) {
    return [];
  }

  return [
    ...new Set(
      skills
        .map(normalizeSkill)
        .filter(Boolean)
    ),
  ];
};

// Readable names for skills, taken from the listing's own wording, so the
// explanation says "Node.js" and not the comparison key "nodejs".
const buildSkillLabels = (opportunity) => {
  const labels = new Map();

  for (const list of [
    opportunity.requiredSkills,
    opportunity.preferredSkills,
  ]) {
    if (!Array.isArray(list)) continue;

    for (const skill of list) {
      const key = normalizeSkill(skill);

      if (key && !labels.has(key)) {
        labels.set(key, skill.trim().replace(/\s+/g, " "));
      }
    }
  }

  return labels;
};

// "A", "A and B", "A, B and C", or "A, B, C, D and 2 more".
const joinSkillNames = (names, limit = 4) => {
  const shown = names.slice(0, limit);
  const extra = names.length - shown.length;

  if (extra > 0) return `${shown.join(", ")} and ${extra} more`;
  if (shown.length <= 1) return shown[0] || "";

  return `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
};

// Say why the job fits first, naming real skills, then what to develop.
// Names come only from the user's skills and the listing: nothing is added.
const buildExplanation = ({
  hasSkillLists,
  hasRequired,
  matched,
  matchedRequired,
  missingRequired,
  missingPreferred,
}) => {
  if (!hasSkillLists) {
    return (
      "This listing does not include enough skill details to calculate " +
      "a match. Open the listing to check its requirements."
    );
  }

  const parts = [];

  if (matched.length === 0) {
    parts.push("None of the skills listed for this role are in your skills yet.");
  } else if (hasRequired && missingRequired.length === 0) {
    parts.push(
      `You have every skill this role requires: ${joinSkillNames(matchedRequired)}.`
    );
  } else {
    parts.push(
      `You have ${joinSkillNames(matched)}, which this role asks for.`
    );
  }

  if (missingRequired.length > 0) {
    parts.push(
      `To strengthen your fit, develop ${joinSkillNames(missingRequired)}.`
    );
  } else if (missingPreferred.length > 0) {
    parts.push(
      `Preferred skills you could add: ${joinSkillNames(missingPreferred)}.`
    );
  }

  return parts.join(" ");
};

// Calculate the match score for one opportunity.
const calculateMatch = (userSkills, opportunity) => {
  const labels = buildSkillLabels(opportunity);
  const labelOf = (key) => labels.get(key) || key;

  const requiredSkills = normalizeSkills(
    opportunity.requiredSkills
  );

  const preferredSkills = normalizeSkills(
    opportunity.preferredSkills
  );

  const candidateSkills = normalizeSkills(userSkills);

  // Identify matched required skills.
  const matchedRequiredSkills = requiredSkills.filter(
    (skill) => candidateSkills.includes(skill)
  );

  // Identify matched preferred skills.
  const matchedPreferredSkills = preferredSkills.filter(
    (skill) => candidateSkills.includes(skill)
  );

  // Identify missing required skills.
  const missingRequiredSkills = requiredSkills.filter(
    (skill) => !candidateSkills.includes(skill)
  );

  // Identify missing preferred skills.
  const missingPreferredSkills = preferredSkills.filter(
    (skill) => !candidateSkills.includes(skill)
  );

  let score = 0;

  // Required skills carry 80% and preferred skills carry 20%.
  if (requiredSkills.length > 0 && preferredSkills.length > 0) {
    const requiredScore =
      (matchedRequiredSkills.length / requiredSkills.length) * 80;

    const preferredScore =
      (matchedPreferredSkills.length / preferredSkills.length) * 20;

    score = requiredScore + preferredScore;
  } else if (requiredSkills.length > 0) {
    score =
      (matchedRequiredSkills.length / requiredSkills.length) * 100;
  } else if (preferredSkills.length > 0) {
    score =
      (matchedPreferredSkills.length / preferredSkills.length) * 100;
  }

  const matchedSkills = [
    ...new Set([
      ...matchedRequiredSkills,
      ...matchedPreferredSkills,
    ]),
  ].map(labelOf);

  const missingSkills = [
    ...new Set([
      ...missingRequiredSkills,
      ...missingPreferredSkills,
    ]),
  ].map(labelOf);

  const matchPercentage = Math.round(score);

  const explanation = buildExplanation({
    hasSkillLists: requiredSkills.length + preferredSkills.length > 0,
    hasRequired: requiredSkills.length > 0,
    matched: matchedSkills,
    matchedRequired: matchedRequiredSkills.map(labelOf),
    missingRequired: missingRequiredSkills.map(labelOf),
    missingPreferred: missingPreferredSkills.map(labelOf),
  });

  return {
    matchPercentage,
    matchedSkills,
    missingSkills,
    explanation,
  };
};

// Retrieve the user's latest completed skill-gap analysis.
const getLatestSkillGap = async (userId) => {
  const skillGap = await SkillGap.findOne({
    where: {
      userId,
      status: "completed",
    },
    order: [["createdAt", "DESC"]],
  });

  if (!skillGap) {
    throw createError(
      "Complete a skill-gap analysis before generating career matches.",
      400
    );
  }

  return skillGap;
};

// Retrieve active opportunities.
const getActiveOpportunities = async () => {
  return Opportunity.findAll({
    where: {
      status: "active",
      [Op.or]: [
        { deadline: null },
        { deadline: { [Op.gte]: new Date() } },
      ],
    },
  });
};

// Remove old completed matches for opportunities that are no longer
// eligible for matching.
const removeStaleMatches = async (userId, activeOpportunityIds) => {
  const where = {
    userId,
    status: "completed",
  };

  if (activeOpportunityIds.length > 0) {
    where.opportunityId = {
      [Op.notIn]: activeOpportunityIds,
    };
  }

  await Matching.destroy({ where });
};

// Generate and save deterministic career matches.
export const generateCareerMatches = async (userId) => {
  const skillGap = await getLatestSkillGap(userId);

  const userSkills = normalizeSkills(
    skillGap.currentSkills || []
  );

  if (userSkills.length === 0) {
    throw createError(
      "No user skills were found. Update your skills or complete a new CV analysis.",
      400
    );
  }

  const opportunities = await getActiveOpportunities();

  const activeOpportunityIds = opportunities.map(
    (opportunity) => opportunity.id
  );

  // Remove matches that are no longer eligible.
  await removeStaleMatches(userId, activeOpportunityIds);

  if (opportunities.length === 0) {
    return [];
  }

  const results = [];

  for (const opportunity of opportunities) {
    const match = calculateMatch(userSkills, opportunity);

    const matchData = {
      userId,
      opportunityId: opportunity.id,
      matchPercentage: match.matchPercentage,
      matchedSkills: match.matchedSkills,
      missingSkills: match.missingSkills,
      explanation: match.explanation,
      status: "completed",
    };

    // Update an existing match or create a new one.
    const [savedMatch, created] = await Matching.findOrCreate({
      where: {
        userId,
        opportunityId: opportunity.id,
      },
      defaults: matchData,
    });

    if (!created) {
      await savedMatch.update(matchData);
    }

    results.push({
      ...savedMatch.toJSON(),
      ...describeMatch({
        matchPercentage: match.matchPercentage,
        targetJobTitle: skillGap.targetJobTitle,
        opportunityTitle: opportunity.title,
        workMode: opportunity.workMode,
        location: opportunity.location,
      }),
      opportunity: opportunity.toJSON(),
    });
  }

  // Return the strongest matches first.
  results.sort(
    (a, b) => b.matchPercentage - a.matchPercentage
  );

  return results;
};

// Retrieve previously saved matches for one user.
export const getUserCareerMatches = async (userId) => {
  const matches = await Matching.findAll({
    where: {
      userId,
      status: "completed",
    },
    include: [
      {
        model: Opportunity,
        as: "opportunity",
        required: true,
        where: {
          status: "active",
          [Op.or]: [
            { deadline: null },
            { deadline: { [Op.gte]: new Date() } },
          ],
        },
      },
    ],
    order: [["matchPercentage", "DESC"]],
  });

  // Relevance is worked out on each read, using the target role from the
  // latest completed analysis. All matches are still returned.
  const latestSkillGap = await SkillGap.findOne({
    where: { userId, status: "completed" },
    order: [["createdAt", "DESC"]],
  });

  return matches.map((savedMatch) => {
    const match = savedMatch.toJSON();

    return {
      ...match,
      ...describeMatch({
        matchPercentage: match.matchPercentage,
        targetJobTitle: latestSkillGap?.targetJobTitle,
        opportunityTitle: match.opportunity?.title,
        workMode: match.opportunity?.workMode,
        location: match.opportunity?.location,
      }),
    };
  });
};

// Retain the existing function name for compatibility with
// controllers that call generateAIMatches.
//
// Match percentages and skill comparisons are calculated by the
// deterministic matching algorithm, not generated by Gemini.
export const generateAIMatches = async (userId) => {
  const matches = await generateCareerMatches(userId);

  return {
    total_matches_found: matches.length,
    matches,
  };
};

export {
  calculateMatch,
  normalizeSkill,
  normalizeSkills,
};
