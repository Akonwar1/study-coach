// How Elaborative Interrogation's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("elaborative-interrogation", [
  { says: "2 days left picks the facts most likely to come up and re-asks the weak one tonight and tomorrow",
    answers: { horizon: "soon" }, steps: [{ step: "pick", has: ["most likely to come up"] }, { step: "weak-spot", has: ["tonight", "tomorrow"] }], touches: ["pick", "weak-spot"], minutesChange: 0 },
  { says: "not being able to focus works on 3 facts, not 5, and no timer is longer than 4 minutes",
    answers: { struggle: "focus" }, steps: [{ step: "pick", has: ["3 facts"], lacks: ["5 facts"] }, { step: "repeat", has: ["other two"] }], longestTimer: 4, minutesChange: -5, touches: ["pick", "repeat"] },
  { says: "not being able to get started works on 3 facts, easiest first, and lets you stop after the first",
    answers: { struggle: "start" }, steps: [{ step: "pick", has: ["3 facts", "easiest"], lacks: ["5 facts"] }, { step: "repeat", has: ["stop after the first"] }], minutesChange: -4, touches: ["pick", "repeat"] },
  { says: "forgetting asks you to cover your answers tomorrow and explain each why again from memory",
    answers: { struggle: "forget" }, step: "weak-spot", has: ["cover your answers", "from memory"], touches: ["weak-spot"], minutesChange: 0 },
  { says: "having to solve new problems makes each why also ask what would change if the fact were different",
    answers: { task: "apply" }, step: "answer", has: ["were different"], touches: ["answer"], minutesChange: 0 },
  { says: "being confused, which the method is built for, changes nothing", answers: { struggle: "confused", material: "facts" }, unchanged: true },
  { says: "not being able to tell what you know changes nothing, since you already answer before you look", answers: { struggle: "unsure" }, unchanged: true },
  { says: "having to explain it, which the method is built for, changes nothing", answers: { task: "explain" }, unchanged: true },
  { says: "more than 2 weeks changes nothing", answers: { horizon: "long" }, unchanged: true },
]);

const interrogation = METHODS.find((m) => m.id === "elaborative-interrogation");

test("Elaborative Interrogation: 2 days left and forgetting combine, so the weak spot carries both the tonight-and-tomorrow plan and the cover-your-answers check", () => {
  const text = makePlan(interrogation, { horizon: "soon", struggle: "forget" }).steps.find((step) => step.id === "weak-spot").instruction.toLowerCase();
  assert(text.includes("tonight") && text.includes("cover your answers"), `got: ${text}`);
});

test("Elaborative Interrogation: with fewer facts, no step still tells you to pick 5 or to do the other facts at the old length", () => {
  for (const struggle of ["focus", "start"]) {
    const steps = makePlan(interrogation, { struggle }).steps;
    const pick = steps.find((step) => step.id === "pick").instruction;
    assert(!/Choose 5/.test(pick), `${struggle}: pick still says 5: ${pick}`);
    assert(steps.find((step) => step.id === "repeat").minutes <= 5, `${struggle}: the repeat timer is still long`);
  }
});
