// The things standing on a practice card's top edge, beside its tab, on wide windows (visual refresh 4a, step 2,
// 2026-12-02). The student liked round four's study shelf but not as a strip "pushing all the other stuff down", and
// chose round five's option 2: things standing on the card's top edge, "more freeform and comfortable"
// (docs/mockups/practice-cards-7.html). Each card shows a few things from its subject area and one or two everyday
// ones, picked and spaced from the question's own words, so a card keeps its shelf every time it is drawn.
// Drawn in the card's colour by styles.css (.practice-shelf); decoration only, so screen readers skip it.
import { el } from "./dom.js";
import { hashOf, seededRandom, shuffled } from "./seeded.js";

// Each thing stands on y = 0 and rises into negative y, at most 66 high; w is the room it takes. The classes are
// styled in styles.css: ln a line, f a soft fill, f2 the card's colour, f3 a stronger fill, ink a solid dot.
const ART = {
  books: { w: 36, art: `<rect class="f" x="0" y="-54" width="10" height="54"/><rect class="f3" x="11" y="-64" width="11" height="64"/><rect class="f2" x="23" y="-46" width="11" height="46"/><path class="ln" d="M0-44h10M11-54h11M11-10h11M23-36h11"/>` },
  plant: { w: 36, art: `<path class="f" d="M17-22c-11-3-16-13-13-27 9 4 14 13 13 27z"/><path class="f3" d="M18-24c3-13 10-19 17-21 1 10-6 19-17 21z"/><path class="f" d="M17-26c-2-12 1-24 6-32 4 9 1 23-6 32z"/><path class="f2" d="M5 0h24l3-20H2z"/>` },
  mug: { w: 34, art: `<path class="f2" d="M2-30h20v24a6 6 0 0 1-6 6H8a6 6 0 0 1-6-6z"/><path class="ln" d="M22-24h3a5 5 0 0 1 0 10h-3"/><path class="ln" d="M8-37c-3-4 3-6 0-10M15-37c-3-4 3-6 0-10"/><path class="ln" d="M2-21h20"/>` },
  lamp: { w: 44, art: `<path class="ln" d="M4 0h26M17 0v-5L9-34l18-16"/><path class="f3" d="M23-55l15 6-7 11z"/><circle class="f2" cx="9" cy="-34" r="3"/>` },
  monitor: { w: 60, art: `<rect class="f2" x="0" y="-58" width="58" height="40" rx="3"/><path class="ln" d="M8-48h16M12-41h26M12-34h14M8-27h10M30-34h12"/><path class="ln" d="M29-18v14M15 0h28M20-4h18"/>` },
  duck: { w: 38, art: `<ellipse class="f3" cx="15" cy="-9" rx="14" ry="9"/><circle class="f3" cx="23" cy="-23" r="7.5"/><path class="f2" d="M30-24l7 2-7 3z"/><circle class="ink" cx="24" cy="-25" r="1.3"/><path class="ln" d="M6-11c4 3 9 3 13 0"/>` },
  graph: { w: 46, art: `<rect class="f2" x="2" y="-56" width="40" height="52" rx="3" transform="rotate(-4 22 -30)"/><path class="ln" d="M22-44L12-28M22-44l10 16M12-28l-4 14M12-28l6 14"/><circle class="f3" cx="22" cy="-44" r="4"/><circle class="f" cx="12" cy="-28" r="4"/><circle class="f" cx="32" cy="-28" r="4"/><circle class="f" cx="8" cy="-14" r="3.5"/><circle class="f" cx="18" cy="-14" r="3.5"/>` },
  calculator: { w: 34, art: `<rect class="f" x="0" y="-48" width="30" height="48" rx="4"/><rect class="f2" x="5" y="-43" width="20" height="10" rx="1.5"/><path class="ln" d="M7-25h2M14-25h2M21-25h2M7-17h2M14-17h2M21-17h2M7-9h2M14-9h2M21-9h2"/>` },
  protractor: { w: 54, art: `<path class="f2" d="M2 0a25 25 0 0 1 50 0z"/><path class="ln" d="M15 0a12 12 0 0 1 24 0M27 0v-25M9.3-17.7l3.5 3.5M44.7-17.7l-3.5 3.5M27-25v4M2.5-6.5l4 1M51.5-6.5l-4 1"/>` },
  square: { w: 44, art: `<path class="f3" d="M2 0V-54L40 0Z"/><path class="f2" d="M9-8V-32L26-8Z"/><path class="ln" d="M2-46h4M2-38h4M2-30h4M2-22h4M2-14h4"/>` },
  flask: { w: 38, art: `<path class="f2" d="M12-58h12M14-58v18L2-6a4 4 0 0 0 3 6h26a4 4 0 0 0 3-6L22-40v-18"/><path class="f3" d="M7-14h22l4 8a4 4 0 0 1-3 6H6a4 4 0 0 1-3-6z"/><circle class="f2" cx="14" cy="-22" r="2.5"/><circle class="f2" cx="20" cy="-30" r="1.8"/>` },
  tubes: { w: 46, art: `<path class="f2" d="M8-52v38a3.5 3.5 0 0 0 7 0v-38M19-56v42a3.5 3.5 0 0 0 7 0v-42M30-50v36a3.5 3.5 0 0 0 7 0v-36"/><path class="f3" d="M8-26h7v12a3.5 3.5 0 0 1-7 0zM19-34h7v20a3.5 3.5 0 0 1-7 0zM30-22h7v8a3.5 3.5 0 0 1-7 0z"/><path class="ln" d="M2-24h42M4-24V0M42-24V0"/>` },
  microscope: { w: 44, art: `<path class="f" d="M4 0h32v-6H4z"/><path class="ln" d="M28-6c8-10 7-30-6-38"/><path class="f2" d="M12-56l9-6 10 16-9 6z"/><path class="ln" d="M17-42l-3 18h16"/><circle class="f3" cx="22" cy="-45" r="3"/>` },
  scroll: { w: 54, art: `<rect class="f2" x="8" y="-44" width="38" height="32"/><rect class="f3" x="2" y="-48" width="9" height="40" rx="4.5"/><rect class="f3" x="43" y="-48" width="9" height="40" rx="4.5"/><path class="ln" d="M16-36h22M16-29h18M16-22h22"/><path class="ln" d="M6 0h42"/>` },
  hourglass: { w: 32, art: `<path class="ln" d="M2-58h26M2 0h26"/><path class="f2" d="M6-58c0 15 16 17 16 29S6-14 6 0h16c0-14-16-17-16-29s16-14 16-29z"/><path class="f3" d="M9 0c2-6 10-6 12 0zM10-50h10c-1 6-4 9-5 10-1-1-4-4-5-10z"/>` },
  quill: { w: 40, art: `<path class="f2" d="M14-14C19-30 27-48 37-62 33-45 26-30 18-14z"/><path class="ln" d="M16-14L34-57"/><path class="f3" d="M3 0h22v-12a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4z"/>` },
  globe: { w: 40, art: `<path class="ln" d="M8 0h22M19 0v-9"/><circle class="f2" cx="19" cy="-32" r="15"/><ellipse class="ln" cx="19" cy="-32" rx="6" ry="15"/><path class="ln" d="M4-32h30M6-40h26M6-24h26"/><path class="ln" d="M36-44a20 20 0 0 1-30 26"/>` },
  cards: { w: 46, art: `<rect class="f" x="2" y="-36" width="36" height="26" rx="3" transform="rotate(-9 20 -23)"/><rect class="f2" x="7" y="-30" width="36" height="26" rx="3"/><path class="ln" d="M13-21h22M13-14h14"/>` },
  dictionary: { w: 32, art: `<rect class="f3" x="0" y="-52" width="26" height="52" rx="2"/><path class="ln" d="M0-44h26M0-8h26M8-30h10"/><path class="f2" d="M26-38h4v7h-4zM26-26h4v7h-4z"/>` },
  sign: { w: 40, art: `<path class="ln" d="M20 0v-32"/><path class="f2" d="M4-58h26l6 6-6 6H4z"/><path class="f" d="M36-40H10l-6 6 6 6h26z"/><path class="ln" d="M10-52h14M14-34h14"/>` },
};

