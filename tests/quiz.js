// The quiz screen: option wording and hints, and that answering a question behaves.
import { ALL_QUESTIONS, QUESTIONS } from "../src/questions.js";
import { assert, test } from "./harness.js";
import { inAppFrame, pressNext, settle, wordCount } from "./helpers.js";

test("choosing a quiz option does not scroll the page back to the top", () => inAppFrame(async (page) => {
  page.scrollTo(0, 150);
  const before = page.scrollY;
  assert(before > 0, "the quiz was too short to scroll in this frame, so the test would prove nothing");
  page.document.querySelector(".option").click();
  await settle();
  assert(page.document.querySelector(".option[aria-pressed='true']"), "the option was not selected");
  assert(page.scrollY === before, `scrolled from ${before} to ${page.scrollY}`);
}));

// ---------- clear quiz choices ----------
// These check the shape of the wording, not whether it is clear. Whether a student recognises themselves in an
// option is the student's call; the numbers only stop an option from going back to a bare label.

test("every quiz option describes itself in a hint of a sentence or two", () => {
  for (const question of ALL_QUESTIONS) {
    for (const option of question.options) {
      assert(option.hint, `${question.id}/${option.id} has no hint`);
      const words = wordCount(option.hint);
      assert(words >= 6 && words <= 30, `${question.id}/${option.id} hint is ${words} words`);
      assert(option.hint !== option.label, `${question.id}/${option.id} hint repeats its label`);
    }
  }
});

test("struggle options describe a recognisable situation, not just a name for the problem", () => {
  for (const option of QUESTIONS.find((q) => q.id === "struggle").options) {
    assert(wordCount(option.hint) >= 12, `${option.id} hint is only ${wordCount(option.hint)} words`);
    assert(option.hint.includes(" I ") || /^I /.test(option.hint) || /\bmy\b|\bme\b/.test(option.hint), `${option.id} hint is not in the student's own voice`);
  }
});

test("options in one question have different labels, short enough to scan", () => {
  for (const question of ALL_QUESTIONS) {
    const labels = question.options.map((o) => o.label);
    assert(new Set(labels).size === labels.length, `${question.id} repeats a label`);
    for (const label of labels) assert(wordCount(label) <= 7, `${question.id}: “${label}” is too long`);
  }
});

test("every question on the quiz screen shows each option's hint", () => inAppFrame(async (page) => {
  for (let i = 0; i < ALL_QUESTIONS.length; i += 1) {
    const options = [...page.document.querySelectorAll(".option")];
    assert(options.length === ALL_QUESTIONS[i].options.length, `question ${i + 1} shows ${options.length} options`);
    for (const option of options) assert(option.querySelector(".option-hint"), `question ${i + 1}: “${option.textContent}” shows no hint`);
    options[0].click();
    await settle();
    await pressNext(page);
  }
}));
