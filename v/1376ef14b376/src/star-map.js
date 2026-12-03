// The star map on the right half of a practice card, on wide windows (visual refresh 4a, step 2, 2026-12-02; mockup
// rounds five to ten, docs/mockups/practice-cards-7.html). Each idea is a constellation of seven places in a small
// deep-night sky, the same in both themes; every answer on the idea lights the next place, oldest first: a bright
// star for right, a smaller amber one for partly, a small dim one for missed. Before an answer, the place this answer
// will light glows softly; the places still to come are faint open stars. Behind the stars a soft aurora flows, and
// every idea has its own (the student: the same aurora on every card "is stark considering the constellations and
// sky change between cards"). All of it comes from the idea's name, so an idea keeps its sky every time.
// The movement (styles.css, .practice-sky) is gentle and stops when the computer asks for reduced motion.
import { el } from "./dom.js";
import { hashOf, seededRandom } from "./seeded.js";

/** The sky's drawing box, in the SVG's own units. */
export const SKY_BOX = { width: 440, height: 128 };

// Eight constellation shapes of seven places each, in a unit box, left to right; close joins two places into a loop.
const SHAPES = [
  { pts: [[0.03, 0.8], [0.17, 0.58], [0.32, 0.47], [0.49, 0.44], [0.65, 0.52], [0.8, 0.38], [0.96, 0.18]] },
  { pts: [[0.04, 0.3], [0.19, 0.38], [0.33, 0.33], [0.47, 0.46], [0.5, 0.82], [0.73, 0.86], [0.76, 0.52]], close: [6, 3] },
  { pts: [[0.04, 0.28], [0.21, 0.7], [0.39, 0.36], [0.56, 0.78], [0.74, 0.3], [0.86, 0.62], [0.97, 0.44]] },
  { pts: [[0.03, 0.56], [0.18, 0.3], [0.34, 0.46], [0.5, 0.74], [0.65, 0.58], [0.8, 0.3], [0.96, 0.42]] },
  { pts: [[0.04, 0.86], [0.17, 0.7], [0.29, 0.52], [0.45, 0.5], [0.57, 0.3], [0.75, 0.26], [0.94, 0.1]] },
  { pts: [[0.06, 0.3], [0.24, 0.22], [0.42, 0.32], [0.52, 0.58], [0.63, 0.82], [0.8, 0.74], [0.94, 0.5]] },
  { pts: [[0.05, 0.68], [0.21, 0.8], [0.36, 0.58], [0.52, 0.64], [0.62, 0.36], [0.8, 0.24], [0.94, 0.4]], close: [6, 4] },
  { pts: [[0.04, 0.5], [0.2, 0.52], [0.36, 0.4], [0.52, 0.48], [0.66, 0.26], [0.8, 0.62], [0.95, 0.72]] },
];

// How many answers the sky shows: the latest six while one more waits, the latest seven once answered.
const SHOWN_WAITING = 6;
const SHOWN_ANSWERED = 7;

let skyCount = 0; // gives each sky's glow gradients ids of their own on the page

/** The seed for an idea's sky, ignoring capitals and spacing, so it does not change when the bank tidies the name. */
const seedOf = (concept) => hashOf(String(concept).toLowerCase().replace(/\s+/g, " ").trim());

/** A four-pointed star centred on (x, y), as an SVG path. */
function sparkle(x, y, r) {
  const k = r * 0.24;
  const n = (value) => +value.toFixed(2);
  return `M${n(x)} ${n(y - r)}C${n(x + k)} ${n(y - k)} ${n(x + k)} ${n(y - k)} ${n(x + r)} ${n(y)}C${n(x + k)} ${n(y + k)} ${n(x + k)} ${n(y + k)} ${n(x)} ${n(y + r)}`
    + `C${n(x - k)} ${n(y + k)} ${n(x - k)} ${n(y + k)} ${n(x - r)} ${n(y)}C${n(x - k)} ${n(y - k)} ${n(x - k)} ${n(y - k)} ${n(x)} ${n(y - r)}z`;
}