/** The drawings, each subject area's own things (src/questions.js SUBJECT_QUESTION), and the everyday ones. */
export const SHELF_THINGS = {
  art: ART,
  own: {
    programming: ["monitor", "duck", "graph"],
    quantitative: ["calculator", "protractor", "square"],
    science: ["flask", "tubes", "microscope"],
    humanities: ["scroll", "hourglass", "quill", "globe"],
    language: ["cards", "dictionary", "sign", "globe"],
  },
  everyday: ["books", "plant", "mug", "lamp"],
};

const HEIGHT = 66;

/**
 * The things on one question's card, in order from left to right: up to three of its subject area's own and one or
 * two everyday ones, or three or four everyday ones when the subject is "Something else" or unknown.
 */
export function shelfFor(question, subject) {
  const next = seededRandom(hashOf(question.prompt));
  const own = SHELF_THINGS.own[subject] ?? [];
  const everyday = shuffled(SHELF_THINGS.everyday, next).slice(0, own.length ? 1 + Math.floor(next() * 2) : 3 + Math.floor(next() * 2));
  return shuffled([...shuffled(own, next).slice(0, 3), ...everyday], next);
}

/**
 * The shelf for one card: a row that stands on the card's top edge after its tab, with gaps of different sizes
 * between the things (flexible, so the things spread over whatever width the card has without crowding the tab).
 */
export function renderCardShelf(question, subject) {
  const things = shelfFor(question, subject);
  const next = seededRandom(hashOf(question.prompt) ^ 0x5bd1e995);
  const gap = (grow) => {
    const node = el("span", { className: "practice-shelf-gap" });
    node.style.flexGrow = grow.toFixed(2);
    return node;
  };
  const children = things.flatMap((name, index) => {
    const { w, art } = ART[name];
    const drawing = el("span", { className: "practice-shelf-thing", attrs: { "data-thing": name } });
    // Only the fixed drawings above go in, never text from a question.
    drawing.innerHTML = `<svg viewBox="0 ${-HEIGHT} ${w} ${HEIGHT}" width="${w}" height="${HEIGHT}" focusable="false">${art}</svg>`;
    return [gap(index === 0 ? 0.3 + next() * 1.2 : 0.6 + next() * 2.6), drawing];
  });
  return el("div", { className: "practice-shelf deco", attrs: { "aria-hidden": "true", "data-things": things.join() } }, [...children, gap(1.5 + next() * 3)]);
}
