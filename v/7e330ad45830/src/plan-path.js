// The path drawn under the plan in the "Fit it to my situation" dialog on a wide window (option E, chosen by the
// student 2026-12-01, who found the dialog "a little too plain"). Decoration, hidden from screen readers; the plan's
// own text says the same things in words.
//
// One fixed trail that wanders like a footpath on a map, drawn as one smooth curve through a few waypoints (a wave was
// "practically straight yet also ... jagged and weird"; a horseshoe of straight runs was "artificial and impersonal").
// On it:
//   - one stop per step of the plan, spread evenly along the whole trail; a changed step is larger and in its answer's
//     colour (its data-kind picks the hue);
//   - short amber stretches of the trail itself, like painted trail blazes, for the deadline answer (the student: the deadline only lighting the last
//     dot made that choice "feel pointless"): a couple for "Today to 2 days", more for "3 days to 2 weeks", a row of
//     them for "More than 2 weeks", none for "No deadline". The steps never bunch up for a close deadline: moving the
//     flag in to show it brought up "confinement, anxiety, or disorganization", in the student's words;
//   - a flag at the end: amber once a deadline is chosen, grey before, none for "No deadline".
// The drawing is made once and then moved (the student found redrawing it on every choice "rough and jittery"):
// stops, marks and the flag travel along the trail to their new places (never across a bend); a new part fades in
// where it belongs and a removed one fades out where it is. All of it runs in one animation loop here, not in CSS
// transitions, so moving and fading never fight (marks once slid in and vanished in the student's browser). Only for
// viewers who allow motion; otherwise everything changes at once.
import { svg } from "./scene-kit.js";

const WIDTH = 340;
const HEIGHT = 128;
// The trail's waypoints, chosen by eye (shape B, picked by the student): it sets off low on the left, climbs a hairpin,
// drops into a dip and winds up to the right, in a few big bends. Room is left above the top for the flag's pole.
const WAYPOINTS = [
  [16, 96], [44, 74], [80, 82], [104, 58], [96, 34], [128, 22], [160, 40], [180, 72], [214, 88],
  [248, 70], [262, 44], [292, 30], [322, 46],
];

/** The trail as cubic curves through the waypoints (Catmull-Rom), so every bend is smooth. */
function trailCurves(points) {
  return points.slice(0, -1).map((point, i) => {
    const before = points[i - 1] ?? point;
    const next = points[i + 1];
    const after = points[i + 2] ?? next;
    return [point, [point[0] + (next[0] - before[0]) / 6, point[1] + (next[1] - before[1]) / 6], [next[0] - (after[0] - point[0]) / 6, next[1] - (after[1] - point[1]) / 6], next];
  });
}

const CURVES = trailCurves(WAYPOINTS);
const round = (n) => Math.round(n * 10) / 10;
const TRAIL = `M${WAYPOINTS[0].join(" ")} ${CURVES.map(([, c1, c2, end]) => `C${[c1, c2, end].map((p) => p.map(round).join(" ")).join(", ")}`).join(" ")}`;

// The trail traced as many short straight pieces, with the distance along it at each, so a fraction of its length
// can be turned into a point (pointAt).
const TRACE = CURVES.flatMap(([a, b, c, d], i) => Array.from({ length: i === 0 ? 41 : 40 }, (_, k) => {
  const t = (i === 0 ? k : k + 1) / 40;
  const u = 1 - t;
  return [0, 1].map((axis) => u * u * u * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t * t * t * d[axis]);
}));
const DISTANCES = [0];
for (let i = 1; i < TRACE.length; i += 1) DISTANCES.push(DISTANCES[i - 1] + Math.hypot(TRACE[i][0] - TRACE[i - 1][0], TRACE[i][1] - TRACE[i - 1][1]));
const TRAIL_LENGTH = DISTANCES.at(-1);

