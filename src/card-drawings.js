// The faint corner drawings on practice question cards, on wide windows (visual refresh 4a, step 2, 2026-12-02). The
// student chose round three's "corner drawing" card look, asking for "more variety in images, maybe larger images",
// because the same picture on every card "looks repetitive and monotonous". So each card draws from a small pool: one
// drawing for its kind of question plus three for its subject area (or three general ones), picked from the
// question's own words, so a card keeps its drawing every time it is drawn. All are line art in a 120 by 120 box,
// drawn in the card's colour by styles.css (.practice-drawing); they are decoration and screen readers skip them.
import { el } from "./dom.js";

// The kinds of question (src/practice.js PRACTICE_KINDS), each by its id.
const KINDS = {
  "multiple-choice": `<rect x="10" y="10" width="44" height="44" rx="8"/><rect x="66" y="10" width="44" height="44" rx="8"/><rect x="10" y="66" width="44" height="44" rx="8"/><rect x="66" y="66" width="44" height="44" rx="8"/><path d="M76 34l9 9 16-18"/>`,
  "true-false": `<path d="M14 62l18 18 34-40"/><path d="M76 40l32 32M108 40l-32 32"/>`,
  "short-answer": `<path d="M12 40h70M12 64h96M12 88h56"/><path d="M84 92l26-26 8 8-26 26-12 4z"/>`,
  problem: `<path d="M12 100h28V76h28V52h28V28h16"/><circle cx="26" cy="100" r="5"/><circle cx="54" cy="76" r="5"/><circle cx="82" cy="52" r="5"/><circle cx="108" cy="28" r="5"/>`,
};

// The subject areas of the Practice form (src/questions.js SUBJECT_QUESTION), three drawings each.
const SUBJECTS = {
  quantitative: [
    { id: "curve", art: `<path d="M14 106h96M20 112V12"/><path d="M28 24c14 70 50 70 74 0"/><circle cx="65" cy="76" r="4"/>` },
    { id: "triangle", art: `<path d="M16 100h84L16 22z"/><path d="M16 88h12v12"/><path d="M78 100A22 22 0 0 1 84 85"/>` },
    { id: "sigma", art: `<path d="M92 22V16H28l36 44-36 44h64v-6"/>` },
  ],
  science: [
    { id: "flask", art: `<path d="M46 12h28M52 12v34L24 100a8 8 0 0 0 7 12h58a8 8 0 0 0 7-12L68 46V12"/><path d="M36 80h48"/><circle cx="54" cy="94" r="4"/><circle cx="70" cy="88" r="3"/>` },
    { id: "atom", art: `<ellipse cx="60" cy="60" rx="48" ry="18"/><ellipse cx="60" cy="60" rx="48" ry="18" transform="rotate(60 60 60)"/><ellipse cx="60" cy="60" rx="48" ry="18" transform="rotate(120 60 60)"/><circle cx="60" cy="60" r="6"/>` },
    { id: "helix", art: `<path d="M36 10c48 20 48 30 0 50s-48 30 0 50"/><path d="M84 10c-48 20-48 30 0 50s48 30 0 50"/><path d="M50 22h20M44 46h32M50 74h20M44 98h32"/>` },
  ],
  humanities: [
    { id: "column", art: `<path d="M18 26h84L94 14H26z"/><path d="M28 26v6h64v-6"/><path d="M36 32v66M52 32v66M68 32v66M84 32v66"/><path d="M28 98h64v6H28zM20 104h80v8H20z"/>` },
    { id: "book", art: `<path d="M60 30c-14-10-34-12-48-8v74c14-4 34-2 48 8 14-10 34-12 48-8V22c-14-4-34-2-48 8z"/><path d="M60 30v74"/><path d="M22 40c10-2 22 0 30 4M22 56c10-2 22 0 30 4M68 44c8-4 20-6 30-4M68 60c8-4 20-6 30-4"/>` },
    { id: "hourglass", art: `<path d="M28 12h64M28 108h64"/><path d="M36 12c0 28 20 34 20 48s-20 20-20 48M84 12c0 28-20 34-20 48s20 20 20 48"/><path d="M46 100c4-8 24-8 28 0"/>` },
  ],
  language: [
    { id: "bubbles", art: `<path d="M14 22h58a8 8 0 0 1 8 8v26a8 8 0 0 1-8 8H38l-14 12V64H14a8 8 0 0 1-8-8V30a8 8 0 0 1 8-8z"/><path d="M88 50h18a8 8 0 0 1 8 8v24a8 8 0 0 1-8 8h-6v12l-14-12H58a8 8 0 0 1-8-8v-6"/>` },
    { id: "globe", art: `<circle cx="60" cy="60" r="46"/><ellipse cx="60" cy="60" rx="20" ry="46"/><path d="M14 60h92M22 36h76M22 84h76"/>` },
    { id: "flashcards", art: `<rect x="16" y="30" width="70" height="50" rx="6" transform="rotate(-8 51 55)"/><rect x="34" y="42" width="70" height="50" rx="6"/><path d="M46 60h46M46 74h30"/>` },
  ],
  programming: [
    { id: "braces", art: `<path d="M40 14c-12 0-14 6-14 16v18c0 8-4 12-12 12 8 0 12 4 12 12v18c0 10 2 16 14 16"/><path d="M80 14c12 0 14 6 14 16v18c0 8 4 12 12 12-8 0-12 4-12 12v18c0 10-2 16-14 16"/><circle cx="48" cy="60" r="3"/><circle cx="60" cy="60" r="3"/><circle cx="72" cy="60" r="3"/>` },
    { id: "tree", art: `<circle cx="60" cy="18" r="9"/><circle cx="32" cy="58" r="9"/><circle cx="88" cy="58" r="9"/><circle cx="18" cy="100" r="9"/><circle cx="46" cy="100" r="9"/><circle cx="102" cy="100" r="9"/><path d="M54 25L37 50M66 25l17 25M28 66l-6 25M36 66l6 25M92 66l6 25"/>` },
    { id: "terminal", art: `<rect x="10" y="20" width="100" height="80" rx="8"/><path d="M10 36h100"/><path d="M26 56l14 10-14 10M48 78h26"/>` },
  ],
};

