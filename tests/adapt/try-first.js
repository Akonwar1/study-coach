// How Try First's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("try-first", [
  { says: "2 days left picks the section most likely to be tested and tests yourself tonight and tomorrow",
    answers: { horizon: "soon" }, steps: [{ step: "skim", has: ["most likely to be tested"] }, { step: "gaps", has: ["tonight", "tomorrow"] }], touches: ["skim", "gaps"], minutesChange: 0 },
  { says: "not being able to focus cuts every timer to 5 minutes and takes about 2 pages with 4 questions",
    answers: { struggle: "focus" }, steps: [{ step: "skim", has: ["about 2 pages"] }, { step: "questions", has: ["4 questions"] }], longestTimer: 5, minutesChange: -10, touches: ["skim", "questions", "study"] },
  { says: "not being able to get started takes a page or two and only 3 questions to begin",
    answers: { struggle: "start" }, steps: [{ step: "skim", has: ["a page or two"] }, { step: "questions", has: ["just 3 questions"] }], touches: ["skim", "questions"], minutesChange: 0 },
  { says: "not making sense adds why questions, whose guesses show where the sense is missing",
    answers: { struggle: "confused" }, step: "questions", has: ["why", "doesn’t make sense"], touches: ["questions"], minutesChange: 0 },
  { says: "forgetting adds a second test about a week later, if the deadline allows",
    answers: { struggle: "forget" }, step: "gaps", has: ["reminder", "a week later"], touches: ["gaps"], minutesChange: 0 },
  { says: "not being able to tell what you know, which the method is built for, changes nothing", answers: { struggle: "unsure", material: "facts" }, unchanged: true },
  { says: "having to remember it exactly, which the method is built for, changes nothing", answers: { task: "recall" }, unchanged: true },
  { says: "having to explain it changes nothing", answers: { task: "explain" }, unchanged: true },
  { says: "3 days to 2 weeks changes nothing", answers: { horizon: "week" }, unchanged: true },
]);

const tryFirst = METHODS.find((m) => m.id === "try-first");

test("Try First: 2 days left and forgetting combine, so the last step has the two-day tests and the later reminder", () => {
  const text = makePlan(tryFirst, { horizon: "soon", struggle: "forget" }).steps.find((step) => step.id === "gaps").instruction.toLowerCase();
  assert(text.includes("tonight") && text.includes("reminder"), `got: ${text}`);
});

test("Try First: with a smaller section, no step is left telling you to write 6–10 questions without saying how many today", () => {
  for (const [struggle, count] of [["focus", "4 questions"], ["start", "just 3 questions"]]) {
    const text = makePlan(tryFirst, { struggle }).steps.find((step) => step.id === "questions").instruction;
    assert(text.includes(count), `${struggle}: ${text}`);
  }
});
