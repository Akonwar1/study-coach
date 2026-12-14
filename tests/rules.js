// The structure around the rules, so each new method's rules are quick to write and check: ids, the shared kit,
// automatic checks and the review page's data. None of it changes what a student sees.
import { METHODS } from "../src/methods.js";
import { ALL_QUESTIONS } from "../src/questions.js";
import { crossMethodProblems, makePlan, plannedMinutes, planProblems, ruleProblems, validatePlan } from "../src/plan.js";
import * as kit from "../src/adapt-kit.js";
import { ADAPT } from "../src/adapt/index.js";
import { describeRules, ruleCoverage, ruleLabel, summarizeReview } from "../src/plan-review.js";
import { renderVisual } from "../src/visuals.js";
import { assert, test } from "./harness.js";

const recall = METHODS.find((m) => m.id === "active-recall");
const plan = (situation, method = recall) => makePlan(method, situation);

test("a rule can drop a step, and a rule that points at a missing step is reported", () => {
  const step = (id, minutes) => ({ id, title: `Step ${id}`, instruction: `Do ${id}.`, minutes });
  const method = { id: "made-up", session: [step("a", 5), step("b", 5), step("c", 0)], adapt: [
    { when: { horizon: ["soon"] }, because: "Short on time, so the middle step goes.", summary: "The middle step goes.", do: [{ op: "drop", step: "b" }] },
    { when: { horizon: ["long"] }, because: "A rule that points at a step that is not there.", summary: "Points at nothing.", do: [{ op: "drop", step: "z" }] },
  ] };
  const dropped = makePlan(method, { horizon: "soon" });
  assert(dropped.steps.map((s) => s.id).join() === "a,c" && validatePlan(dropped) === null, `steps ${dropped.steps.map((s) => s.id)}`);
  assert(dropped.changes.length === 1 && dropped.changes[0].kind === "horizon", "the drop should be recorded as a change");
  assert(planProblems(method, { horizon: "long" }).length === 1 && planProblems(method, { horizon: "soon" }).length === 0, "the missing step should be reported once");
});

test("every step of every method has an id, unique within its method, so a rule can point at it", () => {
  for (const method of METHODS) {
    const ids = method.session.map((step) => step.id);
    assert(ids.every((id) => typeof id === "string" && /^[a-z0-9-]+$/.test(id)), `${method.id}: ${ids}`);
    assert(new Set(ids).size === ids.length, `${method.id} repeats an id`);
  }
});

