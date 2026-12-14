// The question bank kept in the browser: every practice question shown, grouped by class and topic, with every result
// (right, close, missed), and the standing worked out from it, per idea, per topic and per class or subject area.
// Plain code, no AI request (PLAN.md, AI practice step 2c-1).
import {
  addQuestions, categoryFor, cleanBank, cleanCategoryName, emptyBank, levelOf, moveIdea, questionKey, recordResult, renameCategory, setTopicLabel, strengthOf,
  topicCategories, topicKey, topicLabelOf, topicStanding, whenLabel,
} from "../src/question-bank.js";
import { assert, test } from "./harness.js";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 15, 15);
const RECURSION = { course: "CS 124", topic: "recursion", subject: "programming" };
const question = (prompt, concept, kind = "short-answer") => ({ kind, concept, prompt, answer: "x", explanation: "", keyPoints: [] });
const baseCase = question("What stops a recursive function?", "Base cases", "multiple-choice");
const stack = question("What is the call stack?", "The call stack");
const memory = question("Recursion always uses less memory than a loop.", "Memory use", "true-false");

/** A bank with `entries` recorded on recursion: [question, outcome, days ago]. */
function bankWith(entries, about = RECURSION) {
  const bank = emptyBank();
  entries.forEach(([q, outcome, daysAgo], i) => recordResult(bank, about, q, outcome, { at: NOW - daysAgo * DAY + i, attempt: `a${i}` }));
  return bank;
}

test("question bank: the same wording is kept once, whatever its capitals, spacing or end punctuation", () => {
  assert(questionKey("What is  the call stack?") === questionKey("what is the call stack"), "wording differences that do not matter");
  assert(questionKey("What is the call stack?") !== questionKey("What is a call stack?"), "a different word is a different question");
  const bank = emptyBank();
  addQuestions(bank, RECURSION, [baseCase, stack], NOW);
  addQuestions(bank, { course: "cs 124 ", topic: "Recursion" }, [{ ...stack, prompt: "what is the call  stack" }, memory], NOW + 1);
  const topics = Object.values(bank.topics);
  assert(topics.length === 1, `class and topic are matched without caring about capitals, got ${topics.length} groups`);
  assert(topics[0].questions.length === 3, `three different questions, got ${topics[0].questions.length}`);
  addQuestions(bank, { course: "CS 124", topic: "sorting" }, [baseCase], NOW);
  assert(Object.keys(bank.topics).length === 2 && topicKey(RECURSION) !== topicKey({ course: "CS 124", topic: "sorting" }), "another topic is its own group");
});

test("question bank: each result is kept with its question, and marking the same answer again replaces it", () => {
  const bank = emptyBank();
  recordResult(bank, RECURSION, stack, "right", { at: NOW, attempt: "set1-2" });
  recordResult(bank, RECURSION, stack, "missed", { at: NOW + 1, attempt: "set1-2" }); // the student changed their mark
  const kept = Object.values(bank.topics)[0].questions[0];
  assert(kept.results.length === 1 && kept.results[0].outcome === "missed", `one result, the new mark: ${JSON.stringify(kept.results)}`);
  recordResult(bank, RECURSION, stack, "close", { at: NOW + 2, attempt: "set2-0" }); // answered again in a later set
  assert(kept.results.length === 2, "a later answer is added");
  recordResult(bank, RECURSION, stack, "maybe", { at: NOW + 3, attempt: "set3-0" });
  assert(kept.results.length === 2, "an outcome that is not right, close or missed is ignored");
});

test("question bank: strength counts recent answers more, with close in between", () => {
  const r = (outcome, daysAgo) => ({ outcome, at: NOW - daysAgo * DAY });
  assert(strengthOf([]) === null, "nothing answered has no strength");
  assert(strengthOf([r("right", 2), r("right", 1)]) === 1 && strengthOf([r("missed", 1)]) === 0, "all right is full, all missed is empty");
  assert(strengthOf([r("missed", 5), r("right", 1)]) > strengthOf([r("right", 5), r("missed", 1)]), "a recent right answer counts more than an old one");
  const close = strengthOf([r("close", 1)]);
  assert(close > 0 && close < 1, `close is partly right, got ${close}`);
  assert(levelOf(0.2).label === "Needs work" && levelOf(0.6).label === "Getting there" && levelOf(0.9).label === "Solid", "three plain levels");
});

