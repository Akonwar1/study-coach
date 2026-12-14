// Weak spots in guided sessions (PLAN.md, AI practice step 2c-2, part C): a session picks the topic practised most
// recently (one in the quiz's subject area when there is one) and names its weak ideas on the step where the student
// chooses or works on material, with nothing to press. One quiet line at the top says which topic and has Change,
// which picks another topic, none, or turns it off everywhere (the fourth weak-spot switch on the Practice tab).
import { METHODS } from "../src/methods.js";
import { makePlan } from "../src/plan.js";
import { emptyBank, recordResult } from "../src/question-bank.js";
import { SUBJECT_QUESTION } from "../src/questions.js";
import { FOCUS_STEPS, focusNote, focusTopics, pickFocus, weakIdeasOf } from "../src/session-focus.js";
import { hasWalkthrough } from "../src/session.js";
import { assert, test } from "./harness.js";
import { activeKey, clickText, crunchQuiz, inAppFrame, readable, settle, takeQuiz, withCleanSession } from "./helpers.js";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 29, 15);
const CELLS = { course: "BIO 101", topic: "cell respiration", subject: "science" };
const RECURSION = { course: "CS 124", topic: "recursion", subject: "programming" };
const question = (prompt, concept) => ({ kind: "short-answer", concept, prompt, answer: "x", explanation: "", keyPoints: [], level: "standard" });
const krebs = question("Where does the Krebs cycle happen?", "The Krebs cycle");
const atp = question("How many ATP does glycolysis make?", "Glycolysis yield");
const membrane = question("What does the inner membrane hold?", "Electron transport");
const baseCase = question("What stops a recursive function?", "Base cases");
const stack = question("What is the call stack?", "The call stack");

/** A bank with `entries` recorded: [about, question, outcome, days ago]. */
function bankWith(entries) {
  const bank = emptyBank();
  entries.forEach(([about, q, outcome, daysAgo], i) => recordResult(bank, about, q, outcome, { at: NOW - daysAgo * DAY + i, attempt: `a${i}`, level: q.level }));
  return bank;
}
// Cell respiration practised two days ago with two ideas missed and one right; recursion yesterday with one missed.
const BOTH = [[CELLS, krebs, "missed", 2], [CELLS, atp, "close", 2], [CELLS, membrane, "right", 2], [RECURSION, baseCase, "missed", 1], [RECURSION, stack, "right", 1]];

test("session focus: the weak ideas are the ones not yet Solid, weakest first, at most three, with how the answers went", () => {
  const ideas = weakIdeasOf(bankWith(BOTH), CELLS);
  assert(ideas.map((idea) => idea.idea).join() === "The Krebs cycle,Glycolysis yield", `missed and partly right, not the one answered right: ${JSON.stringify(ideas)}`);
  assert(ideas[0].right === 0 && ideas[0].answered === 1, `with its counts: ${JSON.stringify(ideas[0])}`);
  const many = bankWith(["a", "b", "c", "d", "e"].map((letter, i) => [CELLS, question(`Q ${letter}?`, `Idea ${letter}`), "missed", i]));
  assert(weakIdeasOf(many, CELLS).length === 3, "three at most");
  assert(weakIdeasOf(bankWith(BOTH), { course: "X", topic: "nothing" }).length === 0, "a topic never practised has none");
});

test("session focus: a session picks the most recently practised topic with weak ideas, preferring the quiz's subject area", () => {
  const bank = bankWith(BOTH);
  assert(focusTopics(bank).map((topic) => topic.about.topic).join() === "recursion,cell respiration", `most recent first: ${JSON.stringify(focusTopics(bank))}`);
  assert(pickFocus(bank, "other")?.topic === "recursion", "with no subject area: the latest topic");
  assert(pickFocus(bank, undefined)?.topic === "recursion", "with no answer at all: the latest topic");
  assert(pickFocus(bank, "science")?.topic === "cell respiration", "with Biology chosen: the biology topic, though recursion is newer");
  assert(pickFocus(bank, "humanities") === null, "a subject area with no topic practised in it picks nothing, so ideas from another class are never named");
  const allRight = bankWith([[CELLS, membrane, "right", 0]]);
  assert(focusTopics(allRight).length === 0 && pickFocus(allRight, "science") === null, "a topic with nothing weak is not offered");
  assert(pickFocus(emptyBank(), "science") === null, "an empty bank picks nothing");
});

