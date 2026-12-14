// How Problem First's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("problem-first", [
  { says: "2 days left gives the method’s weak spot, running the procedure, four more practice problems",
    answers: { horizon: "soon" }, step: "practise", has: ["four more"], lacks: ["two more"], minutesChange: 5, touches: ["practise"] },
  { says: "3 days to 2 weeks gives the same longer practice",
    answers: { horizon: "week" }, step: "practise", has: ["four more"], lacks: ["two more"], minutesChange: 5, touches: ["practise"] },
  { says: "not being able to focus cuts every timer to 6 minutes and picks a small problem",
    answers: { struggle: "focus" }, step: "pick", has: ["small problem"], longestTimer: 6, minutesChange: -12, touches: ["pick", "attempt", "learn"] },
  { says: "not being able to get started picks the shortest problem and begins with the first thing you would try, in one line",
    answers: { struggle: "start" }, steps: [{ step: "pick", has: ["shortest problem"] }, { step: "attempt", has: ["first thing you would try"] }], touches: ["pick", "attempt"], minutesChange: 0 },
  { says: "forgetting solves the original problem again tomorrow before looking at the notes",
    answers: { struggle: "forget" }, step: "practise", has: ["tomorrow", "before you look at your notes"], touches: ["practise"], minutesChange: 0 },
  { says: "being confused, which the method is built for, changes nothing", answers: { struggle: "confused", material: "problems" }, unchanged: true },
  { says: "having to solve new problems, which the method is built for, changes nothing", answers: { task: "apply" }, unchanged: true },
  { says: "not being able to tell what you know changes nothing", answers: { struggle: "unsure" }, unchanged: true },
  { says: "more than 2 weeks changes nothing, since the method is built for open time", answers: { horizon: "long" }, unchanged: true },
]);

const problemFirst = METHODS.find((m) => m.id === "problem-first");

test("Problem First: a close deadline and forgetting combine, so the practice has four more problems and tomorrow’s redo", () => {
  const text = makePlan(problemFirst, { horizon: "soon", struggle: "forget" }).steps.find((step) => step.id === "practise").instruction.toLowerCase();
  assert(text.includes("four more") && text.includes("tomorrow"), `got: ${text}`);
});
