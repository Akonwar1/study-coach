// How Active Recall's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { resolveSteps } from "../../src/tailor.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("active-recall", [
  { says: "2 days left moves the re-tests to tonight and tomorrow, not a long gap out",
    answers: { horizon: "soon" }, steps: [{ step: "schedule", has: ["tonight", "tomorrow"], lacks: ["week"] }, { step: "schedule", field: "title", is: "Plan tonight’s and tomorrow’s re-tests" }], touches: ["schedule"], minutesChange: 0 },
  { says: "3 days to 2 weeks keeps the last review before the deadline",
    answers: { horizon: "week" }, step: "schedule", has: ["day before your deadline"], touches: ["schedule"] },
  { says: "more than 2 weeks keeps widening the gaps up to the deadline",
    answers: { horizon: "long" }, step: "schedule", has: ["widening the gaps", "deadline"], touches: ["schedule"] },
  { says: "no deadline keeps widening the gaps and never mentions one",
    answers: { horizon: "none" }, step: "schedule", has: ["widening the gaps", "month"], lacks: ["deadline"], touches: ["schedule"] },
  { says: "not being able to focus cuts every timer to 3 minutes and puts the phone out of the room",
    answers: { struggle: "focus" }, step: "close", has: ["another room"], longestTimer: 3, touches: ["choose", "close", "study", "recall", "check", "retest"] },
  { says: "not being able to get started opens with a 2-minute step and a smaller chunk",
    answers: { struggle: "start" }, step: "choose", has: ["half a page"], adds: [{ id: "just-open", minutes: 2, position: 0 }], minutesChange: 2, touches: ["just-open", "choose"] },
  { says: "not being able to tell what you know adds a prediction after closing the notes, and the check compares with it",
    answers: { struggle: "unsure" }, step: "check", has: ["prediction"], adds: [{ id: "predict", minutes: 0, after: "close" }], minutesChange: 0, touches: ["predict", "check"] },
  { says: "having to explain it asks you to recall as an explanation and mark where you had words but not reasons",
    answers: { task: "explain" }, steps: [{ step: "recall", has: ["teaching a friend", "own words"] }, { step: "check", has: ["the reason"] }], touches: ["recall", "check"] },
  { says: "having to solve new problems asks you to solve one you haven’t seen from memory",
    answers: { task: "apply" }, steps: [{ step: "recall", has: ["new problems", "solve it from memory"] }, { step: "check", has: ["solution"] }], touches: ["recall", "check"] },
  { says: "having to remember it exactly changes nothing, since that is what the method does", answers: { task: "recall" }, unchanged: true },
  { says: "forgetting, which the method is built for, changes nothing", answers: { struggle: "forget", material: "facts" }, unchanged: true },
]);

const recall = METHODS.find((m) => m.id === "active-recall");

test("Active Recall: the three tasks ask for three different things", () => {
  const asked = (task) => makePlan(recall, { task }).steps.find((step) => step.id === "recall").instruction;
  assert(new Set(["recall", "explain", "apply"].map(asked)).size === 3, "two tasks share the same recall instruction");
});

test("Active Recall: several answers combine, and every change names the answer behind it and the steps it touched", () => {
  const combined = makePlan(recall, { horizon: "soon", struggle: "start", task: "explain" });
  assert([...new Set(combined.changes.map((change) => change.kind))].sort().join() === "horizon,struggle,task", `kinds: ${combined.changes.map((c) => c.kind)}`);
  for (const change of combined.changes) {
    assert(change.because.length > 20 && change.summary.length > 10 && change.steps.length > 0, `${change.kind} change lacks a reason, summary or steps`);
    for (const id of change.steps) assert(combined.steps.find((step) => step.id === id)?.adjustedFor?.some((mark) => mark.kind === change.kind), `${id} is not marked for ${change.kind}`);
  }
});

test("Active Recall: a plan keeps the subject's own wording, and the same answers always give the same plan", () => {
  const situation = { subject: "quantitative", struggle: "start", task: "explain" };
  const quant = makePlan(recall, situation);
  const recallStep = quant.steps.find((step) => step.id === "recall");
  assert(recallStep.mindset === resolveSteps(recall, "quantitative")[3].mindset, "the maths wording was lost");
  assert(recallStep.instruction.startsWith(resolveSteps(recall, "quantitative")[3].instruction), "the recall step no longer starts from the method's text");
  assert(JSON.stringify(makePlan(recall, situation)) === JSON.stringify(quant), "two plans from the same answers differ");
});