test("session focus: every method's focus step exists in its steps for every subject, and Try First and Problem First have none", () => {
  for (const method of METHODS.filter(hasWalkthrough)) {
    const stepId = FOCUS_STEPS[method.id];
    if (method.id === "try-first" || method.id === "problem-first") {
      assert(!stepId, `${method.name} is for material not studied yet, so practice weak spots do not fit it`);
      continue;
    }
    assert(stepId, `${method.name} names weak ideas on one step`);
    for (const { id: subject } of SUBJECT_QUESTION.options) {
      assert(makePlan(method, { subject }).steps.some((step) => step.id === stepId), `${method.name} has its step “${stepId}” for ${subject}`);
    }
  }
});

test("session focus: the note names the topic and its weak ideas on the focus step only, with wording for one idea or several", () => {
  const bank = bankWith(BOTH);
  const note = focusNote(bank, CELLS, "active-recall", "choose");
  assert(note, "Active Recall's choose step has a note");
  assert(note.heading.includes("cell respiration") || note.heading.includes("Cell respiration"), `the heading names the topic: ${note.heading}`);
  assert(note.text.includes("The Krebs cycle (0 of 1 right)") && note.text.includes("Glycolysis yield (0 of 1 right)"), `each idea with its counts: ${note.text}`);
  assert(/one of these/.test(note.text), `several ideas: ${note.text}`);
  const one = focusNote(bank, RECURSION, "active-recall", "choose");
  assert(one.text.includes("Base cases (0 of 1 right)") && !/one of these/.test(one.text), `one idea reads as one: ${one.text}`);
  assert(focusNote(bank, CELLS, "active-recall", "study") === null, "no note on a step that is not the focus step");
  assert(focusNote(bank, CELLS, "try-first", "skim") === null, "no note for a method without a focus step");
  assert(focusNote(bank, { course: "X", topic: "gone" }, "active-recall", "choose") === null, "no note when the topic has no weak ideas (or was removed)");
  for (const [methodId, stepId] of Object.entries(FOCUS_STEPS)) {
    for (const about of [CELLS, RECURSION]) {
      const text = focusNote(bank, about, methodId, stepId)?.text ?? "";
      assert(text.length > 20 && !/undefined|null|\s{2}/.test(text), `${methodId} reads cleanly: “${text}”`);
    }
  }
});

// ---------- in the app ----------

const BANK_KEY = "studyCoach.questionBank";
const PRACTICE_KEY = "studyCoach.practice";

/** Runs `check` with the bank set to `bank` and no saved session or practice settings, and puts everything back. */
async function withPractice(bank, check) {
  const keys = [BANK_KEY, PRACTICE_KEY];
  const saved = keys.map((key) => localStorage.getItem(key));
  localStorage.setItem(BANK_KEY, JSON.stringify(bank));
  localStorage.removeItem(PRACTICE_KEY);
  try {
    await withCleanSession(check);
  } finally {
    keys.forEach((key, i) => (saved[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, saved[i])));
  }
}

// Answers recorded just now, so they are the latest whatever day the tests run.
const recentBank = () => {
  const bank = emptyBank();
  const now = Date.now();
  BOTH.forEach(([about, q, outcome, daysAgo], i) => recordResult(bank, about, q, outcome, { at: now - daysAgo * DAY + i, attempt: `a${i}`, level: q.level }));
  return bank;
};

const focusLine = (page) => page.document.querySelector(".session-focus");
const focusBox = (page) => page.document.querySelector(".step-note.practice-focus");
const stepButton = (page, n) => page.document.querySelectorAll(".step-row")[n - 1];

/** Takes the crunch quiz (Biology, so Active Recall is first) and starts its guided session. */
async function startRecall(page) {
  await takeQuiz(page, crunchQuiz);
  await clickText(page, ".result-card.top button", "Start guided session");
  await settle();
  assert(page.document.querySelector(".session .progress")?.textContent.startsWith("Active Recall"), "the crunch quiz starts Active Recall");
}

