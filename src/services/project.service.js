
import { Op } from "sequelize";

import sequelize from "../config/database.js";
import Project from "../models/project.model.js";
import Skill from "../models/skill.model.js";

const httpError = (statusCode, message) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const normalizeSkillIds = (skillIds = []) => {
    if (!Array.isArray(skillIds)) {
        throw httpError(400, "Skill IDs must be an array");
    }

    const normalized = [...new Set(skillIds.map(Number))];

    if (normalized.some((id) => !Number.isInteger(id) || id < 1)) {
        throw httpError(400, "Every skill ID must be a positive integer");
    }

    return normalized;
};

const validateSkills = async (skillIds, transaction) => {
    if (skillIds.length === 0) return;

    const skills = await Skill.findAll({
        where: {
            id: { [Op.in]: skillIds },
            isActive: true,
        },
        attributes: ["id"],
        transaction,
    });

    if (skills.length !== skillIds.length) {
        throw httpError(400, "One or more skill IDs are invalid or inactive");
    }
};

const projectInclude = [
    {
        model: Skill,
        as: "skills",
        attributes: ["id", "name", "description", "category"],
        through: {
            attributes: ["isRequired"],
        },
    },
];

export const createProject = async (payload) => {
    const transaction = await sequelize.transaction();

    try {
        const {
            skillIds = [],
            ...projectData
        } = payload;

        const normalizedSkillIds = normalizeSkillIds(skillIds);

        await validateSkills(normalizedSkillIds, transaction);

        const project = await Project.create(projectData, {
            transaction,
        });

        if (normalizedSkillIds.length > 0) {
            await project.setSkills(normalizedSkillIds, {
                transaction,
            });
        }

        const result = await Project.findByPk(project.id, {
            include: projectInclude,
            transaction,
        });

        await transaction.commit();

        return result;
    } catch (error) {
        if (!transaction.finished) {
            await transaction.rollback();
        }

        throw error;
    }
};

export const listProjects = async ({
    page = 1,
    limit = 10,
    q,
    careerField,
    projectType,
    difficulty,
    skill,
} = {}) => {
    const currentPage = Math.max(Number(page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(limit) || 10, 1), 50);

    const where = {
        isActive: true,
    };

    if (q) {
        where[Op.or] = [
            { title: { [Op.iLike]: `%${q}%` } },
            { description: { [Op.iLike]: `%${q}%` } },
        ];
    }

    if (careerField) {
        where.careerField = {
            [Op.iLike]: `%${careerField}%`,
        };
    }

    if (projectType) where.projectType = projectType;
    if (difficulty) where.difficulty = difficulty;

    const include = [
        {
            model: Skill,
            as: "skills",
            attributes: ["id", "name", "category"],
            through: {
                attributes: ["isRequired"],
            },
            ...(skill
                ? {
                    where: {
                        name: { [Op.iLike]: `%${skill}%` },
                    },
                    required: true,
                }
                : {}),
        },
    ];

    const { count, rows } = await Project.findAndCountAll({
        where,
        include,
        distinct: true,
        limit: pageSize,
        offset: (currentPage - 1) * pageSize,
        order: [["createdAt", "DESC"]],
    });

    return {
        items: rows,
        pagination: {
            total: count,
            page: currentPage,
            limit: pageSize,
            totalPages: Math.ceil(count / pageSize),
        },
    };
};

export const getProjectById = async (id) => {
    return Project.findOne({
        where: {
            id,
            isActive: true,
        },
        include: projectInclude,
    });
};

export const updateProject = async (id, payload) => {
    const transaction = await sequelize.transaction();

    try {
        const project = await Project.findByPk(id, {
            transaction,
        });

        if (!project || !project.isActive) {
            throw httpError(404, "Project not found");
        }

        const {
            skillIds,
            ...projectData
        } = payload;

        await project.update(projectData, {
            transaction,
        });

        if (skillIds !== undefined) {
            const normalizedSkillIds = normalizeSkillIds(skillIds);

            await validateSkills(normalizedSkillIds, transaction);

            await project.setSkills(normalizedSkillIds, {
                transaction,
            });
        }

        const result = await Project.findByPk(id, {
            include: projectInclude,
            transaction,
        });

        await transaction.commit();

        return result;
    } catch (error) {
        if (!transaction.finished) {
            await transaction.rollback();
        }

        throw error;
    }
};

export const deleteProject = async (id) => {
    const project = await Project.findByPk(id);

    if (!project || !project.isActive) {
        throw httpError(404, "Project not found");
    }

    await project.update({
        isActive: false,
    });

    return project;
};
