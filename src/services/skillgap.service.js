
import SkillGap, { SKILL_GAP_CAREER_STAGES } from "../models/skillgap.model.js";
import CV from "../models/cv.model.js";
import { refreshSkillBreakdown } from "../utils/skillBreakdown.js";

// =====================================================
// 1. COMMON HELPERS
// =====================================================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Validate skill arrays.
const validateSkills = (skills, fieldName) => {
  if (
    skills !== undefined &&
    (
      !Array.isArray(skills) ||
      !skills.every(
        (skill) =>
          typeof skill === "string" &&
          skill.trim().length > 0
      )
    )
  ) {
    throw createError(
      `${fieldName} must be an array of non-empty strings.`,
      400
    );
  }
};

// Normalize equivalent skill names for comparison.
const SKILL_ALIASES = {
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
};

const getSkillKey = (skill) => {
  const normalized = skill
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9+#]/g, "");

  return SKILL_ALIASES[normalized] || normalized;
};

// Calculate missing skills independently of the AI response.
const calculateMissingSkills = (
  currentSkills = [],
  requiredSkills = []
) => {
  const currentSkillKeys = new Set(
    currentSkills.map(getSkillKey)
  );

  return requiredSkills.filter(
    (skill) => !currentSkillKeys.has(getSkillKey(skill))
  );
};

// Validate and clean the optional industry and career stage.
const normalizeAnalysisContext = ({ industryFocus, careerStage }) => {
  let cleanIndustry = null;
  let cleanStage = null;

  if (industryFocus !== undefined && industryFocus !== null) {
    if (typeof industryFocus !== "string") {
      throw createError("industryFocus must be a string.", 400);
    }

    cleanIndustry = industryFocus.trim() || null;

    if (cleanIndustry && cleanIndustry.length > 255) {
      throw createError("industryFocus must be 255 characters or fewer.", 400);
    }
  }

  if (careerStage !== undefined && careerStage !== null) {
    if (!SKILL_GAP_CAREER_STAGES.includes(careerStage)) {
      throw createError(
        `careerStage must be one of: ${SKILL_GAP_CAREER_STAGES.join(", ")}.`,
        400
      );
    }

    cleanStage = careerStage;
  }

  return { industryFocus: cleanIndustry, careerStage: cleanStage };
};

// Check whether an optional CV exists and belongs to the user.
const verifyCVOwnership = async (cvId, userId) => {
  if (!cvId) {
    return;
  }

  const cv = await CV.findOne({
    where: {
      id: cvId,
      userId,
    },
  });

  if (!cv) {
    throw createError(
      "CV not found or you do not have permission to use it.",
      404
    );
  }
};

// =====================================================
// 2. CREATE SKILL GAP
// =====================================================

const createSkillGap = async (userId, skillGapData) => {
  const {
    cvId,
    targetJobTitle,
    currentSkills = [],
    requiredSkills = [],
  } = skillGapData;

  const analysisContext = normalizeAnalysisContext(skillGapData);

  if (
    typeof targetJobTitle !== "string" ||
    !targetJobTitle.trim()
  ) {
    throw createError(
      "Target job title is required.",
      400
    );
  }

  validateSkills(currentSkills, "currentSkills");
  validateSkills(requiredSkills, "requiredSkills");

  await verifyCVOwnership(cvId, userId);

  const skillGap = await SkillGap.create({
    userId,
    cvId: cvId || null,
    targetJobTitle: targetJobTitle.trim(),
    currentSkills,
    requiredSkills,
    missingSkills: [],
    analysisResult: null,
    industryFocus: analysisContext.industryFocus,
    careerStage: analysisContext.careerStage,
    status: "pending",
  });

  return skillGap;
};

// =====================================================
// 3. GET USER SKILL GAPS
// =====================================================

const getUserSkillGaps = async (userId) => {
  const skillGaps = await SkillGap.findAll({
    where: { userId },
    order: [["createdAt", "DESC"]],
  });

  return skillGaps;
};

// =====================================================
// 4. GET ONE SKILL GAP
// =====================================================

