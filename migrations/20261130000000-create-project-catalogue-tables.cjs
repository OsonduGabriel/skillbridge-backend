
"use strict";

module.exports = {
    async up(queryInterface, Sequelize) {
        // Create the projects catalogue.
        await queryInterface.createTable("projects", {
            id: {
                type: Sequelize.UUID,
                allowNull: false,
                primaryKey: true,
            },

            title: {
                type: Sequelize.STRING(200),
                allowNull: false,
            },

            description: {
                type: Sequelize.TEXT,
                allowNull: false,
            },

            careerField: {
                type: Sequelize.STRING(150),
                allowNull: false,
            },

            category: {
                type: Sequelize.STRING(100),
                allowNull: true,
            },

            projectType: {
                type: Sequelize.ENUM("solo", "team"),
                allowNull: false,
                defaultValue: "solo",
            },

            difficulty: {
                type: Sequelize.ENUM(
                    "beginner",
                    "intermediate",
                    "advanced"
                ),
                allowNull: false,
                defaultValue: "beginner",
            },

            estimatedHours: {
                type: Sequelize.INTEGER,
                allowNull: false,
            },

            instructions: {
                type: Sequelize.TEXT,
                allowNull: true,
            },

            deliverables: {
                type: Sequelize.JSONB,
                allowNull: false,
                defaultValue: Sequelize.literal("'[]'::jsonb"),
            },

            isActive: {
                type: Sequelize.BOOLEAN,
                allowNull: false,
                defaultValue: true,
            },

            createdAt: {
                type: Sequelize.DATE,
                allowNull: false,
            },

            updatedAt: {
                type: Sequelize.DATE,
                allowNull: false,
            },
        });

        // Create the project-to-skill mapping table.
        await queryInterface.createTable("project_skills", {
            project_id: {
                type: Sequelize.UUID,
                allowNull: false,
                primaryKey: true,
                references: {
                    model: "projects",
                    key: "id",
                },
                onUpdate: "CASCADE",
                onDelete: "CASCADE",
            },

            skill_id: {
                type: Sequelize.INTEGER,
                allowNull: false,
                primaryKey: true,
                references: {
                    model: "skills",
                    key: "id",
                },
                onUpdate: "CASCADE",
                onDelete: "CASCADE",
            },

            is_required: {
                type: Sequelize.BOOLEAN,
                allowNull: false,
                defaultValue: true,
            },

            created_at: {
                type: Sequelize.DATE,
                allowNull: false,
            },

            updated_at: {
                type: Sequelize.DATE,
                allowNull: false,
            },
        });

        // Add project catalogue indexes.
        await queryInterface.addIndex(
            "projects",
            ["careerField"]
        );

        await queryInterface.addIndex(
            "projects",
            ["projectType"]
        );

        await queryInterface.addIndex(
            "projects",
            ["difficulty"]
        );

        await queryInterface.addIndex(
            "projects",
            ["isActive"]
        );

        await queryInterface.addIndex(
            "project_skills",
            ["skill_id"]
        );
    },

    async down(queryInterface) {
        // Remove dependent table before its referenced table.
        await queryInterface.dropTable("project_skills");
        await queryInterface.dropTable("projects");

        // Remove PostgreSQL ENUM types.
        await queryInterface.sequelize.query(
            'DROP TYPE IF EXISTS "enum_projects_projectType";'
        );

        await queryInterface.sequelize.query(
            'DROP TYPE IF EXISTS "enum_projects_difficulty";'
        );
    },
};