test("each method's rules live in their own file under src/adapt and are attached to the method", async () => {
  assert(ADAPT["active-recall"]?.length >= 6, "Active Recall's rules should be in src/adapt/active-recall.js");
  for (const method of METHODS) assert(method.adapt === ADAPT[method.id], `${method.id} is not using its file's rules`);
  const source = await (await fetch("./src/methods.js")).text();
  assert(!/^\s+adapt: \[/m.test(source), "methods.js still holds rules inline");
});

test("the rule kit builds the same plain data a rule is written as", () => {
  const same = (a, b, what) => assert(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}`);
  const step = { id: "n", title: "New", instruction: "Do it.", minutes: 1, visual: { name: "recall-choose" } };
  same(kit.set("check", { minutes: 3 }), { op: "set", step: "check", fields: { minutes: 3 } }, "set");
  same(kit.append("check", "More."), { op: "append", step: "check", text: "More." }, "append");
  same(kit.append("check", "More.", "tip"), { op: "append", step: "check", text: "More.", field: "tip" }, "append to a field");
  same(kit.drop("b"), { op: "drop", step: "b" }, "drop");
  same(kit.capTimers(3), { op: "capMinutes", max: 3 }, "capTimers");
  same(kit.insertAtStart(step), { op: "insert", at: "start", step }, "insertAtStart");
  same(kit.insertAfter("close", step), { op: "insert", after: "close", step }, "insertAfter");
  same(kit.insertBefore("close", step), { op: "insert", before: "close", step }, "insertBefore");
  same(kit.rule({ task: ["apply"] }, "A reason long enough.", "A short summary here.", kit.append("a", "x."), [kit.drop("b"), kit.drop("c")]),
    { when: { task: ["apply"] }, because: "A reason long enough.", summary: "A short summary here.", do: [kit.append("a", "x."), kit.drop("b"), kit.drop("c")] }, "rule");
  const byDeadline = kit.byDeadline("schedule", { soon: { because: "Why one.", summary: "One.", fields: { minutes: 1 } }, none: { because: "Why two.", summary: "Two.", fields: { minutes: 2 } } });
  same(byDeadline.map((r) => r.when), [{ horizon: ["soon"] }, { horizon: ["none"] }], "byDeadline keeps the deadline order and skips the ones not given");
  same(byDeadline[1].do, [{ op: "set", step: "schedule", fields: { minutes: 2 } }], "byDeadline sets the step");
});

// A small made-up method, and rules that are wrong in one way each, for the checks below.
const madeStep = (id, minutes = 5) => ({ id, title: `Step ${id}`, instruction: `Do ${id}.`, minutes });
const madeWith = (...adapt) => ({ id: "made-up", name: "Made up", minutes: 10, session: [madeStep("a"), madeStep("b"), madeStep("c", 0)], adapt });
const goodRule = kit.rule({ horizon: ["soon"] }, "Short on time, so the middle step goes away.", "The middle step goes away.", kit.drop("b"));
const aboutSoon = (...ops) => kit.rule({ horizon: ["soon"] }, "Short on time, so this changes for you.", "This changes for you.", ...ops);

test("the rule checks pass for every real method and catch each kind of mistake in a new one", () => {
  for (const method of METHODS) assert(ruleProblems(method).length === 0, `${method.id}: ${ruleProblems(method)[0]}`);
  assert(ruleProblems(madeWith(goodRule)).length === 0, `a good rule was flagged: ${ruleProblems(madeWith(goodRule))}`);
  const picture = { name: "recall-choose" };
  const wrong = {
    "an unknown question": kit.rule({ colour: ["red"] }, goodRule.because, goodRule.summary, kit.drop("b")),
    "an unknown answer": kit.rule({ horizon: ["tomorrow"] }, goodRule.because, goodRule.summary, kit.drop("b")),
    "no condition": kit.rule({}, goodRule.because, goodRule.summary, kit.drop("b")),
    "a reason that is too short": kit.rule({ horizon: ["soon"] }, "Short.", goodRule.summary, kit.drop("b")),
    "a summary of more than 12 words": kit.rule({ horizon: ["soon"] }, goodRule.because, "one two three four five six seven eight nine ten eleven twelve thirteen", kit.drop("b")),
    "an unknown operation": { ...goodRule, do: [{ op: "explode", step: "b" }] },
    "a step that is not there": aboutSoon(kit.drop("z")),
    "an insert with no place": aboutSoon({ op: "insert", step: { ...madeStep("n"), visual: picture } }),
    "an insert that reuses a step's id": aboutSoon(kit.insertAtStart({ ...madeStep("a"), visual: picture })),
    "an inserted step with no picture": aboutSoon(kit.insertAtStart(madeStep("n"))),
    "a timer cap of zero": aboutSoon(kit.capTimers(0)),
    "a rule that changes nothing": aboutSoon(kit.set("a", { minutes: 5 })),
    "a rule with nothing to do": { ...goodRule, do: [] },
  };
  for (const [label, bad] of Object.entries(wrong)) assert(ruleProblems(madeWith(bad)).length > 0, `${label} was not flagged`);
  const noIds = { ...madeWith(goodRule), session: [{ title: "A", instruction: "Do a.", minutes: 1 }, madeStep("b")] };
  assert(ruleProblems(noIds).length > 0, "a method with rules and a step with no id was not flagged");
});

test("no two methods share a rule's reason or summary, so two cards on one screen never repeat themselves", () => {
  assert(crossMethodProblems(METHODS).length === 0, crossMethodProblems(METHODS)[0]);
  const other = { ...madeWith(goodRule), id: "other" };
  assert(crossMethodProblems([madeWith(goodRule), other]).length > 0, "a repeated summary was not flagged");
  const different = madeWith(kit.rule({ horizon: ["soon"] }, "Another reason, written for another method.", "Another summary entirely.", kit.drop("b")));
  assert(crossMethodProblems([madeWith(goodRule), { ...different, id: "other" }]).length === 0, "different wording was flagged");
});

test("every picture a rule adds to a plan exists, and no plan strays far from the method's own length", () => {
  const ids = (questionId) => ALL_QUESTIONS.find((q) => q.id === questionId).options.map((o) => o.id);
  for (const method of METHODS.filter((m) => m.adapt)) {
    for (const operation of method.adapt.flatMap((r) => r.do).filter((o) => o.op === "insert")) {
      assert(renderVisual(operation.step.visual, { subject: "other" }), `${method.id}: “${operation.step.title}” names a picture that does not exist`);
    }
    for (const horizon of ids("horizon")) for (const struggle of ids("struggle")) for (const task of [undefined, ...ids("task")]) {
      const minutes = plannedMinutes(plan({ horizon, struggle, task }, method).steps);
      assert(minutes >= method.minutes * 0.4 && minutes <= method.minutes * 1.6, `${method.id} ${horizon}/${struggle}/${task}: ${minutes} min against its own ${method.minutes}`);
    }
  }
});

test("the rules review lists every rule with what it changes, before and after", () => {
  const rules = describeRules(recall);
  assert(rules.length === recall.adapt.length, `${rules.length} rules described for ${recall.adapt.length}`);
  assert(rules.every((r) => r.because && r.summary && r.changes.length + r.added.length + r.dropped.length > 0), "a rule shows nothing it changes");
  const forAnswer = (label) => rules.find((r) => r.when.some((w) => w.answers.includes(label)));
  assert(forAnswer("Today to 2 days").changes.some((c) => c.step === "Schedule your next review" && c.field === "title" && c.after === "Plan tonight’s and tomorrow’s re-tests"), "the deadline rule's title change is missing");
  const start = forAnswer("I can’t get started");
  assert(start.added.length === 1 && start.added[0].title === "Open it and write one line" && start.added[0].minutes === 2, `added: ${JSON.stringify(start.added)}`);
  assert(forAnswer("I can’t stay focused").changes.some((c) => c.field === "minutes" && c.before === 5 && c.after === 3), "the focus rule's timer change is missing");
});

test("rule coverage says which answers a method has rules for and which it does not yet", () => {
  const coverage = Object.fromEntries(ruleCoverage(recall).map((c) => [c.question, c]));
  assert(Object.keys(coverage).join() === "horizon,struggle,task", `questions: ${Object.keys(coverage)}`);
  assert(coverage.horizon.covered.join() === "soon,week,long,none" && coverage.horizon.missing.length === 0, JSON.stringify(coverage.horizon));
  assert(coverage.struggle.covered.join() === "unsure,focus,start" && coverage.struggle.missing.join() === "forget,confused,none", JSON.stringify(coverage.struggle));
  assert(coverage.task.covered.join() === "explain,apply" && coverage.task.missing.join() === "recall,mixed", JSON.stringify(coverage.task));
});

test("a review of the rules is written out in plain words, grouped by verdict, with the notes", () => {
  const rules = describeRules(recall);
  const labels = rules.map(ruleLabel);
  assert(labels[0] === "How long until the exam or deadline? Today to 2 days", `label: ${labels[0]}`);
  assert(new Set(labels).size === labels.length, "two rules share a label, so a verdict could not tell them apart");
  const text = summarizeReview("Active Recall", rules, {
    [labels[0]]: { verdict: "rewrite", note: "tonight is too early" },
    [labels[1]]: { verdict: "keep", note: "" },
    [labels[2]]: { verdict: "cut", note: "" },
  });
  assert(text.startsWith("Review of Active Recall’s rules"), `starts: ${text.slice(0, 40)}`);
  assert(text.includes("Keep: 1") && text.includes("Rewrite: 1") && text.includes("Cut: 1") && text.includes(`Not looked at yet: ${rules.length - 3}`), `counts: ${text.split("\n")[1]}`);
  assert(text.includes(`REWRITE\n- ${labels[0]}: “tonight is too early”`), "the rewrite note is missing");
  assert(text.includes(`CUT\n- ${labels[2]}`) && !text.includes(`- ${labels[1]}`), "cut or keep listed wrongly");
  assert(summarizeReview("Active Recall", rules, {}).includes(`Not looked at yet: ${rules.length}`), "an empty review should say nothing was looked at");
});
