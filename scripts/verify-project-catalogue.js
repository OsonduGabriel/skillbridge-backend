import sequelize from "../src/config/database.js";
import Project from "../src/models/project.model.js";
import Skill from "../src/models/skill.model.js";
import "../src/models/associations.model.js";

try {
    await sequelize.authenticate();

    const projects = await Project.findAll({
        where: { isActive: true },
        include: [{
            model: Skill,
            as: "skills",
            through: { attributes: ["isRequired"] },
        }],
        order: [["title", "ASC"]],
    });

    const solo = projects.filter(p => p.projectType === "solo").length;
    const team = projects.filter(p => p.projectType === "team").length;
    const linked = projects.filter(p => p.skills.length > 0).length;

    console.log("\n========== PROJECT CATALOGUE VERIFICATION ==========");
    console.log("Total active projects:", projects.length);
    console.log("Solo projects:", solo);
    console.log("Team projects:", team);
    console.log("Projects with linked skills:", linked);

    console.log("\nPROJECT DETAILS:");
    for (const project of projects) {
        console.log(
            `${project.title} | ${project.projectType} | ${project.difficulty} | Skills: ${project.skills.map(s => s.name).join(", ")}`
        );
    }

    console.log("====================================================\n");
} catch (error) {
    console.error("Verification failed:", error);
    process.exitCode = 1;
} finally {
    await sequelize.close();
}
