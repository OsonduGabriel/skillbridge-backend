
/**
 * PROJECT ROUTES DOCUMENTATION
 *
 * Base path: /api/v1/projects
 *
 * All routes require JWT authentication.
 * Creating, updating, and deactivating projects require admin access.
 *
 * @swagger
 * tags:
 *   - name: Projects
 *     description: Practical solo and team-based project catalogue
 */

/**
 * @swagger
 * /api/v1/projects:
 *   get:
 *     summary: List practical projects
 *     description: Retrieve active projects with optional search, career field, project type, difficulty, skill, and pagination filters.
 *     tags:
 *       - Projects
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *         description: Search project titles and descriptions.
 *       - in: query
 *         name: careerField
 *         schema:
 *           type: string
 *         description: Filter by career field.
 *       - in: query
 *         name: projectType
 *         schema:
 *           type: string
 *           enum: [solo, team]
 *       - in: query
 *         name: difficulty
 *         schema:
 *           type: string
 *           enum: [beginner, intermediate, advanced]
 *       - in: query
 *         name: skill
 *         schema:
 *           type: string
 *         description: Filter projects by an associated skill name.
 *     responses:
 *       200:
 *         description: Projects retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ProjectListResponse'
 *       400:
 *         description: Invalid query parameters.
 *       401:
 *         description: Authentication required.
 *
 *   post:
 *     summary: Create a practical project
 *     description: Add a solo or team-based project to the catalogue. Admin access is required.
 *     tags:
 *       - Projects
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateProjectRequest'
 *     responses:
 *       201:
 *         description: Project created successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ProjectResponse'
 *       400:
 *         description: Invalid project data or skill IDs.
 *       401:
 *         description: Authentication required.
 *       403:
 *         description: Admin access required.
 */

/**
 * @swagger
 * /api/v1/projects/{id}:
 *   get:
 *     summary: Get a project by ID
 *     description: Retrieve an active project and its associated skills.
 *     tags:
 *       - Projects
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: UUID of the project.
 *     responses:
 *       200:
 *         description: Project retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ProjectResponse'
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Project not found.
 *
 *   patch:
 *     summary: Update a project
 *     description: Update project details or replace its associated skills. Admin access is required.
 *     tags:
 *       - Projects
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: UUID of the project.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateProjectRequest'
 *     responses:
 *       200:
 *         description: Project updated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ProjectResponse'
 *       400:
 *         description: Invalid project ID or update data.
 *       401:
 *         description: Authentication required.
 *       403:
 *         description: Admin access required.
 *       404:
 *         description: Project not found.
 *
 *   delete:
 *     summary: Deactivate a project
 *     description: Soft-delete a project by marking it inactive. Admin access is required.
 *     tags:
 *       - Projects
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: UUID of the project.
 *     responses:
 *       200:
 *         description: Project deactivated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ProjectDeleteResponse'
 *       401:
 *         description: Authentication required.
 *       403:
 *         description: Admin access required.
 *       404:
 *         description: Project not found.
 */

/**
 * @swagger
 * /api/v1/projects/recommendations:
 *   get:
 *     summary: Get personalized project recommendations
 *     description: Recommend practical projects based on the authenticated user's latest completed skill-gap analysis, current skills, career goal, and career stage.
 *     tags:
 *       - Projects
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Project recommendations retrieved successfully.
 *       400:
 *         description: No completed skill-gap analysis or current skills found.
 *       401:
 *         description: Authentication required.
 */

/**
 * @swagger
 * /api/v1/projects/recommendations:
 *   get:
 *     summary: Get personalized project recommendations
 *     description: Recommend practical projects based on the authenticated user's latest completed skill-gap analysis, current skills, career goal, and career stage.
 *     tags:
 *       - Projects
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Project recommendations retrieved successfully.
 *       400:
 *         description: No completed skill-gap analysis or current skills found.
 *       401:
 *         description: Authentication required.
 */

import { Router } from "express";

import * as controller from "../controllers/project.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate } from "../middleware/validation.middleware.js";

import {
    createProjectRules,
    listProjectRules,
    projectIdRules,
    updateProjectRules,
} from "../validators/project.validator.js";

const router = Router();

router.get(
    "/",
    protect,
    listProjectRules,
    validate,
    controller.listProjects,
);

router.get(
    "/recommendations",
    protect,
    controller.getProjectRecommendations,
);

router.get(
    "/:id",
    protect,
    projectIdRules,
    validate,
    controller.getProject,
);

router.post(
    "/",
    protect,
    authorize("admin"),
    createProjectRules,
    validate,
    controller.createProject,
);

router.patch(
    "/:id",
    protect,
    authorize("admin"),
    updateProjectRules,
    validate,
    controller.updateProject,
);

router.delete(
    "/:id",
    protect,
    authorize("admin"),
    projectIdRules,
    validate,
    controller.deleteProject,
);

export default router;
