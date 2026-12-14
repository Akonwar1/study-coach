// Plans in general: what a plan is, that every combination of answers gives a valid one, and that a session follows its plan.
import { METHODS } from "../src/methods.js";
import { ALL_QUESTIONS } from "../src/questions.js";
import { makePlan, plannedMinutes, planProblems, planSummary, validatePlan } from "../src/plan.js";
import { buildEntry, loggingThreshold } from "../src/history.js";
import { isComplete, isResumable, nextStep, remainingMs, startSession, startTimer, upgradeSession } from "../src/session.js";
import { assert, test } from "./harness.js";

const MIN = 60_000;
const recall = METHODS.find((m) => m.id === "active-recall");
const plan = (situation, method = recall) => makePlan(method, situation);
const standardPlan = plan({ subject: "other" });

test("with no answers, the plan is the method's own steps and nothing is marked as changed", () => {
  assert(standardPlan.steps.length === recall.session.length && standardPlan.changes.length === 0, "the standard plan should change nothing");
  assert(standardPlan.steps.map((step) => step.title).join() === recall.session.map((step) => step.title).join(), "titles differ from the method's");
  assert(standardPlan.steps.every((step) => step.id && !step.adjustedFor), "every step needs an id and none should be marked as adjusted");
  assert(plannedMinutes(standardPlan.steps) === recall.minutes, `standard plan is ${plannedMinutes(standardPlan.steps)} min, the method says ${recall.minutes}`);
});

test("every combination of answers gives a valid plan with no rule pointing at a missing step, for every method", () => {
  const ids = (questionId) => ALL_QUESTIONS.find((q) => q.id === questionId).options.map((o) => o.id);
  for (const method of METHODS) {
    for (const material of ids("material")) for (const horizon of ids("horizon")) for (const struggle of ids("struggle")) for (const task of [undefined, ...ids("task")]) for (const subject of ["other", "quantitative"]) {
      const situation = { material, horizon, struggle, task, subject };
      const error = validatePlan(plan(situation, method));
      assert(error === null, `${method.id} ${JSON.stringify(situation)}: ${error}`);
      const problems = planProblems(method, situation);
      assert(problems.length === 0, `${method.id} ${JSON.stringify(situation)}: ${problems[0]}`);
    }
  }
});

test("a plan a session could not run is rejected", () => {
  const step = standardPlan.steps[0];
  const bad = [
    null, {}, { ...standardPlan, steps: [] }, { ...standardPlan, steps: "none" },
    { ...standardPlan, steps: [{ ...step, title: "" }] }, { ...standardPlan, steps: [{ ...step, instruction: 5 }] },
    { ...standardPlan, steps: [{ ...step, minutes: -1 }] }, { ...standardPlan, steps: [{ ...step, minutes: 1.5 }] }, { ...standardPlan, steps: [{ ...step, minutes: 500 }] },
    { ...standardPlan, steps: [step, step] }, { ...standardPlan, steps: [{ ...step, id: "" }] },
    { ...standardPlan, steps: [{ ...step, visual: "picture" }] }, { ...standardPlan, steps: [{ ...step, adjustedFor: [{ kind: "colour", because: "x" }] }] },
    { ...standardPlan, changes: "none" },
  ];
  for (const candidate of bad) assert(validatePlan(candidate) !== null, `accepted ${JSON.stringify(candidate)?.slice(0, 80)}`);
  assert(validatePlan(standardPlan) === null, "the standard plan should be valid");
});

test("the plan summary counts steps, minutes and changes", () => {
  const crunch = plan({ horizon: "soon", struggle: "start" });
  const summary = planSummary(crunch);
  assert(summary.steps === crunch.steps.length && summary.minutes === plannedMinutes(crunch.steps) && summary.changes === crunch.changes.length, JSON.stringify(summary));
  assert(summary.steps === 8 && summary.minutes === 22, `expected 8 steps and 22 minutes, got ${JSON.stringify(summary)}`);
});

// ---------- a session follows its plan ----------
const crunch = plan({ horizon: "soon", struggle: "start" });

test("a session follows its plan: its steps, timers and finish all come from the plan, not the method's standard steps", () => {
  let session = startSession(recall, 0, "other", crunch);
  assert(session.plan.steps.length === 8 && session.timers.length === 8 && session.statuses.length === 8, "the session should have one timer and status per planned step");
  assert(remainingMs(session, 0) === 2 * MIN, "the first planned step is a two-minute timer");
  for (let i = 0; i < 7; i += 1) { session = nextStep(session, 0); assert(!isComplete(session), `complete after only ${i + 1} steps`); }
  assert(isComplete(nextStep(session, 0)), "should be complete after all eight");
});

test("a tailored session survives saving and is resumable, but one with a broken plan is not", () => {
  const session = startTimer(nextStep(startSession(recall, 5000, "science", crunch), 5500), 6000);
  const restored = JSON.parse(JSON.stringify(session));
  assert(isResumable(restored, METHODS) && restored.plan.steps.length === 8, "the saved plan should come back with the session");
  for (const broken of [{ ...session, plan: undefined }, { ...session, plan: { ...session.plan, steps: [] } }, { ...session, timers: session.timers.slice(1) }, { ...session, stepIndex: 8 }]) {
    assert(!isResumable(broken, METHODS), `accepted ${JSON.stringify(broken).slice(0, 80)}`);
  }
});

test("a session saved before plans existed gets the standard plan and still resumes", () => {
  const { plan: ignored, ...legacy } = startSession(recall, 0, "science");
  assert(!isResumable(legacy, METHODS), "the old shape should need upgrading first");
  const upgraded = upgradeSession(recall, legacy);
  assert(isResumable(upgraded, METHODS) && upgraded.plan.steps.length === recall.session.length && upgraded.plan.changes.length === 0, "upgrade failed");
  assert(upgradeSession(recall, upgraded) === upgraded, "an up-to-date session is left alone");
});

test("History counts the planned steps and minutes, so a short plan is not treated as an unfinished long one", () => {
  const session = { ...startSession(recall, 0, "other", crunch), startedAt: 0 };
  const finished = buildEntry({ method: recall, session, now: 20 * MIN, completed: true });
  assert(finished.totalSteps === 8 && finished.stepsDone === 8, `steps ${finished.stepsDone}/${finished.totalSteps}`);
  assert(plannedMinutes(crunch.steps) === 22, `planned ${plannedMinutes(crunch.steps)}`);
  assert(loggingThreshold(plan({ struggle: "focus" }).steps) < loggingThreshold(standardPlan.steps), "a plan with shorter timers should need less progress to count");
});
