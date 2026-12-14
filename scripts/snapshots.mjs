// Saves a picture of every main screen of the app, in light and dark, at phone and desktop width, and a page to flip
// through them, so a design change can be checked in both colour schemes at once.
// Usage: npm run snapshots              (saves to review-snapshots/now/)
//        npm run snapshots -- before    (saves to review-snapshots/before/; the page in now/ then shows each picture
//                                        next to its "before", to compare a change)
// Motion is switched off (prefers-reduced-motion) so no picture is caught halfway through an animation. Exits with 1,
// naming the screen, if a screen could not be reached, so a renamed button never gives a picture of the wrong thing.
// review-snapshots/ is in .gitignore: the pictures are for looking at, not for the repository.
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { emptyBank } from "../src/question-bank.js";
import { addSampleData } from "../src/sample-practice.js";
import { launchChrome, root, serveProject } from "./local-browser.mjs";
/* global document -- only inside page.evaluate and evaluateOnNewDocument, whose callbacks run in the app's page */

const folderName = process.argv[2] === "before" ? "before" : "now";
const folder = join(root, "review-snapshots", folderName);
const SCHEMES = ["light", "dark"];
const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 900 } };
const RESULTS_QUIZ = ["Dense reading", "3 days to 2 weeks", "I can’t tell what I actually know", "Explain it in my own words", "Biology"];
const CRUNCH_QUIZ = ["Dense reading", "Today to 2 days", "I can’t tell what I actually know", "Remember it exactly", "Biology"];

/** Clicks the first element matching `selector` whose text is `text` (or contains it, for quiz options with hints). */
async function click(page, selector, text, { contains = false } = {}) {
  const clicked = await page.evaluate((selector, text, contains) => {
    const node = [...document.querySelectorAll(selector)].find((candidate) => {
      const own = candidate.textContent.trim();
      return contains ? own.includes(text) : own === text;
    });
    node?.click();
    return Boolean(node);
  }, selector, text, contains);
  if (!clicked) throw new Error(`no ${selector} saying “${text}”`);
}

/** Answers the quiz with one option label per question, pressing Next (Get my recommendation on the last question). */
async function takeQuiz(page, labels) {
  for (const label of labels) {
    await click(page, ".option", label, { contains: true });
    const pressed = await page.evaluate(() => {
      const next = [...document.querySelectorAll("button")].find((button) => /^(Next|Get my recommendation)$/.test(button.textContent.trim()));
      next?.click();
      return Boolean(next);
    });
    if (!pressed) throw new Error(`no Next button after “${label}”`);
  }
}

const startFromResults = async (page) => {
  await takeQuiz(page, CRUNCH_QUIZ);
  await click(page, ".result-card.top button", "Start guided session");
};

/**
 * A practice set as the Practice tab saves it, part-answered: one right, one wrong (with its choice notes), a written
 * answer checked in the app, marked "Partly" and read by the AI, one untouched, and a worked problem checked with a
 * wrong final number and AI feedback not yet asked for; the last question was added harder, from the adjust bar. Loaded from storage, so no picture needs the practice server.
 */