test("question bank: a topic lists the ideas practised, weakest first, and the questions waiting for review", () => {
  const bank = bankWith([
    [baseCase, "right", 3], [baseCase, "right", 1],
    [stack, "missed", 2], [{ ...stack, prompt: "Why does each call get a frame?", concept: "the call stack" }, "close", 1],
    [memory, "missed", 2], [memory, "right", 0],
  ]);
  addQuestions(bank, RECURSION, [question("What is tail recursion?", "Tail calls")], NOW); // shown, never answered
  const standing = topicStanding(bank, RECURSION);
  assert(standing.ideas.map((idea) => idea.concept).join() === "The call stack,Memory use,Base cases", `weakest first: ${standing.ideas.map((i) => i.concept)}`);
  const callStack = standing.ideas[0];
  assert(callStack.questions === 2 && callStack.missed === 1 && callStack.close === 1 && callStack.right === 0, `an idea's wording is matched without capitals: ${JSON.stringify(callStack)}`);
  assert(standing.questions === 5 && standing.answered === 4, `5 questions kept, 4 answered: ${standing.questions}, ${standing.answered}`);
  assert(standing.toReview === 2, `the two whose last answer was missed or close wait for review (memory was then answered right), got ${standing.toReview}`);
  assert(standing.notTried === 1, "an idea shown but never answered is counted apart");
  assert(standing.lastPracticed === NOW + 5, "when this topic was last answered");
  assert(topicStanding(bank, { course: "CS 124", topic: "graphs" }) === null, "a topic never practised has no standing");
});

test("question bank: a saved bank comes back whole, and anything broken is dropped", () => {
  const bank = bankWith([[baseCase, "right", 1], [stack, "missed", 0]]);
  const back = cleanBank(JSON.parse(JSON.stringify(bank)));
  assert(topicStanding(back, RECURSION).ideas.length === 2, "a saved bank comes back whole");
  for (const junk of [null, "text", 5, { topics: "x" }, { version: 1, topics: { k: { questions: [{ prompt: 3 }] } } }]) {
    const cleaned = cleanBank(junk);
    assert(Object.values(cleaned.topics).every((topic) => topic.questions.length === 0), `junk is dropped: ${JSON.stringify(junk)}`);
  }
  const many = emptyBank();
  for (let i = 0; i < 40; i += 1) recordResult(many, RECURSION, stack, "right", { at: NOW + i, attempt: `a${i}` });
  assert(Object.values(many.topics)[0].questions[0].results.length <= 20, "only the most recent results of a question are kept, so storage stays small");
});

test("question bank: when a topic was last practised reads as a day, not a date", () => {
  assert(whenLabel(NOW - 60_000, NOW) === "today", whenLabel(NOW - 60_000, NOW));
  assert(whenLabel(NOW - DAY, NOW) === "yesterday", whenLabel(NOW - DAY, NOW));
  assert(whenLabel(NOW - 4 * DAY, NOW) === "4 days ago", whenLabel(NOW - 4 * DAY, NOW));
});

test("question bank: answers saved before levels were kept are cleared once, with topics left empty", () => {
  // From the student (2026-11-15): answers from before levels and categories existed made Your stats look wrong
  // ("ungrouped and unleveled"), and they asked for them to be removed. Their level cannot be known, so they go.
  const kept = (prompt, results) => ({ key: questionKey(prompt), question: { kind: "short-answer", concept: "Idea", prompt }, addedAt: 1, results });
  const old = { version: 1, topics: {
    "hist 277|indigenous federal u.s policy and its effects today": { course: "HIST 277", topic: "Indigenous federal U.S policy and its effects today", subject: "", questions: [
      kept("Old one?", [{ outcome: "right", at: NOW, attempt: "a" }]), kept("Shown only?", []),
    ] },
    "cs 124|recursion": { course: "CS 124", topic: "recursion", subject: "", questions: [
      kept("Leveled?", [{ outcome: "missed", at: NOW, attempt: "b", level: "standard" }, { outcome: "right", at: NOW - 1, attempt: "c" }]), kept("Unanswered?", []),
    ] },
  } };
  const cleaned = cleanBank(old);
  assert(Object.keys(cleaned.topics).join() === "cs 124|recursion", `a topic left with no answers is gone: ${Object.keys(cleaned.topics)}`);
  const results = cleaned.topics["cs 124|recursion"].questions.flatMap((q) => q.results);
  assert(results.length === 1 && results[0].level === "standard", `only the answer with a level is left: ${JSON.stringify(results)}`);
  assert(cleaned.topics["cs 124|recursion"].questions.length === 2, "questions shown on a topic that still has answers are kept");
  assert(cleaned.version >= 2, "the bank is marked as cleaned");
  const again = cleanBank(JSON.parse(JSON.stringify({ ...cleaned, topics: { ...cleaned.topics, "x|y": { course: "X", topic: "y", subject: "", questions: [kept("Later, no level?", [{ outcome: "right", at: NOW, attempt: "d" }])] } } })));
  assert(again.topics["x|y"].questions[0].results.length === 1, "it happens once: a cleaned bank is never cleared again");
});

