// Show the skills AI reads from imported jobs, next to the current ones.
// Read-only: this script does not save anything to the database.
//
// Usage: node scripts/preview-opportunity-skills.js --limit=5

import "dotenv/config";
import sequelize from "../src/config/database.js";
import Opportunity from "../src/models/opportunity.model.js";
import { analyzeOpportunityWithAI } from "../src/services/ai.service.js";

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;
const PAUSE_MS = 5000;

const readLimit = (args) => {
  const match = args.join(" ").match(/(?:--limit[= ])?(\d+)/);
  const value = match ? Number(match[1]) : DEFAULT_LIMIT;

  return Math.min(Math.max(value, 1), MAX_LIMIT);
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const list = (skills) => (skills?.length ? skills.join(", ") : "(none)");

const printSkills = (label, skills) => {
  console.log(`  AI ${label}: ${list(skills.map((skill) => skill.name))}`);

  for (const skill of skills) {
    console.log(`     - ${skill.name}: "${skill.quote}"`);
  }
};

try {
  await sequelize.authenticate();

  const opportunities = await Opportunity.findAll({
    where: { source: "aggregated", status: "active" },
    attributes: ["title", "company", "description", "sourceName", "requiredSkills"],
    order: [["createdAt", "DESC"]],
    limit: readLimit(process.argv.slice(2)),
  });

  if (!opportunities.length) {
    console.log("No active imported jobs were found.");
  }

  let failuresInARow = 0;

  for (const [index, job] of opportunities.entries()) {
    if (index > 0) await sleep(PAUSE_MS);

    console.log(`\n[${index + 1}/${opportunities.length}] ${job.title} | ${job.company} | ${job.sourceName}`);
    console.log(`  Current skills: ${list(job.requiredSkills)}`);

    try {
      const result = await analyzeOpportunityWithAI({
        title: job.title,
        description: job.description,
      });

      failuresInARow = 0;
      printSkills("required", result.required);
      printSkills("preferred", result.preferred);

      for (const item of result.rejected) {
        console.log(`  Rejected: ${item.name} (${item.reason})`);
      }
    } catch (error) {
      failuresInARow += 1;
      console.log(`  Could not analyse this job: ${error.message}`);

      // 503: Gemini is busy or the usage limit is reached. 500: setup problem.
      if ([500, 503].includes(error.statusCode) || failuresInARow >= 2) {
        console.log("\nStopped early. Try again later.");
        process.exitCode = 1;
        break;
      }
    }
  }

  console.log("\nPreview finished. Nothing was saved to the database.");
} catch (error) {
  console.error(`Preview failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