const getSkillGapById = async (skillGapId, userId) => {
  const skillGap = await SkillGap.findOne({
    where: {
      id: skillGapId,
      userId,
    },
  });

  return skillGap;
};

// =====================================================
// 5. UPDATE SKILL GAP
// =====================================================

const updateSkillGap = async (
  skillGapId,
  userId,
  updateData
) => {
  const skillGap = await getSkillGapById(
    skillGapId,
    userId
  );

  if (!skillGap) {
    return null;
  }

  // Only allow fields that users are supposed to edit.
  const allowedFields = [
    "targetJobTitle",
    "currentSkills",
    "requiredSkills",
    "cvId",
  ];

  const updates = {};

  for (const field of allowedFields) {
    if (Object.hasOwn(updateData, field)) {
      updates[field] = updateData[field];
    }
  }

  if (Object.hasOwn(updates, "targetJobTitle")) {
    if (
      typeof updates.targetJobTitle !== "string" ||
      !updates.targetJobTitle.trim()
    ) {
      throw createError(
        "Target job title is required.",
        400
      );
    }

    updates.targetJobTitle =
      updates.targetJobTitle.trim();
  }

  validateSkills(updates.currentSkills, "currentSkills");
  validateSkills(updates.requiredSkills, "requiredSkills");

  if (Object.hasOwn(updates, "cvId")) {
    await verifyCVOwnership(updates.cvId, userId);
    updates.cvId = updates.cvId || null;
  }

  // Changing the inputs invalidates the previous analysis.
  if (Object.keys(updates).length > 0) {
    await skillGap.update({
      ...updates,
      missingSkills: [],
      analysisResult: null,
      status: "pending",
    });
  }

  return skillGap;
};

// =====================================================
// 6. DELETE SKILL GAP
// =====================================================

const deleteSkillGap = async (skillGapId, userId) => {
  const skillGap = await getSkillGapById(
    skillGapId,
    userId
  );

  if (!skillGap) {
    return false;
  }

  await skillGap.destroy();

  return true;
};

// =====================================================
// 7. COMPLETE SKILL GAP ANALYSIS
// =====================================================

const completeSkillGapAnalysis = async (
  skillGapId,
  userId,
  analysisData
) => {
  const skillGap = await getSkillGapById(
    skillGapId,
    userId
  );

  if (!skillGap) {
    return null;
  }

  const {
    currentSkills,
    requiredSkills,
    analysisResult,
  } = analysisData;

  validateSkills(currentSkills, "currentSkills");
  validateSkills(requiredSkills, "requiredSkills");

  if (
    !Array.isArray(currentSkills) ||
    !Array.isArray(requiredSkills)
  ) {
    throw createError(
      "Current skills and required skills are required.",
      400
    );
  }

  if (
    analysisResult === undefined ||
    analysisResult === null ||
    typeof analysisResult !== "object" ||
    Array.isArray(analysisResult)
  ) {
    throw createError(
      "A valid completed analysis result is required.",
      400
    );
  }

  // Do not trust the missingSkills array supplied by callers.
  // Recalculate it using currentSkills and requiredSkills.
  const missingSkills = calculateMissingSkills(
    currentSkills,
    requiredSkills
  );

  // Keep the nested AI result consistent with the database columns.
  const correctedAnalysisResult = {
    ...analysisResult,
    identified_skills: currentSkills,
    required_skills: requiredSkills,
    skill_gaps: missingSkills,
  };

  await skillGap.update({
    currentSkills,
    requiredSkills,
    missingSkills,
    analysisResult: correctedAnalysisResult,
    status: "completed",
  });

  return skillGap;
};

// =====================================================
// 7b. REVIEW AND CORRECT THE SKILLS READ FROM THE CV
// =====================================================

const MAX_REVIEWED_SKILLS = 100;
const MAX_SKILL_NAME_LENGTH = 100;