const SAMPLE_PRACTICE = {
  form: { course: "CS 124", subject: "programming", topic: "recursion", material: "", focus: "", kinds: ["multiple-choice", "true-false", "short-answer", "problem"], count: 5, difficulty: "mixed" },
  lastRequest: { course: "CS 124", subject: "programming", topic: "recursion", material: "", focus: "", kinds: ["multiple-choice", "true-false", "short-answer", "problem"], count: 5, difficulty: "mixed" },
  formOpen: false,
  batches: [{ from: 4, label: "Added · Like a hard exam question · Focus: tail recursion" }],
  set: {
    title: "Recursion practice",
    questions: [
      {
        kind: "multiple-choice", concept: "Base cases", prompt: "What stops a recursive function from calling itself forever?", choices: ["A base case", "A while loop", "A global variable", "A return type of void"], answer: "A base case",
        choiceNotes: ["It returns an answer directly, without another call, so the chain of calls ends.", "Tempting because loops repeat too, but recursion repeats by calling itself and needs no loop to stop.", "A global variable can be read by every call, but nothing makes the calls stop because of it.", "void only says nothing is returned; the function can still call itself forever."],
        keyPoints: [], explanation: "Every call either answers directly or calls itself on a smaller input. The base case is the one that answers directly, so once the input is small enough the calls stop and the answers flow back up.",
      },
      { kind: "true-false", concept: "Memory use", prompt: "Recursive solutions usually use less memory than loops.", choices: ["True", "False"], answer: "False", keyPoints: [], explanation: "Each recursive call adds a frame to the call stack that stays until the call finishes, so deep recursion uses more memory than a loop doing the same work." },
      {
        kind: "short-answer", concept: "The call stack", prompt: "What is the call stack's job during recursion?", answer: "It keeps each unfinished call's variables and where to return, then unwinds once the base case is reached.",
        keyPoints: [{ point: "Holds each unfinished call", terms: ["unfinished", "waiting", "pending"] }, { point: "Keeps each call's variables", terms: ["variable", "local", "frame"] }, { point: "Unwinds after the base case", terms: ["unwind", "pop", "return"] }],
        explanation: "A call cannot finish until the call it made returns, so the stack keeps a frame for every call still waiting. When the base case returns, the frames come off one by one.",
      },
      { kind: "multiple-choice", concept: "Tracing recursion", prompt: "What does f(3) return?\nint f(int n) {\n  if (n <= 1) return 1;\n  return n * f(n - 1);\n}", choices: ["6", "3", "9", "1"], answer: "6", keyPoints: [], explanation: "f(3) = 3 * f(2) = 3 * 2 * f(1) = 3 * 2 * 1 = 6." },
      {
        kind: "problem", concept: "Tracing a branching recursive call tree by hand", prompt: "Evaluate fib(4), where fib(n) = n for n <= 1, else fib(n-1) + fib(n-2).", answer: "3",
        steps: ["fib(4) = fib(3) + fib(2)", "fib(3) = fib(2) + fib(1) = 1 + 1 = 2", "fib(2) = fib(1) + fib(0) = 1 + 0 = 1", "fib(4) = 2 + 1 = 3"],
        keyPoints: [{ point: "Splits into two smaller calls", terms: ["fib(3)", "fib(2)", "+"] }, { point: "Stops at the base cases", terms: ["fib(1)", "fib(0)", "base"] }],
        explanation: "Each call splits into two smaller ones until it reaches fib(1) or fib(0), which answer directly. Adding the answers back up gives the result.",
      },
    ],
  },
  progress: [
    { picked: "A base case", typed: "", revealed: false, checkedTyped: null, grade: null, feedback: null },
    { picked: "True", typed: "", revealed: false, checkedTyped: null, grade: null, feedback: null },
    {
      picked: null, typed: "It remembers the calls that are waiting", revealed: true, checkedTyped: "It remembers the calls that are waiting", grade: "partly",
      feedback: { forTyped: "It remembers the calls that are waiting", grade: "partly", right: "You have the main idea: the stack keeps every call that is still waiting to finish.", missing: "What each frame holds (the call's variables and where to return), and that the stack unwinds once the base case returns.", misconception: "", nextStep: "Add what a frame stores, and say what happens to the frames after the base case." },
    },
    { picked: null, typed: "", revealed: false, checkedTyped: null, grade: null, feedback: null },
    { picked: null, typed: "fib(4) = fib(3) + fib(2) = 2 + 2 = 4", revealed: true, checkedTyped: "fib(4) = fib(3) + fib(2) = 2 + 2 = 4", grade: null, feedback: null },
  ],
};

/** Weeks of sample answers in four classes (the same data Your stats adds with “Add sample data”), for How you're doing and Your stats. */
const SAMPLE_BANK = addSampleData(emptyBank());

