// How Dual Coding's guided session changes with the student's answers: one case for what each rule is meant to do.
// See tests/rule-cases.js for what a case can say. Step ids are those in src/methods.js.
import { METHODS } from "../../src/methods.js";
import { makePlan } from "../../src/plan.js";
import { assert, test } from "../harness.js";
import { ruleCases } from "../rule-cases.js";

ruleCases("dual-coding", [
  { says: "2 days left makes the sketch your review sheet, used again tonight and tomorrow, not a week from now",
    answers: { horizon: "soon" }, steps: [{ step: "explain", has: ["tonight", "tomorrow"] }, { step: "explain", field: "mindset", has: ["tonight"], lacks: ["week from now"] }], touches: ["explain"], minutesChange: 0 },
  { says: "not being able to focus cuts every timer to 4 minutes and takes half a page of material",
    answers: { struggle: "focus" }, step: "pick", has: ["half a page"], longestTimer: 4, minutesChange: -5, touches: ["pick", "read", "redraw"] },
  { says: "not being able to get started picks the smallest topic and counts three or four boxes as a full drawing",
    answers: { struggle: "start" }, steps: [{ step: "pick", has: ["smallest topic"] }, { step: "redraw", has: ["three or four boxes", "full drawing"] }], touches: ["pick", "redraw"], minutesChange: 0 },
  { says: "having to solve new problems traces one new case through the sketch, arrow by arrow",
    answers: { task: "apply" }, step: "explain", has: ["new case", "each arrow"], touches: ["explain"], minutesChange: 0 },
  { says: "forgetting, which the method is built for, changes nothing", answers: { struggle: "forget", material: "diagrams" }, unchanged: true },
  { says: "not making sense, which the method is built for, changes nothing", answers: { struggle: "confused" }, unchanged: true },
  { says: "having to explain it, which the method is built for, changes nothing", answers: { task: "explain" }, unchanged: true },
  { says: "more than 2 weeks changes nothing, since the sketch is already kept for review", answers: { horizon: "long" }, unchanged: true },
]);

const dualCoding = METHODS.find((m) => m.id === "dual-coding");

test("Dual Coding: 2 days left and solving new problems combine, so the last step has the two-day review and the new case", () => {
  const text = makePlan(dualCoding, { horizon: "soon", task: "apply" }).steps.find((step) => step.id === "explain").instruction.toLowerCase();
  assert(text.includes("tonight") && text.includes("new case"), `got: ${text}`);
});
