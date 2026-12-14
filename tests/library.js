// The Method library: filters, tags and how each method is described.
import { describeFit, filterMethods, hasActiveFilters, NO_FILTERS } from "../src/library.js";
import { METHODS } from "../src/methods.js";
import { assert, test } from "./harness.js";
import { inAppFrame, resolvedColour, settle } from "./helpers.js";

const idsFor = (filters) => filterMethods(METHODS, { ...NO_FILTERS, ...filters }).map((m) => m.id);

test("no filters shows every method", () => {
  assert(idsFor({}).length === METHODS.length, "some methods were hidden");
});

test("filters narrow the list, and methods not tied to a filter always stay", () => {
  const forProblems = idsFor({ material: "problems" });
  assert(forProblems.includes("self-explanation") && !forProblems.includes("spaced-repetition"), `got ${forProblems}`);
  assert(forProblems.includes("pomodoro"), "Pomodoro is not tied to a material and should stay");
  const cramming = idsFor({ horizon: "soon" });
  assert(!cramming.includes("distributed-practice") && !cramming.includes("spaced-repetition"), `got ${cramming}`);
});

test("filters combine, and impossible combinations give an empty list", () => {
  const both = idsFor({ material: "facts", struggle: "forget" });
  assert(both.includes("spaced-repetition") && !both.includes("feynman"), `got ${both}`);
  assert(idsFor({ material: "diagrams", struggle: "forget", horizon: "soon" }).join() === "dual-coding", "expected only dual coding");
  assert(idsFor({ material: "problems", struggle: "forget", horizon: "soon" }).length === 0, "expected no matches");
  assert(idsFor({ material: "problems", struggle: "focus", horizon: "soon" }).join() === "pomodoro", "expected only pomodoro");
});

test("every method has tags for what it helps with and how it works", () => {
  for (const method of METHODS) {
    const { helps, how } = method.tags ?? {};
    assert(helps?.length > 0 && how?.length > 0, `${method.id} is missing tags`);
    assert([...helps, ...how].every((tag) => tag.trim() === tag && tag.length > 0), `${method.id} has a blank tag`);
  }
});

test("every method can be described for the library", () => {
  for (const method of METHODS) {
    const fit = describeFit(method);
    assert(fit.material && fit.struggle, `${method.id} has an empty description`);
  }
});

// ---------- tags as filters (2026-12-01) ----------
// Pressing a tag on a card shows only the methods with that tag; pressing it again, or its chip by the count, shows all.

const openLibrary = async (page) => {
  [...page.document.querySelectorAll(".tab")].find((tab) => tab.textContent.includes("Method library")).click();
  await settle();
};
const cardNames = (page) => [...page.document.querySelectorAll(".library-card-head h3")].map((h) => h.textContent);
const tagButton = (page, label) => [...page.document.querySelectorAll(".library-card .tag-filter")].find((b) => b.textContent === label);

test("a tag filter keeps only methods carrying that tag, and combines with the other filters", () => {
  const drawing = idsFor({ tag: "Drawing" });
  assert(drawing.join() === "dual-coding", `got ${drawing}`);
  const memory = idsFor({ tag: "Memory" });
  assert(memory.length > 1 && memory.every((id) => METHODS.find((m) => m.id === id).tags.helps.includes("Memory")), `got ${memory}`);
  assert(idsFor({ tag: "Memory", horizon: "soon" }).every((id) => memory.includes(id)), "the tag should narrow, never widen");
  assert(hasActiveFilters({ ...NO_FILTERS, tag: "Memory" }) && !hasActiveFilters(NO_FILTERS), "a chosen tag counts as a filter");
});

test("library: pressing a tag shows only methods with it, marks it, and pressing it again shows every method", () => inAppFrame(async (page) => {
  await openLibrary(page);
  tagButton(page, "Drawing").click();
  await settle();
  assert(cardNames(page).join() === "Dual Coding", `cards: ${cardNames(page)}`);
  assert(tagButton(page, "Drawing").getAttribute("aria-pressed") === "true", "the chosen tag should look pressed");
  assert(page.document.querySelector(".library-count").textContent === `Showing 1 of ${METHODS.length} methods`, "the count should follow");
  tagButton(page, "Drawing").click();
  await settle();
  assert(cardNames(page).length === METHODS.length, "pressing the tag again should show every method");
}));

test("library: a chosen tag has a chip by the count that clears it, and Clear filters clears it too", () => inAppFrame(async (page) => {
  await openLibrary(page);
  tagButton(page, "Memory").click();
  await settle();
  const chip = page.document.querySelector(".library-status .tag-chip");
  assert(chip && chip.textContent.includes("Memory"), "a chip should name the chosen tag");
  chip.click();
  await settle();
  assert(cardNames(page).length === METHODS.length && !page.document.querySelector(".tag-chip"), "the chip should clear the tag");
  tagButton(page, "Memory").click();
  await settle();
  [...page.document.querySelectorAll(".library-status button")].find((b) => b.textContent === "Clear filters").click();
  await settle();
  assert(cardNames(page).length === METHODS.length, "Clear filters should clear the tag");
}));

// The amber dashed “~25 min” chip was the one warm colour left on the library cards (2026-11-02 note).
test("library: the minutes chip on a card is a quiet neutral, not amber or dashed", () => inAppFrame(async (page) => {
  await openLibrary(page);
  const chip = page.document.querySelector(".library-card .duration");
  const style = page.getComputedStyle(chip);
  assert(style.borderTopStyle !== "dashed", "the chip should not be dashed");
  const amber = resolvedColour(page, chip, "var(--manila)");
  assert(style.color !== amber && style.borderTopColor !== amber, "the chip should not be amber");
  assert(style.color === resolvedColour(page, chip, "var(--ink-soft)"), "the chip should use the soft ink of the card's other small text");
}));