/** Each screen: how to reach it from a fresh start, and what must be on screen once there. */
const SCREENS = [
  { name: "quiz", label: "Quiz, first question", expect: ".option" },
  { name: "results", label: "Results", expect: ".result-card.top", steps: (page) => takeQuiz(page, RESULTS_QUIZ) },
  { name: "results-plan", label: "Results with a tailored plan (2 days left)", expect: ".result-card.top .your-plan", steps: (page) => takeQuiz(page, CRUNCH_QUIZ) },
  { name: "session", label: "Guided session, first step", expect: ".session", steps: startFromResults },
  {
    name: "session-adjusted", label: "Guided session, a step adjusted for your answers", expect: ".step-adjusted",
    steps: async (page) => {
      await startFromResults(page);
      for (let step = 0; step < 8 && !(await page.$(".step-adjusted")); step += 1) await click(page, "button", "Next step");
    },
  },
  {
    name: "finish", label: "Finish screen", expect: ".done",
    steps: async (page) => {
      await startFromResults(page);
      await click(page, "button", "Finish early");
      await click(page, "button", "Yes, finish");
    },
  },
  { name: "library", label: "Method library", expect: ".library-card", steps: (page) => click(page, ".tab", "Method library") },
  {
    name: "personalize", label: "Fit it to my situation (dialog)", expect: "dialog.personalize-dialog[open]", fullPage: false,
    steps: async (page) => {
      await click(page, ".tab", "Method library");
      await page.evaluate(() => [...document.querySelectorAll(".library-card")].find((card) => card.querySelector("h3").textContent === "Active Recall").querySelector("button.personalize-open").click());
      await click(page, "dialog[open] .pick", "Today to 2 days");
    },
  },
  { name: "history", label: "History (with sample sessions)", expect: ".stat", steps: (page) => click(page, ".tab", "History") },
  { name: "method-page", label: "Method page (Active Recall)", expect: ".method-page", path: "/index.html#method/active-recall" },
  { name: "practice", label: "Practice tab, the form", expect: ".practice-form:not([hidden])", path: "/index.html#practice" },
  { name: "practice-set", label: "Practice tab, a set part-answered, with How you’re doing", expect: ".practice-standing .standing-idea", path: "/index.html#practice", storage: { "studyCoach.practice": SAMPLE_PRACTICE, "studyCoach.questionBank": SAMPLE_BANK } },
  { name: "practice-stats", label: "Practice tab, Your stats (sample data)", expect: ".pstats-tile", path: "/index.html#practice", storage: { "studyCoach.practice": { ...SAMPLE_PRACTICE, view: "stats" }, "studyCoach.questionBank": SAMPLE_BANK } },
  {
    name: "practice-stats-filtered", label: "Practice tab, Your stats filtered to one topic, last 30 days", expect: ".pstats-tile", path: "/index.html#practice",
    storage: { "studyCoach.practice": { ...SAMPLE_PRACTICE, view: "stats", statsFilters: { course: "CS 124", subject: "", topic: "cs 124|recursion", days: 30, sort: "lowest" } }, "studyCoach.questionBank": SAMPLE_BANK },
  },
];

/** A few made-up sessions over the past week, so the History screen has something to show. */
function sampleHistory() {
  const day = 86_400_000;
  const now = Date.now();
  const entry = (daysAgo, methodId, methodName, minutes) => ({ methodId, methodName, subject: "science", startedAt: now - daysAgo * day - minutes * 60_000, completedAt: now - daysAgo * day, minutes, completed: true, stepsDone: 7, totalSteps: 7 });
  return [entry(0, "active-recall", "Active Recall", 22), entry(1, "feynman", "Feynman Technique", 28), entry(3, "spaced-repetition", "Spaced Repetition", 16), entry(6, "self-explanation", "Self-Explanation", 25)];
}

