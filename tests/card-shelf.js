// The things standing on top of each practice card on wide windows (visual refresh 4a, step 2, rounds four and five,
// 2026-12-02): the student kept round four's study shelf for decoration but not as a strip "pushing all the other
// stuff down", and chose round five's option 2, things standing on the card's top edge ("more freeform and
// comfortable"). Each card picks its own from its subject area's things and a few everyday ones.
import { renderCardShelf, SHELF_THINGS, shelfFor } from "../src/card-shelf.js";
import { SUBJECT_QUESTION } from "../src/questions.js";
import { assert, test } from "./harness.js";

const SUBJECTS = SUBJECT_QUESTION.options.map((option) => option.id).filter((id) => id !== "other");
const question = (prompt) => ({ kind: "short-answer", prompt, concept: "An idea" });
const prompts = Array.from({ length: 30 }, (_, i) => `Question number ${i} about something`);

test("card shelf: every subject area has at least three things of its own, and there are everyday things for any card", () => {
  for (const subject of SUBJECTS) assert(SHELF_THINGS.own[subject]?.length >= 3, `${subject} needs at least three things`);
  assert(SHELF_THINGS.everyday.length >= 4, "everyday things join every shelf");
  const names = [...Object.values(SHELF_THINGS.own).flat(), ...SHELF_THINGS.everyday];
  for (const name of names) assert(SHELF_THINGS.art[name], `${name} has a drawing`);
});

test("card shelf: a card's things come from its subject area and the everyday ones, the same every time", () => {
  for (const subject of [...SUBJECTS, "", "other"]) {
    const allowed = new Set([...(SHELF_THINGS.own[subject] ?? []), ...SHELF_THINGS.everyday]);
    for (const prompt of prompts.slice(0, 6)) {
      const things = shelfFor(question(prompt), subject);
      assert(things.length >= 3 && things.length <= 6, `${subject || "no subject"}: ${things.length} things`);
      assert(things.every((thing) => allowed.has(thing)), `${subject || "no subject"} shelved ${things}`);
      assert(new Set(things).size === things.length, "no thing twice on one card");
      assert(shelfFor(question(prompt), subject).join() === things.join(), "the same question always gets the same things");
    }
  }
});

test("card shelf: the cards of one set get different arrangements, not the same shelf over and over", () => {
  for (const subject of SUBJECTS) {
    const shelves = new Set(prompts.map((prompt) => shelfFor(question(prompt), subject).join()));
    assert(shelves.size >= 10, `${subject} made only ${shelves.size} different shelves`);
  }
});

test("card shelf: drawn as a picture screen readers skip, with no words in it", () => {
  const shelf = renderCardShelf(question("Evaluate fib(4)."), "programming");
  assert(shelf.classList.contains("practice-shelf") && shelf.getAttribute("aria-hidden") === "true", "screen readers skip it");
  assert(shelf.dataset.things === shelfFor(question("Evaluate fib(4)."), "programming").join(), "it says which things it holds");
  assert(shelf.querySelectorAll("[data-thing]").length === shelf.dataset.things.split(",").length, "each thing is drawn");
  assert(!shelf.querySelector("text"), "no words");
});
