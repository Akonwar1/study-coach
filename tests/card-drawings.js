// The faint corner drawings on practice question cards (visual refresh 4a, step 2, 2026-12-02). The student asked for
// "more variety in images, maybe larger images", so each card's drawing is picked from its kind of question and its
// subject area, the same one every time the card is drawn.
import { CARD_DRAWINGS, drawingFor, renderCardDrawing } from "../src/card-drawings.js";
import { PRACTICE_KINDS } from "../src/practice.js";
import { SUBJECT_QUESTION } from "../src/questions.js";
import { assert, test } from "./harness.js";

const SUBJECTS = SUBJECT_QUESTION.options.map((option) => option.id).filter((id) => id !== "other");
const question = (kind, prompt) => ({ kind, prompt, concept: "An idea" });
const prompts = Array.from({ length: 40 }, (_, i) => `Question number ${i} about something`);

test("card drawings: every kind of question has one, and every subject area at least three of its own", () => {
  for (const kind of PRACTICE_KINDS) assert(CARD_DRAWINGS.kinds[kind.id], `no drawing for ${kind.label}`);
  for (const subject of SUBJECTS) assert(CARD_DRAWINGS.subjects[subject]?.length >= 3, `${subject} needs at least three drawings`);
  assert(CARD_DRAWINGS.general.length >= 3, "questions with no subject area get general drawings");
  const ids = [...Object.keys(CARD_DRAWINGS.kinds), ...Object.values(CARD_DRAWINGS.subjects).flat().map((d) => d.id), ...CARD_DRAWINGS.general.map((d) => d.id)];
  assert(new Set(ids).size === ids.length, "each drawing has its own name");
});

test("card drawings: a card's drawing comes from its kind or its subject area, and is the same every time", () => {
  for (const subject of [...SUBJECTS, "", "other"]) {
    const own = new Set([...(CARD_DRAWINGS.subjects[subject] ?? CARD_DRAWINGS.general).map((d) => d.id)]);
    for (const kind of PRACTICE_KINDS) {
      for (const prompt of prompts.slice(0, 8)) {
        const { id } = drawingFor(question(kind.id, prompt), subject);
        assert(id === kind.id || own.has(id), `${kind.id} on ${subject || "no subject"} drew ${id}`);
        assert(drawingFor(question(kind.id, prompt), subject).id === id, "the same question always gets the same drawing");
      }
    }
  }
});

test("card drawings: a set of questions on one subject gets a variety of drawings, not one over and over", () => {
  for (const subject of SUBJECTS) {
    const ids = new Set(prompts.map((prompt) => drawingFor(question("short-answer", prompt), subject).id));
    assert(ids.size >= 3, `${subject} drew only ${[...ids]}`);
  }
});

test("card drawings: drawn as hidden line art, with no words in them", () => {
  const node = renderCardDrawing(question("problem", "Evaluate fib(4)."), "quantitative");
  const svg = node.querySelector("svg");
  assert(node.classList.contains("practice-drawing") && node.getAttribute("aria-hidden") === "true", "screen readers skip it");
  assert(node.dataset.drawing === drawingFor(question("problem", "Evaluate fib(4)."), "quantitative").id, "it says which drawing it is");
  assert(svg?.getAttribute("viewBox") === "0 0 120 120" && svg.children.length > 0 && !svg.querySelector("text"), "line art in a 120 by 120 box, no text");
});
