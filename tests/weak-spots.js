// Weak spots handled automatically (PLAN.md, AI practice step 2c-2, part A): a new set on a topic already practised
// brings back questions to review from the bank and aims its new questions at the weakest ideas, in plain code, with
// the student's own focus, notes and switches always winning.
import { buildPracticePrompt, cleanPracticeRequest } from "../src/practice.js";
import { emptyBank, recordResult, setTopicLabel } from "../src/question-bank.js";
import { fitNote, fitSet, REVIEW_DAYS, worthRevisiting } from "../src/weak-spots.js";
import { assert, test } from "./harness.js";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 29, 15);
const RECURSION = { course: "CS 124", topic: "recursion", subject: "programming" };
const FORM = { ...RECURSION, focus: "", material: "", kinds: ["multiple-choice", "true-false", "short-answer", "problem"], count: 5, difficulty: "mixed", review: true, aim: true };
const question = (prompt, concept, { kind = "short-answer", level = "standard" } = {}) => ({ kind, concept, prompt, answer: "x", explanation: "", keyPoints: [], level });
const baseCase = question("What stops a recursive function?", "Base cases", { kind: "multiple-choice", level: "intro" });
const stack = question("What is the call stack?", "The call stack");
const memory = question("Recursion always uses less memory than a loop.", "Memory use", { kind: "true-false" });
const trace = question("Trace factorial(3).", "Tracing recursion", { kind: "problem", level: "challenging" });

/** A bank with `entries` recorded on recursion: [question, outcome, days ago]. */
function bankWith(entries) {
  const bank = emptyBank();
  entries.forEach(([q, outcome, daysAgo], i) => recordResult(bank, RECURSION, q, outcome, { at: NOW - daysAgo * DAY + i, attempt: `a${i}`, level: q.level }));
  return bank;
}
const prompts = (fit) => fit.review.map((q) => q.prompt);

test("weak spots: a missed or partly right question comes back on the next set, with nothing to press", () => {
  const fit = fitSet(bankWith([[baseCase, "missed", 0], [stack, "close", 0], [memory, "right", 0]]), FORM, NOW);
  assert(prompts(fit).includes(baseCase.prompt) && prompts(fit).includes(stack.prompt), `missed and close questions come back: ${prompts(fit)}`);
  assert(!prompts(fit).includes(memory.prompt), "a question just answered right waits");
  assert(fit.newCount === FORM.count - fit.review.length, `only the gap is asked of the AI: ${fit.newCount}`);
});

test("weak spots: a right answer comes back after 1, 3, 7 and then 16 days, each right answer pushing it further out", () => {
  assert(REVIEW_DAYS.join() === "1,3,7,16", `the app's Spaced Repetition gaps: ${REVIEW_DAYS}`);
  const after = (outcomes, daysAgo) => prompts(fitSet(bankWith(outcomes.map((outcome, i) => [memory, outcome, daysAgo + (outcomes.length - 1 - i) * 30])), FORM, NOW)).includes(memory.prompt);
  assert(!after(["right"], 0.5) && after(["right"], 1), "one right answer: back after a day");
  assert(!after(["right", "right"], 2) && after(["right", "right"], 3), "two in a row: after 3 days");
  assert(!after(["right", "right", "right"], 6) && after(["right", "right", "right"], 7), "three: after 7 days");
  assert(!after(["right", "right", "right", "right", "right"], 15) && after(["right", "right", "right", "right", "right"], 16), "four or more: after 16 days");
  assert(after(["right", "right", "missed"], 0), "a miss after a run of right answers starts it over");
});

test("weak spots: a question missed again after coming back is not repeated word for word; its idea gets a new question", () => {
  const fit = fitSet(bankWith([[baseCase, "missed", 2], [baseCase, "missed", 0], [stack, "missed", 0]]), FORM, NOW);
  assert(!prompts(fit).includes(baseCase.prompt), "missed twice in a row: not shown again as it was");
  assert(prompts(fit).includes(stack.prompt), "missed once: comes back");
  assert(fit.weakIdeas.some((idea) => idea.idea === "Base cases"), `its idea is aimed at instead: ${JSON.stringify(fit.weakIdeas)}`);
});

test("weak spots: questions brought back leave room for new ones, fit the kinds and level chosen, and are never already in the set", () => {
  const all = [[baseCase, "missed", 0], [stack, "missed", 0], [memory, "missed", 0], [trace, "missed", 0]];
  const five = fitSet(bankWith(all), FORM, NOW);
  assert(five.review.length === 2 && five.newCount === 3, `at most half of 5 come back: ${five.review.length}`);
  assert(fitSet(bankWith(all), { ...FORM, count: 3 }, NOW).review.length === 1, "1 of 3");
  const written = fitSet(bankWith(all), { ...FORM, kinds: ["short-answer"] }, NOW);
  assert(prompts(written).join() === stack.prompt, `only the kinds chosen: ${prompts(written)}`);
  const hard = fitSet(bankWith(all), { ...FORM, difficulty: "challenging" }, NOW);
  assert(prompts(hard).join() === trace.prompt, `a level chosen by the student wins: ${prompts(hard)}`);
  const adding = fitSet(bankWith(all), { ...FORM, count: 10 }, NOW, { exclude: [baseCase.prompt, "what is the CALL stack"] });
  assert(!prompts(adding).includes(baseCase.prompt) && !prompts(adding).includes(stack.prompt), `questions already in the set are left out: ${prompts(adding)}`);
});

