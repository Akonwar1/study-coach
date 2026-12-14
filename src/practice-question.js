// One question card on the Practice tab (src/practice-view.js): its top line (broader category, idea, kind, level,
// "Back for review" and the tools that change it), the question's words, and then either the choices or a box for a
// written answer with the check done in the app, the model answer, any AI feedback and the student's own mark.
// Everything here only draws: what the student does goes back to the Practice screen through the actions passed in,
// and the screen keeps the state, saves it and redraws the card.
import { button, el } from "./dom.js";
import { renderIcon } from "./icons.js";
import { PRACTICE_DIFFICULTIES, PRACTICE_KINDS, splitPromptCode } from "./practice.js";
import { renderCardShelf } from "./card-shelf.js";
import { checkWrittenAnswer } from "./practice-check.js";

const GRADES = [
  { id: "got", label: "Got it" },
  { id: "partly", label: "Partly" },
  { id: "missed", label: "Missed it" },
];
const gradeLabel = (id) => GRADES.find((grade) => grade.id === id).label;
const kindLabel = (id) => PRACTICE_KINDS.find((kind) => kind.id === id).label;
export const difficultyLabel = (id) => PRACTICE_DIFFICULTIES.find((option) => option.id === id).label;
export const isChoice = (question) => question.kind === "multiple-choice" || question.kind === "true-false";

/**
 * How the student did on a question: "right", "close", "missed", or null before they have answered. Choice
 * questions are right or missed; a written answer goes by the student's own mark.
 */
export function outcome(question, progress) {
  if (isChoice(question)) return progress.picked === null ? null : progress.picked === question.answer ? "right" : "missed";
  return { got: "right", partly: "close", missed: "missed" }[progress.grade] ?? null;
}

// The choices on each question: what to ask for, how many, whether the result goes below the question or in its
// place, the note on the first new question, and the line saying what it does.
export const CHANGES = [
  // Named as actions, with an icon, because the student found plain adjectives ("Easier") read like information text.
  { label: "Make easier", icon: "M12 5v14M6 13l6 6 6-6", hint: "Same idea, fewer steps", variant: "easier", count: 1, place: "below", note: "Easier version of the question above" },
  { label: "Make harder", icon: "M12 19V5M6 11l6-6 6 6", hint: "Same idea, more to it", variant: "harder", count: 1, place: "below", note: "Harder version of the question above" },
  { label: "Add similar", icon: "M12 5v14M5 12h14", hint: "Two more on this idea", variant: "similar", count: 2, place: "below", note: "More like the question above" },
  { label: "Swap", icon: "M4 8h14l-4-4M20 16H6l4 4", hint: "A different question here", variant: "swap", count: 1, place: "instead", note: "Swapped in" },
];
// The tool suggested for each outcome. Plain code: no AI request is spent on it.
const SUGGEST = { missed: "Make easier", close: "Make easier", right: "Make harder" };

/** After a choice is picked: why the picked wrong choice tempts, and a fold-out explaining every choice. */
function choiceNotes(question, progress) {
  if (!question.choiceNotes) return [];
  const noteFor = (choice) => question.choiceNotes[question.choices.indexOf(choice)];
  const picked = progress.picked !== question.answer
    ? [el("p", { className: "practice-choice-note" }, [el("strong", { text: `Why not “${progress.picked}”: ` }), noteFor(progress.picked)])]
    : [];
  const all = el("details", { className: "practice-all-notes" }, [
    el("summary", { text: "Why each choice is right or wrong" }),
    el("ul", {}, question.choices.map((choice) => el("li", { className: choice === question.answer ? "correct" : "" }, [el("strong", { text: `${choice}: ` }), noteFor(choice)]))),
  ]);
  return [...picked, all];
}

