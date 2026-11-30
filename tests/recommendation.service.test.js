// Run: node --experimental-test-module-mocks --test tests/recommendation.service.test.js
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const state = { gap: null, profile: null };

const course = (title, field, lesson = "") => ({
  toJSON: () => ({
    title,
    field,
    description: "",
    category: "",
    modules: [{ title: "Module", description: "", lessons: [{ title: "Lesson", content: lesson }] }],
  }),
});

const SOFTWARE = "Foundations of Software Development";
const BUSINESS = "Business Management Fundamentals";
const DESIGN = "Introduction to Digital Design";
const SQL = "SQL Basics";

const courses = [
  course(SOFTWARE, "Technology & Software Development", "programming database sql testing"),
  course(BUSINESS, "Business & Management", "project management teamwork"),
  course(DESIGN, "Design & Creative Arts"),
  course(SQL, "Data & Artificial Intelligence"),
];

const model = (path, value) =>
  mock.module(new URL(path, import.meta.url).href, { defaultExport: value });

model("../src/models/course.model.js", { findAll: async () => courses });
model("../src/models/recommendation.model.js", { findAll: async () => [] });
model("../src/models/skill.model.js", { findAll: async () => [] });
model("../src/models/skillgap.model.js", { findOne: async () => state.gap });
model("../src/models/profile.model.js", { findOne: async () => state.profile });

const { getPersonalizedRecommendations } = await import(
  "../src/services/recommendation.service.js"
);

const titlesFor = async (targetJobTitle, missingSkills = [], industryFocus = null) => {
  state.gap = targetJobTitle ? { targetJobTitle, missingSkills } : null;
  state.profile = industryFocus ? { industryFocus } : null;
  const result = await getPersonalizedRecommendations("user");
  return result.courses.map((item) => item.title).sort();
};

const TECH = "Technology & Software Development";

test("product roles get business courses, not software foundations", async () => {
  for (const role of [
    "Product Manager",
    "Product Owner",
    "CRUD Product Operator",
    "Product Operations Associate",
    "Technical Product Lead",
  ]) {
    assert.deepEqual(await titlesFor(role, ["Testing", "Database"], TECH), [BUSINESS], role);
  }
});

test("another field's course appears only when its title names a missing skill", async () => {
  assert.deepEqual(await titlesFor("Product Owner", ["SQL"]), [BUSINESS, SQL]);
});

test("an unrecognised title does not fall back to the industry", async () => {
  assert.deepEqual(await titlesFor("Chief Happiness Wizard", ["Database"], TECH), []);
});

test("the industry is still used when there is no job title", async () => {
  assert.deepEqual(await titlesFor(null, [], TECH), [SOFTWARE]);
});

test("technology roles keep software courses", async () => {
  for (const role of ["Backend Developer", "Android Developer", "iOS Developer", "Software Tester"]) {
    assert.deepEqual(await titlesFor(role), [SOFTWARE], role);
  }
});

test("ui and ux match whole words only", async () => {
  assert.deepEqual(await titlesFor("UI/UX Specialist"), [DESIGN]);
  assert.deepEqual(await titlesFor("UX Researcher"), [DESIGN]);
  assert.deepEqual(await titlesFor("Recruiter"), []);
  assert.deepEqual(await titlesFor("Product Builder"), []);
});
