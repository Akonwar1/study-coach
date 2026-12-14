// How Self-Explanation's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("self-explanation", [
  { says: "2 days left does a new problem tonight and redoes the starred chunks tomorrow, before the deadline",
    answers: { horizon: "soon" }, step: "twin", has: ["tonight", "tomorrow", "starred"], touches: ["twin"], minutesChange: 0 },
  { says: "not being able to focus cuts every timer to 5 minutes and does only the first 4 chunks",
    answers: { struggle: "focus" }, step: "chunks", has: ["first 4 chunks"], longestTimer: 5, minutesChange: -5, touches: ["chunks", "explain"] },
  { says: "not being able to get started uses the shortest material and only the first 3 chunks",
    answers: { struggle: "start" }, steps: [{ step: "gather", has: ["shortest"] }, { step: "chunks", has: ["first 3 chunks"] }], touches: ["gather", "chunks"], minutesChange: 0 },
  { says: "having to solve new problems makes the similar problem the main test, solved without the source",
    answers: { task: "apply" }, step: "twin", has: ["main test", "without the source"], touches: ["twin"], minutesChange: 0 },
  { says: "being confused, which the method is built for, changes nothing", answers: { struggle: "confused", material: "problems" }, unchanged: true },
  { says: "not being able to tell what you know, which the method is built for, changes nothing", answers: { struggle: "unsure" }, unchanged: true },
  { says: "forgetting changes nothing, since Feynman and Elaborative Interrogation cover it", answers: { struggle: "forget" }, unchanged: true },
  { says: "having to explain it, which the method is built for, changes nothing", answers: { task: "explain" }, unchanged: true },
]);

const selfExplanation = METHODS.find((m) => m.id === "self-explanation");

test("Self-Explanation: 2 days left and solving new problems combine, so the last step has both the two-day plan and the main test", () => {
  const text = makePlan(selfExplanation, { horizon: "soon", task: "apply" }).steps.find((step) => step.id === "twin").instruction;
  assert(text.includes("tonight") && text.includes("main test"), `got: ${text}`);
});

test("Self-Explanation: with only 3 or 4 chunks to do, the chunk tip no longer says to do the first 6", () => {
  for (const [struggle, count] of [["focus", "first 4 chunks"], ["start", "first 3 chunks"]]) {
    const chunks = makePlan(selfExplanation, { struggle }).steps.find((step) => step.id === "chunks");
    assert(chunks.instruction.includes(count), `${struggle}: ${chunks.instruction}`);
    assert(!/first 6/.test(chunks.tip), `${struggle}: the tip still says: ${chunks.tip}`);
  }
});