/** The choices (`input`), and once one is picked, whether it was right and why (`result`). */
function renderChoices(question, progress, onAnswer) {
  const answered = progress.picked !== null;
  const choices = el("div", { className: "practice-choices" }, question.choices.map((choice) => {
    const node = button(choice, { onClick: () => onAnswer({ picked: choice }) });
    node.classList.add("practice-choice");
    node.setAttribute("aria-pressed", String(progress.picked === choice));
    if (answered) {
      node.disabled = true;
      if (choice === question.answer) node.classList.add("correct");
      else if (choice === progress.picked) node.classList.add("missed");
    }
    return node;
  }));
  if (!answered) return { input: [choices], result: [] };
  const right = progress.picked === question.answer;
  return { input: [choices], result: [
    el("p", { className: `practice-feedback ${right ? "right" : "not-quite"}`, attrs: { role: "status", tabindex: "-1" } }, right
      ? [el("strong", { text: "Right." })]
      : [el("strong", { text: "Not quite." }), ` The answer is: ${question.answer}`]),
    ...(question.explanation ? [el("p", { className: "practice-explain", text: question.explanation })] : []),
    ...choiceNotes(question, progress),
  ] };
}

/** The check done in the app: key points found or not, the final number, and the mark that suggests. */
function renderCheck(question, checked) {
  const result = checkWrittenAnswer(question, checked);
  if (result.points.length === 0 && !result.number) return [];
  const items = result.points.map(({ point, found }) => el("li", { className: found ? "found" : "" }, found
    ? [el("span", { className: "practice-check-mark", text: "✓", attrs: { "aria-hidden": "true" } }), `Mentioned: ${point}`]
    : [el("span", { className: "practice-check-mark", text: "○", attrs: { "aria-hidden": "true" } }), `Not found in your answer: ${point}`]));
  const { number } = result;
  if (number) {
    items.push(el("li", { className: number.match ? "found" : "" }, number.match
      ? [el("span", { className: "practice-check-mark", text: "✓", attrs: { "aria-hidden": "true" } }), `Your final number, ${number.given}, matches the answer.`]
      : [el("span", { className: "practice-check-mark", text: "○", attrs: { "aria-hidden": "true" } }), `Your final number, ${number.given}, does not match the answer, ${number.expected}.`]));
  }
  return [el("div", { className: "practice-check", attrs: { tabindex: "-1" } }, [
    el("p", { className: "practice-reveal-label", text: "Checked in the app" }),
    el("ul", {}, items),
    el("p", { className: "practice-check-suggest" }, [el("strong", { text: `Suggested mark: ${gradeLabel(result.suggested)}` }), " · you choose below. This looks for key words, so it can miss a right answer put another way."]),
  ])];
}

function renderFeedback(progress) {
  const { feedback } = progress;
  if (!feedback) return [];
  const row = (label, value) => (value ? [el("dt", { text: label }), el("dd", { text: value })] : []);
  return [el("div", { className: "practice-ai-feedback", attrs: { tabindex: "-1" } }, [
    el("p", { className: "practice-reveal-label", text: "AI feedback" }),
    ...(feedback.forTyped !== progress.checkedTyped ? [el("p", { className: "practice-ai-stale", text: "You’ve changed your answer since, so this is about your earlier one." })] : []),
    el("p", { className: "practice-ai-grade" }, [el("strong", { text: `AI suggests: ${gradeLabel(feedback.grade)}` })]),
    el("dl", {}, [
      ...row("What you got right", feedback.right),
      ...row("Still missing", feedback.missing),
      ...row("Watch out", feedback.misconception),
      ...row("Next time", feedback.nextStep),
    ]),
  ])];
}

/**
 * A written answer: the box (`input`), then once checked (`result`) the check, the model answer, AI feedback and the marks. `onTyped` saves
 * what is typed (without redrawing, which would lose the cursor); `feedbackAsk()` gives the "Get AI feedback" part.
 */