// The user checks the skills found in their CV: removes wrong ones and adds
// missing ones. The gaps are recalculated with the same fixed comparison
// used everywhere else (no AI). Skills the user adds are recorded so they
// can be shown as "added by you".
const reviewSkillGapSkills = async (
  skillGapId,
  userId,
  { currentSkills } = {}
) => {
  const skillGap = await getSkillGapById(skillGapId, userId);

  if (!skillGap) {
    return null;
  }

  if (skillGap.status !== "completed") {
    throw createError(
      "Your CV analysis must be finished before you can review its skills.",
      409
    );
  }

  if (currentSkills === undefined) {
    throw createError("currentSkills is required.", 400);
  }

  validateSkills(currentSkills, "currentSkills");

  const seen = new Set();
  const cleanedSkills = [];

  for (const raw of currentSkills) {
    const name = raw.trim().replace(/\s+/g, " ");
    const key = getSkillKey(name);

    if (!key || seen.has(key)) continue;

    if (name.length > MAX_SKILL_NAME_LENGTH) {
      throw createError(
        `Each skill must be ${MAX_SKILL_NAME_LENGTH} characters or fewer.`,
        400
      );
    }

    seen.add(key);
    cleanedSkills.push(name);
  }

  if (cleanedSkills.length > MAX_REVIEWED_SKILLS) {
    throw createError(
      `You can list up to ${MAX_REVIEWED_SKILLS} skills.`,
      400
    );
  }

  const previousResult =
    skillGap.analysisResult &&
    typeof skillGap.analysisResult === "object" &&
    !Array.isArray(skillGap.analysisResult)
      ? skillGap.analysisResult
      : {};

  // Remember what the CV reading originally found, so a skill is marked
  // "added by you" only when it was not in that first list.
  const originalSkills = Array.isArray(
    previousResult.original_identified_skills
  )
    ? previousResult.original_identified_skills
    : skillGap.currentSkills || [];

  const originalKeys = new Set(originalSkills.map(getSkillKey));

  const userAddedSkills = cleanedSkills.filter(
    (skill) => !originalKeys.has(getSkillKey(skill))
  );

  const missingSkills = calculateMissingSkills(
    cleanedSkills,
    skillGap.requiredSkills || []
  );

  // Keep the importance labels, but drop partial and transferable entries
  // that no longer apply. Older analyses have no breakdown and get none.
  const refreshedBreakdown = refreshSkillBreakdown(
    previousResult.skill_breakdown,
    {
      currentSkills: cleanedSkills,
      requiredSkills: skillGap.requiredSkills || [],
      getKey: getSkillKey,
    }
  );

  // The roadmap was built from the earlier skills. When the skills really
  // changed, flag it so the pages can offer to update it. The flag lives in
  // the analysis JSON, so no database change is needed.
  const previousKeys = new Set(
    (skillGap.currentSkills || []).map(getSkillKey)
  );

  const skillsChanged =
    previousKeys.size !== seen.size ||
    [...seen].some((key) => !previousKeys.has(key));

  await skillGap.update({
    currentSkills: cleanedSkills,
    missingSkills,
    analysisResult: {
      ...previousResult,
      ...(skillsChanged ? { roadmap_outdated: true } : {}),
      ...(refreshedBreakdown ? { skill_breakdown: refreshedBreakdown } : {}),
      identified_skills: cleanedSkills,
      skill_gaps: missingSkills,
      original_identified_skills: originalSkills,
      user_added_skills: userAddedSkills,
      skills_reviewed_by_user: true,
    },
  });

  return skillGap;
};

// =====================================================
// 8. MARK ANALYSIS AS FAILED
// =====================================================

const failSkillGapAnalysis = async (
  skillGapId,
  userId
) => {
  const skillGap = await getSkillGapById(
    skillGapId,
    userId
  );

  if (!skillGap) {
    return null;
  }

  await skillGap.update({
    status: "failed",
  });

  return skillGap;
};

// =====================================================
// 9. EXPORT FUNCTIONS
// =====================================================

export {
  createSkillGap,
  getUserSkillGaps,
  getSkillGapById,
  updateSkillGap,
  deleteSkillGap,
  completeSkillGapAnalysis,
  reviewSkillGapSkills,
  failSkillGapAnalysis,
};
