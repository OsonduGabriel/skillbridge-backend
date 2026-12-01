// Run: node --experimental-test-module-mocks --test tests/roadmap.regenerate.test.js
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const state = { roadmap: null, tasks: [], gap: null, ai: null, aiCalls: 0, txFailAfterDestroy: false };

let nextId = 1;
const makeTask = (o) => ({
  id: `t${nextId++}`,
  roadmapId: "road-1",
  phase: 30,
  position: 0,
  status: "todo",
  taskType: "learn",
  description: "Focus skill: SQL\n\nLearning objective: x",
  ...o,
});

const makeGap = (o = {}) => {
  const gap = {
    id: "gap-1",
    userId: "user-1",
    status: "completed",
    targetJobTitle: "Backend Developer",
    currentSkills: ["JavaScript"],
    missingSkills: ["SQL", "Docker"],
    analysisResult: { identified_skills: ["JavaScript"], roadmap_outdated: true },
    ...o,
  };
  gap.update = async (v) => Object.assign(gap, v);
  return gap;
};

const makeRoadmap = () => {
  const r = { id: "road-1", userId: "user-1", skillGapId: "gap-1", summary: "old" };
  r.update = async (v) => Object.assign(r, v);
  r.toJSON = () => ({ ...r, tasks: state.tasks });
  return r;
};

const matches = (row, where) =>
  Object.entries(where).every(([k, v]) => (Array.isArray(v) ? v.includes(row[k]) : row[k] === v));

const sequelize = {
  models: {
    SkillGap: {
      findOne: async ({ where }) =>
        state.gap && matches(state.gap, where) ? state.gap : null,
    },
  },
  transaction: async (fn) => {
    // Snapshot so a failure rolls everything back, like a real transaction.
    const snapshot = state.tasks.map((t) => ({ ...t }));
    try {
      return await fn({ LOCK: { UPDATE: "UPDATE" } });
    } catch (e) {
      state.tasks = snapshot;
      throw e;
    }
  },
};

mock.module(new URL("../src/config/database.js", import.meta.url).href, {
  defaultExport: sequelize,
});
mock.module(new URL("../src/models/roadmap.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: async ({ where }) =>
      state.roadmap && matches(state.roadmap, where) ? state.roadmap : null,
  },
  namedExports: { ROADMAP_STATUSES: ["draft", "active", "completed"] },
});
mock.module(new URL("../src/models/roadmap-task.model.js", import.meta.url).href, {
  defaultExport: {
    findAll: async ({ where }) => state.tasks.filter((t) => matches(t, where)),
    destroy: async ({ where }) => {
      state.tasks = state.tasks.filter((t) => !matches(t, where));
    },
    bulkCreate: async (rows) => {
      rows.forEach((r) => state.tasks.push(makeTask(r)));
    },
  },
  namedExports: {
    ROADMAP_PHASES: [30, 60, 90],
    ROADMAP_TASK_TYPES: ["learn", "project", "practice", "apply"],
    ROADMAP_TASK_STATUSES: ["todo", "in_progress", "done"],
  },
});
mock.module(new URL("../src/services/ai.service.js", import.meta.url).href, {
  namedExports: {
    generateRoadmapWithAI: async (input) => {
      state.aiCalls += 1;
      state.lastAiInput = input;
      if (state.ai instanceof Error) throw state.ai;
      return state.ai;
    },
  },
});

const { regenerateRoadmap } = await import("../src/services/roadmap.service.js");

const phase = (n, objectives, focus = "SQL") => ({
  focus_skill: focus,
  learning_objectives: objectives,
  recommended_topics: ["topic"],
  recommended_courses_or_search_keywords: ["kw"],
});

const aiPlan = () => ({
  learning_roadmap: [
    phase(30, ["Learn SQL basics", "Write joins"]),
    phase(60, ["Learn Docker images"], "Docker"),
    phase(90, ["Ship a container"], "Docker"),
  ],
  recommended_projects: [
    {
      project_title: "Orders API",
      difficulty_level: "Intermediate",
      tech_stack: ["Node"],
      skills_demonstrated: ["SQL"],
      key_features: ["CRUD"],
    },
  ],
});

const reset = () => {
  nextId = 1;
  state.roadmap = makeRoadmap();
  state.gap = makeGap();
  state.ai = aiPlan();
  state.aiCalls = 0;
  state.tasks = [];
};

