// The star map beside a practice question on wide windows (visual refresh 4a, step 2, rounds five to ten, 2026-12-02):
// each idea is a constellation in a small deep-night sky, one star per answer, with a soft aurora of its own. The
// student: Missed as a dim star, not a ring; the star this answer will light as a soft glow, not a dashed outline;
// places still to come faint; and every idea's aurora different ("the exact same in every card ... is stark").
import { AURORA_FLOWS, auroraFor, renderIdeaSky, renderStarKey, SKY_BOX, starPlaces } from "../src/star-map.js";
import { assert, test } from "./harness.js";

const concepts = Array.from({ length: 24 }, (_, i) => `Idea number ${i}`);
const map = (node) => node.querySelector(".practice-sky-map");
const count = (node, selector) => node.querySelectorAll(selector).length;

test("star map: every idea has seven places inside the sky, the same every time, and ideas get different shapes", () => {
  const shapes = new Set();
  for (const concept of concepts) {
    const { places } = starPlaces(concept);
    assert(places.length === 7, `${concept} has ${places.length} places`);
    for (const [x, y] of places) assert(x >= 0 && x <= SKY_BOX.width && y >= 0 && y <= SKY_BOX.height, `${concept}: a place outside the sky at ${x}, ${y}`);
    assert(JSON.stringify(starPlaces(concept)) === JSON.stringify({ places, close: starPlaces(concept).close }), "the same idea always gets the same constellation");
    shapes.add(places.map(([x, y]) => `${Math.round(x / 40)},${Math.round(y / 40)}`).join(" "));
  }
  assert(shapes.size >= 12, `ideas look different from one another: only ${shapes.size} shapes among ${concepts.length}`);
});

test("star map: one star per answer in order, a glowing place for this answer, and faint places still to come", () => {
  const sky = renderIdeaSky({ concept: "Base cases", outcomes: ["right", "missed", "close"], waiting: true });
  assert(count(sky, ".star-right") === 1 && count(sky, ".star-missed") === 1 && count(sky, ".star-close") === 1, "one star for each answer, by how it went");
  assert(count(sky, ".star-waiting") === 1, "one place waits for this answer");
  assert(count(sky, ".star-to-come") === 3, `the other places wait faintly: ${count(sky, ".star-to-come")}`);
  assert(count(sky, ".line-lit") === 2, "lines join the stars already lit");
  const order = [...sky.querySelectorAll(".star")].map((star) => star.dataset.place);
  assert(order.join() === "0,1,2,3,4,5,6", `answers light the places in order: ${order}`);
});

test("star map: after answering there is no waiting place, and the newest star is marked so it can light up", () => {
  const sky = renderIdeaSky({ concept: "Base cases", outcomes: ["right", "missed", "right"], waiting: false, newest: true });
  assert(count(sky, ".star-waiting") === 0 && count(sky, ".star-to-come") === 4, "no waiting place, four still to come");
  const fresh = sky.querySelectorAll(".is-new");
  assert(fresh.length === 1 && fresh[0].dataset.place === "2", "only the latest answer's star lights up");
  assert(count(renderIdeaSky({ concept: "Base cases", outcomes: ["right"], waiting: false }), ".is-new") === 0, "and only when asked, not on every redraw");
});

test("star map: a long record shows its latest answers, six while one waits and seven after", () => {
  const outcomes = ["missed", "missed", "right", "right", "close", "right", "right", "right", "missed"];
  const waiting = renderIdeaSky({ concept: "Base cases", outcomes, waiting: true });
  assert(count(waiting, ".star.is-lit") === 6 && count(waiting, ".star-waiting") === 1, "six answers and the waiting place");
  assert(count(waiting, ".star-missed") === 1 && count(waiting, ".star-close") === 1, "the six latest, oldest first");
  assert(count(renderIdeaSky({ concept: "Base cases", outcomes, waiting: false }), ".star.is-lit") === 7, "after answering, the seven latest");
});

test("star map: read aloud as the idea's record, and the idea's name is shown as text, never as markup", () => {
  const sky = renderIdeaSky({ concept: "<b>Loops</b>", outcomes: ["right", "close", "missed", "right"], waiting: true });
  assert(map(sky).getAttribute("role") === "img", "the drawing is one image to a screen reader");
  assert(map(sky).getAttribute("aria-label") === "4 answers on <b>Loops</b>: 2 right, 1 partly, 1 missed", `it says the record: ${map(sky).getAttribute("aria-label")}`);
  assert(!sky.querySelector("b") && !map(sky).querySelector("text"), "no markup from the idea's name, and no words drawn in the sky");
  assert(renderIdeaSky({ concept: "Recursion", outcomes: [], waiting: true }).querySelector(".practice-sky-map").getAttribute("aria-label") === "No answers on Recursion yet", "an idea with no answers says so");
  assert(renderIdeaSky({ concept: "Recursion", outcomes: ["right"], waiting: true }).querySelector(".practice-sky-map").getAttribute("aria-label").startsWith("1 answer on"), "one answer, not one answers");
});

test("star map: each idea has its own aurora, two or three ribbons flowing in one of five ways, the same every time", () => {
  const looks = concepts.map(auroraFor);
  for (const [i, look] of looks.entries()) {
    assert(look.ribbons.length >= 2 && look.ribbons.length <= 3, `${concepts[i]}: ${look.ribbons.length} ribbons`);
    assert(look.ribbons.every((ribbon) => AURORA_FLOWS.includes(ribbon.flow)), "each ribbon flows in one of the known ways");
    assert(JSON.stringify(auroraFor(concepts[i])) === JSON.stringify(look), "the same idea keeps its aurora");
  }
  const flows = new Set(looks.map((look) => look.ribbons[0].flow));
  const colours = new Set(looks.map((look) => look.colours.join()));
  const tilts = new Set(looks.map((look) => look.tilt));
  assert(flows.size >= 4 && colours.size >= 4 && tilts.size >= 12, `ideas differ: ${flows.size} flows, ${colours.size} colour pairs, ${tilts.size} tilts`);
  const sky = renderIdeaSky({ concept: concepts[0], outcomes: [], waiting: true });
  const aurora = sky.querySelector(".practice-aurora");
  assert(aurora?.getAttribute("aria-hidden") === "true" && aurora.children.length === looks[0].ribbons.length, "drawn behind the stars, skipped by screen readers");
});

test("star map: the key names every kind of star and skips nothing a first-time user would need", () => {
  const key = renderStarKey();
  assert(key.textContent.replace(/\s+/g, " ").trim() === "Right Partly Missed This answer Still to come", `the key: ${key.textContent}`);
  assert(key.querySelectorAll("svg").length === 5 && [...key.querySelectorAll("svg")].every((svg) => svg.getAttribute("aria-hidden") === "true"), "a small drawing beside each word");
});
