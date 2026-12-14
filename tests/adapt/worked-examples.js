// How Worked Examples' guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("worked-examples", [
  { says: "2 days left does one more no-help problem tomorrow, before the deadline, instead of moving on to mixed practice",
    answers: { horizon: "soon" }, step: "next", has: ["tomorrow", "before your deadline"], lacks: ["mixed practice"], touches: ["next"], minutesChange: 0 },
  { says: "not being able to focus cuts every timer to 5 minutes and uses short problems of a few steps",
    answers: { struggle: "focus" }, step: "collect", has: ["only a few steps"], longestTimer: 5, minutesChange: -9, touches: ["collect", "study", "twin", "fade"] },
  { says: "forgetting starts tomorrow with a no-help problem of this type before any example",
    answers: { struggle: "forget" }, step: "next", has: ["tomorrow", "no help"], touches: ["next"], minutesChange: 0 },
  { says: "being confused, which the method is built for, changes nothing", answers: { struggle: "confused", material: "problems" }, unchanged: true },
  { says: "having to solve new problems, which the method is built for, changes nothing", answers: { task: "apply" }, unchanged: true },
  { says: "not being able to tell what you know changes nothing, since the last problem has no help", answers: { struggle: "unsure" }, unchanged: true },
  { says: "not being able to get started changes nothing, since studying a solved example already asks little", answers: { struggle: "start" }, unchanged: true },
  { says: "3 days to 2 weeks changes nothing", answers: { horizon: "week" }, unchanged: true },
]);

const workedExamples = METHODS.find((m) => m.id === "worked-examples");

test("Worked Examples: 2 days left and forgetting combine, so the next step has both the second problem and the cold start tomorrow", () => {
  const text = makePlan(workedExamples, { horizon: "soon", struggle: "forget" }).steps.find((step) => step.id === "next").instruction.toLowerCase();
  assert(text.includes("before your deadline") && text.includes("no help"), `got: ${text}`);
});
