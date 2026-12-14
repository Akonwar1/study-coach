// Tests of the rule-case helper itself (tests/rule-cases.js), using a small made-up method.
import { METHODS } from "../src/methods.js";
import * as kit from "../src/adapt-kit.js";
import { makePlan, ruleApplies } from "../src/plan.js";
import { assert, test } from "./harness.js";
import { casedMethods, checkCase } from "./rule-cases.js";

const step = (id, minutes) => ({ id, title: `Step ${id}`, instruction: `Do ${id}.`, minutes });
const made = {
  id: "made-up", name: "Made up", minutes: 10,
  session: [step("a", 5), step("b", 5), step("c", 0)],
  adapt: [kit.rule({ horizon: ["soon"] }, "Short on time, so the first step moves to tonight.", "The first step moves to tonight.",
    kit.set("a", { instruction: "Do a tonight, not tomorrow." }),
    kit.insertAtStart({ ...step("n", 2), visual: { name: "recall-choose" } }),
    kit.drop("b"),
    kit.capTimers(3))],
};
const right = { answers: { horizon: "soon" }, step: "a", has: ["tonight"], lacks: ["week"], longestTimer: 3, adds: [{ id: "n", minutes: 2, position: 0 }], drops: ["b"], minutesChange: -5, touches: ["a", "n"] };

test("a rule case passes when the plan does what it says", () => {
  checkCase(made, right);
  checkCase(made, { answers: { horizon: "week" }, unchanged: true });
  checkCase(made, { answers: { horizon: "soon" }, steps: [{ step: "a", field: "instruction", is: "Do a tonight, not tomorrow." }, { step: "a", field: "minutes", is: 3 }] });
});

test("a rule case fails, saying what differed, for each way the plan can be wrong", () => {
  const wrong = {
    "text that is missing": { ...right, has: ["tomorrow morning"] },
    "text that should not be there": { ...right, lacks: ["tonight"] },
    "a step that is not in the plan": { ...right, step: "zzz" },
    "a timer that is too long": { ...right, longestTimer: 2 },
    "an added step with the wrong id": { ...right, adds: [{ id: "other", minutes: 2, position: 0 }] },
    "an added step with the wrong minutes": { ...right, adds: [{ id: "n", minutes: 9, position: 0 }] },
    "an added step in the wrong place": { ...right, adds: [{ id: "n", minutes: 2, after: "a" }] },
    "a step that should have been dropped": { ...right, drops: ["c"] },
    "the wrong change in total minutes": { ...right, minutesChange: 5 },
    "a plan that was expected to stay the same": { answers: { horizon: "soon" }, unchanged: true },
    "the wrong steps marked as changed": { ...right, touches: ["a"] },
    "an exact text that differs": { answers: { horizon: "soon" }, step: "a", is: "Do a." },
  };
  for (const [label, spec] of Object.entries(wrong)) {
    let message = null;
    try { checkCase(made, spec); } catch (error) { message = error.message; }
    assert(message, `${label} was not caught`);
  }
});

test("a rule applies to exactly the answers it lists, and a case covers a rule only when its answers are just those", () => {
  const rule = made.adapt[0];
  assert(ruleApplies(rule, { horizon: "soon" }) && !ruleApplies(rule, { horizon: "week" }) && !ruleApplies(rule, {}), "ruleApplies is wrong");
  assert(ruleApplies(rule, { horizon: "soon", struggle: "focus" }), "other answers should not stop a rule applying");
  assert(makePlan(made, { horizon: "soon" }).changes.length === 1, "the made-up rule should apply");
});

test("every method that has rules has behaviour tests for each of them", () => {
  for (const method of METHODS.filter((m) => m.adapt?.length > 0)) assert(casedMethods.has(method.id), `${method.name} has rules but no ruleCases in tests/adapt/${method.id}.js`);
});