function renderWritten(question, progress, index, { onAnswer, onTyped, feedbackAsk }) {
  const id = `practice-answer-${index}`;
  const box = el("textarea", { attrs: { id, rows: question.kind === "problem" ? "5" : "3", placeholder: question.kind === "problem" ? "Work it out here, ending with your answer" : "Your answer" } });
  box.value = progress.typed;
  const parts = [el("label", { className: "practice-answer-label", text: question.kind === "problem" ? "Your working" : "Your answer", attrs: { for: id } }), box];
  if (!progress.revealed) {
    box.addEventListener("input", () => { progress.typed = box.value; onTyped(); });
    parts.push(button("Check my answer", { onClick: () => onAnswer({ revealed: true, checkedTyped: progress.typed }) }));
    return { input: parts, result: [] };
  }
  // Once checked, editing shows "Check again" in place, without redrawing (which would lose the cursor).
  const recheck = button("Check again", { onClick: () => onAnswer({ checkedTyped: progress.typed }) });
  recheck.hidden = progress.typed === (progress.checkedTyped ?? "");
  box.addEventListener("input", () => { progress.typed = box.value; recheck.hidden = progress.typed === (progress.checkedTyped ?? ""); onTyped(); });
  const grades = el("div", { className: "practice-grades", attrs: { role: "group", "aria-label": "How did you do?" } }, GRADES.map((grade) => {
    const node = button(grade.label, { onClick: () => onAnswer({ grade: grade.id }) });
    node.setAttribute("aria-pressed", String(progress.grade === grade.id));
    return node;
  }));
  parts.push(recheck);
  return { input: parts, result: [
    ...renderCheck(question, progress.checkedTyped ?? ""),
    el("div", { className: "practice-reveal", attrs: { tabindex: "-1" } }, [
      ...(question.steps ? [el("p", { className: "practice-reveal-label", text: "Worked solution" }), el("ol", { className: "practice-steps" }, question.steps.map((step) => el("li", { text: step })))] : []),
      el("p", { className: "practice-model-answer" }, [el("strong", { text: question.kind === "problem" ? "Answer: " : "Model answer: " }), question.answer]),
      ...(question.explanation ? [el("p", { className: "practice-explain", text: question.explanation })] : []),
    ]),
    ...renderFeedback(progress),
    ...feedbackAsk(),
    el("p", { className: "practice-reveal-label", text: "How did you do?" }),
    grades,
  ] };
}

/** The question's words, with any code in it shown as a code block between them. */
function renderPrompt(prompt) {
  const { before, code, after } = splitPromptCode(prompt);
  return el("div", { className: "practice-prompt" }, [
    ...(before ? [el("p", { text: before })] : []),
    ...(code ? [el("pre", { className: "practice-code", text: code })] : []),
    ...(after ? [el("p", { text: after })] : []),
  ]);
}

/** A small line icon from an SVG path, drawn in the text colour. */
function toolIcon(path) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
  line.setAttribute("d", path);
  svg.append(line);
  return svg;
}

/**
 * The tools on a question's top line. The student found a feedback-style row, then a filled panel, pulled
 * attention from the question, and then that plain outlined words did not look clickable (2026-11-15), so these are
 * small buttons styled like the app's others, each with an icon and an action name; hover or focus says what it does.
 * `writing` is the label of the tool whose request is under way on this question, else null; `busy` is true while any
 * AI request is under way; `full` is true when the set has no room for more questions.
 */
function renderChanges(question, progress, { writing, busy, full, onChange }) {
  const suggest = SUGGEST[outcome(question, progress)] ?? null;
  return el("div", { className: "practice-tools", attrs: { role: "group", "aria-label": "Change this question" } }, CHANGES.map((change) => {
    const isSuggested = change.label === suggest;
    const pressed = writing === change.label;
    const node = button(pressed ? "Writing…" : change.label, { disabled: busy || (full && change.place === "below"), onClick: () => onChange(change) });
    node.classList.add("practice-tool");
    node.prepend(toolIcon(change.icon));
    if (isSuggested) node.classList.add("suggested");
    const what = `${change.hint} · 1 AI request`;
    node.title = isSuggested ? `Suggested: ${what}` : what;
    node.setAttribute("aria-label", `${node.textContent}: ${change.hint}, uses 1 AI request${isSuggested ? " (suggested)" : ""}`);
    return node;
  }));
}

// On a card's tab, wide windows only: how the question went, with the same marks as the answers' history.
const TAB_WORDS = { right: "✓ Right", close: "~ Partly", missed: "✗ Missed" };

/** The tab's words for a question: how it went, or that a checked written answer still needs a mark. */
function tabWords(question, progress) {
  const result = outcome(question, progress);
  if (result) return TAB_WORDS[result];
  return !isChoice(question) && progress.revealed ? "Checked, mark it" : "Not answered yet";
}

