// How the Feynman Technique's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("feynman", [
  { says: "not being able to focus cuts every long timer to 4 minutes and asks for a smaller concept",
    answers: { struggle: "focus" }, step: "name", has: ["smaller"], longestTimer: 4, minutesChange: -9, touches: ["name", "explain", "source", "simplify"] },
  { says: "not being able to get started begins with the concept you know best and allows a rough three-sentence first version",
    answers: { struggle: "start" }, steps: [{ step: "name", field: "tip", has: ["know best"], lacks: ["least like"] }, { step: "explain", has: ["three sentences", "rough"] }], touches: ["name", "explain"], minutesChange: 0 },
  { says: "forgetting adds a no-timer step after the last one: explain it again tomorrow from a blank page",
    answers: { struggle: "forget" }, step: "tomorrow", has: ["tomorrow", "blank page"], adds: [{ id: "tomorrow", minutes: 0, after: "simplify" }], minutesChange: 0, touches: ["tomorrow"] },
  { says: "having to solve new problems ends the last step by using the explanation on a problem you haven’t seen",
    answers: { task: "apply" }, step: "simplify", has: ["problem you haven’t seen"], touches: ["simplify"], minutesChange: 0 },
  { says: "being confused, which the method is built for, changes nothing", answers: { struggle: "confused", material: "concepts" }, unchanged: true },
  { says: "not being able to tell what you know, which the method is built for, changes nothing", answers: { struggle: "unsure" }, unchanged: true },
  { says: "having to explain it, which the method is built for, changes nothing", answers: { task: "explain" }, unchanged: true },
  { says: "a deadline changes nothing, since the method is done in one sitting", answers: { horizon: "soon" }, unchanged: true },
]);

const feynman = METHODS.find((m) => m.id === "feynman");

test("Feynman: the tomorrow step is last, and the standard steps keep their order", () => {
  const steps = makePlan(feynman, { struggle: "forget" }).steps.map((step) => step.id);
  assert(steps.join() === "name,explain,gaps,source,simplify,tomorrow", `got ${steps}`);
});

test("Feynman: a rough first version never leaves the old advice to pick the concept you least want to be asked about", () => {
  const tip = makePlan(feynman, { struggle: "start" }).steps.find((step) => step.id === "name").tip;
  assert(!/least like/.test(tip), `the tip still says: ${tip}`);
});
