
import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const ProjectSkill = sequelize.define(
    "ProjectSkill",
    {
        projectId: {
            type: DataTypes.UUID,
            allowNull: false,
            primaryKey: true,
            references: {
                model: "projects",
                key: "id",
            },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
        },

        skillId: {
            type: DataTypes.INTEGER,
            allowNull: false,
            primaryKey: true,
            references: {
                model: "skills",
                key: "id",
            },
            onUpdate: "CASCADE",
            onDelete: "CASCADE",
        },

        isRequired: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true,
        },
    },
    {
        tableName: "project_skills",
        timestamps: true,
        underscored: true,
        indexes: [
            { fields: ["skill_id"] },
        ],
    }
);

export default ProjectSkill;