/**
 * The seven places of one idea's constellation in SKY_BOX, and the pair of places that closes a loop (or null): its
 * shape, mirrored or not, each place nudged and the whole turned a little, all from the idea's name. A mirrored shape
 * is read backwards, so answers still light it from the left.
 */
export function starPlaces(concept) {
  const seed = seedOf(concept);
  const next = seededRandom(seed);
  const shape = SHAPES[seed % SHAPES.length];
  const flip = (seed >>> 5) % 2 === 1;
  const turn = (next() - 0.5) * 0.16;
  let pts = shape.pts.map(([x, y]) => [(flip ? 1 - x : x) + (next() - 0.5) * 0.05, y + (next() - 0.5) * 0.08]);
  let close = shape.close ?? null;
  if (flip) {
    pts = pts.reverse();
    close = close && close.map((n) => 6 - n);
  }
  const { width: W, height: H } = SKY_BOX;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const places = pts.map(([x, y]) => {
    const dx = x - 0.5;
    const dy = (y - 0.5) * (H / W);
    return [+(24 + (0.5 + dx * cos - dy * sin) * (W - 48)).toFixed(1), +(20 + (0.5 + (dx * sin + dy * cos) * (W / H)) * (H - 40)).toFixed(1)];
  });
  return { places, close };
}

/** The five ways an aurora's ribbon can flow (keyframes of the same names in styles.css). */
export const AURORA_FLOWS = ["flow-drift", "flow-sway", "flow-rise", "flow-arc", "flow-ripple"];

// Five soft colour pairs, kept faint (round nine: the first aurora was "too strong and overpowers the constellation").
const AURORA_COLOURS = [
  ["rgba(80, 196, 172, 0.42)", "rgba(140, 124, 226, 0.36)"], // teal and violet
  ["rgba(110, 206, 140, 0.38)", "rgba(90, 150, 220, 0.32)"], // green and blue
  ["rgba(150, 120, 235, 0.38)", "rgba(206, 130, 190, 0.26)"], // violet and rose
  ["rgba(90, 130, 230, 0.36)", "rgba(70, 190, 190, 0.3)"], // blue and teal
  ["rgba(80, 190, 170, 0.38)", "rgba(224, 169, 76, 0.22)"], // teal and a little amber
];

/**
 * One idea's aurora: its colour pair, tilt, whether it is mirrored, and two or three ribbons, each with its place,
 * thickness, where its colour sits along it, how it flows (the third always sways, under the idea's own pattern, so
 * even two ideas with the same pattern look different) and how fast.
 */
export function auroraFor(concept) {
  const next = seededRandom(seedOf(concept) ^ 0x6a09e667);
  const colours = AURORA_COLOURS[Math.floor(next() * AURORA_COLOURS.length)];
  const flow = AURORA_FLOWS[Math.floor(next() * AURORA_FLOWS.length)];
  const tilt = +((next() - 0.5) * 24).toFixed(1);
  const flip = next() < 0.5 ? -1 : 1;
  const count = next() < 0.4 ? 2 : 3;
  const ribbons = Array.from({ length: count }, (_, i) => {
    const s1 = 16 + next() * 24;
    const s2 = s1 + 16 + next() * 22;
    return {
      colours: i % 2 ? [colours[1], colours[0]] : colours,
      top: Math.round(-6 + i * 14 + next() * 12),
      height: Math.round(22 + next() * 16),
      stops: [s1 - 14, s1, s2, s2 + 18].map(Math.round),
      flow: i === 2 ? "flow-sway" : flow,
      seconds: Math.round(24 + next() * 22),
      delay: +(-next() * 40).toFixed(1),
    };
  });
  return { colours, flow, tilt, flip, ribbons };
}

