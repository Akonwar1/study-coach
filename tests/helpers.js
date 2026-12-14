// Shared by the test files: loading the real app in a frame, taking the quiz, reading colours and contrast, and putting the browser's saved data back as it was.
import { METHODS } from "../src/methods.js";
import { makePlan } from "../src/plan.js";
import { QUESTIONS } from "../src/questions.js";
import { assert } from "./harness.js";

// The answer ids a quiz question offers.
export const idsOf = (questionId) => QUESTIONS.find((q) => q.id === questionId).options.map((o) => o.id);

// ---------- loading the real app ----------
// The app redraws as soon as it is clicked, so after a click a test only lets the event loop turn once (`settle`).
// Loading a page takes real time, so that waits for the frame's load event instead.
export const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

let sharedScreen = null; // { key, frame }: one screen kept open for neighbouring tests that only read it

export function closeSharedScreen() {
  sharedScreen?.frame.remove();
  sharedScreen = null;
}

// A phone-sized window, which most tests use, and a laptop-sized one for the wide layouts (the side column starts at 1000 px).
export const PHONE = { width: 390, height: 420 };
export const LAPTOP = { width: 1280, height: 800 };

/** Opens the real app in a frame (phone-sized unless `size` says otherwise) and resolves once it has loaded. */
async function openAppFrame(start, size = PHONE) {
  closeSharedScreen();
  const frame = document.createElement("iframe");
  frame.style.cssText = `position:absolute; left:-9999px; top:0; width:${size.width}px; height:${size.height}px; border:0`;
  frame.src = start;
  const loaded = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
  document.body.append(frame);
  await loaded;
  await settle();
  return frame;
}

/** Loads the real app in a frame (phone-sized unless `size` says otherwise), calls `check` with its window, and always removes the frame. */
export async function inAppFrame(check, start = "./index.html", size = PHONE) {
  const frame = await openAppFrame(start, size);
  try {
    await check(frame.contentWindow);
  } finally {
    frame.remove();
  }
}

/**
 * Like inAppFrame, but neighbouring tests that pass the same `key` share one frame: `setup` (taking the quiz, say)
 * runs once, and each test's `check` reads the screen it left. Only for checks that change nothing on the screen.
 * The frame closes when another frame opens or the run ends.
 */
export async function onSharedScreen(key, setup, check, start = "./index.html") {
  if (sharedScreen?.key !== key) {
    const frame = await openAppFrame(start);
    try { await setup(frame.contentWindow); } catch (error) { frame.remove(); throw error; }
    sharedScreen = { key, frame };
  }
  await check(sharedScreen.frame.contentWindow);
}

