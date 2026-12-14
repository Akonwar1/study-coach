// Behaviour tests for a method's tailoring rules, one short case per rule.
//
// In tests/adapt/<method-id>.js:
//   ruleCases("pomodoro", [
//     { says: "two days left …", answers: { horizon: "soon" }, step: "focus", has: ["…"], lacks: ["…"] },
//   ]);
// A case builds the plan for `answers` and checks what its other fields say. Write the case first and watch it fail,
// then write the rule. A method's rules are not allowed to outrun its cases: a test fails for any rule that no case covers.
//
// Fields (all optional except `says` and `answers`):
//   step, field?, has?, lacks?, is?   the step's text (`field`, "instruction" unless said) contains / avoids / equals; `steps: [...]` for several
//   longestTimer                      no timer is longer than this many minutes, and no timed step has disappeared
//   adds: [{ id, minutes?, position? | after? }]   steps the plan gains, with their timer and where they sit
//   drops: [id]                       steps the plan loses
//   minutesChange                     total timer minutes against the standard plan
//   touches: [id]                     exactly these steps are marked as changed (a dropped step is gone, so it is not listed)
//   unchanged: true                   the plan is the standard one, with nothing changed
import { METHODS } from "../src/methods.js";
import { makePlan, plannedMinutes, ruleApplies, validatePlan } from "../src/plan.js";
import { assert, test } from "./harness.js";

/** Methods that have registered cases, so a test can insist that every method with rules has some. */
export const casedMethods = new Set();

const textOf = (step, field) => String(step[field ?? "instruction"]);

function checkText(tailored, expectation) {
  const { step: id, field, has = [], lacks = [], is } = expectation;
  const step = tailored.steps.find((candidate) => candidate.id === id);
  assert(step, `the plan has no step “${id}” (it has ${tailored.steps.map((s) => s.id)})`);
  const text = textOf(step, field);
  for (const word of has) assert(text.toLowerCase().includes(word.toLowerCase()), `“${id}” ${field ?? "instruction"} should include “${word}”, but says: ${text}`);
  for (const word of lacks) assert(!text.toLowerCase().includes(word.toLowerCase()), `“${id}” ${field ?? "instruction"} should not include “${word}”, but says: ${text}`);
  if (is !== undefined) assert(step[field ?? "instruction"] === is, `“${id}” ${field ?? "instruction"} should be “${is}”, but is “${step[field ?? "instruction"]}”`);
}

/** Throws an error saying what differed if the plan for the case's answers is not what the case says. */
export function checkCase(method, spec) {
  const standard = makePlan(method, { subject: "other" });
  const tailored = makePlan(method, { subject: "other", ...spec.answers });
  assert(validatePlan(tailored) === null, `the plan is not valid: ${validatePlan(tailored)}`);

  if (spec.unchanged) {
    assert(tailored.changes.length === 0 && JSON.stringify(tailored.steps) === JSON.stringify(standard.steps), "the plan should be the standard one, but something changed");
  } else {
    assert(tailored.changes.length > 0, "no rule applied to these answers");
  }
  for (const expectation of spec.steps ?? (spec.step ? [spec] : [])) checkText(tailored, expectation);
  if (spec.longestTimer !== undefined) {
    const timed = (plan) => plan.steps.filter((step) => step.minutes > 0).length;
    assert(Math.max(...tailored.steps.map((step) => step.minutes)) <= spec.longestTimer, `a timer is longer than ${spec.longestTimer} minutes`);
    assert(timed(tailored) === timed(standard), "a timed step disappeared");
  }
  const added = tailored.steps.filter((step) => !standard.steps.some((other) => other.id === step.id));
  if (spec.adds) {
    assert(added.map((step) => step.id).join() === spec.adds.map((a) => a.id).join(), `added steps should be ${spec.adds.map((a) => a.id)} but are ${added.map((s) => s.id)}`);
    for (const expected of spec.adds) {
      const index = tailored.steps.findIndex((step) => step.id === expected.id);
      if (expected.minutes !== undefined) assert(tailored.steps[index].minutes === expected.minutes, `“${expected.id}” should be ${expected.minutes} minutes`);
      if (expected.position !== undefined) assert(index === expected.position, `“${expected.id}” should be step ${expected.position + 1} but is step ${index + 1}`);
      if (expected.after !== undefined) assert(tailored.steps[index - 1]?.id === expected.after, `“${expected.id}” should come right after “${expected.after}”`);
    }
  }
  if (spec.drops) {
    const dropped = standard.steps.filter((step) => !tailored.steps.some((other) => other.id === step.id)).map((step) => step.id);
    assert(dropped.join() === spec.drops.join(), `dropped steps should be ${spec.drops} but are ${dropped}`);
  }
  if (spec.minutesChange !== undefined) {
    const change = plannedMinutes(tailored.steps) - plannedMinutes(standard.steps);
    assert(change === spec.minutesChange, `the total should change by ${spec.minutesChange} minutes but changes by ${change}`);
  }
  if (spec.touches) {
    const marked = tailored.steps.filter((step) => step.adjustedFor).map((step) => step.id);
    assert([...marked].sort().join() === [...spec.touches].sort().join(), `steps marked as changed should be ${spec.touches} but are ${marked}`);
  }
}

/** Registers a test for each case, and a test that every rule of the method is covered by a case with exactly its answers. */
export function ruleCases(methodId, cases) {
  const method = METHODS.find((candidate) => candidate.id === methodId);
  casedMethods.add(methodId);
  for (const spec of cases) test(`${method.name}: ${spec.says}`, () => checkCase(method, spec));
  test(`every rule of ${method.name} has a behaviour test`, () => {
    for (const rule of method.adapt ?? []) {
      const covered = cases.some((spec) => !spec.unchanged && ruleApplies(rule, spec.answers) && Object.keys(spec.answers).every((question) => question in rule.when));
      assert(covered, `no case in tests/adapt/${methodId}.js has just the answers of the rule “${rule.summary}” ${JSON.stringify(rule.when)}`);
    }
  });
}
