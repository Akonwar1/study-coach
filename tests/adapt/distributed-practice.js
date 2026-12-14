// How Distributed Practice's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("distributed-practice", [
  { says: "2 days left spreads sittings across the evenings that remain, with gaps of hours, not weeks",
    answers: { horizon: "soon" }, steps: [{ step: "assign", has: ["sittings", "hours"], lacks: ["every remaining week"] }, { step: "deadline", has: ["evenings"] }, { step: "reviews", has: ["sitting before"] }], touches: ["deadline", "assign", "reviews"], minutesChange: 0 },
  { says: "3 days to 2 weeks plans a session every day or two and a last revisit the day before the deadline",
    answers: { horizon: "week" }, steps: [{ step: "assign", has: ["every day or two"], lacks: ["every remaining week"] }, { step: "reviews", has: ["day before the deadline"] }], touches: ["assign", "reviews"], minutesChange: 0 },
  { says: "no deadline has you choose your own date to be ready by, and never asks for an exam date",
    answers: { horizon: "none" }, steps: [{ step: "deadline", field: "title", is: "Choose your own date" }, { step: "deadline", has: ["choose a date"], lacks: ["exam or due date"] }], touches: ["deadline"], minutesChange: 0 },
  { says: "not being able to focus keeps every session to 20 minutes or less",
    answers: { struggle: "focus" }, step: "calendar", has: ["20 minutes or less"], lacks: ["30–45"], touches: ["calendar"], minutesChange: 0 },
  { says: "not being able to get started makes the first session 10 minutes, booked within 24 hours",
    answers: { struggle: "start" }, step: "calendar", has: ["first session", "10 minutes", "24 hours"], touches: ["calendar"], minutesChange: 0 },
  { says: "not being able to tell what you know brings a practice test early",
    answers: { struggle: "unsure" }, step: "reviews", has: ["practice test early", "notes closed"], touches: ["reviews"], minutesChange: 0 },
  { says: "forgetting, which the method is built for, changes nothing", answers: { struggle: "forget" }, unchanged: true },
  { says: "more than 2 weeks changes nothing, since the standard plan is built for weeks", answers: { horizon: "long" }, unchanged: true },
  { says: "what you will have to do with it changes nothing, since the plan only schedules", answers: { task: "apply" }, unchanged: true },
]);

const distributed = METHODS.find((m) => m.id === "distributed-practice");

test("Distributed Practice: with no deadline, no later step still asks for the exam or due date", () => {
  const plan = makePlan(distributed, { horizon: "none" });
  const deadline = plan.steps.find((step) => step.id === "deadline");
  assert(!/exam or due date/.test(`${deadline.title} ${deadline.instruction} ${deadline.mindset}`), "the deadline step still asks for an exam or due date");
});
