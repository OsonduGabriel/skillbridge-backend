import "../models/associations.model.js";

import Project from "../models/project.model.js";
import SkillGap from "../models/skillgap.model.js";

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const normalizeSkill = (value) => {
    if (typeof value !== "string") return "";

    const normalized = value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9+#]/g, "");

    const aliases = {
        express: "expressjs",
        expressjs: "expressjs",
        node: "nodejs",
        nodejs: "nodejs",
        js: "javascript",
        javascript: "javascript",
        postgres: "postgresql",
        postgresql: "postgresql",
        restapis: "restapi",
        restfulapi: "restapi",
        restfulapis: "restapi",
        restapidesign: "restapi",
    };

    return aliases[normalized] || normalized;
};

const normalizeSkills = (skills = []) =>
    new Set(
        (Array.isArray(skills) ? skills : [])
            .map(normalizeSkill)
            .filter(Boolean)
    );

const getCareerRelevanceScore = (project, skillGap) => {
    const context = [
        skillGap.targetJobTitle,
        skillGap.industryFocus,
    ].filter(Boolean).join(" ").toLowerCase();

    if (!context.trim()) return 60;

    const projectContext = [
        project.careerField,
        project.category,
        project.title,
    ].filter(Boolean).join(" ").toLowerCase();

    const targetTokens = context.match(/[a-z0-9]+/g) || [];
    const projectTokens = new Set(
        projectContext.match(/[a-z0-9]+/g) || []
    );

    const meaningfulTokens = targetTokens.filter(
        (token) => token.length > 2
    );

    const overlap = meaningfulTokens.filter(
        (token) => projectTokens.has(token)
    ).length;

    const technologyRole =
        /\b(backend|frontend|fullstack|developer|software|engineer|programmer|technology)\b/i
            .test(context);

    const technologyProject =
        /\b(technology|software|development|api)\b/i
            .test(projectContext);

    if (technologyRole && technologyProject) return 100;

    if (meaningfulTokens.length === 0) return 60;

    if (overlap > 0) {
        return Math.round(
            50 + (overlap / meaningfulTokens.length) * 50
        );
    }

    return 35;
};

const getDifficultyScore = (difficulty, careerStage) => {
    const scores = {
        Student: {
            beginner: 100,
            intermediate: 70,
            advanced: 40,
        },
        Entry: {
            beginner: 85,
            intermediate: 100,
            advanced: 65,
        },
        Mid: {
            beginner: 50,
            intermediate: 90,
            advanced: 100,
        },
        Senior: {
            beginner: 30,
            intermediate: 65,
            advanced: 100,
        },
        Pivot: {
            beginner: 100,
            intermediate: 80,
            advanced: 45,
        },
    };

    return scores[careerStage]?.[difficulty] ?? 70;
};

const calculateProjectRecommendation = (
    project,
    userSkills,
    skillGap
) => {
    const requiredSkills = [];
    const optionalSkills = [];

    for (const skill of project.skills || []) {
        const isRequired =
            skill.ProjectSkill?.isRequired !== false;

        if (isRequired) {
            requiredSkills.push(skill);
        } else {
            optionalSkills.push(skill);
        }
    }

    const matchedRequired = requiredSkills.filter(
        (skill) => userSkills.has(normalizeSkill(skill.name))
    );

    const matchedOptional = optionalSkills.filter(
        (skill) => userSkills.has(normalizeSkill(skill.name))
    );

    const missingRequired = requiredSkills.filter(
        (skill) => !userSkills.has(normalizeSkill(skill.name))
    );

    const missingOptional = optionalSkills.filter(
        (skill) => !userSkills.has(normalizeSkill(skill.name))
    );

    let skillScore = 0;

    if (requiredSkills.length > 0 && optionalSkills.length > 0) {
        const requiredScore =
            (matchedRequired.length / requiredSkills.length) * 80;

        const optionalScore =
            (matchedOptional.length / optionalSkills.length) * 20;

        skillScore = requiredScore + optionalScore;
    } else if (requiredSkills.length > 0) {
        skillScore =
            (matchedRequired.length / requiredSkills.length) * 100;
    } else if (optionalSkills.length > 0) {
        skillScore =
            (matchedOptional.length / optionalSkills.length) * 100;
    }

    const careerScore = getCareerRelevanceScore(project, skillGap);

    const difficultyScore = getDifficultyScore(
        project.difficulty,
        skillGap.careerStage
    );

    const matchPercentage = Math.round(
        skillScore * 0.7 +
        careerScore * 0.2 +
        difficultyScore * 0.1
    );

    const matchedSkills = [
        ...matchedRequired,
        ...matchedOptional,
    ].map((skill) => skill.name);

    const missingRequiredSkills = missingRequired.map(
        (skill) => skill.name
    );

    const missingOptionalSkills = missingOptional.map(
        (skill) => skill.name
    );

    const developmentSkills = [
        ...missingRequiredSkills,
        ...missingOptionalSkills,
    ];

    const explanationParts = [];

    explanationParts.push(
        `You already have ${matchedRequired.length} of ${requiredSkills.length} required skills for this project.`
    );

    if (developmentSkills.length > 0) {
        explanationParts.push(
            `You can develop ${developmentSkills.join(", ")} by working on this project.`
        );
    } else {
        explanationParts.push(
            "You already have all the skills linked to this project."
        );
    }

    return {
        ...project.toJSON(),
        recommendation: {
            matchPercentage,
            matchLevel:
                matchPercentage >= 80
                    ? "excellent"
                    : matchPercentage >= 60
                        ? "good"
                        : "growth_opportunity",
            matchedSkills,
            missingRequiredSkills,
            missingOptionalSkills,
            developmentSkills,
            skillScore: Math.round(skillScore),
            careerRelevanceScore: careerScore,
            difficultyScore,
            explanation: explanationParts.join(" "),
        },
    };
};

export const getProjectRecommendations = async (userId) => {
    const skillGap = await SkillGap.findOne({
        where: {
            userId,
            status: "completed",
        },
        order: [["createdAt", "DESC"]],
    });

    if (!skillGap) {
        throw createError(
            "Complete a skill-gap analysis before requesting project recommendations.",
            400
        );
    }

    const userSkills = normalizeSkills(
        skillGap.currentSkills || []
    );

    if (userSkills.size === 0) {
        throw createError(
            "No current skills were found. Update your skills or complete a new CV analysis.",
            400
        );
    }

    const projects = await Project.findAll({
        where: {
            isActive: true,
        },
        include: [
            {
                association: "skills",
                attributes: ["id", "name", "description", "category"],
                through: {
                    attributes: ["isRequired"],
                },
                required: true,
            },
        ],
    });

    const recommendations = projects.map((project) =>
        calculateProjectRecommendation(
            project,
            userSkills,
            skillGap
        )
    );

    recommendations.sort(
        (a, b) =>
            b.recommendation.matchPercentage -
            a.recommendation.matchPercentage
    );

    return {
        profile: {
            targetJobTitle: skillGap.targetJobTitle,
            industryFocus: skillGap.industryFocus,
            careerStage: skillGap.careerStage,
        },
        total: recommendations.length,
        recommendations,
    };
};
