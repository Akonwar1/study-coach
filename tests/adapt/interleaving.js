// How Interleaving's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("interleaving", [
  { says: "not being able to focus cuts the work block to 8 minutes and takes two topics with 3 items each",
    answers: { struggle: "focus" }, step: "choose", has: ["two topics", "3 items"], longestTimer: 8, minutesChange: -12, touches: ["choose", "work"] },
  { says: "not being able to get started takes two topics with two items each from work you already have, and lets you stop after four items",
    answers: { struggle: "start" }, steps: [{ step: "choose", has: ["two items for each", "already have"] }, { step: "work", has: ["first four items"] }], touches: ["choose", "work"], minutesChange: 0 },
  { says: "having to explain it writes each clue as a sentence you could say aloud, with the reason",
    answers: { task: "explain" }, step: "review", has: ["say aloud", "why"], touches: ["review"], minutesChange: 0 },
  { says: "not being able to tell what you know, which the method is built for, changes nothing", answers: { struggle: "unsure", material: "problems" }, unchanged: true },
  { says: "having to solve new problems, which the method is built for, changes nothing", answers: { task: "apply" }, unchanged: true },
  { says: "forgetting changes nothing, since the review already sets tomorrow’s warm-up", answers: { struggle: "forget" }, unchanged: true },
  { says: "a deadline changes nothing, since the session already ends with tomorrow’s warm-up", answers: { horizon: "soon" }, unchanged: true },
]);

const interleaving = METHODS.find((m) => m.id === "interleaving");

test("Interleaving: with a shorter block, no step still promises the full 3–4 items for 2–3 topics without saying what to take today", () => {
  for (const struggle of ["focus", "start"]) {
    const text = makePlan(interleaving, { struggle }).steps.find((step) => step.id === "choose").instruction;
    assert(/two topics/.test(text), `${struggle}: ${text}`);
  }
});