test("weak spots: questions brought back are spread over ideas, misses first", () => {
  const otherBase = question("When does recursion stop?", "Base cases");
  const fit = fitSet(bankWith([[memory, "right", 2], [baseCase, "missed", 0], [otherBase, "missed", 0], [stack, "close", 0]]), FORM, NOW);
  assert(fit.review.length === 2, `two of five: ${prompts(fit)}`);
  assert(new Set(fit.review.map((q) => q.concept)).size === 2, `one per idea before a second on any idea: ${prompts(fit)}`);
  assert(!prompts(fit).includes(memory.prompt), "a right answer due for review waits behind misses");
});

test("weak spots: new questions are aimed at the weakest ideas, at most three, with how the answers went", () => {
  const strong = question("What is a stack frame?", "Stack frames");
  const bank = bankWith([[baseCase, "missed", 1], [baseCase, "missed", 0], [stack, "missed", 0], [stack, "right", 0], [memory, "close", 0], [trace, "missed", 0], [strong, "right", 0]]);
  const { weakIdeas } = fitSet(bank, FORM, NOW);
  assert(weakIdeas.length === 3, `three at most: ${JSON.stringify(weakIdeas)}`);
  assert(weakIdeas[0].idea === "Base cases" || weakIdeas[0].idea === "Tracing recursion", `weakest first: ${JSON.stringify(weakIdeas)}`);
  assert(!weakIdeas.some((idea) => idea.idea === "Stack frames"), "a solid idea is not aimed at");
  const base = weakIdeas.find((idea) => idea.idea === "Base cases");
  assert(base && base.right === 0 && base.answered === 2 && base.level === "needs-work", `how its answers went: ${JSON.stringify(base)}`);
});

test("weak spots: the student's focus or notes win, and each switch turns its part off", () => {
  const bank = bankWith([[baseCase, "missed", 0], [stack, "missed", 0]]);
  for (const [change, skipped] of [[{ focus: "chapter 3 only" }, "focus"], [{ material: "Base cases stop recursion." }, "notes"]]) {
    const fit = fitSet(bank, { ...FORM, ...change }, NOW);
    assert(fit.review.length === 0 && fit.weakIdeas.length === 0 && fit.newCount === FORM.count && fit.skipped === skipped, `${skipped}: nothing adjusted, ${JSON.stringify(fit)}`);
  }
  const noReview = fitSet(bank, { ...FORM, review: false }, NOW);
  assert(noReview.review.length === 0 && noReview.newCount === FORM.count && noReview.weakIdeas.length > 0, "Bring back questions to review off: only new questions, still aimed");
  const noAim = fitSet(bank, { ...FORM, aim: false }, NOW);
  assert(noAim.review.length > 0 && noAim.weakIdeas.length === 0, "Aim new questions at my weak ideas off: questions still come back, none aimed");
});

test("weak spots: a topic never practised is left exactly as it was asked for", () => {
  const fit = fitSet(emptyBank(), FORM, NOW);
  assert(fit.review.length === 0 && fit.weakIdeas.length === 0 && fit.newCount === FORM.count && !fit.skipped, JSON.stringify(fit));
  assert(fitNote(fit) === "", "and nothing is said");
});

test("weak spots: one plain line says what was adjusted and why", () => {
  const fit = fitSet(bankWith([[baseCase, "missed", 1], [baseCase, "missed", 0], [stack, "missed", 0]]), FORM, NOW);
  const note = fitNote(fit);
  assert(/1 question you missed came back/.test(note), `what came back: ${note}`);
  assert(/Base cases \(0 of 2 right\)/.test(note), `which ideas the new ones lean toward, and why: ${note}`);
  const due = fitSet(bankWith([[memory, "right", 2]]), FORM, NOW);
  assert(/1 question came back for review/.test(fitNote(due)), `a right answer due again: ${fitNote(due)}`);
  const focused = fitSet(bankWith([[stack, "missed", 0]]), { ...FORM, focus: "chapter 3" }, NOW);
  assert(/Following your focus/.test(fitNote(focused)), `the student's focus is named as the reason: ${fitNote(focused)}`);
  assert(!/due|overdue|late|behind/i.test(note + fitNote(due) + fitNote(focused)), "no schedule words");
});

