// The strength-of-evidence ratings: the rubric, the sources behind each score, cut-off notes, and the tags and panels that show them.
import { CRITERIA, describeNearCutoffs, DUNLOSKY_CODES, EVIDENCE, evidenceFor, hasEvidenceRating, nearCutoffs, rankByEvidence, ratingFor } from "../src/evidence-strength.js";
import { renderEvidenceBreakdown, renderEvidencePanel, renderEvidenceTag } from "../src/evidence-view.js";
import { renderMethodPage } from "../src/method-page.js";
import { METHOD_PAGES } from "../src/method-pages.js";
import { METHODS } from "../src/methods.js";
import { assert, test } from "./harness.js";

test("every method has an evidence rating whose scores, reasons and studies are all filled in", () => {
  for (const method of METHODS) assert(hasEvidenceRating(method.id), `${method.name} has no rating`);
  for (const [id, entry] of Object.entries(EVIDENCE)) {
    assert(METHODS.some((m) => m.id === id), `${id} is not a method`);
    assert(entry.supports.length > 30 && entry.dunlosky.length > 2, `${id}: missing summary`);
    for (const criterion of CRITERIA) {
      const part = entry.criteria[criterion.id];
      assert(part && [0, 1, 2].includes(part.score) && part.reason.length > 25, `${id}/${criterion.id}: needs a score of 0 to 2 and a reason`);
      assert(part.studies.length > 0, `${id}/${criterion.id}: names no study`);
    }
  }
});

test("every study an evidence score names is in that method's source list", () => {
  for (const [id, entry] of Object.entries(EVIDENCE)) {
    const sources = METHOD_PAGES[id].sources.join(" ");
    for (const criterion of CRITERIA) {
      for (const name of entry.criteria[criterion.id].studies) assert(sources.includes(name), `${id}/${criterion.id}: ${name} is not in its sources`);
    }
    for (const caution of entry.cautions) {
      assert(caution.studies.length > 0, `${id}: a caution names no study`);
      for (const name of caution.studies) assert(sources.includes(name), `${id} caution: ${name} is not in its sources`);
    }
    assert(entry.note.text.length > 20 && entry.note.studies.length > 0, `${id}: needs a note that names a study`);
    assert(entry.backed.length > 20 && entry.backed !== entry.note.text, `${id}: needs a line saying what the evidence backs`);
    for (const name of entry.note.studies) assert(sources.includes(name), `${id} note: ${name} is not in its sources`);
    if (entry.variation) assert(sources.includes("Donoghue"), `${id}: the I² figure comes from Donoghue & Hattie, which is not in its sources`);
  }
});

test("Dunlosky's outside ratings use only the codes in his key, and appear on the pages that have them", () => {
  for (const [id, entry] of Object.entries(EVIDENCE)) {
    if (!entry.dunloskyGrid) { assert(entry.dunlosky === "Not reviewed", `${id}: no grid but a rating`); continue; }
    for (const field of ["materials", "tasks", "classes"]) {
      const letters = entry.dunloskyGrid[field].split("-");
      assert(letters.length <= 2 && letters.every((l) => l in DUNLOSKY_CODES), `${id}.${field}: ${entry.dunloskyGrid[field]}`);
    }
    const text = renderEvidenceBreakdown(id).textContent;
    assert(text.includes("they rated: materials"), `${id}: the outside ratings are not shown`);
  }
  assert(!renderEvidenceBreakdown("pomodoro").textContent.includes("they rated: materials"), "nothing to show for a method Dunlosky did not review");
});

test("the rating follows the written rules: a gap in material or lasting learning stops Strong, and six points or fewer is Thin", () => {
  const full = { direct: 2, pooled: 2, agree: 2, material: 2, lasting: 2, field: 2 };
  assert(ratingFor(full) === "Strong", "perfect score");
  assert(ratingFor({ ...full, field: 1 }) === "Strong", "one missing point elsewhere is still Strong");
  assert(ratingFor({ ...full, lasting: 1 }) === "Moderate", "11 points but lasting learning not shown");
  assert(ratingFor({ ...full, material: 1 }) === "Moderate", "11 points but not across material");
  assert(ratingFor({ ...full, field: 1, direct: 1 }) === "Moderate", "10 points");
  assert(ratingFor({ direct: 1, pooled: 1, agree: 1, material: 1, lasting: 1, field: 1 }) === "Thin", "six points is thin");
  assert(ratingFor({ direct: 1, pooled: 1, agree: 1, material: 1, lasting: 1, field: 2 }) === "Moderate", "seven points");
});