/** The aurora behind one idea's stars, as soft blurred ribbons styled by .practice-aurora in styles.css. */
function renderAurora(concept) {
  const look = auroraFor(concept);
  const node = el("div", { className: "practice-aurora", attrs: { "aria-hidden": "true" } }, look.ribbons.map((ribbon) => {
    const span = el("span");
    const vars = {
      "--top": `${ribbon.top}%`, "--h": `${ribbon.height}%`, "--ca": ribbon.colours[0], "--cb": ribbon.colours[1],
      "--s0": `${ribbon.stops[0]}%`, "--s1": `${ribbon.stops[1]}%`, "--s2": `${ribbon.stops[2]}%`, "--s3": `${ribbon.stops[3]}%`,
      "--flow": ribbon.flow, "--dur": `${ribbon.seconds}s`, "--delay": `${ribbon.delay}s`,
    };
    Object.entries(vars).forEach(([name, value]) => span.style.setProperty(name, value));
    return span;
  }));
  node.style.setProperty("--tilt", `${look.tilt}deg`);
  node.style.setProperty("--flip", String(look.flip));
  return node;
}

/** What a screen reader hears for the sky: the idea's whole record. */
function skyLabel(concept, outcomes) {
  if (!outcomes.length) return `No answers on ${concept} yet`;
  const count = (outcome) => outcomes.filter((each) => each === outcome).length;
  const answers = outcomes.length === 1 ? "1 answer" : `${outcomes.length} answers`;
  return `${answers} on ${concept}: ${count("right")} right, ${count("close")} partly, ${count("missed")} missed`;
}

/** The SVG of one idea's constellation: background specks, the lines, and a star or place at each point. */
function skyDrawing(concept, outcomes, { waiting, newest }) {
  const { places, close } = starPlaces(concept);
  const seed = seedOf(concept);
  const id = `practice-sky-${(skyCount += 1)}`;
  const shown = outcomes.slice(-(waiting ? SHOWN_WAITING : SHOWN_ANSWERED));
  const lit = shown.length;
  const { width: W, height: H } = SKY_BOX;

  // Background specks: many tiny ones and a few brighter ones, each flickering unevenly at its own pace.
  const next = seededRandom(seed ^ 0x9e3779b9);
  const dust = Array.from({ length: 52 }, (_, n) => {
    const big = n < 6;
    const [x, y] = [next() * W, next() * H];
    const r = big ? 1.1 + next() * 0.4 : 0.3 + next() * 0.6;
    return `<circle class="dust${big ? " big" : ""}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" style="--t:${(2.6 + next() * 4.5).toFixed(1)}s;--d:${(-next() * 8).toFixed(1)}s"/>`;
  }).join("");

  // Lines between lit stars, a fainter one to the waiting place, and dotted ones beyond.
  const pairs = places.slice(1).map((_, k) => [k, k + 1]);
  if (close) pairs.push(close);
  const lines = pairs.map(([a, b]) => {
    const kind = a < lit && b < lit ? "line-lit" : waiting && Math.max(a, b) === lit && Math.min(a, b) === lit - 1 ? "line-next" : "line-far";
    return `<path class="${kind}" d="M${places[a][0]} ${places[a][1]}L${places[b][0]} ${places[b][1]}"/>`;
  }).join("");

  const stars = places.map(([x, y], k) => {
    const where = `data-place="${k}" data-at="${x},${y}"`;
    const outcome = shown[k];
    if (outcome) {
      const fresh = newest && k === lit - 1 ? " is-new" : "";
      const timing = `--t:${(3.6 + ((seed >>> k) % 7) * 0.4).toFixed(1)}s;--d:${(-k * 1.3).toFixed(1)}s`;
      const inner = {
        right: `<circle class="bloom" cx="${x}" cy="${y}" r="22" fill="url(#${id}-good)"/><path class="s-right" d="${sparkle(x, y, 9.5)}"/><circle class="s-core" cx="${x}" cy="${y}" r="1.9"/>`,
        close: `<circle class="bloom" cx="${x}" cy="${y}" r="15" fill="url(#${id}-close)"/><path class="s-close" d="${sparkle(x, y, 6.8)}"/>`,
        missed: `<path class="s-missed" d="${sparkle(x, y, 4.6)}"/>`,
      }[outcome];
      return `<g class="star is-lit star-${outcome}${fresh}" ${where}><g class="twinkle" style="${timing}">${inner}</g></g>`;
    }
    if (waiting && k === lit) {
      return `<g class="star star-waiting" ${where}><circle class="s-wait-glow" cx="${x}" cy="${y}" r="18" fill="url(#${id}-wait)"/><circle class="s-wait-core" cx="${x}" cy="${y}" r="2.6"/></g>`;
    }
    return `<g class="star star-to-come" ${where}><path class="s-far" d="${sparkle(x, y, 3.4)}"/></g>`;
  }).join("");

  const glow = (name, colour, strength) => `<radialGradient id="${id}-${name}"><stop offset="0" style="stop-color: ${colour}; stop-opacity: ${strength}"/><stop offset="1" style="stop-color: ${colour}; stop-opacity: 0"/></radialGradient>`;
  const holder = document.createElement("div");
  // Only numbers and fixed markup go in here; the idea's name goes in the label below, as text.
  holder.innerHTML = `<svg class="practice-sky-map" viewBox="0 0 ${W} ${H}" role="img" focusable="false"><defs>${glow("good", "var(--star-good)", 0.6)}${glow("close", "var(--star-close)", 0.5)}${glow("wait", "var(--star-line)", 0.55)}</defs>${dust}${lines}${stars}</svg>`;
  const map = holder.firstElementChild;
  map.setAttribute("aria-label", skyLabel(concept, outcomes));
  return map;
}