/** The point `fraction` (0 to 1) of the way along the trail. */
function pointAt(fraction) {
  const distance = Math.min(Math.max(fraction, 0), 1) * TRAIL_LENGTH;
  let i = 1;
  while (i < DISTANCES.length - 1 && DISTANCES[i] < distance) i += 1;
  const span = DISTANCES[i] - DISTANCES[i - 1] || 1;
  const t = (distance - DISTANCES[i - 1]) / span;
  return [0, 1].map((axis) => TRACE[i - 1][axis] + (TRACE[i][axis] - TRACE[i - 1][axis]) * t);
}

// How many deadline markers each answer puts along the trail; no answer and "No deadline" have none.
const MARKS = { soon: 2, week: 5, long: 9 };
const TRAVEL_MS = 450;
const FADE_MS = 350;
const MARK_HALF = 0.012; // half a mark's length, as a fraction of the trail
const STOP_CLEARANCE = 13; // how far, in drawing units, a mark's ends keep from a stop's centre (a changed stop's edge is 10 out)

/** Puts a part of the drawing at the point `fraction` of the way along the trail; a mark is redrawn as the stretch of
 * trail around that point, so it follows the bends. */
function place(node, fraction) {
  if (!node.classList.contains("path-mark")) {
    const [x, y] = pointAt(fraction).map(round);
    node.setAttribute("transform", `translate(${x} ${y})`);
    return;
  }
  const points = Array.from({ length: 7 }, (_, i) => pointAt(fraction - MARK_HALF + (i / 6) * 2 * MARK_HALF).map(round));
  node.firstChild.setAttribute("d", `M${points.map((point) => point.join(" ")).join(" L")}`);
}

const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const motionAllowed = () => typeof matchMedia !== "function" || !matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Where `count` marks go: spread evenly over the open stretches of trail between the stops, so a mark never runs under
 * a stop (with marks spread over the whole trail, 5 marks and 7 steps put every mark exactly under a step).
 */
function spreadBetween(stopsAt, count) {
  const clear = STOP_CLEARANCE / TRAIL_LENGTH + MARK_HALF;
  const open = stopsAt.slice(1).map((end, i) => [stopsAt[i] + clear, end - clear]).filter(([from, to]) => to > from);
  const total = open.reduce((sum, [from, to]) => sum + to - from, 0);
  return Array.from({ length: count }, (_, i) => {
    let along = ((i + 0.5) / count) * total;
    for (const [from, to] of open) {
      if (along <= to - from) return from + along;
      along -= to - from;
    }
    return open.at(-1)?.[1] ?? 0.5;
  });
}

