
import * as projectService from "../services/project.service.js";
import {
    successResponse,
    errorResponse,
} from "../utils/response.js";
import * as projectRecommendationService from "../services/project-recommendation.service.js";

export const createProject = async (req, res) => {
    const project = await projectService.createProject(req.body);

    return successResponse(
        res,
        201,
        "Project created successfully",
        project
    );
};

export const listProjects = async (req, res) => {
    const result = await projectService.listProjects({
        ...req.query,
        page: Number(req.query.page) || 1,
        limit: Number(req.query.limit) || 10,
    });

    return successResponse(
        res,
        200,
        "Projects retrieved successfully",
        result
    );
};

export const getProject = async (req, res) => {
    const project = await projectService.getProjectById(req.params.id);

    if (!project) {
        return errorResponse(res, 404, "Project not found");
    }

    return successResponse(
        res,
        200,
        "Project retrieved successfully",
        project
    );
};

export const updateProject = async (req, res) => {
    const project = await projectService.updateProject(
        req.params.id,
        req.body
    );

    return successResponse(
        res,
        200,
        "Project updated successfully",
        project
    );
};

export const deleteProject = async (req, res) => {
    await projectService.deleteProject(req.params.id);

    return successResponse(
        res,
        200,
        "Project deactivated successfully",
        null
    );
};

export const getProjectRecommendations = async (req, res) => {
    const result =
        await projectRecommendationService.getProjectRecommendations(
            req.user.id
        );

    return successResponse(
        res,
        200,
        "Project recommendations retrieved successfully",
        result
    );
};