async function snapshot(browser, origin, screen, scheme, size) {
  const context = await browser.createBrowserContext(); // fresh storage for every picture
  const page = await context.newPage();
  try {
    await page.setViewport(SIZES[size]);
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }, { name: "prefers-reduced-motion", value: "reduce" }]);
    // Dark is the default whatever the computer prefers, so the light pictures choose light mode, as a person would.
    const stored = { "studyCoach.history": sampleHistory(), "studyCoach.weeklyGoalMinutes": 300, "studyCoach.theme": scheme, ...screen.storage };
    await page.evaluateOnNewDocument((entries) => {
      for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    }, Object.fromEntries(Object.entries(stored).map(([key, value]) => [key, JSON.stringify(value)])));
    await page.goto(`${origin}${screen.path ?? "/index.html"}`, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await screen.steps?.(page);
    if (!(await page.$(screen.expect))) throw new Error(`${screen.expect} is not on the screen`);
    await page.screenshot({ path: join(folder, `${screen.name}-${scheme}-${size}.jpg`), type: "jpeg", quality: 85, fullPage: screen.fullPage ?? true });
  } finally {
    await context.close();
  }
}

function indexPage() {
  const before = folderName === "now" && existsSync(join(root, "review-snapshots", "before"));
  const figure = (src, caption) => `<figure><figcaption>${caption}</figcaption><a href="${src}"><img src="${src}" alt="${caption}" loading="lazy"></a></figure>`;
  const sections = SCREENS.map((screen) => {
    const figures = SCHEMES.flatMap((scheme) => Object.keys(SIZES).flatMap((size) => {
      const file = `${screen.name}-${scheme}-${size}.jpg`;
      const now = figure(file, `${scheme}, ${size}`);
      return before && existsSync(join(root, "review-snapshots", "before", file)) ? [figure(`../before/${file}`, `before: ${scheme}, ${size}`), now] : [now];
    }));
    return `<section><h2>${screen.label}</h2><div class="grid">${figures.join("")}</div></section>`;
  });
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Study Coach snapshots</title>
  <style>
    body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 24px 16px 64px; background: #f4f3f7; color: #211e2b; }
    main { max-width: 1400px; margin: 0 auto; }
    h1 { margin: 0 0 4px; } p { margin: 0 0 24px; color: #655d78; }
    section { margin-bottom: 40px; } h2 { font-size: 20px; margin: 0 0 8px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; align-items: start; }
    figure { margin: 0; } figcaption { font: 600 12px/1 ui-monospace, Menlo, monospace; text-transform: uppercase; letter-spacing: 0.08em; color: #655d78; margin-bottom: 6px; }
    img { width: 100%; height: auto; border: 1px solid #dad4e6; border-radius: 8px; background: #fff; }
  </style>
</head>
<body>
<main>
  <h1>Study Coach snapshots</h1>
  <p>Saved ${new Date().toLocaleString()} by <code>npm run snapshots</code>, with motion switched off.${before ? " Each picture is shown after its “before”." : ""} Click a picture to open it full size.</p>
  ${sections.join("\n  ")}
</main>
</body>
</html>
`;
}

rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
const { origin, close: closeServer } = await serveProject();
const browser = await launchChrome();
const failures = [];
try {
  const jobs = SCREENS.flatMap((screen) => SCHEMES.flatMap((scheme) => Object.keys(SIZES).map((size) => ({ screen, scheme, size }))));
  await Promise.all(jobs.map(({ screen, scheme, size }) =>
    snapshot(browser, origin, screen, scheme, size).catch((error) => failures.push(`${screen.name} (${scheme}, ${size}): ${error.message}`))));
} finally {
  await browser.close();
  closeServer();
}
writeFileSync(join(folder, "index.html"), indexPage());
console.log(`Saved ${SCREENS.length * 4 - failures.length} pictures to review-snapshots/${folderName}/. Open review-snapshots/${folderName}/index.html to look through them.`);
for (const failure of failures) console.error(`  could not reach ${failure}`);
process.exit(failures.length === 0 ? 0 : 1);