test("keeps done and in-progress tasks, replaces todo ones, skips duplicate titles", async () => {
  reset();
  state.tasks = [
    makeTask({ title: "Learn SQL basics", status: "done", position: 0 }),
    makeTask({ title: "Old todo objective", status: "todo", position: 1 }),
    makeTask({ title: "Write joins", status: "in_progress", position: 2 }),
  ];

  await regenerateRoadmap("user-1", "road-1");

  const titles = state.tasks.map((t) => t.title);
  assert.ok(titles.includes("Learn SQL basics"));
  assert.ok(titles.includes("Write joins"));
  assert.ok(!titles.includes("Old todo objective"), "old todo replaced");
  assert.equal(titles.filter((t) => t === "Learn SQL basics").length, 1, "no duplicate of a kept task");
  assert.equal(titles.filter((t) => t === "Write joins").length, 1);
  assert.ok(titles.includes("Learn Docker images"));
  assert.ok(titles.includes("Orders API"));

  const kept = state.tasks.filter((t) => ["Learn SQL basics", "Write joins"].includes(t.title));
  assert.deepEqual(kept.map((t) => t.status).sort(), ["done", "in_progress"]);
});

test("duplicate check ignores case and spacing", async () => {
  reset();
  state.tasks = [makeTask({ title: "  learn sql BASICS ", status: "done" })];
  await regenerateRoadmap("user-1", "road-1");
  const count = state.tasks.filter((t) => t.title.trim().toLowerCase() === "learn sql basics").length;
  assert.equal(count, 1);
});

test("new tasks are positioned after the kept ones in each phase", async () => {
  reset();
  state.tasks = [makeTask({ title: "Kept", status: "done", phase: 30, position: 4 })];
  await regenerateRoadmap("user-1", "road-1");
  const p30 = state.tasks.filter((t) => t.phase === 30 && t.title !== "Kept");
  assert.ok(p30.length > 0);
  assert.ok(p30.every((t) => t.position >= 5));
  const positions = p30.map((t) => t.position);
  assert.equal(new Set(positions).size, positions.length);
});

test("tasks the user added by hand are never replaced", async () => {
  reset();
  state.tasks = [
    makeTask({
      title: "Develop Excel",
      status: "todo",
      phase: 60,
      description: "Practice and demonstrate Excel for your target career.",
    }),
  ];
  await regenerateRoadmap("user-1", "road-1");
  assert.ok(state.tasks.some((t) => t.title === "Develop Excel"));
});

test("clears the outdated flag and keeps the rest of the analysis", async () => {
  reset();
  await regenerateRoadmap("user-1", "road-1");
  assert.equal("roadmap_outdated" in state.gap.analysisResult, false);
  assert.deepEqual(state.gap.analysisResult.identified_skills, ["JavaScript"]);
});

test("the plan is built from the current skills and refreshes the summary", async () => {
  reset();
  state.gap = makeGap({ currentSkills: ["JavaScript", "SQL"], missingSkills: ["Docker"] });
  await regenerateRoadmap("user-1", "road-1");
  assert.deepEqual(state.lastAiInput.missingSkills, ["Docker"]);
  assert.deepEqual(state.lastAiInput.currentSkills, ["JavaScript", "SQL"]);
  assert.match(state.roadmap.summary, /Docker/);
  assert.doesNotMatch(state.roadmap.summary, /SQL/);
});

test("an AI failure changes nothing and keeps the flag", async () => {
  reset();
  state.tasks = [
    makeTask({ title: "Old todo", status: "todo" }),
    makeTask({ title: "Done one", status: "done", position: 1 }),
  ];
  const before = JSON.stringify(state.tasks);
  state.ai = Object.assign(new Error("Gemini down"), { statusCode: 503 });

  await assert.rejects(() => regenerateRoadmap("user-1", "road-1"), /Gemini down/);

  assert.equal(JSON.stringify(state.tasks), before);
  assert.equal(state.gap.analysisResult.roadmap_outdated, true);
  assert.equal(state.roadmap.summary, "old");
});

test("an incomplete AI answer is rejected with 502 and changes nothing", async () => {
  reset();
  state.tasks = [makeTask({ title: "Old todo", status: "todo" })];
  state.ai = { learning_roadmap: [], recommended_projects: [] };
  await assert.rejects(
    () => regenerateRoadmap("user-1", "road-1"),
    (e) => e.statusCode === 502
  );
  assert.equal(state.tasks.length, 1);
});

test("a failure during the database swap rolls back", async () => {
  reset();
  state.tasks = [makeTask({ title: "Old todo", status: "todo" })];
  const before = JSON.stringify(state.tasks);
  const original = state.gap.update;
  state.gap.update = async () => {
    throw new Error("db write failed");
  };
  await assert.rejects(() => regenerateRoadmap("user-1", "road-1"), /db write failed/);
  assert.equal(JSON.stringify(state.tasks), before);
  state.gap.update = original;
});

test("another user's roadmap is not found and the AI is not called", async () => {
  reset();
  await assert.rejects(
    () => regenerateRoadmap("user-2", "road-1"),
    (e) => e.statusCode === 404
  );
  assert.equal(state.aiCalls, 0);
});

test("an unfinished skill gap is rejected with 422", async () => {
  reset();
  state.gap = makeGap({ status: "pending" });
  await assert.rejects(
    () => regenerateRoadmap("user-1", "road-1"),
    (e) => e.statusCode === 422
  );
  assert.equal(state.aiCalls, 0);
});