test("question bank: a topic keeps the first short label it was given, through saving", () => {
  const bank = emptyBank();
  const about = { course: "HIST 277", topic: "Indigenous federal U.S policy and its effects today" };
  addQuestions(bank, about, [stack], NOW);
  setTopicLabel(bank, about, "Federal Indian policy");
  setTopicLabel(bank, about, "US Indian policy");
  setTopicLabel(bank, about, "");
  const saved = cleanBank(JSON.parse(JSON.stringify(bank)));
  assert(topicLabelOf(saved.topics[topicKey(about)]) === "Federal Indian policy", "the first label stays, so headers do not change from set to set");
  addQuestions(saved, RECURSION, [baseCase], NOW);
  assert(topicLabelOf(saved.topics[topicKey(RECURSION)]) === "Recursion", "a topic with no label shows a short name made from what was typed");
});

// Step B of broader categories (agreed 2026-11-15, “AI names, you can change”): the student renames a category or moves
// an idea to another one, in Your stats, with no AI request; their names win over what the AI wrote, from then on.
const withCategory = (q, category) => ({ ...q, category });
const tracing = question("What does sum(3) return?", "Tracing recursion");

test("question bank: renaming a category renames it for every idea on that topic, answered or not, and nowhere else", () => {
  const bank = bankWith([[withCategory(stack, "Recursion and memory"), "missed", 1], [withCategory(baseCase, "Writing recursion"), "right", 1]]);
  addQuestions(bank, RECURSION, [withCategory(memory, "Recursion and memory")], NOW);
  const sorting = { course: "CS 124", topic: "sorting" };
  recordResult(bank, sorting, withCategory(question("Is merge sort stable?", "Stability"), "Recursion and memory"), "right", { at: NOW, attempt: "s" });
  const result = renameCategory(bank, RECURSION, "recursion and memory ", "Stack and memory");
  assert(result.name === "Stack and memory" && !result.merged, `it says the new name: ${JSON.stringify(result)}`);
  assert(topicCategories(bank, RECURSION).join(" | ") === "Stack and memory | Writing recursion", `the topic's categories: ${topicCategories(bank, RECURSION).join(" | ")}`);
  const entry = bank.topics[topicKey(RECURSION)];
  assert(categoryFor(entry, memory) === "Stack and memory", "an idea not answered yet is renamed too");
  assert(topicCategories(bank, sorting).join() === "Recursion and memory", "another topic with the same name keeps it");
  addQuestions(bank, RECURSION, [withCategory(question("What does each frame hold?", "The call stack"), "Recursion and memory")], NOW + 1);
  assert(topicCategories(bank, RECURSION).join(" | ") === "Stack and memory | Writing recursion", "a later AI question on a renamed idea joins the new name, not the old");
  const saved = cleanBank(JSON.parse(JSON.stringify(bank)));
  assert(topicCategories(saved, RECURSION)[0] === "Stack and memory", "the rename survives saving");
});

test("question bank: renaming a category to one the topic already has merges the two, in the existing wording", () => {
  const bank = bankWith([[withCategory(stack, "Recursion and memory"), "missed", 1], [withCategory(baseCase, "Writing recursion"), "right", 1]]);
  const result = renameCategory(bank, RECURSION, "Recursion and memory", "writing RECURSION");
  assert(result.name === "Writing recursion" && result.merged, `merged into the existing wording: ${JSON.stringify(result)}`);
  assert(topicCategories(bank, RECURSION).join() === "Writing recursion", "one category is left");
});

test("question bank: moving an idea files it and every question on it under another category, new or existing", () => {
  const bank = bankWith([[withCategory(stack, "Recursion and memory"), "missed", 1], [withCategory(memory, "Recursion and memory"), "right", 1], [withCategory(tracing, "Writing recursion"), "right", 1]]);
  const moved = moveIdea(bank, RECURSION, "memory use", "writing recursion");
  assert(moved.name === "Writing recursion" && !moved.created, `moved into the existing wording: ${JSON.stringify(moved)}`);
  const entry = bank.topics[topicKey(RECURSION)];
  assert(categoryFor(entry, memory) === "Writing recursion" && categoryFor(entry, stack) === "Recursion and memory", "only that idea moves");
  const fresh = moveIdea(bank, RECURSION, "The call stack", "  The call   stack ");
  assert(fresh.name === "The call stack" && fresh.created, `a new category: ${JSON.stringify(fresh)}`);
  assert(!topicCategories(bank, RECURSION).includes("Recursion and memory"), "a category left with no ideas is gone");
  addQuestions(bank, RECURSION, [withCategory(question("Can recursion overflow?", "Memory use"), "Recursion and memory")], NOW + 1);
  assert(categoryFor(bank.topics[topicKey(RECURSION)], memory) === "Writing recursion", "a later AI question on a moved idea follows the move");
});

