
const projectSchema = {
    ProjectSkillReference: {
        type: "object",
        properties: {
            id: {
                type: "integer",
                readOnly: true,
            },
            name: {
                type: "string",
            },
            description: {
                type: "string",
                nullable: true,
            },
            category: {
                type: "string",
                enum: [
                    "technical",
                    "professional",
                    "industry",
                    "transferable",
                ],
            },
            ProjectSkill: {
                type: "object",
                properties: {
                    isRequired: {
                        type: "boolean",
                        example: true,
                    },
                },
            },
        },
    },

    Project: {
        type: "object",
        properties: {
            id: {
                type: "string",
                format: "uuid",
                readOnly: true,
            },
            title: {
                type: "string",
                maxLength: 200,
            },
            description: {
                type: "string",
            },
            careerField: {
                type: "string",
                maxLength: 150,
            },
            category: {
                type: "string",
                maxLength: 100,
                nullable: true,
            },
            projectType: {
                type: "string",
                enum: ["solo", "team"],
                default: "solo",
            },
            difficulty: {
                type: "string",
                enum: ["beginner", "intermediate", "advanced"],
                default: "beginner",
            },
            estimatedHours: {
                type: "integer",
                minimum: 1,
            },
            instructions: {
                type: "string",
                nullable: true,
            },
            deliverables: {
                type: "array",
                items: {
                    type: "string",
                },
                example: [
                    "A cleaned dataset",
                    "An interactive dashboard",
                    "A project documentation file",
                ],
            },
            isActive: {
                type: "boolean",
                default: true,
            },
            skills: {
                type: "array",
                items: {
                    $ref: "#/components/schemas/ProjectSkillReference",
                },
            },
            createdAt: {
                type: "string",
                format: "date-time",
                readOnly: true,
            },
            updatedAt: {
                type: "string",
                format: "date-time",
                readOnly: true,
            },
        },
        required: [
            "id",
            "title",
            "description",
            "careerField",
            "projectType",
            "difficulty",
            "estimatedHours",
            "deliverables",
            "isActive",
            "createdAt",
            "updatedAt",
        ],
    },

    CreateProjectRequest: {
        type: "object",
        required: [
            "title",
            "description",
            "careerField",
            "estimatedHours",
        ],
        properties: {
            title: {
                type: "string",
                maxLength: 200,
            },
            description: {
                type: "string",
            },
            careerField: {
                type: "string",
                maxLength: 150,
                example: "Data & Artificial Intelligence",
            },
            category: {
                type: "string",
                maxLength: 100,
                nullable: true,
            },
            projectType: {
                type: "string",
                enum: ["solo", "team"],
                default: "solo",
            },
            difficulty: {
                type: "string",
                enum: ["beginner", "intermediate", "advanced"],
                default: "beginner",
            },
            estimatedHours: {
                type: "integer",
                minimum: 1,
                example: 20,
            },
            instructions: {
                type: "string",
                nullable: true,
            },
            deliverables: {
                type: "array",
                items: {
                    type: "string",
                },
            },
            skillIds: {
                type: "array",
                description: "IDs of existing active skills associated with this project.",
                items: {
                    type: "integer",
                    minimum: 1,
                },
                example: [1, 2, 3],
            },
        },
        additionalProperties: false,
    },

    UpdateProjectRequest: {
        type: "object",
        description:
            "Only supplied fields are updated. Supply skillIds to replace the project's associated skills.",
        minProperties: 1,
        properties: {
            title: {
                type: "string",
                maxLength: 200,
            },
            description: {
                type: "string",
            },
            careerField: {
                type: "string",
                maxLength: 150,
            },
            category: {
                type: "string",
                maxLength: 100,
                nullable: true,
            },
            projectType: {
                type: "string",
                enum: ["solo", "team"],
            },
            difficulty: {
                type: "string",
                enum: ["beginner", "intermediate", "advanced"],
            },
            estimatedHours: {
                type: "integer",
                minimum: 1,
            },
            instructions: {
                type: "string",
                nullable: true,
            },
            deliverables: {
                type: "array",
                items: {
                    type: "string",
                },
            },
            skillIds: {
                type: "array",
                items: {
                    type: "integer",
                    minimum: 1,
                },
            },
        },
        additionalProperties: false,
    },

    ProjectResponse: {
        type: "object",
        required: ["success", "message", "data"],
        properties: {
            success: {
                type: "boolean",
                example: true,
            },
            message: {
                type: "string",
            },
            data: {
                $ref: "#/components/schemas/Project",
            },
        },
    },

    ProjectListResponse: {
        type: "object",
        required: ["success", "message", "data"],
        properties: {
            success: {
                type: "boolean",
                example: true,
            },
            message: {
                type: "string",
            },
            data: {
                type: "object",
                required: ["items", "pagination"],
                properties: {
                    items: {
                        type: "array",
                        items: {
                            $ref: "#/components/schemas/Project",
                        },
                    },
                    pagination: {
                        type: "object",
                        required: ["page", "limit", "total", "totalPages"],
                        properties: {
                            page: {
                                type: "integer",
                            },
                            limit: {
                                type: "integer",
                            },
                            total: {
                                type: "integer",
                            },
                            totalPages: {
                                type: "integer",
                            },
                        },
                    },
                },
            },
        },
    },

    ProjectDeleteResponse: {
        type: "object",
        required: ["success", "message", "data"],
        properties: {
            success: {
                type: "boolean",
                example: true,
            },
            message: {
                type: "string",
                example: "Project deactivated successfully",
            },
            data: {
                type: "object",
                nullable: true,
                example: null,
            },
        },
    },
};

export default projectSchema;
