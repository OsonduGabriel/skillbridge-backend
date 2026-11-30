
import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

export const PROJECT_TYPES = ["solo", "team"];

export const PROJECT_DIFFICULTIES = [
    "beginner",
    "intermediate",
    "advanced",
];

const Project = sequelize.define(
    "Project",
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
        },

        title: {
            type: DataTypes.STRING(200),
            allowNull: false,
            validate: {
                notEmpty: true,
                len: [1, 200],
            },
        },

        description: {
            type: DataTypes.TEXT,
            allowNull: false,
            validate: {
                notEmpty: true,
            },
        },

        careerField: {
            type: DataTypes.STRING(150),
            allowNull: false,
        },

        category: {
            type: DataTypes.STRING(100),
            allowNull: true,
        },

        projectType: {
            type: DataTypes.ENUM(...PROJECT_TYPES),
            allowNull: false,
            defaultValue: "solo",
        },

        difficulty: {
            type: DataTypes.ENUM(...PROJECT_DIFFICULTIES),
            allowNull: false,
            defaultValue: "beginner",
        },

        estimatedHours: {
            type: DataTypes.INTEGER,
            allowNull: false,
            validate: {
                min: 1,
            },
        },

        instructions: {
            type: DataTypes.TEXT,
            allowNull: true,
        },

        deliverables: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: [],
            validate: {
                isArray(value) {
                    if (!Array.isArray(value)) {
                        throw new Error("Deliverables must be an array.");
                    }

                    if (
                        value.some(
                            (item) =>
                                typeof item !== "string" || !item.trim()
                        )
                    ) {
                        throw new Error(
                            "Every deliverable must be a non-empty string."
                        );
                    }
                },
            },
        },

        isActive: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true,
        },
    },
    {
        tableName: "projects",
        timestamps: true,
        indexes: [
            { fields: ["careerField"] },
            { fields: ["projectType"] },
            { fields: ["difficulty"] },
            { fields: ["isActive"] },
        ],
    }
);

export default Project;