// For a question with no subject area, or "Something else".
const GENERAL = [
  { id: "bulb", art: `<path d="M42 78c-10-8-18-20-18-34a36 36 0 0 1 72 0c0 14-8 26-18 34v10H42z"/><path d="M44 98h32M48 108h24"/><path d="M52 60l8 8 8-8"/>` },
  { id: "magnifier", art: `<circle cx="48" cy="48" r="32"/><path d="M72 72l34 34"/><path d="M32 40a18 18 0 0 1 14-12"/>` },
  { id: "compass", art: `<circle cx="60" cy="60" r="44"/><path d="M60 22l10 38-10 38-10-38z"/><path d="M22 60h10M88 60h10"/>` },
];

/** Every drawing, for the tests: { kinds: { id: art }, subjects: { id: [{ id, art }] }, general: [{ id, art }] }. */
export const CARD_DRAWINGS = { kinds: KINDS, subjects: SUBJECTS, general: GENERAL };

/** A small whole number from `text`, the same every time (FNV-1a), so a card keeps its drawing. */
function hashOf(text) {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0), 16777619) >>> 0;
  return hash;
}

/** The drawing for `question` ({ kind, prompt, concept }) in subject area `subject`: { id, art }. */
export function drawingFor(question, subject) {
  const pool = [{ id: question.kind, art: KINDS[question.kind] }, ...(SUBJECTS[subject] ?? GENERAL)].filter((drawing) => drawing.art);
  return pool[hashOf(`${question.prompt}|${question.concept ?? ""}`) % pool.length];
}

/** The drawing as a hidden element for the corner of a question card. */
export function renderCardDrawing(question, subject) {
  const { id, art } = drawingFor(question, subject);
  const node = el("span", { className: "practice-drawing", attrs: { "aria-hidden": "true", "data-drawing": id } });
  node.innerHTML = `<svg viewBox="0 0 120 120" focusable="false">${art}</svg>`; // only the fixed drawings above go in
  return node;
}