test("question bank: a category name must be a short, real name", () => {
  assert(cleanCategoryName("  Federal   acts ").name === "Federal acts", "spaces are tidied");
  assert(cleanCategoryName("   ").error, "an empty name is refused");
  assert(cleanCategoryName("x".repeat(61)).error, "a name over 60 characters is refused");
  assert(cleanCategoryName("not grouped yet").error, "the name of the ungrouped row is refused");
  const bank = bankWith([[withCategory(stack, "Recursion and memory"), "missed", 1]]);
  assert(renameCategory(bank, RECURSION, "Recursion and memory", " ").error && topicCategories(bank, RECURSION).join() === "Recursion and memory", "a refused rename changes nothing");
  assert(moveIdea(bank, RECURSION, "The call stack", "").error, "nor does a refused move");
});

// A level for every question (2c-1+++, 2026-11-29): "A mix" is a choice in the form, never a question's level.
test("question bank: an answer is never saved at “A mix”, only at a real level or none", () => {
  const bank = emptyBank();
  recordResult(bank, RECURSION, stack, "right", { at: NOW, attempt: "a", level: "mixed" });
  recordResult(bank, RECURSION, stack, "missed", { at: NOW + 1, attempt: "b", level: "challenging" });
  const levels = bank.topics[topicKey(RECURSION)].questions[0].results.map((result) => result.level);
  assert(levels.join() === ",challenging" && levels[0] === null, `“A mix” becomes no level: ${JSON.stringify(levels)}`);
});

test("question bank: answers saved at “A mix” are removed once, with their questions and any topic left with no answers", () => {
  // The student (2026-11-29): their real level cannot be known, so "I would just remove the questions".
  const kept = (prompt, results) => ({ key: questionKey(prompt), question: { kind: "short-answer", concept: "Idea", prompt }, addedAt: 1, results });
  const old = { version: 2, topics: {
    "hist 277|treaties": { course: "HIST 277", topic: "treaties", subject: "", questions: [kept("Mixed only?", [{ outcome: "right", at: NOW, attempt: "a", level: "mixed" }])] },
    "cs 124|recursion": { course: "CS 124", topic: "recursion", subject: "", questions: [
      kept("Both?", [{ outcome: "missed", at: NOW, attempt: "b", level: "standard" }, { outcome: "right", at: NOW - 1, attempt: "c", level: "mixed" }]),
      kept("Mixed here?", [{ outcome: "right", at: NOW, attempt: "d", level: "mixed" }]), kept("Unanswered?", []),
    ] },
  } };
  const cleaned = cleanBank(old);
  assert(Object.keys(cleaned.topics).join() === "cs 124|recursion", `a topic left with no answers is gone: ${Object.keys(cleaned.topics)}`);
  const questions = cleaned.topics["cs 124|recursion"].questions;
  assert(questions.map((question) => question.question.prompt).join() === "Both?,Unanswered?", `a question answered only at “A mix” goes: ${questions.map((question) => question.question.prompt)}`);
  assert(questions[0].results.length === 1 && questions[0].results[0].level === "standard", `only the real-level answer is left: ${JSON.stringify(questions[0].results)}`);
  assert(cleaned.version === 3, "the bank is marked as cleaned");
  const later = { ...cleaned, topics: { ...cleaned.topics, "x|y": { course: "X", topic: "y", subject: "", questions: [kept("No level?", [{ outcome: "right", at: NOW, attempt: "e", level: null }])] } } };
  assert(cleanBank(JSON.parse(JSON.stringify(later))).topics["x|y"]?.questions[0].results.length === 1, "it happens once: a cleaned bank is never cleared again");
});

test("question bank: each idea lists its answers oldest first, for the star map's stars (visual refresh 4a, step 2)", () => {
  const twoBase = question("Which call returns without recursing?", "Base cases", "multiple-choice");
  const bank = bankWith([[baseCase, "missed", 5], [stack, "right", 4], [twoBase, "close", 3], [baseCase, "right", 1]]);
  const ideas = topicStanding(bank, RECURSION).ideas;
  const base = ideas.find((idea) => idea.concept === "Base cases");
  assert(base.outcomes.join() === "missed,close,right", `oldest first, across the idea's questions: ${base.outcomes}`);
  assert(ideas.find((idea) => idea.concept === "The call stack").outcomes.join() === "right", "one answer, one star");
});