test("ratings that one point could change are flagged, and steady ones are not", () => {
  const full = { direct: 2, pooled: 2, agree: 2, material: 2, lasting: 2, field: 2 };
  assert(nearCutoffs(full).length === 2 && nearCutoffs(full).every((f) => f.becomes === "Moderate"), "losing a point on material or lasting drops a perfect score");
  assert(describeNearCutoffs({ ...full, lasting: 1 }).includes("“lasting learning”") && describeNearCutoffs({ ...full, lasting: 1 }).includes("Strong"), "says what would change it");
  const steady = { direct: 0, pooled: 1, agree: 1, material: 0, lasting: 1, field: 1 };
  assert(nearCutoffs(steady).length === 0 && describeNearCutoffs(steady) === null, "a clearly thin method is not flagged");
});

// Today's ratings, pinned so that a change to a score or to the rubric is never silent. Update these when a method is re-rated.
test("each method keeps the rating and cut-off note the evidence review gave it", () => {
  const ratings = Object.fromEntries(METHODS.map((m) => [m.id, evidenceFor(m.id).rating]));
  assert(ratings["active-recall"] === "Strong" && ratings["distributed-practice"] === "Moderate" && ratings.interleaving === "Moderate" && ratings.pomodoro === "Thin" && ratings.sq3r === "Thin", `got ${JSON.stringify(ratings)}`);
  assert(evidenceFor("interleaving").nearCutoff.includes("“works across material”"), "interleaving is one point from Strong");
  assert(evidenceFor("feynman").nearCutoff === "Near a cut-off: one more point on any question would make it Moderate.", "many ways to cross is said briefly");
  assert(evidenceFor("sq3r").nearCutoff === null && evidenceFor("pomodoro").nearCutoff === null, "the bottom two are steady");
});

test("methods are ranked best supported first, and the library panel and page breakdown show every method and question", () => {
  const ranked = rankByEvidence(METHODS.map((m) => m.id));
  const totals = ranked.map((id) => evidenceFor(id).total);
  assert(ranked.length === METHODS.length && totals.every((t, i) => i === 0 || totals[i - 1] >= t), `got ${totals}`);
  let opened = null;
  const panel = renderEvidencePanel({ methods: METHODS, hasPage: () => true, onOpen: (id) => { opened = id; } });
  assert(panel.tagName === "DETAILS" && !panel.open && panel.querySelectorAll(".rating-row").length === METHODS.length, "closed panel with a row per method");
  panel.querySelector(".rating-row button").click();
  assert(opened === ranked[0], "the first row opens the best supported method");
  const breakdown = renderEvidenceBreakdown("interleaving");
  assert(breakdown.querySelectorAll(".criterion").length === CRITERIA.length && breakdown.querySelector(".rating-pill").textContent === "Moderate", "six questions and a rating");
  assert(renderEvidenceBreakdown("nonexistent") === null, "unknown method");
});

test("the evidence tag shows the rating, what backs it and the caveat, on library cards, result cards and method pages", () => {
  const tag = renderEvidenceTag("pomodoro");
  assert(tag.querySelector(".rating-pill").textContent === "Thin" && tag.querySelector(".rating-tag-note").textContent.startsWith("Worth knowing: "), "pill and caveat");
  assert(tag.querySelector(".rating-tag-backed").textContent.startsWith("What the research shows: "), "what backs it comes first");
  assert(tag.querySelector(".rating-tag-backed").compareDocumentPosition(tag.querySelector(".rating-tag-note")) & Node.DOCUMENT_POSITION_FOLLOWING, "backed before caveat");
  assert(renderEvidenceTag("nonexistent") === null, "unknown method");
  for (const method of METHODS) assert(renderEvidenceTag(method.id).querySelector(".rating-pill").textContent === evidenceFor(method.id).rating, `${method.id}: tag matches rating`);
  const page = renderMethodPage({ method: METHODS.find((m) => m.id === "sq3r"), page: METHOD_PAGES.sq3r, onBack() {}, onStart() {} });
  assert(page.querySelector(".rating-tag .rating-thin"), "the method page header carries the tag");
});