/** Makes the drawing; update(plan, horizon) fits it to a plan and the deadline answer (undefined when unanswered). */
export function createPlanPath() {
  const flag = svg("g", { class: "path-flag-group" }, [
    svg("line", { class: "path-pole", x1: 0, y1: -9, x2: 0, y2: -36 }),
    svg("path", { class: "path-flag", d: "M0 -36h18l-5 6 5 6h-18z" }),
  ]);
  const markLayer = svg("g", { class: "path-marks" });
  const stopLayer = svg("g", { class: "path-stops" });
  const node = svg("svg", { class: "plan-path", viewBox: `0 0 ${WIDTH} ${HEIGHT}`, "aria-hidden": "true", focusable: "false" }, [
    svg("path", { class: "path-road", d: TRAIL }),
    markLayer,
    stopLayer,
    flag,
  ]);
  let stops = []; // the stops in use, in step order; leaving ones are dropped from here at once
  let marks = []; // the deadline marks in use, likewise
  const shown = new Map(); // part -> where it is drawn now, as a fraction of the trail
  const seen = new Map([[flag, 1]]); // part -> how visible it is now, 0 to 1
  let travel = null; // the journey under way: { from: Map, to: Map, started }, or null
  const fades = new Map(); // part -> { from, to, started, then }
  let looping = false;

  function setSeen(part, amount) {
    seen.set(part, amount);
    part.setAttribute("opacity", String(Math.round(amount * 1000) / 1000));
  }

  function frame(now) {
    if (travel) {
      const t = Math.min((now - travel.started) / TRAVEL_MS, 1);
      for (const [part, to] of travel.to) {
        const at = travel.from.get(part) + (to - travel.from.get(part)) * easeInOut(t);
        place(part, at);
        shown.set(part, at);
      }
      if (t === 1) travel = null;
    }
    for (const [part, fade] of fades) {
      const t = Math.min((now - fade.started) / FADE_MS, 1);
      setSeen(part, fade.from + (fade.to - fade.from) * t);
      if (t === 1) { fades.delete(part); fade.then?.(); }
    }
    looping = Boolean(travel) || fades.size > 0;
    if (looping) requestAnimationFrame(frame);
  }

  function run() {
    if (!looping) { looping = true; requestAnimationFrame(frame); }
  }

  /** Sends each part to its fraction along the trail: gliding there when motion is allowed, at once otherwise. */
  function sendTo(targets) {
    for (const [part, to] of targets) part.setAttribute("data-at", String(to));
    if (!motionAllowed()) {
      for (const [part, to] of targets) { place(part, to); shown.set(part, to); }
      travel = null;
      return;
    }
    travel = { from: new Map([...targets.keys()].map((part) => [part, shown.get(part) ?? targets.get(part)])), to: targets, started: performance.now() };
    run();
  }

  /** Shows or hides a part: fading when motion is allowed, at once otherwise; `then` runs once it is done. */
  function fadeTo(part, to, then) {
    if (!motionAllowed()) { setSeen(part, to); fades.delete(part); then?.(); return; }
    fades.set(part, { from: seen.get(part) ?? 0, to, started: performance.now(), then });
    run();
  }

  /** A new part, put at once where it belongs and faded in there. */
  function newPart(layer, className, child, at) {
    const part = svg("g", { class: className }, [child]);
    place(part, at);
    shown.set(part, at);
    setSeen(part, 0);
    layer.append(part);
    fadeTo(part, 1);
    return part;
  }

  /** Fades a part out where it is, then removes it. */
  function retire(part) {
    part.classList.add("leaving");
    if (travel) travel.to.delete(part);
    shown.delete(part);
    fadeTo(part, 0, () => part.remove());
  }

  /** Grows or shrinks `parts` to `count`; make(index) builds a new one in its place. */
  function resize(parts, count, make) {
    while (parts.length > count) retire(parts.pop());
    while (parts.length < count) parts.push(make(parts.length));
    return parts;
  }

  function update(plan, horizon) {
    const count = plan.steps.length;
    const markCount = MARKS[horizon] ?? 0;
    const stopAt = (index) => (count === 1 ? 1 : index / (count - 1));
    const marksAt = spreadBetween(Array.from({ length: count }, (_, index) => stopAt(index)), markCount);
    const markAt = (index) => marksAt[index];
    const targets = new Map();
    stops = resize(stops, count, (index) => newPart(stopLayer, "path-stop", svg("circle", { r: 7 }), stopAt(index)));
    plan.steps.forEach((step, index) => {
      const stop = stops[index];
      const kind = step.adjustedFor?.[0]?.kind;
      stop.classList.toggle("changed", Boolean(kind));
      if (kind) stop.setAttribute("data-kind", kind);
      else stop.removeAttribute("data-kind");
      targets.set(stop, stopAt(index));
    });
    marks = resize(marks, markCount, (index) => newPart(markLayer, "path-mark", svg("path", {}), markAt(index)));
    marks.forEach((mark, index) => targets.set(mark, markAt(index)));
    targets.set(flag, 1);
    sendTo(targets);
    fadeTo(flag, horizon === "none" ? 0 : 1);
    flag.classList.toggle("hidden", horizon === "none");
    flag.classList.toggle("neutral", horizon === undefined);
  }

  return { node, update };
}
