
import { body, param, query } from "express-validator";

import {
    PROJECT_TYPES,
    PROJECT_DIFFICULTIES,
} from "../models/project.model.js";

export const createProjectRules = [
    body("title")
        .trim()
        .notEmpty()
        .withMessage("Project title is required")
        .isLength({ max: 200 }),

    body("description")
        .trim()
        .notEmpty()
        .withMessage("Project description is required"),

    body("careerField")
        .trim()
        .notEmpty()
        .withMessage("Career field is required")
        .isLength({ max: 150 }),

    body("category").optional().trim().isLength({ max: 100 }),

    body("projectType")
        .optional()
        .isIn(PROJECT_TYPES)
        .withMessage(`Project type must be one of: ${PROJECT_TYPES.join(", ")}`),

    body("difficulty")
        .optional()
        .isIn(PROJECT_DIFFICULTIES)
        .withMessage(
            `Difficulty must be one of: ${PROJECT_DIFFICULTIES.join(", ")}`,
        ),

    body("estimatedHours")
        .isInt({ min: 1 })
        .withMessage("Estimated hours must be a positive integer"),

    body("instructions").optional().trim(),

    body("deliverables").optional().isArray(),

    body("deliverables.*")
        .optional()
        .isString()
        .trim()
        .notEmpty(),

    body("skillIds").optional().isArray(),

    body("skillIds.*")
        .optional()
        .isInt({ min: 1 })
        .withMessage("Every skill ID must be a positive integer"),
];

export const listProjectRules = [
    query("page").optional().isInt({ min: 1 }),
    query("limit").optional().isInt({ min: 1, max: 50 }),
    query("careerField").optional().trim().notEmpty(),
    query("projectType").optional().isIn(PROJECT_TYPES),
    query("difficulty").optional().isIn(PROJECT_DIFFICULTIES),
    query("skill").optional().trim().notEmpty(),
];

export const projectIdRules = [
    param("id").isUUID().withMessage("Invalid project ID"),
];

export const updateProjectRules = [
    ...projectIdRules,

    body().custom((value) => {
        if (!value || Object.keys(value).length === 0) {
            throw new Error("Provide at least one field to update");
        }

        return true;
    }),

    body("title").optional().trim().notEmpty().isLength({ max: 200 }),
    body("description").optional().trim().notEmpty(),
    body("careerField").optional().trim().notEmpty().isLength({ max: 150 }),
    body("category").optional({ nullable: true }).trim().isLength({ max: 100 }),
    body("projectType").optional().isIn(PROJECT_TYPES),
    body("difficulty").optional().isIn(PROJECT_DIFFICULTIES),
    body("estimatedHours").optional().isInt({ min: 1 }),
    body("instructions").optional({ nullable: true }).trim(),

    body("deliverables").optional().isArray(),

    body("deliverables.*")
        .optional()
        .isString()
        .trim()
        .notEmpty(),

    body("skillIds").optional().isArray(),

    body("skillIds.*")
        .optional()
        .isInt({ min: 1 }),
];
