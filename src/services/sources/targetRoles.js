// Target roles of SkillBridge users, used to search external job sources.
// Only job titles are used. No personal data is sent to any provider.

// Distinct target roles of users' completed analyses.
export const loadTargetRolesFromDatabase = async () => {
  const { default: SkillGap } = await import(
    "../../models/skillgap.model.js"
  );

  const rows = await SkillGap.findAll({
    attributes: ["targetJobTitle"],
    where: { status: "completed" },
    order: [["createdAt", "DESC"]],
    limit: 500,
    raw: true,
  });

  return rows.map((row) => row.targetJobTitle);
};

export const uniqueRoles = (roles) => {
  const seen = new Set();
  const result = [];

  for (const role of roles) {
    if (typeof role !== "string") continue;

    const cleaned = role.replace(/\s+/g, " ").trim();
    const key = cleaned.toLowerCase();

    if (cleaned.length < 2 || cleaned.length > 100) continue;
    if (seen.has(key)) continue;

    seen.add(key);
    result.push(cleaned);
  }

  return result;
};