test("weak spots: the question request carries the weak ideas, checked and limited, and the AI is told how to use them", () => {
  const raw = { ...FORM, weakIdeas: [
    { idea: "Base cases", right: 0, answered: 2, level: "needs-work" },
    { idea: "The call stack", right: 1, answered: 2, level: "getting-there" },
    { idea: "", right: 1, answered: 1, level: "needs-work" },
    { idea: "Memory use", right: 0, answered: 1, level: "solid" },
    { idea: "Tracing recursion", right: 0, answered: 1, level: "needs-work" },
    { idea: "Fourth", right: 0, answered: 1, level: "needs-work" },
  ] };
  const { request } = cleanPracticeRequest(raw);
  assert(request.weakIdeas.map((idea) => idea.idea).join() === "Base cases,The call stack,Tracing recursion", `blank, unknown-level and extra ideas dropped: ${JSON.stringify(request.weakIdeas)}`);
  const { user } = buildPracticePrompt(request);
  assert(/finds hard/.test(user) && /- Base cases \(0 of 2 right/.test(user), `the ideas are listed with how they went: ${user}`);
  assert(/about half/.test(user), "the AI is told to aim about half the new questions at them");
  assert(!/finds hard/.test(buildPracticePrompt(cleanPracticeRequest(FORM).request).user), "nothing is said when there are none");
});

// ---------- part B: Worth revisiting ----------

const SORTING = { course: "CS 124", topic: "sorting algorithms", subject: "programming" };
const HISTORY = { course: "HIST 172", topic: "the new deal", subject: "" };
const BANKS = { course: "HIST 172", topic: "bank failures", subject: "" };
const merge = question("What does merge sort do first?", "Merge sort");
const wpa = question("What was the WPA?", "Relief programs");
const fdic = question("What did the FDIC insure?", "Deposit insurance");
/** Records `entries` ([about, question, outcome, days ago]) in one bank. */
function bankOf(entries) {
  const bank = emptyBank();
  entries.forEach(([about, q, outcome, daysAgo], i) => recordResult(bank, about, q, outcome, { at: NOW - daysAgo * DAY + i, attempt: `b${i}` }));
  return bank;
}

test("worth revisiting: lists topics with questions ready to come back, naming their ideas, with nothing to press", () => {
  const bank = bankOf([[RECURSION, baseCase, "missed", 0], [RECURSION, stack, "close", 0], [RECURSION, memory, "right", 0], [SORTING, merge, "right", 0]]);
  setTopicLabel(bank, RECURSION, "Recursion");
  const list = worthRevisiting(bank, null, NOW);
  assert(list.length === 1, `only the topic with something ready to come back: ${JSON.stringify(list)}`);
  const [recursion] = list;
  assert(recursion.name === "Recursion" && recursion.course === "CS 124", `named by its header and class: ${JSON.stringify(recursion)}`);
  assert(recursion.ideas.join() === "Base cases,The call stack", `the ideas to look at again, misses first, without the one just got right: ${recursion.ideas}`);
  assert(recursion.about.topic === "recursion" && recursion.about.subject === "programming", "carries the topic as it was typed, so new answers join it");
});

test("worth revisiting: at most three topics, ones with misses first, and never the topic being practised", () => {
  const bank = bankOf([[SORTING, merge, "right", 3], [RECURSION, baseCase, "missed", 1], [HISTORY, wpa, "missed", 0], [BANKS, fdic, "missed", 2], [{ course: "MATH 241", topic: "limits" }, question("What is a limit?", "Limits"), "right", 20]]);
  const list = worthRevisiting(bank, null, NOW);
  assert(list.length === 3, `three at most: ${list.map((t) => t.name)}`);
  assert(list.every((t) => t.ideas.length > 0) && !list.some((t) => /sort|limit/i.test(t.name)), `topics with misses come before ones only waiting for review: ${list.map((t) => t.name)}`);
  const practising = worthRevisiting(bank, { course: "hist 172", topic: "The New Deal" }, NOW);
  assert(!practising.some((t) => t.about.topic === "the new deal"), `the topic being practised is left out: ${practising.map((t) => t.name)}`);
});

test("worth revisiting: nothing at all when nothing is ready to come back", () => {
  assert(worthRevisiting(emptyBank(), null, NOW).length === 0, "an empty bank");
  assert(worthRevisiting(bankOf([[RECURSION, baseCase, "right", 0], [SORTING, merge, "right", 0.5]]), null, NOW).length === 0, "only recent right answers");
});

test("worth revisiting: an idea missed again after coming back is still listed, since step A aims new questions at it", () => {
  const list = worthRevisiting(bankOf([[RECURSION, baseCase, "missed", 2], [RECURSION, baseCase, "missed", 0]]), null, NOW);
  assert(list.length === 1 && list[0].ideas.join() === "Base cases", JSON.stringify(list));
});