/** The question's top line: its category, idea, kind, level and "Back for review". */
function renderTitle(question, index, { progress, category }) {
  return el("div", { className: "practice-q-title" }, [
    // The broader category sits above the idea, quieter, so the specific idea stays what the eye lands on.
    ...(category ? [el("p", { className: "practice-category", text: category })] : []),
    ...(question.concept ? [el("p", { className: "practice-concept", text: question.concept })] : []),
    el("p", { className: "practice-q-label", text: `Question ${index + 1} · ${kindLabel(question.kind)}` }),
    // The question's own level, so in a mixed set the hard ones can be told apart (the student, 2026-11-29). Always
    // on its own line, so where it sits does not depend on how wide the column is.
    ...(question.level ? [el("p", { className: "practice-q-level", attrs: { "data-kind": "level" } }, [renderIcon("level"), difficultyLabel(question.level)])] : []),
    // Brought back from the bank by the weak-spot fitting (2c-2), so the student knows why it is here again.
    ...(progress.review ? [el("p", { className: "practice-q-review", attrs: { "data-kind": "practice" } }, [renderIcon("review"), "Back for review"])] : []),
  ]);
}

/**
 * Question `index` as a card. `card` carries what the screen knows about it: `progress` (its answer slot),
 * `batchNote` (how its added group was asked for, or ""), `category` (its broader category, or ""), `changeError` (a
 * failure from its tools, or ""), `tools` (see renderChanges), the actions `onAnswer(change)`, `onTyped()` and
 * `feedbackAsk()` (see renderWritten), and for a wide window `wide`, `subject` (for its corner drawing) and `record()`
 * (the record on its idea, shown beside an unanswered question).
 */
export function renderQuestionCard(question, index, card) {
  const { progress, batchNote, changeError, tools } = card;
  const answer = isChoice(question) ? renderChoices(question, progress, card.onAnswer) : renderWritten(question, progress, index, card);
  const notes = batchNote ? [el("p", { className: "practice-batch-note", text: batchNote })] : [];
  // A failure from the tools, shown under the question's top line.
  const error = changeError ? [el("p", { className: "error practice-tools-error", text: changeError, attrs: { role: "alert" } })] : [];
  const attrs = { "data-question-kind": question.kind, tabindex: "-1" };
  if (card.wide) return foldedCard(question, index, card, { answer, notes, error, attrs });
  return el("li", { className: "practice-question", attrs }, [
    ...notes,
    // The topic leads, on its own; the student found it lost inside the small label line (2026-11-15).
    // Two fixed columns, so the tools sit in the same place on every question whatever the topic's length.
    el("div", { className: "practice-q-head" }, [renderTitle(question, index, card), renderChanges(question, progress, tools)]),
    ...error,
    renderPrompt(question.prompt),
    ...answer.input,
    ...answer.result,
  ]);
}

/**
 * On a wide window (visual refresh 4a, step 2, 2026-12-02), the card folded in two: the question, its answer box or
 * choices and its tools on the left; on the right, before an answer, the idea's night sky with its record as stars,
 * so the half is never empty (the student: "so it isn't just empty space that makes the site feel empty"), and once
 * answered, how it went with the sky below it. Above the card, a tab says where it stands, and things for the subject
 * stand on the card's top edge beside it (src/card-shelf.js). card.record() and card.skyAfter() draw the sky
 * (src/practice-view.js, which knows the idea's record).
 */
function foldedCard(question, index, card, { answer, notes, error, attrs }) {
  const { progress, tools } = card;
  const answered = answer.result.length > 0;
  const wait = isChoice(question)
    ? "Choose an answer and the explanation opens here, beside the question."
    : "Check your answer and the model answer opens here, beside it.";
  return el("li", { className: "practice-question is-folded", attrs: { ...attrs, "data-outcome": outcome(question, progress) ?? "" } }, [
    el("div", { className: "practice-q-top" }, [
      el("p", { className: "practice-q-tab", text: `Q${index + 1} · ${tabWords(question, progress)}` }),
      renderCardShelf(question, card.subject),
    ]),
    el("div", { className: "practice-q-ask" }, [
      ...notes,
      renderTitle(question, index, card),
      ...error,
      renderPrompt(question.prompt),
      ...answer.input,
      renderChanges(question, progress, tools),
    ]),
    el("div", { className: "practice-q-side" }, answered
      ? [el("p", { className: "practice-side-label", text: "How it went" }), ...answer.result, el("div", { className: "practice-sky-after" }, [card.skyAfter()])]
      : [el("p", { className: "practice-side-label", text: "This idea so far" }), ...card.record(), el("p", { className: "practice-q-wait", text: wait })]),
  ]);
}
