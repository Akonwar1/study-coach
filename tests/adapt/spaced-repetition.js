// How Spaced Repetition's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("spaced-repetition", [
  { says: "2 days left swaps the boxes for reviews tonight and tomorrow",
    answers: { horizon: "soon" }, steps: [{ step: "dates", has: ["tonight", "tomorrow"], lacks: ["weekly"] }, { step: "calendar", has: ["tonight", "tomorrow"] }], touches: ["dates", "calendar"], minutesChange: 0 },
  { says: "3 days to 2 weeks keeps the boxes but ends them with a review the day before the deadline",
    answers: { horizon: "week" }, step: "dates", has: ["day before your deadline", "Box 3"], touches: ["dates"], minutesChange: 0 },
  { says: "not being able to focus cuts every timer to 3 minutes and reviews five cards at a time",
    answers: { struggle: "focus" }, steps: [{ step: "first-pass", has: ["five cards at a time"] }, { step: "gather", has: ["five items"] }], longestTimer: 3, minutesChange: -6, touches: ["gather", "cards", "first-pass"] },
  { says: "not being able to get started opens with a 2-minute step that makes one card, and starts with five items",
    answers: { struggle: "start" }, step: "gather", has: ["five items"], adds: [{ id: "first-card", minutes: 2, position: 0 }], minutesChange: 2, touches: ["first-card", "gather"] },
  { says: "having to explain it makes each card ask why or how, with the reason on the back",
    answers: { task: "explain" }, step: "cards", has: ["why", "how", "reason"], touches: ["cards"], minutesChange: 0 },
  { says: "having to solve new problems makes each card a small problem with the first move on the back",
    answers: { task: "apply" }, step: "cards", has: ["small problem", "first move"], touches: ["cards"], minutesChange: 0 },
  { says: "having to remember it exactly changes nothing, since that is what the method does", answers: { task: "recall" }, unchanged: true },
  { says: "forgetting, which the method is built for, changes nothing", answers: { struggle: "forget", material: "facts" }, unchanged: true },
  { says: "more than 2 weeks changes nothing, since the boxes are built for weeks", answers: { horizon: "long" }, unchanged: true },
  { says: "no deadline changes nothing, since the boxes are built for open time", answers: { horizon: "none" }, unchanged: true },
]);

const spaced = METHODS.find((m) => m.id === "spaced-repetition");

test("Spaced Repetition: with 2 days left, no step still sends a review beyond the deadline", () => {
  const plan = makePlan(spaced, { horizon: "soon" });
  for (const id of ["dates", "calendar"]) {
    const text = plan.steps.find((step) => step.id === id).instruction;
    assert(!/Box 3|weekly|every 3 days/.test(text), `“${id}” still mentions a box that comes after the deadline: ${text}`);
  }
});

test("Spaced Repetition: answers to different questions combine, with the one-card step first and every change named", () => {
  const plan = makePlan(spaced, { horizon: "week", struggle: "start", task: "explain" });
  assert([...new Set(plan.changes.map((change) => change.kind))].sort().join() === "horizon,struggle,task", `kinds: ${plan.changes.map((c) => c.kind)}`);
  assert(plan.steps[0].id === "first-card", "the one-card step should come first");
});
