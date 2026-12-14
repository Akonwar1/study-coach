// How SQ3R's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("sq3r", [
  { says: "2 days left reads only the sections most likely to be tested and revisits misses tonight and tomorrow",
    answers: { horizon: "soon" }, steps: [{ step: "choose", has: ["most likely to be tested"] }, { step: "review", has: ["tonight", "tomorrow"] }], touches: ["choose", "review"], minutesChange: 0 },
  { says: "not being able to focus cuts every timer to 6 minutes and takes only 2 or 3 pages",
    answers: { struggle: "focus" }, step: "choose", has: ["2 or 3 pages"], longestTimer: 6, minutesChange: -13, touches: ["choose", "read", "repeat"] },
  { says: "forgetting asks the same questions again from memory tomorrow and about a week later",
    answers: { struggle: "forget" }, step: "review", has: ["reminder", "a week later"], touches: ["review"], minutesChange: 0 },
  { says: "having to solve new problems turns worked examples into questions and recites by solving a similar one",
    answers: { task: "apply" }, steps: [{ step: "question", has: ["worked example"] }, { step: "recite", has: ["similar one"] }], touches: ["question", "recite"], minutesChange: 0 },
  { says: "having to remember it exactly recites definitions, formulas and lists word for word",
    answers: { task: "recall" }, step: "recite", has: ["exact words", "book’s words"], touches: ["recite"], minutesChange: 0 },
  { says: "not being able to get started, which the method is built for, changes nothing", answers: { struggle: "start", material: "reading" }, unchanged: true },
  { says: "not making sense, which the method is built for, changes nothing", answers: { struggle: "confused" }, unchanged: true },
  { says: "not being able to tell what you know changes nothing, since the review already quizzes you", answers: { struggle: "unsure" }, unchanged: true },
  { says: "having to explain it, which the method is built for, changes nothing", answers: { task: "explain" }, unchanged: true },
  { says: "more than 2 weeks changes nothing", answers: { horizon: "long" }, unchanged: true },
]);

const sq3r = METHODS.find((m) => m.id === "sq3r");

test("SQ3R: 2 days left and forgetting combine, so the review has the two-day plan and the reminders", () => {
  const text = makePlan(sq3r, { horizon: "soon", struggle: "forget" }).steps.find((step) => step.id === "review").instruction.toLowerCase();
  assert(text.includes("tonight") && text.includes("reminder"), `got: ${text}`);
});

test("SQ3R: with only 2 or 3 pages, the 5–8 pages advice is not the last word", () => {
  const text = makePlan(sq3r, { struggle: "focus" }).steps.find((step) => step.id === "choose").instruction;
  assert(text.trim().endsWith("so the shorter timers are enough."), `the choose step should end with the smaller amount: ${text}`);
});