test("session focus in the app: Active Recall names the biology topic's weak ideas on its choose step, with nothing to press", () => withPractice(recentBank(), () => inAppFrame(async (page) => {
  await startRecall(page);
  const line = focusLine(page);
  assert(line && /cell respiration/i.test(line.textContent), `the top line names the topic in the quiz's subject area: ${line?.textContent}`);
  assert(line.querySelector("button")?.textContent === "Change", "with a Change button");
  const chooseIndex = [...page.document.querySelectorAll(".step-row-title")].findIndex((row) => /Choose and size/.test(row.textContent)) + 1;
  stepButton(page, chooseIndex).click();
  await settle();
  const box = focusBox(page);
  assert(box && box.textContent.includes("The Krebs cycle (0 of 1 right)") && box.textContent.includes("Glycolysis yield"), `the choose step names the weak ideas: ${box?.textContent}`);
  assert(box.getAttribute("data-kind") === "practice", "in the practice colour, like the other weak-spot parts");
  readable(page);
  stepButton(page, chooseIndex + 1).click();
  await settle();
  assert(!focusBox(page), "the next step has no box");
  assert(focusLine(page), "the top line stays on every step");
})));

test("session focus in the app: Change picks another topic or none, and the choice survives leaving and resuming", () => withPractice(recentBank(), () => inAppFrame(async (page) => {
  await startRecall(page);
  const chooseIndex = [...page.document.querySelectorAll(".step-row-title")].findIndex((row) => /Choose and size/.test(row.textContent)) + 1;
  stepButton(page, chooseIndex).click();
  await settle();
  await clickText(page, ".session-focus button", "Change");
  const choices = [...page.document.querySelectorAll(".session-focus-choices button")].map((b) => b.textContent);
  assert(choices.some((text) => /recursion/i.test(text)) && choices.some((text) => /cell respiration/i.test(text)), `both practised topics are offered: ${choices}`);
  assert(choices.includes("None for this session") && choices.includes("Turn off for all sessions"), `with none and off: ${choices}`);
  await clickText(page, ".session-focus-choices button", choices.find((text) => /recursion/i.test(text)));
  assert(/recursion/i.test(focusLine(page).textContent), `the line now names recursion: ${focusLine(page).textContent}`);
  assert(focusBox(page)?.textContent.includes("Base cases (0 of 1 right)"), `the box now names recursion's weak idea: ${focusBox(page)?.textContent}`);
  assert(JSON.parse(localStorage.getItem(activeKey)).focus?.topic === "recursion", "the choice is saved with the session");
  await clickText(page, ".session-focus button", "Change");
  await clickText(page, ".session-focus-choices button", "None for this session");
  assert(!focusBox(page), "none: no box");
  assert(focusLine(page) && /Choose/.test(focusLine(page).textContent), `none: the line offers to choose one again: ${focusLine(page)?.textContent}`);
}).then(() => inAppFrame(async (page) => {
  await clickText(page, "button", "Resume");
  assert(focusLine(page) && !/recursion|cell respiration/i.test(focusLine(page).textContent), `resumed, still none: ${focusLine(page)?.textContent}`);
}))));

test("session focus in the app: Turn off for all sessions hides it, and the Practice tab's fourth switch turns it back on", () => withPractice(recentBank(), () => inAppFrame(async (page) => {
  await startRecall(page);
  await clickText(page, ".session-focus button", "Change");
  await clickText(page, ".session-focus-choices button", "Turn off for all sessions");
  assert(!focusLine(page) && !focusBox(page), "nothing about practice shows in the session");
  assert(JSON.parse(localStorage.getItem(PRACTICE_KEY)).form.guide === false, "remembered with the other weak-spot switches");
}).then(() => inAppFrame(async (page) => {
  await clickText(page, ".tab", "Practice");
  await settle();
  const label = [...page.document.querySelectorAll(".practice-fit label")].find((node) => node.textContent.includes("Name my weak ideas in guided sessions"));
  assert(label, "the Practice tab has the switch with the other weak-spot switches");
  const box = label.querySelector("input");
  assert(!box.checked, "and shows it off");
  box.click();
  await settle();
  assert(JSON.parse(localStorage.getItem(PRACTICE_KEY)).form.guide === true, "turning it on is remembered");
  await clickText(page, ".tab", "Coach me");
  await clickText(page, "button", "Resume");
  assert(focusLine(page), "and the session shows the top line again");
}))));

test("session focus in the app: with no practice yet, the session shows nothing about it", () => withPractice(emptyBank(), () => inAppFrame(async (page) => {
  await startRecall(page);
  assert(!focusLine(page) && !focusBox(page), "no line and no box");
})));