/**
 * One idea's night sky: its name and record at the top, then its constellation, with its own aurora behind.
 * outcomes is the idea's record, oldest first ("right", "close" or "missed"); waiting adds the place this answer will
 * light; newest makes the latest star light up, only right after it was earned; level is the record's level word.
 */
export function renderIdeaSky({ concept, outcomes, waiting, newest = false, level = "" }) {
  const right = outcomes.filter((each) => each === "right").length;
  const head = outcomes.length
    ? [el("strong", { text: concept }), " ", el("span", { text: `· ${right} of ${outcomes.length} right` }), ...(level ? [" ", el("span", { className: "practice-sky-level", text: level })] : [])]
    : [el("strong", { text: `First question on ${concept}` })];
  return el("div", { className: "practice-sky" }, [
    renderAurora(concept),
    el("p", { className: "practice-sky-head" }, head),
    skyDrawing(concept, outcomes, { waiting, newest }),
  ]);
}

/** The key under the sky: a small drawing of each kind of star beside its word. Screen readers hear the sky's label instead. */
export function renderStarKey() {
  const items = [
    ["key-right", `<path d="${sparkle(0, 0, 7)}"/>`, "Right"],
    ["key-close", `<path d="${sparkle(0, 0, 5.2)}"/>`, "Partly"],
    ["key-missed", `<path d="${sparkle(0, 0, 4)}"/>`, "Missed"],
    ["key-waiting", `<circle class="key-glow" r="6.5"/><circle r="2.3"/>`, "This answer"],
    ["key-to-come", `<path d="${sparkle(0, 0, 4.2)}"/>`, "Still to come"],
  ];
  const parts = items.flatMap(([kind, art, word], i) => {
    const item = el("span", { className: kind });
    item.innerHTML = `<svg viewBox="-7 -7 14 14" aria-hidden="true" focusable="false">${art}</svg>`; // fixed drawings only
    item.append(word);
    return i ? [" ", item] : [item];
  });
  return el("p", { className: "star-key", attrs: { "aria-hidden": "true" } }, parts);
}
