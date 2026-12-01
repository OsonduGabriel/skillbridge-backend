// Run: node --experimental-test-module-mocks --test tests/careerPathDiscovery.test.js
// The career-path review suggests 3-4 paths from the CV alone: a role the
// user typed elsewhere is never sent to the AI.
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const state = { prompts: [], reply: null };

class FakeGoogleGenAI {
  constructor() {
    this.models = {
      generateContent: async ({ contents }) => {
        state.prompts.push(contents[0].parts[0].text);
        return { text: JSON.stringify(state.reply) };
      },
    };
  }
}

mock.module("@google/genai", { namedExports: { GoogleGenAI: FakeGoogleGenAI } });
process.env.GEMINI_API_KEY = "test-key-not-real";

const { reviewCVWithAI } = await import("../src/services/ai.service.js");

const path = (title, pct) => ({
  role_title: title,
  match_percentage: pct,
  fit_level: "High Match",
  rationale: `Your CV shows skills that fit ${title}.`,
  key_transferable_skills: ["SQL"],
  primary_gaps: ["Power BI"],
  pros_and_cons: { advantages: ["a"], challenges: ["b"] },
});

const reply = (paths) => ({
  profile_assessment: {
    overall_summary: "Summary.",
    current_seniority_level: "Entry-Level",
    primary_domain_expertise: "Data",
    core_strengths: ["SQL"],
    areas_for_improvement: ["Power BI"],
  },
  matched_career_paths: paths,
});

const input = { sanitizedText: "CV text", industryFocus: "Technology", careerStage: "Entry" };

test("a typed target role is never sent to the AI", async () => {
  state.prompts = [];
  state.reply = reply([path("Data Analyst", 80), path("BI Developer", 70), path("Operations Analyst", 60)]);
  await reviewCVWithAI({ ...input, targetJobTitle: "Astronaut Pilot" });
  assert.equal(state.prompts.length, 1);
  assert.doesNotMatch(state.prompts[0], /Astronaut Pilot/);
  assert.doesNotMatch(state.prompts[0], /Target Role/);
  assert.match(state.prompts[0], /3 to 4 clearly different career paths/);
});

test("works with no role at all", async () => {
  state.reply = reply([path("Data Analyst", 80), path("BI Developer", 70), path("Operations Analyst", 60)]);
  const result = await reviewCVWithAI(input);
  assert.equal(result.matched_career_paths.length, 3);
});

test("keeps at most 4 different paths, best fit first", async () => {
  state.reply = reply([
    path("Data Analyst", 60), path("data analyst", 99), path("BI Developer", 90),
    path("Operations Analyst", 70), path("Product Analyst", 85), path("Finance Analyst", 50),
  ]);
  const result = await reviewCVWithAI(input);
  const titles = result.matched_career_paths.map((p) => p.role_title);
  assert.equal(titles.length, 4);
  assert.deepEqual(titles, ["BI Developer", "Product Analyst", "Operations Analyst", "Data Analyst"]);
});

test("fewer than 3 paths is accepted", async () => {
  state.reply = reply([path("Data Analyst", 80)]);
  const result = await reviewCVWithAI(input);
  assert.equal(result.matched_career_paths.length, 1);
});

test("no paths at all is rejected as an invalid AI response", async () => {
  state.reply = reply([]);
  await assert.rejects(() => reviewCVWithAI(input), (error) => error.statusCode === 502);
});
