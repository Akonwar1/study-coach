// How the Pomodoro Technique's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("pomodoro", [
  { says: "not being able to focus makes the block 15 minutes with a 3-minute break, and the text no longer says 25",
    answers: { struggle: "focus" }, steps: [{ step: "set-up", has: ["15 minutes"], lacks: ["25 minutes"] }, { step: "focus", field: "mindset", has: ["15 minutes"], lacks: ["25 minutes"] }], longestTimer: 15, minutesChange: -12, touches: ["set-up", "focus", "break"] },
  { says: "not being able to get started makes the block 10 minutes and says you may stop when it ends",
    answers: { struggle: "start" }, steps: [{ step: "set-up", has: ["10 minutes", "under a minute"], lacks: ["25 minutes"] }, { step: "focus", has: ["allowed to stop"] }, { step: "focus", field: "mindset", has: ["10 minutes"], lacks: ["25 minutes"] }], longestTimer: 10, minutesChange: -15, touches: ["set-up", "focus"] },
  { says: "forgetting, which the method does not treat, changes nothing", answers: { struggle: "forget" }, unchanged: true },
  { says: "a deadline changes nothing, since the method only manages attention", answers: { horizon: "soon" }, unchanged: true },
  { says: "what you will have to do with it changes nothing", answers: { task: "explain" }, unchanged: true },
]);

const pomodoro = METHODS.find((m) => m.id === "pomodoro");

test("Pomodoro: after a shorter block, no step’s text still talks about 25 minutes", () => {
  for (const struggle of ["focus", "start"]) {
    for (const step of makePlan(pomodoro, { struggle }).steps) {
      for (const field of ["title", "instruction", "mindset", "tip"]) assert(!/25/.test(step[field] ?? ""), `“${step.id}” ${field} still says 25 (${struggle}): ${step[field]}`);
    }
  }
});