/** Waits until `ready()` is true, for changes the app makes a few turns of the event loop later (a server reply, a scroll, a resize). */
export async function until(ready, what) {
  for (let tries = 0; tries < 50; tries += 1) {
    if (ready()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`timed out waiting for ${what}`);
}

/** Presses the quiz's Next button (Get my recommendation on the last question). */
export const pressNext = async (page) => {
  [...page.document.querySelectorAll("button")].find((b) => /^(Next|Get my recommendation)$/.test(b.textContent.trim())).click();
  await settle();
};

/** Answers the quiz with one option label per question, ending on the results screen. */
export const takeQuiz = async (page, labels) => {
  for (const label of labels) {
    [...page.document.querySelectorAll(".option")].find((b) => b.textContent.includes(label)).click();
    await settle();
    await pressNext(page);
  }
};

// ---------- reading the screen ----------
export const wordCount = (text) => text.trim().split(/\s+/).length;

export const clickText = async (page, selector, text) => {
  [...page.document.querySelectorAll(selector)].find((node) => node.textContent.trim() === text).click();
  await settle();
};

export const resolvedColour = (page, node, value) => {
  const probe = page.document.createElement("div");
  probe.style.background = value;
  node.append(probe);
  const rgb = page.getComputedStyle(probe).backgroundColor;
  probe.remove();
  return rgb;
};

export const hueOf = (page, node) => page.getComputedStyle(node).getPropertyValue("--hue").trim();

const demoHistory = () => {
  const day = 86_400_000;
  const now = Date.now();
  const entry = (daysAgo, methodId, methodName, minutes) => ({ methodId, methodName, subject: "science", startedAt: now - daysAgo * day - minutes * 60_000, completedAt: now - daysAgo * day, minutes, completed: true, stepsDone: 7, totalSteps: 7 });
  return [entry(0, "active-recall", "Active Recall", 22), entry(1, "feynman", "Feynman Technique", 28), entry(3, "spaced-repetition", "Spaced Repetition", 16), entry(6, "self-explanation", "Self-Explanation", 25)];
};

/** Runs `check` with demo history in storage, and puts back whatever was there. */
export const withDemoHistory = async (check) => {
  const keys = ["studyCoach.history", "studyCoach.weeklyGoalMinutes"];
  const saved = keys.map((key) => localStorage.getItem(key));
  localStorage.setItem("studyCoach.history", JSON.stringify(demoHistory()));
  localStorage.setItem("studyCoach.weeklyGoalMinutes", "300");
  try { await check(); } finally { keys.forEach((key, i) => (saved[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, saved[i]))); }
};

/** Every piece of visible text in `root`, with its contrast against the background behind it, for the ones that are too faint. */
export const faintText = (page, root) => {
  const backgroundsFor = (node) => {
    for (let up = node; up; up = up.parentElement) {
      const style = page.getComputedStyle(up);
      if (style.backgroundImage.includes("gradient")) return [resolvedColour(page, root, "var(--accent-soft)"), resolvedColour(page, root, "var(--surface)")].map(toRgb);
      const alpha = style.backgroundColor.match(/[\d.]+/g)[3];
      if (alpha === undefined || Number(alpha) > 0.95) return [toRgb(style.backgroundColor)];
    }
    return [[255, 255, 255]];
  };
  const failures = [];
  for (const node of root.querySelectorAll("*")) {
    if (node.closest("svg") || node.closest("details:not([open])") && !node.matches("summary") || node.closest("[disabled]")) continue;
    const ownText = [...node.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join("");
    if (!ownText) continue;
    const style = page.getComputedStyle(node);
    if (style.visibility === "hidden" || style.display === "none") continue;
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    const worst = Math.min(...backgroundsFor(node).map((bg) => contrastOf(toRgb(style.color), bg)));
    if (worst < (large ? 3 : 4.5)) failures.push(`“${ownText.slice(0, 24)}” ${worst.toFixed(1)}:1 (${node.className || node.tagName})`);
  }
  return failures;
};

export const startSessionFrom = async (page) => {
  await takeQuiz(page, ["Dense reading", "3 days to 2 weeks", "I can’t tell what I actually know", "Not sure, or a bit of everything", "Biology"]);
  await clickText(page, ".result-card.top button", "Start guided session");
};

/** Fails, naming the first few, if any text on the screen is too faint to read against what is behind it. */
export const readable = (page) => {
  const failures = faintText(page, page.document.querySelector(".app"));
  assert(failures.length === 0, failures.slice(0, 6).join("; "));
};

// Browsers report colour-mix() results as color(srgb 0.9 0.8 0.7), with each channel from 0 to 1.
const toRgb = (css) => css.match(/[\d.]+(?:e-?\d+)?/g).slice(0, 3).map((n) => (css.startsWith("color(") ? Number(n) * 255 : Number(n)));

const luminance = ([r, g, b]) => [r, g, b].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);

const contrastOf = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

// A method with real tailoring rules, and the same method with none.
export const recall = METHODS.find((m) => m.id === "active-recall");

export const plainMethod = { ...recall, adapt: [] }; // a method with no tailoring rules, made up here because every real method now has some

export const MIN = 60_000;

// ---------- methods, plans and saved data shared by several files ----------
// The quiz answers that lead to Active Recall: a crunch (2 days) with "I can't tell what I know" and having to remember it exactly.
export const crunchQuiz = ["Dense reading", "Today to 2 days", "I can’t tell what I actually know", "Remember it exactly", "Biology"];

const crunchSituation = { material: "reading", horizon: "soon", struggle: "unsure", task: "recall", subject: "science" };

export const crunchPlan = makePlan(recall, crunchSituation);

export const activeKey = "studyCoach.activeSession";

/** Runs `check` with no saved session, and puts back whatever was there. */
export const withCleanSession = async (check) => {
  const saved = localStorage.getItem(activeKey);
  localStorage.removeItem(activeKey);
  try { await check(); } finally { saved === null ? localStorage.removeItem(activeKey) : localStorage.setItem(activeKey, saved); }
};

export const kindHue = (page, kind) => {
  const probe = page.document.createElement("div");
  probe.setAttribute("data-kind", kind);
  page.document.body.append(probe);
  const hue = hueOf(page, probe);
  probe.remove();
  return hue;
};

export const stepTitles = (page) => [...page.document.querySelectorAll(".step-row-title")].map((node) => node.textContent.replace(/^\d+\.\s*/, ""));
