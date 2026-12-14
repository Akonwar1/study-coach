// The Practice tab: the form for what to practise, asking the practice server, and answering the questions it sends.
// The server is replaced by a stand-in inside the app's frame (`page.fetch`), so no test reaches Google.
import { practiceServerUrl } from "../src/practice-client.js";
import { emptyBank, recordResult } from "../src/question-bank.js";
import { practiceStats, strongestAndWeakest } from "../src/practice-stats.js";
import { addSampleData } from "../src/sample-practice.js";
import { DEFAULT_STATS_FILTERS, devToolsOn } from "../src/stats-view.js";
import { assert, test } from "./harness.js";
import { clickText, faintText, hueOf, inAppFrame, kindHue, LAPTOP, PHONE, readable, settle, until } from "./helpers.js";

const PRACTICE_KEY = "studyCoach.practice";
const BANK_KEY = "studyCoach.questionBank";

const SET = {
  title: "Recursion practice",
  questions: [
    {
      kind: "multiple-choice", concept: "Base cases", category: "Stopping recursion", prompt: "What stops a recursive function?", choices: ["A base case", "A loop", "A return type", "An import"], answer: "A base case",
      choiceNotes: ["It is answered without another call.", "Tempting because loops repeat too, but recursion stops on its own.", "The return type says what comes back, not when to stop.", "Imports bring in code; they do not stop anything."],
      keyPoints: [], steps: [], explanation: "Without a base case it never stops.",
    },
    { kind: "true-false", concept: "Memory use", category: "Cost of recursion", prompt: "Recursion always uses less memory than a loop.", choices: ["True", "False"], answer: "False", choiceNotes: [], keyPoints: [], steps: [], explanation: "Each call adds a stack frame." },
    {
      kind: "short-answer", concept: "The call stack", category: "How calls run", prompt: "What is the call stack?", answer: "The calls still waiting to finish, newest on top.", choices: [], choiceNotes: [], steps: [],
      keyPoints: [{ point: "Calls still waiting to finish", terms: ["waiting", "unfinished"] }, { point: "The newest call is on top", terms: ["top", "newest"] }],
      explanation: "Each call waits for the one it made.",
    },
    {
      kind: "problem", concept: "Tracing recursion", category: "How calls run", prompt: "Trace factorial(3).", answer: "6", choices: [], choiceNotes: [], steps: ["factorial(3) = 3 * factorial(2)", "factorial(2) = 2", "3 * 2 = 6"],
      keyPoints: [{ point: "Each call multiplies by one less", terms: ["*", "times"] }], explanation: "Each call multiplies by one less.",
    },
  ],
};
const FEEDBACK = { feedback: [
  { grade: "partly", right: "You said the calls are waiting.", missing: "Where the newest call goes.", misconception: "", nextStep: "Say which end of the stack is used." },
  { grade: "partly", right: "You multiplied the right numbers.", missing: "The right product.", misconception: "3 * 2 is 6, not 5.", nextStep: "Redo the last multiplication." },
] };

/**
 * A stand-in practice server: records each request and replies with `status` and `body` for /practice,
 * and `feedbackStatus` and `feedback` for /feedback, or throws `fail`. `hold` keeps the reply back until `release()`.
 */
function fakeServer(page, { status = 200, body = { set: SET }, feedbackStatus = 200, feedback = FEEDBACK, fail = null, hold = false } = {}) {
  const calls = [];
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  page.fetch = async (url, init) => {
    const isFeedback = String(url).endsWith("/feedback");
    calls.push({ url: String(url), request: JSON.parse(init.body), isFeedback });
    if (hold) await held;
    if (fail) throw fail;
    const [replyStatus, reply] = isFeedback ? [feedbackStatus, feedback] : [status, body];
    return new page.Response(JSON.stringify(reply), { status: replyStatus, headers: { "Content-Type": "application/json" } });
  };
  return { calls, release, feedbackCalls: () => calls.filter((call) => call.isFeedback) };
}

/** Runs `check` on the Practice tab with nothing saved from earlier practice (no set, an empty bank), and puts back whatever was saved. */
async function onPracticeTab(check, size = PHONE) {
  const keys = [PRACTICE_KEY, BANK_KEY];
  const saved = keys.map((key) => localStorage.getItem(key));
  keys.forEach((key) => localStorage.removeItem(key));
  try {
    await inAppFrame(async (page) => {
      await clickText(page, ".tab", "Practice");
      await check(page);
    }, "./index.html", size);
  } finally {
    keys.forEach((key, i) => (saved[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, saved[i])));
  }
}

const $ = (page, selector) => page.document.querySelector(selector);
const $$ = (page, selector) => [...page.document.querySelectorAll(selector)];
/** Types into a field the way a person would, so the screen hears an input event. */
const type = (page, selector, value) => {
  const field = $(page, selector);
  field.value = value;
  field.dispatchEvent(new page.Event("input", { bubbles: true }));
};
/** The server-error box once it is showing, else null. */
const shownError = (page) => { const box = $(page, ".practice-error"); return box && !box.hidden && box.textContent ? box : null; };
const makeButton = (page) => $$(page, ".practice-form button").find((b) => /^Make questions|^Making questions/.test(b.textContent.trim()));
/** Ticks every kind of question, since the stand-in set has one of each and kinds not asked for are dropped. */
const tickAllKinds = (page) => $$(page, "input[name='practice-kind']").forEach((box) => { box.checked = true; });
/** Fills in a topic, asks for every kind, presses Make questions and waits for the questions. */
async function makeSet(page, topic = "recursion") {
  tickAllKinds(page);
  type(page, "#practice-topic", topic);
  makeButton(page).click();
  await until(() => $$(page, ".practice-question").length > 0, "the questions");
}
const card = (page, index) => $$(page, ".practice-question")[index];
const clickIn = async (node, text) => {
  [...node.querySelectorAll("button")].find((b) => b.textContent.trim() === text).click();
  await settle();
};

// ---------- the tab and its form ----------

test("practice tab: a fourth tab opens the practice screen, with its own colour", () => onPracticeTab(async (page) => {
  const tabs = $$(page, ".tab");
  const practice = tabs.find((tab) => tab.textContent === "Practice");
  assert(practice?.getAttribute("aria-current") === "page", "the Practice tab should be open");
  assert(new Set(tabs.map((tab) => hueOf(page, tab))).size === 4, "each tab should have its own colour");
  assert($(page, ".practice h2")?.textContent === "Practice questions", "the screen should be titled");
  assert(page.location.hash === "#practice", "the address should say #practice so a link can open it");
}));

test("practice tab: the four tabs fit across a phone screen without spilling over", () => onPracticeTab(async (page) => {
  const bar = $(page, "#tabs");
  assert(bar.scrollWidth <= bar.clientWidth + 1, `the tabs are ${bar.scrollWidth}px wide in a ${bar.clientWidth}px bar`);
}));

test("practice tab: the form asks for the whole situation, each field labelled", () => onPracticeTab(async (page) => {
  for (const id of ["practice-course", "practice-subject", "practice-topic", "practice-material", "practice-focus", "practice-count", "practice-difficulty"]) {
    assert($(page, `#${id}`) && $(page, `label[for="${id}"]`), `#${id} should exist with a label`);
  }
  const kinds = $$(page, "input[name='practice-kind']");
  assert(kinds.length === 4, `four kinds of question to choose from, got ${kinds.length}`);
  assert(kinds.filter((box) => box.checked).length >= 2, "a sensible mix should be chosen to start with");
  assert(/Google/.test($(page, ".practice-privacy")?.textContent ?? ""), "the form should say the text goes to Google");
}));

test("practice tab: the study material box counts characters against the limit", () => onPracticeTab(async (page) => {
  type(page, "#practice-material", "Recursion is when a function calls itself.");
  assert(/^42 \/ 15,000/.test($(page, ".practice-count-chars").textContent), `got “${$(page, ".practice-count-chars").textContent}”`);
}));

test("practice tab: an empty form says what to fill in, and the server is not asked", () => onPracticeTab(async (page) => {
  const server = fakeServer(page);
  makeButton(page).click();
  await settle();
  assert(/class, a topic or some study material/.test($(page, ".practice-form .error")?.textContent ?? ""), "should explain what is missing");
  $$(page, "input[name='practice-kind']").forEach((box) => { box.checked = false; });
  type(page, "#practice-topic", "recursion");
  makeButton(page).click();
  await settle();
  assert(/at least one kind/.test($(page, ".practice-form .error")?.textContent ?? ""), "with no kind chosen, should ask for one");
  assert(server.calls.length === 0, "nothing should be sent");
}));

// ---------- asking the server ----------

test("practice tab: sends the student's choices to the practice server and shows that it is working", () => onPracticeTab(async (page) => {
  const server = fakeServer(page, { hold: true });
  type(page, "#practice-course", "CS 124");
  type(page, "#practice-topic", "recursion");
  type(page, "#practice-material", "Base cases stop recursion.");
  type(page, "#practice-focus", "exam is open-book");
  const count = $(page, "#practice-count");
  count.value = "8";
  count.dispatchEvent(new page.Event("change", { bubbles: true }));
  tickAllKinds(page);
  makeButton(page).click();
  await settle();
  const [{ url, request }] = server.calls;
  assert(url === `${practiceServerUrl(page.location)}/practice`, `should call the practice server, got ${url}`);
  assert(request.course === "CS 124" && request.topic === "recursion" && request.material === "Base cases stop recursion." && request.focus === "exam is open-book", `sent ${JSON.stringify(request)}`);
  assert(request.count === 8 && Array.isArray(request.kinds) && request.kinds.length === 4, `count and kinds: ${JSON.stringify(request)}`);
  assert(makeButton(page).disabled && /Making questions/.test(makeButton(page).textContent), "the button should show it is working");
  assert(/seconds/.test($(page, ".practice-status")?.textContent ?? ""), "should say roughly how long it takes");
  server.release();
  await until(() => $$(page, ".practice-question").length === 4, "the questions");
}));

test("practice tab: the questions arrive labelled as AI-written, with the form folded into an adjust bar", () => onPracticeTab(async (page) => {
  fakeServer(page);
  type(page, "#practice-course", "CS 124");
  await makeSet(page);
  assert($(page, ".practice-set h3")?.textContent === "Recursion practice", "the set's title should show");
  assert(/AI/.test($(page, ".practice-ai-note")?.textContent ?? ""), "the set should say an AI wrote it");
  assert($(page, ".practice-form").hidden, "the form should fold away");
  const adjust = bar(page);
  assert(adjust && !adjust.hidden, "the adjust bar should show");
  assert($(page, "#practice-adjust-course").value === "CS 124" && $(page, "#practice-adjust-topic").value === "recursion", "the bar should show what is being practised");
}));

test("practice tab: the server's own explanation shows when it cannot make questions, with Try again", () => onPracticeTab(async (page) => {
  const server = fakeServer(page, { status: 429, body: { error: "busy", message: "The free AI limit is used up for the moment." } });
  type(page, "#practice-topic", "recursion");
  makeButton(page).click();
  await until(() => shownError(page), "the error");
  assert(/free AI limit/.test($(page, ".practice-error").textContent), "should show the server's message");
  assert(!$(page, ".practice-form").hidden && $(page, "#practice-topic").value === "recursion", "the form should stay as it was");
  await clickIn($(page, ".practice-error"), "Try again");
  assert(server.calls.length === 2, "Try again should ask once more");
}));

test("practice tab: a server that cannot be reached, or sends nothing usable, is explained", () => onPracticeTab(async (page) => {
  fakeServer(page, { fail: new TypeError("Failed to fetch") });
  type(page, "#practice-topic", "recursion");
  makeButton(page).click();
  await until(() => shownError(page), "the error");
  assert(/reach the practice server/.test($(page, ".practice-error").textContent), "should say the server could not be reached");
  assert(/npm run practice-server/.test($(page, ".practice-error").textContent), "on this computer, should say how to start it");
  fakeServer(page, { body: { set: { title: "x", questions: [{ kind: "multiple-choice", prompt: "?", answer: "a" }] } } });
  makeButton(page).click();
  await until(() => /couldn’t be used/.test(shownError(page)?.textContent ?? ""), "the unusable-reply error");
}));

// ---------- adjusting a set without leaving it ----------

const bar = (page) => $(page, ".practice-adjust");
const isShown = (page, node) => Boolean(node) && page.getComputedStyle(node).display !== "none" && !node.closest("[hidden]");

test("practice tab: More settings opens the other fields in place, with the questions still there", () => onPracticeTab(async (page) => {
  fakeServer(page);
  type(page, "#practice-course", "CS 124");
  await makeSet(page);
  await clickIn(bar(page), "More settings");
  const toggle = [...bar(page).querySelectorAll("button")].find((b) => b.textContent === "More settings");
  assert(toggle.getAttribute("aria-expanded") === "true", "the button should say the settings are open");
  assert(!$(page, ".practice-form").hidden && isShown(page, $(page, "#practice-material")) && isShown(page, $(page, ".practice-fit")), "the notes and the weak-spot switches open");
  assert(!isShown(page, $(page, ".practice-kinds:not(.practice-fit)")) && !isShown(page, makeButton(page)), "kinds and Make questions are in the bar, so not repeated here");
  assert(!shown($(page, "#practice-course")) && !shown($(page, "#practice-topic")) && !shown($(page, "#practice-subject")), "class, subject area and topic are in the bar, so not repeated here");
  assert(!$(page, ".practice-set").hidden && $$(page, ".practice-question").length === 4, "the questions stay on screen");
  await clickIn(bar(page), "More settings");
  assert($(page, ".practice-form").hidden, "pressing it again folds the settings away");
}));

// The student found Easier/Harder steppers around a plain label confusing (2026-11-15): it was not clear which level was
// chosen, and the buttons looked like choices. Levels are now chips, chosen the same way as kinds and how many.
const levelChips = (page) => [...bar(page).querySelectorAll(".practice-level-chip")];
const chosenLevel = (page) => levelChips(page).filter((chip) => chip.getAttribute("aria-pressed") === "true");

test("practice tab: the level row shows every level as a choice, with the chosen one marked like the other rows", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  assert(levelChips(page).map((chip) => chip.textContent).join() === "Getting started,Like homework,Like a hard exam,A mix", `got ${levelChips(page).map((chip) => chip.textContent)}`);
  assert(chosenLevel(page).length === 1 && chosenLevel(page)[0].textContent === "A mix", "exactly one level, the one asked for, is marked as chosen");
  assert(![...bar(page).querySelectorAll("button")].some((b) => /^(Easier|Harder)$/.test(b.textContent)), "no stepping buttons that look like choices");
  const row = levelChips(page)[0].closest(".practice-adjust-row");
  const kindsRow = bar(page).querySelector(".practice-kind-chip").closest(".practice-adjust-row");
  const fill = (node) => page.getComputedStyle(node).backgroundColor;
  assert(fill(chosenLevel(page)[0]) === fill(kindsRow.querySelector("[aria-pressed='true']")), "a chosen level is filled in like a chosen kind");
  assert(fill(levelChips(page)[0]) !== fill(chosenLevel(page)[0]), "and looks different from the levels not chosen");
  assert(row.getAttribute("aria-label") === "Level", "the row is labelled for screen readers");
  await clickIn(bar(page), "Getting started");
  assert(chosenLevel(page).length === 1 && chosenLevel(page)[0].textContent === "Getting started", "clicking a level chooses it, and only it");
}));

test("practice tab: a harder level, then Add to this set, adds harder questions below and keeps the answers so far", () => onPracticeTab(async (page) => {
  const server = fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 0), "A base case");
  await clickIn(bar(page), "Like a hard exam");
  await clickIn(bar(page).querySelector(".practice-count-chips"), "3");
  type(page, "#practice-adjust-focus", "tail recursion");
  await clickIn(bar(page), "Add to this set");
  await until(() => $$(page, ".practice-question").length === 7, "three more questions");
  assert(server.calls.length === 2, "one request to add");
  const sent = server.calls[1].request;
  assert(sent.difficulty === "challenging" && sent.count === 3 && sent.focus === "tail recursion", `sent ${JSON.stringify(sent)}`);
  assert(sent.avoid.length === 4 && sent.avoid.includes("What stops a recursive function?"), "the AI is told which questions already exist");
  assert(/Right/.test(card(page, 0).textContent), "the earlier answer is kept");
  const note = card(page, 4).querySelector(".practice-batch-note")?.textContent ?? "";
  assert(/Added/.test(note) && /hard exam/i.test(note) && /tail recursion/.test(note), `the first new question says how it was asked for, got “${note}”`);
  assert(card(page, 4).contains(page.document.activeElement), "the keyboard moves to the first new question");
  assert($(page, ".practice-form").hidden && /of 7/.test($(page, ".practice-score").textContent), "no jump back to the form, and the score counts all seven");
}));

test("practice tab: Start a new set replaces the questions and clears the answers, without the form", () => onPracticeTab(async (page) => {
  const server = fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 0), "A base case");
  await clickIn(bar(page), "Start a new set");
  await until(() => server.calls.length === 2 && $$(page, ".practice-question .practice-feedback").length === 0, "a fresh set");
  assert($$(page, ".practice-question").length === 4 && $(page, ".practice-form").hidden, "four fresh questions, still no form");
  assert(server.calls[1].request.avoid.length === 4, "a new set also avoids repeating the last one");
}));

// Visual refresh 4a, step 2 (2026-12-02): the practice set on a window 1000 px or wider, layout B of
// docs/mockups/practice-topic.html as refined in rounds two and three: each answer beside its question. The student:
// the right half must not sit empty before a question is answered ("so it isn't just empty space that makes the site
// feel empty"); the question cards needed "more of a decorative / design element", a corner drawing with "more
// variety in images, maybe larger images".
const onWideSet = (check) => onPracticeTab(async (page) => {
  const server = fakeServer(page);
  await makeSet(page);
  await check(page, server);
}, LAPTOP);
const ask = (node) => node.querySelector(":scope > .practice-q-ask");
const side = (node) => node.querySelector(":scope > .practice-q-side");
const cardTab = (node) => node.querySelector(":scope > .practice-q-top > .practice-q-tab").textContent;
const edges = (node) => node.getBoundingClientRect();

test("practice tab, wide: each question folds in two, the question on the left and its answer's side on the right", () => onWideSet(async (page) => {
  assert($(page, ".app").getBoundingClientRect().width > 1000, "the page widens to make room");
  for (const [index, node] of $$(page, ".practice-question").entries()) {
    assert(ask(node) && side(node), `question ${index + 1} has two halves`);
    assert(edges(side(node)).left >= edges(ask(node)).right - 1 && Math.abs(edges(side(node)).top - edges(ask(node)).top) <= 1, "side by side");
    assert(ask(node).querySelector(".practice-prompt") && ask(node).querySelector(".practice-tools"), "the question's words and its tools are on the left");
    assert(cardTab(node) === `Q${index + 1} · Not answered yet`, `a tab above it says where it stands: ${cardTab(node)}`);
  }
}));

test("practice tab, wide: before an answer the right half shows the record on the question's idea, then how it went", () => onWideSet(async (page) => {
  const first = card(page, 0);
  assert(/This idea so far/.test(side(first).textContent) && /First question on Base cases/.test(side(first).textContent), `a new idea says this question starts its record: ${side(first).textContent}`);
  assert(/opens here/.test(side(first).textContent), "and that the explanation will open there");
  // The record is a constellation in a small night sky (rounds five to ten): no stars lit yet, one place glowing for this answer.
  const sky = side(first).querySelector(".practice-sky");
  assert(sky && sky.querySelectorAll(".star.is-lit").length === 0 && sky.querySelectorAll(".star-waiting").length === 1, "a new idea's sky waits for its first star");
  assert(sky.querySelector(".practice-sky-map").getAttribute("aria-label") === "No answers on Base cases yet", "read aloud as the record");
  assert(side(first).querySelector(".star-key")?.textContent.includes("This answer"), "with a key to the stars");
  await clickIn(card(page, 0), "A base case");
  const answered = card(page, 0);
  assert(ask(answered).querySelector(".practice-choices") && !side(answered).querySelector(".practice-choices"), "the choices stay with the question");
  assert(/How it went/.test(side(answered).textContent) && side(answered).querySelector(".practice-feedback")?.textContent.startsWith("Right."), "Right and the explanation open beside it");
  assert(side(answered).querySelector(".practice-all-notes"), "with why each choice is right or wrong");
  assert(cardTab(answered) === "Q1 · ✓ Right", `its tab says how it went: ${cardTab(answered)}`);
  await clickIn(card(page, 1), "True");
  assert(cardTab(card(page, 1)) === "Q2 · ✗ Missed", `a missed one says so: ${cardTab(card(page, 1))}`);
  // A new set on the same topic: the idea answered before now has a record to show.
  await clickIn(bar(page), "Start a new set");
  await until(() => $$(page, ".practice-question .practice-feedback").length === 0, "a fresh set");
  const again = $$(page, ".practice-question").find((node) => node.querySelector(".practice-concept")?.textContent === "Base cases");
  assert(/Base cases · 1 of 1 right/.test(side(again).textContent), `the record counts the earlier answer: ${side(again).textContent}`);
  const map = side(again).querySelector(".practice-sky-map");
  assert(map?.querySelectorAll(".star-right.is-lit").length === 1 && map.querySelectorAll(".star-waiting").length === 1, "one star lit for the earlier answer, the next one waiting");
  assert(map.getAttribute("aria-label") === "1 answer on Base cases: 1 right, 0 partly, 0 missed", `read aloud: ${map.getAttribute("aria-label")}`);
}));

test("practice tab, wide: after answering, the idea's sky sits under the explanation with the new star lighting up", () => onWideSet(async (page) => {
  await clickIn(card(page, 0), "A base case");
  const after = side(card(page, 0)).querySelector(".practice-sky-after");
  assert(after && after.compareDocumentPosition(side(card(page, 0)).querySelector(".practice-feedback")) & page.Node.DOCUMENT_POSITION_PRECEDING, "below how it went");
  assert(/Base cases · 1 of 1 right/.test(after.textContent), `counting this answer: ${after.textContent}`);
  const fresh = after.querySelectorAll(".is-new");
  assert(fresh.length === 1 && fresh[0].classList.contains("star-right"), "the star this answer lit lights up");
  assert(!after.querySelector(".star-waiting"), "nothing waits once answered");
  const reloaded = await reloadPractice(page);
  assert(!reloaded.document.querySelector(".practice-sky-after .is-new") && reloaded.document.querySelector(".practice-sky-after .star-right.is-lit"), "after a reload the star is lit but does not light up again");
}));

test("practice tab, wide: every idea's night sky has its own aurora and constellation, kept on reload", () => onWideSet(async (page) => {
  const looks = (doc) => [...doc.querySelectorAll(".practice-question")].map((node) => {
    const sky = node.querySelector(".practice-sky");
    return `${sky.querySelector(".practice-aurora").getAttribute("style")}|${[...sky.querySelectorAll(".star")].map((star) => star.getAttribute("data-at")).join(" ")}`;
  });
  const before = looks(page.document);
  assert(new Set(before).size === before.length, "each of the four ideas looks different");
  const reloaded = await reloadPractice(page);
  assert(looks(reloaded.document).join() === before.join(), "and the same after a reload");
  const night = reloaded.document.querySelector(".practice-sky");
  assert(reloaded.getComputedStyle(night).backgroundImage.includes("gradient"), "a deep night sky behind the stars");
}));

test("practice tab, wide: a written answer is typed on the left; the check, model answer and marks open on the right", () => onWideSet(async (page) => {
  const written = card(page, 2);
  type(page, "#practice-answer-2", "The calls waiting to finish, newest on top");
  await clickIn(ask(written), "Check my answer");
  const checked = card(page, 2);
  assert(ask(checked).querySelector("textarea")?.value === "The calls waiting to finish, newest on top", "the answer stays where it was typed");
  for (const part of [".practice-check", ".practice-reveal", ".practice-grades"]) assert(side(checked).querySelector(part), `${part} opens on the right`);
  assert(cardTab(checked) === "Q3 · Checked, mark it", `before a mark the tab asks for one: ${cardTab(checked)}`);
  await clickIn(side(checked), "Partly");
  assert(cardTab(card(page, 2)) === "Q3 · ~ Partly", `then it shows the mark: ${cardTab(card(page, 2))}`);
}));

test("practice tab, wide: a row of question tabs above the set marks each answer and jumps to its question", () => onWideSet(async (page) => {
  const tabs = () => $$(page, ".practice-ribbon button");
  assert(tabs().map((b) => b.textContent).join("|") === "Q1 · Base cases|Q2 · Memory use|Q3 · The call stack|Q4 · Tracing recursion", `one tab per question: ${tabs().map((b) => b.textContent)}`);
  assert(edges($(page, ".practice-ribbon")).bottom <= edges(card(page, 0)).top, "above the questions");
  await clickIn(card(page, 0), "A base case");
  assert(tabs()[0].dataset.outcome === "right" && tabs()[1].dataset.outcome === "", "an answered question's tab shows how it went");
  tabs()[3].click();
  await settle();
  // The last question may be too near the foot of the page to reach the top, so the page goes as far as it can.
  const atFoot = page.scrollY + page.innerHeight >= page.document.documentElement.scrollHeight - 2;
  const top = edges(card(page, 3)).top;
  assert((Math.abs(top) <= 40 || (atFoot && top >= 0 && top < page.innerHeight / 2)) && card(page, 3).contains(page.document.activeElement), `the page jumps to question 4 and the keyboard goes with it: ${top}`);
}));

test("practice tab, wide: things for the subject stand on each card's top edge beside its tab, varied, and kept on reload", () => onWideSet(async (page) => {
  const shelves = () => $$(page, ".practice-question").map((node) => node.querySelector(":scope > .practice-q-top > .practice-shelf"));
  for (const [index, shelf] of shelves().entries()) {
    const node = card(page, index);
    const things = [...shelf.querySelectorAll("[data-thing]")];
    assert(shelf.getAttribute("aria-hidden") === "true" && things.length >= 2, `card ${index + 1} has things on top that screen readers skip: ${things.length}`);
    const tab = node.querySelector(".practice-q-tab").getBoundingClientRect();
    for (const thing of things) {
      const box = thing.getBoundingClientRect();
      assert(Math.abs(box.bottom - edges(node).top) <= 3, `standing on the card's top edge: ${box.bottom} vs ${edges(node).top}`);
      assert(box.left >= tab.right + 8 && box.right <= edges(node).right, "beside the tab, within the card's width");
    }
  }
  const ids = shelves().map((shelf) => shelf.dataset.things);
  assert(new Set(ids).size === ids.length, `a different arrangement on each card: ${ids}`);
  const reloaded = await reloadPractice(page);
  assert($$(reloaded, ".practice-question .practice-shelf").map((shelf) => shelf.dataset.things).join() === ids.join(), "the same things after a reload");
  assert(!$(reloaded, ".practice-drawing"), "the old corner drawings are gone");
}));

test("practice tab: a narrow window keeps the one-column cards, and crossing 1000 px redraws them without losing typing", () => onWideSet(async (page) => {
  type(page, "#practice-answer-2", "half typed");
  page.frameElement.style.width = "800px";
  await until(() => !$(page, ".practice-q-side"), "the cards to unfold");
  await settle();
  assert(!$(page, ".practice-ribbon, .practice-shelf, .practice-sky, .practice-q-tab"), "no tabs, ribbon, shelves or skies on a narrow window");
  assert($(page, "#practice-answer-2").value === "half typed", "the typing is kept");
  page.frameElement.style.width = `${LAPTOP.width}px`;
  await until(() => $(page, ".practice-q-side"), "the cards to fold again");
  assert($(page, "#practice-answer-2").value === "half typed", "and kept again");
}));

test("practice tab: the bar's kinds keep at least one, and the level chosen in the bar is the one sent", () => onPracticeTab(async (page) => {
  const server = fakeServer(page);
  await makeSet(page);
  const chips = () => [...bar(page).querySelectorAll(".practice-kind-chip")];
  assert(chips().length === 4 && chips().every((chip) => chip.getAttribute("aria-pressed") === "true"), "all four kinds were asked for");
  for (const label of ["Multiple choice", "True or false", "Worked problem"]) await clickIn(bar(page), label);
  const left = chips().find((chip) => chip.getAttribute("aria-pressed") === "true");
  assert(left?.textContent === "Short answer" && left.disabled, "the last kind left cannot be turned off");
  await clickIn(bar(page), "Getting started");
  await clickIn(bar(page), "Add to this set");
  await until(() => server.calls.length === 2, "the request");
  assert(server.calls[1].request.kinds.join() === "short-answer" && server.calls[1].request.difficulty === "intro", `sent ${JSON.stringify(server.calls[1].request)}`);
}));

test("practice tab: a set that was added to, with more questions and kinds than the last request, survives a reload", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  for (const label of ["Multiple choice", "True or false", "Worked problem"]) await clickIn(bar(page), label);
  await clickIn(bar(page), "Add to this set");
  await until(() => $$(page, ".practice-question").length === 5, "one short answer added");
  const reloaded = new Promise((resolve) => page.frameElement.addEventListener("load", resolve, { once: true }));
  page.location.reload();
  await reloaded;
  const fresh = page.frameElement.contentWindow;
  await settle();
  await clickText(fresh, ".tab", "Practice");
  assert(fresh.document.querySelectorAll(".practice-question").length === 5, `all five questions should come back, got ${fresh.document.querySelectorAll(".practice-question").length}`);
  assert(fresh.document.querySelectorAll(".practice-batch-note").length === 1, "and the note on the added question");
}));

test("practice tab: if adding fails the set stays, and Try again adds rather than replaces", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 0), "A base case");
  fakeServer(page, { status: 429, body: { error: "busy", message: "The free AI limit is used up for the moment." } });
  await clickIn(bar(page), "Add to this set");
  await until(() => shownError(page), "the error");
  assert($$(page, ".practice-question").length === 4 && /Right/.test(card(page, 0).textContent), "the set and answers stay");
  fakeServer(page);
  await clickIn($(page, ".practice-error"), "Try again");
  await until(() => $$(page, ".practice-question").length === 8, "the questions added");
  assert(/Right/.test(card(page, 0).textContent), "still kept");
}));

// ---------- changing one question: more like this, easier, harder, swap ----------

const actionsOf = (page, index) => card(page, index).querySelector(".practice-tools");
const promptOf = (page, index) => card(page, index).querySelector(".practice-prompt").textContent;
const toolLabels = (page, index) => [...actionsOf(page, index).querySelectorAll("button")].map((b) => b.textContent);
/** Presses the button labelled `label` among question `index`'s tools. */
const shape = (page, index, label) => clickIn(actionsOf(page, index), label);
const suggested = (page, index) => actionsOf(page, index).querySelector("button.suggested")?.textContent ?? null;
const twoMoreChoices = { set: { title: "More", questions: [
  { ...SET.questions[0], prompt: "Which part of a recursive function answers without recursing?" },
  { ...SET.questions[0], prompt: "What happens if a recursive function has no base case?" },
] } };

test("practice tab: every question offers Easier, Harder, More like this and Swap, each saying what it does", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  for (const index of [0, 1, 2, 3]) assert(toolLabels(page, index).join() === "Make easier,Make harder,Add similar,Swap", `question ${index + 1}: got ${toolLabels(page, index)}`);
  const buttons = [...actionsOf(page, 0).querySelectorAll("button")];
  assert(buttons.every((b) => b.getAttribute("aria-label").startsWith(b.textContent) && /1 AI request/.test(b.getAttribute("aria-label")) && b.title), "each says what it does and what it costs, on hover and to screen readers");
  assert(actionsOf(page, 0).getAttribute("aria-label") === "Change this question", "the group says what it is for");
}));

// From the student (2026-11-15): first a faint row under a dashed line read like a "give feedback" box; then a filled
// teal panel was over-emphasised, pulled attention from the question and still read like feedback. The options are
// now tools on the question's top line: noticeable, but quieter than the question.
test("practice tab: the options sit quietly on the question's top line, before the question, without pulling attention", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  const tools = actionsOf(page, 0);
  const look = (node) => page.getComputedStyle(node);
  assert(tools.closest(".practice-q-head"), "they are on the question's top line, with its topic");
  assert(tools.compareDocumentPosition(card(page, 0).querySelector(".practice-prompt")) & Node.DOCUMENT_POSITION_FOLLOWING, "before the question text, not after the answer");
  assert(look(tools).backgroundColor === "rgba(0, 0, 0, 0)", "no panel or fill behind them");
  const [first] = tools.querySelectorAll("button");
  const height = first.getBoundingClientRect().height;
  assert(height >= 32 && height <= 40, `compact but easy to hit, got ${height}px`);
  assert(Number.parseFloat(look(first).fontSize) < Number.parseFloat(look(card(page, 0).querySelector(".practice-prompt")).fontSize), "smaller than the question text");
  await clickIn(card(page, 0), "A loop");
  const pick = actionsOf(page, 0).querySelector("button.suggested");
  const other = [...actionsOf(page, 0).querySelectorAll("button")].find((b) => !b.classList.contains("suggested"));
  assert(look(pick).backgroundColor === look(other).backgroundColor, "a suggestion is outlined, not filled in");
  assert(look(pick).borderColor !== look(other).borderColor, "but its outline marks it");
}));

// From the student (2026-11-15): the tools sat beside the topic on some questions and below it on others, depending on
// how long the topic was. Placement may depend on the screen's width, never on the question.
// From the student (2026-11-15): plain grey outlined words read like information text, not like something to click
// that changes the questions. The tools now look like the app's other buttons, with an icon and an action name.
test("practice tab: the tools look like the app's buttons and are named for what they do", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  const look = (node) => page.getComputedStyle(node);
  const appButton = [...bar(page).querySelectorAll("button")].find((b) => b.textContent === "Start a new set");
  for (const tool of actionsOf(page, 0).querySelectorAll("button")) {
    assert(/^(Make|Add|Swap)\b/.test(tool.textContent), `“${tool.textContent}” should start with what it does`);
    assert(tool.querySelector("svg"), `“${tool.textContent}” should have an icon`);
    assert(look(tool).backgroundColor === look(appButton).backgroundColor && look(tool).backgroundColor !== "rgba(0, 0, 0, 0)", "filled like the app's other buttons");
    assert(look(tool).color === look(appButton).color, "with the same text colour as they have");
    assert(look(tool).cursor === "pointer", "and the hand pointer on hover");
  }
}));

test("practice tab: the tools sit in the same place on every question, whatever the topic's length", () => onPracticeTab(async (page) => {
  const longTopic = { ...SET.questions[0], concept: "Why a recursive function needs a base case before it can stop calling itself" };
  fakeServer(page, { body: { set: { ...SET, questions: [longTopic, ...SET.questions.slice(1)] } } });
  await makeSet(page);
  const frame = page.frameElement;
  const phoneWidth = frame.style.width;
  /** For each question, whether its tools are on the same line as its topic (true) or below it (false). */
  const beside = () => $$(page, ".practice-question").map((li) => {
    const tools = li.querySelector(".practice-tools").getBoundingClientRect();
    const topic = li.querySelector(".practice-concept").getBoundingClientRect();
    return tools.top < topic.bottom - 1;
  });
  try {
    // Just under 1000 px a card is one column, with room for the tools beside the topic.
    for (const [width, expected] of [["960px", true], [phoneWidth, false]]) {
      frame.style.width = width;
      await new Promise((resolve) => page.requestAnimationFrame(() => page.requestAnimationFrame(resolve)));
      const places = beside();
      assert(places.every((place) => place === expected), `at ${width} the tools should be ${expected ? "beside" : "below"} the topic on every question, got ${JSON.stringify(places)}`);
    }
    // From 1000 px the card folds in two (visual refresh 4a, step 2) and the tools close the question's half on every card.
    frame.style.width = "1000px";
    await until(() => $(page, ".practice-q-ask"), "the cards to fold");
    const last = $$(page, ".practice-question").map((li) => li.querySelector(".practice-q-ask > .practice-tools") === li.querySelector(".practice-q-ask").lastElementChild);
    assert(last.every(Boolean), `at 1000px the tools should end the question's half on every question, got ${JSON.stringify(last)}`);
  } finally {
    frame.style.width = phoneWidth;
  }
}));

test("practice tab: after a miss Easier is suggested, after a right answer Harder, and before answering nothing", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  assert(suggested(page, 0) === null, "nothing is suggested before answering");
  await clickIn(card(page, 0), "A loop");
  assert(suggested(page, 0) === "Make easier", "after a wrong choice, Easier is suggested");
  assert(/suggested/i.test(actionsOf(page, 0).querySelector("button.suggested").getAttribute("aria-label")), "and screen readers hear that it is suggested");
  await clickIn(card(page, 1), "False");
  assert(suggested(page, 1) === "Make harder", "after a right choice, Harder is suggested");
  type(page, ".practice-question:nth-of-type(3) textarea", "calls waiting");
  await clickIn(card(page, 2), "Check my answer");
  await clickIn(card(page, 2), "Partly");
  assert(suggested(page, 2) === "Make easier", "a written answer marked Partly suggests Easier");
  await clickIn(card(page, 2), "Got it");
  assert(suggested(page, 2) === "Make harder", "and Got it suggests Harder");
}));

test("practice tab: More like this puts new questions on the same idea right below, and keeps every answer", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 0), "A base case");
  await clickIn(card(page, 1), "True");
  const more = fakeServer(page, { body: twoMoreChoices });
  await shape(page, 0, "Add similar");
  await until(() => $$(page, ".practice-question").length === 6, "two questions inserted");
  const sent = more.calls[0].request;
  assert(sent.variant === "similar" && sent.count === 2 && sent.kinds.join() === "multiple-choice", `sent ${JSON.stringify(sent)}`);
  assert(sent.basedOn.prompt === "What stops a recursive function?" && sent.basedOn.concept === "Base cases", "the original question goes along");
  assert(sent.avoid.includes("What stops a recursive function?"), "and the AI is told what is already there");
  assert(promptOf(page, 1).startsWith("Which part") && promptOf(page, 2).startsWith("What happens"), "the new questions come straight after the original");
  assert(/More like the question above/.test(card(page, 1).querySelector(".practice-batch-note")?.textContent ?? ""), "the first says where it came from");
  assert(/Right/.test(card(page, 0).textContent) && /Not quite/.test(card(page, 3).textContent), "answers above and below are kept, on the right questions");
  assert(/Question 4 · True or false/.test(card(page, 3).textContent), "later questions are renumbered");
  assert(card(page, 1).contains(page.document.activeElement), "the keyboard moves to the first new question");
}));

test("practice tab: Easier and Harder ask for one version of that question relative to it, placed right below", () => onPracticeTab(async (page) => {
  const server = fakeServer(page);
  await makeSet(page);
  await shape(page, 2, "Make easier");
  await until(() => $$(page, ".practice-question").length === 5, "one question inserted");
  const easier = server.calls[1].request;
  assert(easier.variant === "easier" && easier.count === 1 && easier.kinds.join() === "short-answer" && easier.basedOn.prompt === "What is the call stack?", `sent ${JSON.stringify(easier)}`);
  assert(card(page, 3).dataset.questionKind === "short-answer" && /Easier version of the question above/.test(card(page, 3).textContent), "the easier one is right below, labelled");
  await shape(page, 0, "Make harder");
  await until(() => $$(page, ".practice-question").length === 6, "another inserted");
  assert(server.calls[2].request.variant === "harder" && /Harder version of the question above/.test(card(page, 1).textContent), "harder works the same way");
}));

test("practice tab: Swap replaces just that question with a new one and clears its answer", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 0), "A base case");
  await clickIn(card(page, 1), "True");
  fakeServer(page, { body: { set: { title: "Swap", questions: [{ ...SET.questions[1], prompt: "A recursive call always needs a new stack frame." }] } } });
  await shape(page, 1, "Swap");
  await until(() => promptOf(page, 1).startsWith("A recursive call"), "the swapped-in question");
  assert($$(page, ".practice-question").length === 4, "the set stays the same size");
  assert(!card(page, 1).querySelector(".practice-feedback"), "the swapped question starts unanswered");
  assert(/Right/.test(card(page, 0).textContent), "other answers are kept");
  assert(/Swapped in/.test(card(page, 1).querySelector(".practice-batch-note")?.textContent ?? ""), "it says it was swapped in");
}));

test("practice tab: while one question is being changed the other buttons wait, and a failure leaves the set as it was", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  const held = fakeServer(page, { hold: true });
  await shape(page, 0, "Make easier");
  assert(/Writing/.test(actionsOf(page, 0).textContent), "the pressed question says it is working");
  assert([...actionsOf(page, 0).querySelectorAll("button")].every((b) => b.disabled), "its own choices wait too");
  assert([...actionsOf(page, 2).querySelectorAll("button")].every((b) => b.disabled), "other questions' buttons wait");
  assert([...bar(page).querySelectorAll(".practice-adjust-actions button")].filter((b) => /Add|Start/.test(b.textContent)).every((b) => b.disabled), "and so do the bar's");
  held.release();
  await until(() => $$(page, ".practice-question").length === 5, "the easier question");
  fakeServer(page, { status: 429, body: { error: "busy", message: "The free AI limit is used up for the moment." } });
  await shape(page, 0, "Swap");
  await until(() => /free AI limit/.test(card(page, 0).textContent), "the error in that question");
  assert($$(page, ".practice-question").length === 5 && promptOf(page, 0) === "What stops a recursive function?", "nothing changed");
}));

test("practice tab: an added group's note stays on its question when another is inserted above it, through a reload", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  await clickIn(bar(page), "Add to this set"); // questions 5 to 8, the first noted "Added"
  await until(() => $$(page, ".practice-question").length === 8, "the added questions");
  await shape(page, 2, "Make easier"); // inserted as question 4, pushing the added group to questions 6 to 9
  await until(() => $$(page, ".practice-question").length === 9, "the easier question");
  assert(/^Added/.test(card(page, 5).querySelector(".practice-batch-note")?.textContent ?? ""), "the Added note moved down with its question");
  const reloaded = new Promise((resolve) => page.frameElement.addEventListener("load", resolve, { once: true }));
  page.location.reload();
  await reloaded;
  const fresh = page.frameElement.contentWindow;
  await settle();
  await clickText(fresh, ".tab", "Practice");
  const notes = [...fresh.document.querySelectorAll(".practice-question")].map((li) => li.querySelector(".practice-batch-note")?.textContent ?? "");
  assert(notes.length === 9 && /Easier version/.test(notes[3]) && /^Added/.test(notes[5]), `notes after a reload: ${JSON.stringify(notes)}`);
}));

test("practice tab: the server address is this computer's while building, and the deployed server on the live site", () => {
  assert(practiceServerUrl({ hostname: "localhost" }) === "http://127.0.0.1:8787", "localhost");
  assert(practiceServerUrl({ hostname: "127.0.0.1" }) === "http://127.0.0.1:8787", "127.0.0.1");
  // Deployed to Cloudflare on 2026-11-29 (step 4 of AI practice), so a classmate can practise from the public link.
  const live = practiceServerUrl({ hostname: "akonwar1.github.io" });
  assert(live === "https://study-coach-practice.akonw.workers.dev", `the live site should use the deployed server, got ${live}`);
});

// ---------- answering ----------

test("practice tab: picking the right choice says so and explains; the choices then lock", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 0), "A base case");
  const first = card(page, 0);
  assert(/Right/.test(first.querySelector(".practice-feedback")?.textContent ?? ""), "should say it is right");
  assert(/never stops/.test(first.textContent), "should show the explanation");
  assert([...first.querySelectorAll(".practice-choice")].every((b) => b.disabled), "choices should lock once answered");
}));

test("practice tab: a wrong choice gently shows the right one", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 1), "True");
  const second = card(page, 1);
  assert(/Not quite/.test(second.querySelector(".practice-feedback").textContent) && /False/.test(second.querySelector(".practice-feedback").textContent), "should name the right answer");
  assert(second.querySelector(".practice-choice.correct")?.textContent === "False", "the right choice should be marked");
  assert(second.querySelector(".practice-choice.missed")?.textContent === "True", "the chosen one should be marked too");
}));

test("practice tab: written answers are compared with a model answer, then marked by the student", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  type(page, ".practice-question:nth-of-type(3) textarea", "calls waiting");
  await clickIn(card(page, 2), "Check my answer");
  assert(/calls still waiting/.test(card(page, 2).textContent), "the model answer should show");
  assert(card(page, 2).querySelector("textarea").value === "calls waiting", "the student's own answer should stay");
  await clickIn(card(page, 2), "Got it");
  assert(card(page, 2).querySelector(".practice-grades [aria-pressed='true']")?.textContent === "Got it", "the mark should show");
  await clickIn(card(page, 3), "Check my answer");
  assert(card(page, 3).querySelectorAll(".practice-steps li").length === 3, "a worked problem should show its steps");
}));

// From the student (2026-11-15): the topic of a question blended into the background, the question text was not easy
// on the eyes, and some fonts hurt readability.
const style = (page, node) => page.getComputedStyle(node);
const px = (value) => Number.parseFloat(value);

test("practice tab: each question's topic stands out on its own, apart from the question number and kind", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  const topic = card(page, 0).querySelector(".practice-concept");
  assert(topic?.textContent === "Base cases", `the topic should be its own element, got “${topic?.textContent}”`);
  assert(!/Base cases/.test(card(page, 0).querySelector(".practice-q-label").textContent), "and not tucked into the small label line");
  const meta = card(page, 0).querySelector(".practice-q-label");
  assert(px(style(page, topic).fontSize) >= 15 && style(page, topic).textTransform === "none", "the topic is a readable size, in normal case");
  assert(Number(style(page, topic).fontWeight) >= 600, "and bold enough to catch the eye");
  assert(style(page, topic).color !== style(page, meta).color, "and in a different colour from the number and kind");
}));

test("practice tab: question text is set for comfortable reading", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  const prompt = card(page, 0).querySelector(".practice-prompt");
  const look = style(page, prompt);
  assert(px(look.fontSize) >= 18, `at least 18px, got ${look.fontSize}`);
  assert(Number(look.fontWeight) <= 500, `not heavy bold, got weight ${look.fontWeight}`);
  assert(px(look.lineHeight) >= 1.4 * px(look.fontSize), `room between lines, got ${look.lineHeight}`);
  assert(look.fontFamily.startsWith(style(page, page.document.querySelector("h1")).fontFamily.split(",")[0]), "in the app's reading serif, like the headings");
  assert(look.maxWidth !== "none" && px(look.maxWidth) <= 40 * px(look.fontSize), `lines kept to a comfortable length, got max-width ${look.maxWidth}`);
}));

test("practice tab: code in a question shows as code, with the question's words around it", () => onPracticeTab(async (page) => {
  const traced = { kind: "short-answer", concept: "Tracing recursion", prompt: "What does f(3) return?\nint f(int n) {\n  if (n <= 1) return 1;\n  return n * f(n - 1);\n}", answer: "6", choices: [], choiceNotes: [], steps: [], keyPoints: [], explanation: "3 * 2 * 1." };
  fakeServer(page, { body: { set: { title: "Tracing", questions: [traced] } } });
  await makeSet(page);
  const code = card(page, 0).querySelector("pre.practice-code");
  assert(code?.textContent.startsWith("int f(int n) {") && code.textContent.includes("\n  if (n <= 1)"), `the code should be a block with its lines, got “${code?.textContent}”`);
  assert(/mono/i.test(style(page, code).fontFamily), `in a monospaced font, got ${style(page, code).fontFamily}`);
  assert(card(page, 0).querySelector(".practice-prompt").textContent.startsWith("What does f(3) return?"), "the words stay as the question");
}));

test("practice tab: headings inside a question read as words, not small capitals in a typewriter font", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  type(page, ".practice-question:nth-of-type(3) textarea", "calls waiting");
  await clickIn(card(page, 2), "Check my answer");
  for (const label of card(page, 2).querySelectorAll(".practice-reveal-label")) {
    assert(style(page, label).textTransform === "none" && !/mono/i.test(style(page, label).fontFamily), `“${label.textContent}” should be in normal case and the body font`);
  }
}));

test("practice tab: a wrong choice explains why it was tempting, and every other choice can be explained too", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 0), "A loop");
  const first = card(page, 0);
  assert(/Tempting because loops repeat/.test(first.querySelector(".practice-choice-note")?.textContent ?? ""), "the note on the picked choice should show");
  const others = first.querySelector("details.practice-all-notes");
  assert(others && others.querySelectorAll("li").length === 4, "a fold-out should explain all four choices");
}));

test("practice tab: checking a written answer ticks the key points it mentions, with no AI request", () => onPracticeTab(async (page) => {
  const server = fakeServer(page);
  await makeSet(page);
  type(page, ".practice-question:nth-of-type(3) textarea", "The calls that are still waiting");
  await clickIn(card(page, 2), "Check my answer");
  const check = card(page, 2).querySelector(".practice-check");
  assert(check, "the checklist should show");
  const items = [...check.querySelectorAll("li")];
  assert(items.length === 2 && items[0].classList.contains("found") && !items[1].classList.contains("found"), `one found, one not: ${items.map((li) => li.className)}`);
  assert(/Not found in your answer/.test(items[1].textContent), "a point not found should say so, not call it wrong");
  assert(/Suggested mark: Partly/.test(check.textContent), "the code's suggested mark should show");
  assert(card(page, 2).querySelector(".practice-grades [aria-pressed='true']") === null, "the mark is still the student's to choose");
  assert(server.calls.length === 1, "only the request for the questions; checking costs no AI request");
}));

test("practice tab: a worked problem's final number is compared, with no AI request", () => onPracticeTab(async (page) => {
  const server = fakeServer(page);
  await makeSet(page);
  type(page, ".practice-question:nth-of-type(4) textarea", "3 * 2 = 5");
  await clickIn(card(page, 3), "Check my answer");
  assert(/Your final number, 5, does not match the answer, 6/.test(card(page, 3).querySelector(".practice-check")?.textContent ?? ""), `got “${card(page, 3).querySelector(".practice-check")?.textContent}”`);
  assert(server.calls.length === 1, "no AI request");
}));

test("practice tab: an empty answer just shows the model answer, with nothing to check or send", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 2), "Check my answer");
  assert(/calls still waiting/.test(card(page, 2).textContent), "the model answer should show");
  assert(!card(page, 2).querySelector(".practice-check li"), "nothing to tick");
  assert(![...card(page, 2).querySelectorAll("button")].some((b) => /AI feedback/.test(b.textContent)), "nothing to send to the AI");
}));

test("practice tab: AI feedback reads every checked written answer in one request and shows it under each", () => onPracticeTab(async (page) => {
  const server = fakeServer(page);
  await makeSet(page);
  type(page, ".practice-question:nth-of-type(3) textarea", "calls waiting");
  await clickIn(card(page, 2), "Check my answer");
  type(page, ".practice-question:nth-of-type(4) textarea", "3 * 2 = 5");
  await clickIn(card(page, 3), "Check my answer");
  assert(/also reads your answer to question 4/.test(card(page, 2).querySelector(".practice-ai-ask")?.textContent ?? ""), "the button should say it reads both answers in one request");
  await clickIn(card(page, 2), "Get AI feedback");
  await until(() => $$(page, ".practice-ai-feedback").length === 2, "feedback under both answers");
  assert(server.feedbackCalls().length === 1, `one request for both answers, got ${server.feedbackCalls().length}`);
  const sent = server.feedbackCalls()[0].request;
  assert(sent.items.length === 2 && sent.items[0].studentAnswer === "calls waiting" && sent.items[1].keyPoints.length === 1, `sent ${JSON.stringify(sent)}`);
  const feedback = card(page, 3).querySelector(".practice-ai-feedback");
  assert(/You multiplied the right numbers/.test(feedback.textContent) && /not 5/.test(feedback.textContent) && /Redo the last/.test(feedback.textContent), "right, misunderstanding and next step should show");
  assert(/AI suggests: Partly/.test(feedback.textContent), "the AI's suggested mark should show");
  assert(!/Watch out/.test(card(page, 2).querySelector(".practice-ai-feedback").textContent), "an empty misunderstanding is left out");
  assert(!$$(page, ".practice-ai-ask").length, "no button once both have feedback");
}));

test("practice tab: changing an answer after feedback offers a fresh check, and feedback is kept through a reload", () => onPracticeTab(async (page) => {
  const server = fakeServer(page, { feedback: { feedback: [FEEDBACK.feedback[0]] } });
  await makeSet(page);
  type(page, ".practice-question:nth-of-type(3) textarea", "calls waiting");
  await clickIn(card(page, 2), "Check my answer");
  await clickIn(card(page, 2), "Get AI feedback");
  await until(() => card(page, 2).querySelector(".practice-ai-feedback"), "the feedback");
  const recheck = () => [...card(page, 2).querySelectorAll("button")].find((b) => b.textContent === "Check again");
  assert(recheck()?.hidden, "Check again stays hidden while the answer is unchanged");
  type(page, ".practice-question:nth-of-type(3) textarea", "calls waiting, newest on top");
  assert(!recheck().hidden, "Check again appears once the answer changes");
  await clickIn(card(page, 2), "Check again");
  assert(card(page, 2).querySelectorAll(".practice-check li.found").length === 2, "the new answer is checked");
  assert(/changed your answer/.test(card(page, 2).querySelector(".practice-ai-feedback")?.textContent ?? ""), "old feedback is marked as about the earlier answer");
  assert(card(page, 2).querySelector(".practice-ai-ask"), "AI feedback is offered again");
  assert(server.feedbackCalls().length === 1, "nothing is sent until asked");
  const reloaded = new Promise((resolve) => page.frameElement.addEventListener("load", resolve, { once: true }));
  page.location.reload();
  await reloaded;
  const fresh = page.frameElement.contentWindow;
  await settle();
  await clickText(fresh, ".tab", "Practice");
  assert(/You said the calls are waiting/.test(fresh.document.querySelectorAll(".practice-question")[2].textContent), "feedback should survive a reload");
}));

test("practice tab: when AI feedback fails, the reason shows and the checklist still works", () => onPracticeTab(async (page) => {
  fakeServer(page, { feedbackStatus: 429, feedback: { error: "busy", message: "The free AI limit is used up for the moment." } });
  await makeSet(page);
  type(page, ".practice-question:nth-of-type(3) textarea", "calls waiting");
  await clickIn(card(page, 2), "Check my answer");
  await clickIn(card(page, 2), "Get AI feedback");
  await until(() => /free AI limit/.test(card(page, 2).textContent), "the error");
  assert(card(page, 2).querySelector(".practice-check li"), "the checklist stays");
  assert(card(page, 2).querySelector(".practice-ai-ask"), "it can be tried again");
}));

test("practice tab: a running score, and when every question is done, the total and a way to get more", () => onPracticeTab(async (page) => {
  const server = fakeServer(page);
  await makeSet(page);
  assert(/0 of 4 answered/.test($(page, ".practice-score").textContent), `got “${$(page, ".practice-score").textContent}”`);
  await clickIn(card(page, 0), "A base case");
  await clickIn(card(page, 1), "True");
  await clickIn(card(page, 2), "Check my answer");
  await clickIn(card(page, 2), "Got it");
  await clickIn(card(page, 3), "Check my answer");
  await clickIn(card(page, 3), "Missed it");
  assert(/2 of 4 right/.test($(page, ".practice-score").textContent), `got “${$(page, ".practice-score").textContent}”`);
  await clickIn($(page, ".practice-set-actions"), "Add more like these");
  await until(() => $$(page, ".practice-question").length === 8, "more questions added");
  assert(server.calls[1].request.topic === "recursion", "the same settings should be sent again");
  assert(/Right/.test(card(page, 0).textContent) && /4 of 8 answered/.test($(page, ".practice-score").textContent), "the answers so far stay");
}));

test("practice tab: the questions and answers so far are still there after switching tabs or reloading", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 0), "A base case");
  await clickText(page, ".tab", "History");
  await clickText(page, ".tab", "Practice");
  assert($$(page, ".practice-question").length === 4 && /Right/.test(card(page, 0).textContent), "switching tabs should keep the set and the answer");
  const reloaded = new Promise((resolve) => page.frameElement.addEventListener("load", resolve, { once: true }));
  page.location.reload();
  await reloaded;
  const fresh = page.frameElement.contentWindow;
  await settle();
  await clickText(fresh, ".tab", "Practice");
  assert(fresh.document.querySelectorAll(".practice-question").length === 4, "reloading should keep the set");
  assert(/Right/.test(fresh.document.querySelector(".practice-question").textContent), "and the answer given");
}));

// ---------- the question bank: how you're doing, and your standing ----------
// From the student (2026-11-15): practice should fit each user's own work and weak spots, worked out in code; and the
// standing should also be seen as a whole, apart from any one set, "to get a good read on their standing in a topic,
// subject, class".

const panel = (page) => $(page, ".practice-standing");
/** Each idea row in `root` (the panel by default): its name, level word and recent results. */
const ideaRows = (page, root = panel(page)) => [...root.querySelectorAll(".standing-idea")].map((row) => ({
  name: row.querySelector(".standing-idea-name").textContent,
  level: row.querySelector(".standing-level").textContent,
  results: row.querySelector(".standing-results").textContent,
}));
const viewButton = (page, label) => $$(page, ".practice-views button").find((b) => b.textContent.trim() === label);
const shown = (node) => Boolean(node) && !node.hidden && node.getClientRects().length > 0;
/** Reloads the app's frame and opens the Practice tab again, returning the new window. */
async function reloadPractice(page) {
  const reloaded = new Promise((resolve) => page.frameElement.addEventListener("load", resolve, { once: true }));
  page.location.reload();
  await reloaded;
  const fresh = page.frameElement.contentWindow;
  await settle();
  await clickText(fresh, ".tab", "Practice");
  return fresh;
}
/** Marks written question `index` after checking it. */
async function markWritten(page, index, mark) {
  await clickIn(card(page, index), "Check my answer");
  await clickIn(card(page, index), mark);
}

test("practice tab: the local server never lets the browser keep old copies of the app's files", async () => {
  // From the student (2026-11-15): every question lost its topic and answers went under "Other questions", because the
  // browser mixed an old cached practice.js with new files; then the app stopped loading. `npm start` serves like this.
  for (const file of ["./src/practice.js", "./src/storage.js", "./styles.css"]) {
    const response = await fetch(file);
    assert(response.headers.get("cache-control") === "no-store", `${file} was sent with “${response.headers.get("cache-control")}”`);
  }
});

test("practice tab: before anything is answered, How you're doing sits above the questions and says what will show", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  const box = panel(page);
  assert(shown(box), "the panel should show once there is a set");
  assert(bar(page).compareDocumentPosition(box) & page.Node.DOCUMENT_POSITION_FOLLOWING, "it comes after the adjust bar");
  assert(box.compareDocumentPosition(card(page, 0)) & page.Node.DOCUMENT_POSITION_FOLLOWING, "and before the questions");
  assert(/How you’re doing/.test(box.textContent) && /recursion/i.test(box.textContent), "it names the topic");
  assert(hueOf(page, box) === kindHue(page, "practice"), "it wears the practice teal");
  assert(ideaRows(page).length === 0 && /answer/i.test(box.textContent), `with nothing answered it says how it fills: “${box.textContent}”`);
}));

test("practice tab: each answer shows its idea in How you're doing, weakest first, with how many wait for review", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 0), "A base case");
  await clickIn(card(page, 1), "True");
  type(page, ".practice-question:nth-of-type(3) textarea", "calls waiting");
  await markWritten(page, 2, "Partly");
  const rows = ideaRows(page);
  assert(rows.map((row) => row.name).join() === "Memory use,The call stack,Base cases", `weakest first: ${JSON.stringify(rows)}`);
  assert(rows[0].level === "Needs work" && rows[1].level === "Getting there" && rows[2].level === "Solid", `levels: ${rows.map((r) => r.level)}`);
  assert(/1 missed/.test(rows[0].results) && /1 close/.test(rows[1].results) && /1 right/.test(rows[2].results), `results: ${rows.map((r) => r.results)}`);
  assert(/4 questions/.test(panel(page).textContent) && /2 waiting for review/.test(panel(page).textContent), `the counts: “${panel(page).querySelector(".standing-summary")?.textContent}”`);
  assert(panel(page).querySelectorAll(".standing-meter").length === 3, "each idea has a meter");
}));

test("practice tab: changing a mark replaces that result instead of counting the answer twice", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  type(page, ".practice-question:nth-of-type(3) textarea", "calls waiting");
  await markWritten(page, 2, "Got it");
  await clickIn(card(page, 2), "Missed it");
  const [row] = ideaRows(page);
  assert(row.name === "The call stack" && /1 missed/.test(row.results) && !/right/.test(row.results), `one result, the new mark: ${JSON.stringify(row)}`);
}));

test("practice tab: How you're doing carries on through a reload and a new set on the same topic", () => onPracticeTab(async (page) => {
  fakeServer(page);
  type(page, "#practice-course", "CS 124");
  await makeSet(page);
  await clickIn(card(page, 0), "A base case");
  panel(page).querySelector("summary").click(); // fold it away
  await settle();
  const fresh = await reloadPractice(page);
  assert(!panel(fresh).open, "folding is remembered");
  assert(ideaRows(fresh)[0]?.name === "Base cases", "the idea answered before the reload is still listed");
  fakeServer(fresh);
  await clickIn(bar(fresh), "Start a new set");
  await until(() => $$(fresh, ".practice-question").length === 4 && !/Right/.test(card(fresh, 0).textContent), "the new set");
  await clickIn(card(fresh, 0), "A base case");
  const [baseCases] = ideaRows(fresh);
  assert(/2 right/.test(baseCases.results), `the same question answered in a new set adds to its idea: ${JSON.stringify(baseCases)}`);
  assert(/4 questions/.test(panel(fresh).textContent), "the same questions again are not counted twice");
}));

test("practice tab: a new topic starts its own How you're doing", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  await clickIn(card(page, 0), "A base case");
  await clickIn(bar(page), "More settings");
  type(page, "#practice-topic", "sorting");
  await clickIn(bar(page), "Start a new set");
  await until(() => /sorting/i.test(panel(page)?.textContent ?? ""), "the panel for sorting");
  assert(ideaRows(page).length === 0, "nothing is answered on sorting yet");
}));

// Your stats: the student's step 1 finish line (2026-11-15): answer questions in two classes, open Your stats, and the
// numbers match what you did; filter to one class and see only its numbers; sort ideas by lowest % right and see the
// weakest at the top; search a word and find that idea.
const stats = (page) => $(page, ".pstats");
/** The stat tiles as { label: value }. */
const tiles = (page) => Object.fromEntries($$(page, ".pstats-tile").map((tile) => [tile.querySelector(".pstats-tile-label").textContent, tile.querySelector(".pstats-tile-value").textContent]));
/** The rows of a stats table as arrays of cell text. */
const tableRows = (page, selector) => $$(page, `${selector} tbody tr`).map((row) => [...row.cells].map((cell) => cell.textContent.trim()));
const choose = async (page, selector, value) => {
  const field = $(page, selector);
  field.value = value;
  field.dispatchEvent(new page.Event("change", { bubbles: true }));
  await settle();
};
/** The numbers in a topic page's header, by label. */
const hero = (page) => Object.fromEntries($$(page, ".pstats-hero-num").map((num) => [num.querySelector(".pstats-hero-label").textContent, num.querySelector(".pstats-hero-value").textContent]));
const openStats = async (page) => { viewButton(page, "Your stats").click(); await settle(); };
const pressIn = async (page, selector, text) => { $$(page, `${selector} button`).find((b) => b.textContent.trim() === text).click(); await settle(); };

/** CS 124 (programming): base cases right, memory use missed, call stack marked Got it; then BIOL 201 (science): base cases missed. */
async function answerInTwoClasses(page) {
  fakeServer(page);
  type(page, "#practice-course", "CS 124");
  await choose(page, "#practice-subject", "programming");
  await makeSet(page);
  await clickIn(card(page, 0), "A base case");
  await clickIn(card(page, 1), "True");
  type(page, ".practice-question:nth-of-type(3) textarea", "calls waiting on top");
  await markWritten(page, 2, "Got it");
  await clickIn(bar(page), "More settings");
  type(page, "#practice-course", "BIOL 201");
  await choose(page, "#practice-subject", "science");
  await clickIn(bar(page), "Start a new set");
  await until(() => card(page, 0) && !/Right/.test(card(page, 0).textContent), "the new set");
  await clickIn(card(page, 0), "A loop");
}

test("practice tab: Your stats counts every answer across sets and classes, with numbers that match", () => onPracticeTab(async (page) => {
  await answerInTwoClasses(page);
  await openStats(page);
  assert(viewButton(page, "Your stats").getAttribute("aria-pressed") === "true", "the chosen view is marked");
  assert(!shown($(page, ".practice-set")) && !shown(bar(page)) && shown(stats(page)), "the stats page stands on its own, apart from the set");
  const numbers = tiles(page);
  assert(numbers.Answered === "4" && numbers.Right === "50%" && numbers["Waiting for review"] === "2" && numbers["Days practised"] === "1", `tiles: ${JSON.stringify(numbers)}`);
  assert(/2 of 4/.test($(page, ".pstats-tiles").textContent), "% right says what it is out of");
  const kinds = tableRows(page, ".pstats-kinds");
  assert(kinds.map((row) => row[0]).join() === "Multiple choice,True or false,Short answer", `types answered: ${JSON.stringify(kinds)}`);
  assert(kinds[0][1] === "2" && kinds[0].includes("50%"), `multiple choice: 2 answered, 50% right: ${kinds[0]}`);
  // The stand-in set's questions carry no level, so their answers have none; "A mix" is never a level (2c-1+++).
  const levelRows = tableRows(page, ".pstats-levels").map((row) => row[0]);
  assert(levelRows.join() === "Level not known", `answers without a level say so, and “A mix” is never a row: ${levelRows}`);
  const topics = tableRows(page, ".pstats-topics");
  assert(topics.length === 2 && topics.some((row) => /recursion/i.test(row[0]) && row.includes("CS 124")), `a row per topic in each class: ${JSON.stringify(topics)}`);
}));

test("practice tab: Your stats filters to one class, sorts ideas by lowest % right, and finds an idea by search", () => onPracticeTab(async (page) => {
  await answerInTwoClasses(page);
  await openStats(page);
  await choose(page, "#pstats-course", "BIOL 201");
  assert(tiles(page).Answered === "1" && tiles(page).Right === "0%", `only BIOL 201's numbers: ${JSON.stringify(tiles(page))}`);
  assert(/BIOL 201/.test($(page, ".pstats-showing").textContent), "it says what is being shown");
  await pressIn(page, ".pstats", "Clear filters");
  assert(tiles(page).Answered === "4", "Clear filters shows everything again");
  await choose(page, "#pstats-sort", "lowest");
  const ideas = tableRows(page, ".pstats-ideas");
  assert(ideas.length === 4 && ideas[0].some((cell) => cell.startsWith("0%")) && ideas.at(-1).some((cell) => cell.startsWith("100%")), `weakest at the top: ${JSON.stringify(ideas)}`);
  type(page, "#pstats-search", "memory");
  await settle();
  const found = tableRows(page, ".pstats-ideas");
  assert(found.length === 1 && found[0][0].startsWith("Memory use"), `search finds the idea: ${JSON.stringify(found)}`);
  assert(found[0].some((cell) => /✗/.test(cell)), "with its last answers as marks");
}));

/** Runs `go` (a step back or forward in the frame's history) and waits until the screen has handled it.
 * The page's own back button is a step back in history too, and the browser reports that step a moment later, so a
 * test that only waits one tick can look before the main page is back (it failed that way on 2026-11-20 and 11-29).
 * Gives up after a second, so a button that never steps back fails the test's next check instead of hanging the run. */
const historyStep = (page, go) => new Promise((resolve) => {
  const giveUp = setTimeout(resolve, 1000);
  page.addEventListener("popstate", () => { clearTimeout(giveUp); setTimeout(resolve, 50); }, { once: true });
  go();
});

test("practice tab: a topic in Your stats opens a page of its own, with a way back, kept through a reload", () => onPracticeTab(async (page) => {
  // From the student (2026-11-19): clicking a topic "automatically switch[ed] the filters and view which is not clear at
  // all"; they want it to "clearly be changing the page rather than it feeling like the page just jumped".
  await answerInTwoClasses(page);
  await openStats(page);
  await pressIn(page, ".pstats-time", "Last 30 days");
  const link = $$(page, ".pstats-topics tbody .pstats-topic-link").find((b) => b.closest("tr").textContent.includes("CS 124"));
  const label = link.textContent;
  // The student (2026-11-19) found a smooth scroll up to the page "irritating", as if it "takes control away": a topic
  // page swaps in at once and starts at the top, as the app's other screens do, and going back returns to the same spot.
  link.scrollIntoView({ block: "center" });
  const scrolledTo = page.scrollY;
  assert(scrolledTo > 0, "the topics table is down the page");
  link.click();
  await settle();
  assert(page.scrollY === 0, `the topic page starts at the top: ${page.scrollY}`);
  assert(page.getComputedStyle($(page, ".pstats-topic-page")).animationName === "none", "with no animation, like the other screens");
  await historyStep(page, () => clickIn($(page, ".pstats-topic-page"), "← All your stats"));
  assert(Math.abs(page.scrollY - scrolledTo) <= 2, `back returns to where you were: ${page.scrollY} vs ${scrolledTo}`);
  const topicKeyOpened = link.dataset.topic;
  $$(page, ".pstats-topic-link").find((b) => b.dataset.topic === topicKeyOpened).click();
  await settle();
  const topicPage = $(page, ".pstats-topic-page");
  assert(topicPage, "a page for the topic opens");
  const heading = topicPage.querySelector(".pstats-topic-head h3");
  assert(heading.textContent === label, `headed by the topic's name: “${heading.textContent}”`);
  assert(/CS 124/.test(topicPage.querySelector(".pstats-topic-head").textContent), "with its class");
  assert(page.document.activeElement === heading, "the cursor moves to the new page's heading, so it reads as a new page");
  assert($(page, ".pstats-back")?.textContent.includes("All your stats"), "a back button sits at the top");
  assert(hero(page).Answered === "3", `only this topic's numbers: ${JSON.stringify(hero(page))}`);
  assert(!$(page, ".pstats-topics") && !$(page, ".pstats-filters"), "no topics table or filter bar on it");
  assert($(page, ".pstats-time [aria-pressed='true']")?.textContent === "Last 30 days", "the time range carries over");
  const savedFilters = () => JSON.parse(localStorage.getItem(PRACTICE_KEY)).statsFilters;
  assert(savedFilters().course === "" && savedFilters().topic === "", "the filters of the main page are left as they were");

  const fresh = await reloadPractice(page);
  assert(fresh.document.querySelector(".pstats-topic-page .pstats-topic-head h3")?.textContent === label, "the topic page is still open after a reload");
  await clickIn(fresh.document.querySelector(".pstats-topic-page"), "← All your stats");
  assert(!fresh.document.querySelector(".pstats-topic-page") && fresh.document.querySelector(".pstats-topics"), "back on the main page");
  assert(fresh.document.querySelector(".pstats-time [aria-pressed='true']")?.textContent === "Last 30 days" && savedFilters().topic === "", "with its filters as they were");
  assert(fresh.document.activeElement?.classList.contains("pstats-topic-link") && fresh.document.activeElement.textContent === label, "the cursor goes back to the topic you opened");
}));

test("practice tab: the browser's Back and Forward buttons close and reopen a topic page, as with method pages", () => onPracticeTab(async (page) => {
  await answerInTwoClasses(page);
  await openStats(page);
  const link = $$(page, ".pstats-topics tbody .pstats-topic-link").find((b) => b.closest("tr").textContent.includes("CS 124"));
  link.scrollIntoView({ block: "center" });
  const at = page.scrollY;
  link.click();
  await settle();
  assert(page.history.state?.statsTopic === link.dataset.topic, "opening a topic page adds a step to the browser's history");
  await historyStep(page, () => page.history.back());
  assert(!$(page, ".pstats-topic-page") && $(page, ".pstats-topics"), "Back closes it");
  assert(Math.abs(page.scrollY - at) <= 2, `and returns to where you were: ${page.scrollY} vs ${at}`);
  await historyStep(page, () => page.history.forward());
  assert($(page, ".pstats-topic-page") && page.scrollY === 0, "Forward opens it again, at the top");
  await historyStep(page, () => $(page, ".pstats-back").click());
  assert(!$(page, ".pstats-topic-page"), "the page's own back button closes it too");
  assert(!page.history.state?.statsTopic, "and leaves no topic step behind, so Back does not reopen it");
}));

test("practice tab: Your stats plays its entrance when opened and on a topic page, but stays still when a filter changes", () => onPracticeTab(async () => {
  // Step 2 of the visual refresh (2026-11-19): small motion that makes the page feel alive without getting in the way.
  localStorage.setItem(BANK_KEY, JSON.stringify(addSampleData(emptyBank())));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    await openStats(page);
    const playing = () => Boolean(page.document.querySelector(".pstats.animate-in, main.animate-in .pstats"));
    assert(playing(), "opening Your stats plays the entrance");
    const answered = () => $(page, ".pstats-tile-value");
    const real = answered().textContent;
    assert(answered().classList.contains("counting") && Number(real) >= 80, `the Answered tile counts up, its text the real number all along: ${real}`);
    await new Promise((resolve) => setTimeout(resolve, 1900));
    assert(!answered().classList.contains("counting") && answered().textContent === real && !playing(), "the count lands on the real number and the entrance ends");
    await pressIn(page, ".pstats-time", "Last 30 days");
    assert(!playing() && !answered().classList.contains("counting"), "changing a filter redraws the numbers without replaying anything");
    $(page, ".pstats-topic-link").click();
    await settle();
    assert(playing(), "a topic page plays its own entrance");
  });
}));

// Step 3 of the visual refresh (2026-11-19): the topic page as a progress report with the folder's parts. From the
// student: on a topic page "the first thing I see is 'Practice Questions' which is sort of misleading", it looked
// "practically identical to the 'all your stats' page", and the final build must give "a full understanding of whatever
// page's info they are supposed to be seeing".
const sampleTopicPage = async (check, saved = {}, size = PHONE) => onPracticeTab(async () => {
  const bank = addSampleData(emptyBank());
  localStorage.setItem(BANK_KEY, JSON.stringify(bank));
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats", ...saved }));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    const all = practiceStats(bank, DEFAULT_STATS_FILTERS);
    // The sample topic with the most categories, so every part of the page has something to show.
    const topic = all.topics.map((t) => ({ t, n: practiceStats(bank, { ...DEFAULT_STATS_FILTERS, topic: t.key }) }))
      .sort((a, b) => b.n.categories.length - a.n.categories.length)[0];
    $$(page, ".pstats-topic-link").find((b) => b.dataset.topic === topic.t.key).click();
    await settle();
    await check(page, topic.t, topic.n);
  }, "./index.html", size);
});

test("practice tab: a topic page has a trail in place of the Practice heading and switch, and gets them back on leaving", () => sampleTopicPage(async (page, topic) => {
  assert(!shown($(page, ".practice h2")) && !shown($(page, ".practice-intro")) && !shown($(page, ".practice-views")), "no “Practice questions”, intro or Practise / Your stats switch on a topic page");
  const trail = $(page, ".pstats-trail");
  assert(trail?.tagName === "NAV" && trail.querySelector(".pstats-back")?.textContent.includes("All your stats"), "a trail at the top, starting with the way back");
  assert(trail.querySelector("[aria-current='page']")?.textContent === topic.topic, `and ending with this topic: ${trail.textContent}`);
  await historyStep(page, () => $(page, ".pstats-back").click());
  assert(shown($(page, ".practice h2")) && shown($(page, ".practice-views")) && !$(page, ".pstats-trail"), "the heading and switch are back on the main page");
}));

test("practice tab: a topic page's header shows its % right as a ring and its numbers, all counted from its answers", () => sampleTopicPage(async (page, topic, numbers) => {
  const head = $(page, ".pstats-hero");
  assert(head?.querySelector("h3")?.textContent === topic.topic && /Topic/i.test(head.querySelector(".pstats-hero-tab").textContent), "a coloured header with a Topic tab, like a folder");
  const ring = head.querySelector(".pstats-ring");
  const { totals } = numbers;
  assert(ring?.getAttribute("role") === "img" && ring.getAttribute("aria-label") === `${totals.percentRight}% right: ${totals.right} of ${totals.answered} answers`, `the ring says what it shows: ${ring?.getAttribute("aria-label")}`);
  const values = hero(page);
  assert(values.Answered === String(totals.answered) && values.Questions === String(totals.questions) && values["Waiting for review"] === String(totals.toReview) && values["Days practised"] === String(totals.days), `the header's numbers are this topic's: ${JSON.stringify(values)} vs ${JSON.stringify(totals)}`);
  assert(/All time|since/i.test(head.querySelector(".pstats-hero-range").textContent), `it says what stretch of time they cover: ${head.querySelector(".pstats-hero-range").textContent}`);
  assert(/Rising lately|Falling lately|Steady lately|Not enough/.test(head.querySelector(".pstats-trend").textContent), `a trend from real answers: ${head.querySelector(".pstats-trend").textContent}`);
  assert(!$(page, ".pstats-topic-page .pstats-tiles"), "the header takes the place of the main page's tiles");
}));

test("practice tab: a topic page draws % right week by week, described in words for screen readers", () => sampleTopicPage(async (page) => {
  const chart = $(page, ".pstats-weeks svg");
  assert(chart?.getAttribute("role") === "img", "a line chart of % right by week");
  assert(/% right by week/.test(chart.getAttribute("aria-label")) && /this week/.test(chart.getAttribute("aria-label")), `its label reads out each week: ${chart.getAttribute("aria-label")}`);
  assert(chart.querySelector(".pstats-weeks-line")?.getAttribute("d")?.startsWith("M"), "with the line itself");
  const counts = [...chart.querySelectorAll(".pstats-weeks-count")].map((node) => Number(node.textContent));
  assert(counts.length >= 2 && counts.every(Number.isInteger) && /how many answers/.test($(page, ".pstats-weeks-key").textContent), `each week's number of answers under it, with a key: ${counts}`);
  assert(/weeks? ago/.test($(page, ".pstats-weeks").textContent) && /This week/i.test($(page, ".pstats-weeks").textContent), "and labels for the oldest week and this one");
}));

test("practice tab: a topic page shows its strongest and weakest areas and what to work on next, each explained", () => sampleTopicPage(async (page) => {
  const best = $(page, ".pstats-best");
  const worst = $(page, ".pstats-worst");
  assert(best && worst && /Strongest/.test(best.textContent) && /Needs work/.test(worst.textContent), "strongest and needs work side by side");
  const percent = (node) => Number(/(\d+)%/.exec(node.textContent)[1]);
  assert(percent(best) >= percent(worst), `strongest is at least as good: ${best.textContent} / ${worst.textContent}`);
  assert(/of \d+ right/.test(best.textContent), "each says what its % is out of");
  const next = $(page, ".pstats-next");
  const items = [...next.querySelectorAll("li")];
  assert(items.length >= 1 && items.length <= 3 && items.every((li) => li.querySelector(".pstats-marks")), `up to three ideas to work on, with their latest answers: ${items.length}`);
  assert([...next.querySelectorAll("button")].some((b) => b.textContent.trim() === "Practise this topic"), "and a button to practise them");
  for (const section of $$(page, ".pstats-topic-page .pstats-section")) {
    assert(section.querySelector(".pstats-section-note")?.textContent.length > 20, `every part says what it shows: ${section.querySelector("h4")?.textContent}`);
  }
}));

test("practice tab: Practise this topic with no set open fills in the full form, with the cursor on Make questions", () => sampleTopicPage(async (page, topic) => {
  await pressIn(page, ".pstats-next", "Practise this topic");
  assert(shown($(page, ".practice-form")) && shown(makeButton(page)) && page.document.activeElement === makeButton(page), "the whole form shows, ready to make questions");
  assert($(page, "#practice-topic").value === topic.typed && $(page, "#practice-course").value === topic.course, `filled in with the topic as typed: ${$(page, "#practice-topic").value}`);
  assert($(page, "#practice-material").value === "", "notes pasted for another topic are cleared, so they cannot steer the questions");
}, { form: { course: "MATH 241", topic: "series", material: "Notes on series" } }));

test("practice tab: Practise this topic keeps notes pasted for that same topic", () => onPracticeTab(async () => {
  const bank = addSampleData(emptyBank());
  const topic = practiceStats(bank, DEFAULT_STATS_FILTERS).topics[0];
  const entry = bank.topics[topic.key];
  localStorage.setItem(BANK_KEY, JSON.stringify(bank));
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats", form: { course: entry.course, topic: entry.topic, material: "My notes" } }));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    $$(page, ".pstats-topic-link").find((b) => b.dataset.topic === topic.key).click();
    await settle();
    await pressIn(page, ".pstats-next", "Practise this topic");
    assert($(page, "#practice-material").value === "My notes", "the topic's own notes stay");
  });
}));

test("practice tab: a topic page with few answers says what each part needs, instead of drawing nothing", () => onPracticeTab(async (page) => {
  await answerInTwoClasses(page); // three answers on recursion, all today
  await openStats(page);
  $$(page, ".pstats-topic-link").find((b) => b.closest("tr").textContent.includes("CS 124")).click();
  await settle();
  assert(!$(page, ".pstats-weeks svg") && /two different weeks/.test($(page, ".pstats-weeks").textContent), `the line waits for a second week: ${$(page, ".pstats-weeks").textContent}`);
  assert(/Not enough/.test($(page, ".pstats-trend").textContent), "no trend is made up");
  assert(!$(page, ".pstats-best") && /twice/.test($(page, ".pstats-areas").textContent), `strongest and weakest wait for more answers: ${$(page, ".pstats-areas").textContent}`);
  assert(/Memory use/.test($(page, ".pstats-next").textContent), "the missed idea is the one to work on");
}));

test("practice tab: Practise this topic opens the Practise form filled in for the topic, with no AI request", () => onPracticeTab(async (page) => {
  await answerInTwoClasses(page);
  const server = fakeServer(page); // from here on, every request to the server is counted
  await openStats(page);
  $$(page, ".pstats-topic-link").find((b) => b.closest("tr").textContent.includes("CS 124")).click();
  await settle();
  const before = server.calls.length;
  await pressIn(page, ".pstats-next", "Practise this topic");
  assert(viewButton(page, "Practise").getAttribute("aria-pressed") === "true" && shown($(page, ".practice-form")), "the Practise view opens with the form showing");
  assert($(page, "#practice-course").value === "CS 124" && $(page, "#practice-topic").value === "recursion" && $(page, "#practice-subject").value === "programming", "filled in for this topic, as it was typed, so new answers join it");
  assert(/Memory use/.test($(page, "#practice-focus").value), `focused on the ideas to work on: ${$(page, "#practice-focus").value}`);
  assert(server.calls.length === before, "nothing is sent until Make questions is pressed");
  assert(shown($(page, ".practice h2")) && !$(page, ".pstats-trail"), "the tab's own heading is back");
  assert(!page.history.state?.statsTopic, "and Back does not reopen the topic page behind the form");
  // A set was already open, so the form is the bar's settings and the bar's Start a new set makes the questions.
  assert(page.document.activeElement?.textContent === "Start a new set" && bar(page).contains(page.document.activeElement), `the cursor waits on the button that makes them: ${page.document.activeElement?.textContent}`);
  assert($(page, "#practice-adjust-topic").value === "recursion" && $(page, "#practice-adjust-course").value === "CS 124" && $(page, "#practice-adjust-subject").value === "programming", "and the bar shows what will be practised");
}));

// Visual refresh 4a, step 1 (2026-12-02): the topic page on a window 1000 px or wider, round three's "quiet cards"
// (docs/mockups/practice-topic-3.html). The student: quiet cards feel "a lot calmer"; category labels must not read as
// idea cards; nothing should leave blank space beside How you answer; and each category's line gets "just one dot ...
// that represents the average % of all ideas in that category", not every idea on it.
const wideTopicPage = (check, saved = {}) => sampleTopicPage(check, saved, LAPTOP);
const rect = (node) => node.getBoundingClientRect();
const averageOf = (category) => {
  const scored = category.ideas.filter((idea) => idea.percentRight !== null);
  return Math.round(scored.reduce((sum, idea) => sum + idea.percentRight, 0) / scored.length);
};
const catSection = (page, name) => $$(page, ".pstats-cat").find((section) => section.querySelector(".pstats-cat-head h4")?.textContent === name);
const quietCards = (section) => [...section.querySelectorAll(".pstats-qcard")];
const cardName = (card) => card.querySelector(".pstats-qcard-name").textContent;

test("practice tab, wide: a topic page keeps Work on next in view in a side column, beside the ideas", () => wideTopicPage(async (page) => {
  const layout = $(page, ".pstats-topic-page .side-layout");
  const keep = layout?.querySelector(":scope > .side-column > .side-keep");
  assert(keep?.querySelector(".pstats-next"), "Work on next sits in the part of the side column that stays in view");
  const main = layout.querySelector(".side-main");
  assert(main.querySelector(".pstats-filed"), "the ideas, filed by category, fill the main column");
  assert(rect(keep).left >= rect(main).right, "the side column is to the right of the ideas");
  assert($(page, ".app").getBoundingClientRect().width > 1000, "the page widens to make room for it");
  assert(!$(page, ".pstats-topic-page .pstats-duo"), "Strongest and Needs work become flags on the page instead of two more boxes");
}));

test("practice tab, wide: each category is a heading on a coloured rule over its cards, weakest first, not a card itself", () => wideTopicPage(async (page, topic, numbers) => {
  const sections = $$(page, ".pstats-cat");
  assert(sections.map((section) => section.querySelector("h4").textContent).join("|") === numbers.categories.map((c) => c.name).join("|"), `one heading per category, in order: ${sections.map((s) => s.querySelector("h4").textContent)}`);
  for (const [index, category] of numbers.categories.entries()) {
    const head = sections[index].querySelector(".pstats-cat-head");
    const style = page.getComputedStyle(head);
    assert(style.borderBottomWidth === "2px" && style.borderTopWidth === "0px" && style.borderLeftWidth === "0px", `a rule under the heading, no box: ${style.border}`);
    assert(style.backgroundColor === "rgba(0, 0, 0, 0)", `no card background behind a heading: ${style.backgroundColor}`);
    const ideas = category.ideas.length;
    assert(head.querySelector(".pstats-cat-facts").textContent.includes(`${ideas} ${ideas === 1 ? "idea" : "ideas"}`) && head.textContent.includes(`${category.toReview} to review`), `its facts beside it: ${head.textContent}`);
  }
  assert(sections.every((section, i) => i === 0 || section.dataset.kind !== sections[i - 1].dataset.kind), "neighbouring categories have different colours");
}));

test("practice tab, wide: Strongest and Needs work are flags on the areas they name, explained in the section's note", () => wideTopicPage(async (page, topic, numbers) => {
  const pick = strongestAndWeakest(numbers);
  assert(pick && !pick.even, "the sample topic has a strongest and a weakest area");
  const flagged = (text) => $$(page, ".pstats-flag").filter((flag) => flag.textContent === text);
  const [best] = flagged("Strongest");
  const [worst] = flagged("Needs work");
  assert(best && worst && flagged("Strongest").length === 1 && flagged("Needs work").length === 1, "one of each flag");
  const nameOf = (flag) => (pick.kind === "category" ? flag.closest(".pstats-cat").querySelector("h4") : flag.closest(".pstats-qcard").querySelector(".pstats-qcard-name")).textContent;
  assert(pick.best.name.startsWith(nameOf(best)) && pick.worst.name.startsWith(nameOf(worst)), `the flags sit on ${pick.best.name} and ${pick.worst.name}: ${nameOf(best)}, ${nameOf(worst)}`);
  assert(/answered at least twice/.test($(page, ".pstats-filed .pstats-section-note").textContent), "the note says how they were picked");
}));

test("practice tab, wide: each category's line has one dot, at the average % right of its ideas", () => wideTopicPage(async (page, topic, numbers) => {
  for (const category of numbers.categories) {
    const line = catSection(page, category.name).querySelector(".pstats-cat-line");
    const average = averageOf(category);
    assert(line?.getAttribute("role") === "img" && line.getAttribute("aria-label").includes(`${average}%`), `the line says the average in words: ${line?.getAttribute("aria-label")}`);
    const dots = line.querySelectorAll(".pstats-cat-dot");
    assert(dots.length === 1, `one dot per line, not one per idea: ${dots.length}`);
    const track = rect(line.querySelector(".pstats-cat-track"));
    const middle = (rect(dots[0]).left + rect(dots[0]).right) / 2;
    assert(Math.abs(middle - (track.left + track.width * average / 100)) <= 2, `the dot sits at ${average}% along the line`);
    assert(line.querySelector(".pstats-cat-dot-label").textContent.includes(`${average}%`), "with the number next to it");
  }
}));

test("practice tab, wide: an idea card shows only its name, % and a bar, weakest first", () => wideTopicPage(async (page, topic, numbers) => {
  for (const category of numbers.categories) {
    const cards = quietCards(catSection(page, category.name));
    assert(cards.length === category.ideas.length, `a card per idea in ${category.name}`);
    const percents = cards.map((card) => Number(card.querySelector(".pstats-qcard-percent").textContent.replace("%", "")));
    assert(percents.every((p, i) => i === 0 || p >= percents[i - 1]), `weakest first: ${percents}`);
    for (const card of cards) {
      const idea = category.ideas.find((entry) => entry.concept === cardName(card));
      const summary = card.querySelector("summary");
      assert(idea && summary.textContent.replace(/Strongest|Needs work/, "") === `${idea.concept}${idea.percentRight}%`, `just the name and %: ${summary.textContent}`);
      assert(summary.querySelector(".pstats-qcard-bar > i").style.width === `${idea.percentRight}%` && card.dataset.band, "and a bar as long as the %, coloured by how it is going");
      assert(!card.open, "closed to begin with");
    }
  }
}));

test("practice tab, wide: pressing an idea card opens its answers and Move to, and Close closes it", () => wideTopicPage(async (page, topic, numbers) => {
  const category = numbers.categories.find((c) => c.grouped && c.ideas.length > 0);
  const idea = category.ideas[0];
  const findCard = () => quietCards(catSection(page, category.name)).find((card) => cardName(card) === idea.concept);
  findCard().querySelector("summary").click();
  await settle();
  const card = findCard();
  assert(card.open, "the card opens");
  const facts = Object.fromEntries([...card.querySelectorAll(".pstats-qcard-more dt")].map((dt) => [dt.textContent, dt.nextElementSibling]));
  assert(facts.Right?.textContent === `${idea.right} of ${idea.answered}`, `how many right: ${facts.Right?.textContent}`);
  assert(facts.Latest?.querySelector(".pstats-marks") && facts["Last practised"]?.textContent.length > 0, "the latest answers and when it was last practised");
  assert(card.querySelector("select.pstats-move"), "a Move to menu");
  await clickIn(card, "Close");
  assert(!findCard().open, "Close closes it");
}));

test("practice tab, wide: Rename on a category heading and Move to on a card change the categories, with no AI request", () => wideTopicPage(async (page, topic, numbers) => {
  page.fetch = async () => { throw new Error("no AI request expected"); };
  const [first, second] = numbers.categories.filter((c) => c.grouped);
  await clickIn(catSection(page, first.name).querySelector(".pstats-cat-head"), "Rename");
  const field = catSection(page, first.name).querySelector(".pstats-rename input");
  assert(field && page.document.activeElement === field, "a box opens under the heading with the cursor in it");
  field.value = "Renamed on the wide page";
  await clickIn(catSection(page, first.name), "Save");
  assert(catSection(page, "Renamed on the wide page") && /Renamed/.test($(page, ".pstats-filed .pstats-category-status").textContent), "the heading has its new name and the page says so");
  const idea = second.ideas[0].concept;
  const card = quietCards(catSection(page, second.name)).find((node) => cardName(node) === idea);
  card.querySelector("summary").click();
  await settle();
  const menu = quietCards(catSection(page, second.name)).find((node) => cardName(node) === idea).querySelector("select.pstats-move");
  menu.value = "Renamed on the wide page";
  menu.dispatchEvent(new page.Event("change", { bubbles: true }));
  await settle();
  assert(quietCards(catSection(page, "Renamed on the wide page")).some((node) => cardName(node) === idea), "the idea's card moves under its new category");
  assert(/Moved/.test($(page, ".pstats-filed .pstats-category-status").textContent), "and the page says so");
}));

test("practice tab, wide: How you answer spans the full width under the side column, as bars of right, close and missed", () => wideTopicPage(async (page, topic, numbers) => {
  const band = $(page, ".pstats-answers");
  const layout = $(page, ".pstats-topic-page .side-layout");
  assert(band && !layout.contains(band) && rect(band).top >= rect(layout).bottom, "below the main and side columns");
  assert(Math.abs(rect(band).width - rect(layout).width) <= 2, "as wide as both together, so no space is left beside it");
  const rows = (selector) => [...band.querySelectorAll(`${selector} .pstats-answer-row`)];
  for (const [selector, list] of [[".pstats-answers-kinds", numbers.byKind], [".pstats-answers-levels", numbers.byLevel]]) {
    assert(rows(selector).length === list.length, `a bar for each row: ${selector}`);
    for (const [i, row] of list.entries()) {
      const node = rows(selector)[i];
      assert(node.querySelector(".pstats-answer-label").textContent === row.label && node.querySelector(".pstats-answer-figure").textContent.includes(`${row.right} of ${row.answered}`), `labelled with what it counts: ${node.textContent}`);
      assert(node.querySelector(".pstats-split"), "a bar split into right, close and missed");
    }
  }
  assert(/Right/.test(band.querySelector(".pstats-answers-key").textContent) && /Missed/.test(band.querySelector(".pstats-answers-key").textContent), "with a key for the colours");
  assert(!$(page, ".pstats-topic-page .pstats-kinds"), "the two small tables are replaced by the bars");
}));

test("practice tab, wide: a Cards / Table switch brings back today's category list and ideas table, and is remembered", () => wideTopicPage(async (page) => {
  const switchButton = (text) => $$(page, ".pstats-filed-layout button").find((b) => b.textContent === text);
  assert(switchButton("Cards").getAttribute("aria-pressed") === "true" && switchButton("Table").getAttribute("aria-pressed") === "false", "Cards to begin with");
  assert($(page, ".pstats-qcard") && !$(page, ".pstats-categories"), "the cards show, not the list");
  switchButton("Table").click();
  await settle();
  assert(!$(page, ".pstats-qcard") && $(page, ".pstats-filed .pstats-categories") && $(page, "#pstats-search"), "Table shows today's category list and the searchable ideas table");
  assert(JSON.parse(localStorage.getItem(PRACTICE_KEY)).statsFilters.layout === "table", "and the choice is saved");
  switchButton("Cards").click();
  await settle();
  assert($(page, ".pstats-qcard") && !$(page, ".pstats-categories"), "Cards brings the cards back");
}));

test("practice tab: on a narrow window the topic page keeps today's layout, and narrowing a wide one brings it back without a reload", () => wideTopicPage(async (page) => {
  assert($(page, ".pstats-topic-page .side-layout"), "starts wide");
  page.frameElement.style.width = "800px";
  await until(() => !$(page, ".pstats-topic-page .side-layout"), "the side column to go");
  await settle();
  assert($(page, ".pstats-duo") && $(page, ".pstats-categories") && $(page, ".pstats-kinds"), "Strongest and needs work, the category list and the tables are back");
  assert(!$(page, ".pstats-qcard, .pstats-answers, .pstats-filed-layout"), "no cards, bars or switch");
  page.frameElement.style.width = `${LAPTOP.width}px`;
  await until(() => $(page, ".pstats-topic-page .side-layout"), "the side column to come back");
}));

test("practice tab: a topic's arrow is glued to its last word, so it never sits on a line of its own", () => onPracticeTab(async () => {
  // From the student (2026-11-19): "The little '>' sometimes gets placed a line below the text".
  localStorage.setItem(BANK_KEY, JSON.stringify(addSampleData(emptyBank())));
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats" }));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    const arrow = page.getComputedStyle($(page, ".pstats-topic-link"), "::after").content;
    assert(arrow.includes(" ") && arrow.includes("›"), `a no-break space joins the arrow to the name: ${arrow}`);
  });
}));

test("practice tab: a topic page whose topic is gone falls back to the main page", () => onPracticeTab(async () => {
  localStorage.setItem(BANK_KEY, JSON.stringify(addSampleData(emptyBank())));
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats", statsFilters: { page: "gone|topic" } }));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    assert(!$(page, ".pstats-topic-page") && $(page, ".pstats-topics"), "the main page shows");
  });
}));

test("practice tab: Your stats with nothing answered, or nothing matching, says what to do", () => onPracticeTab(async (page) => {
  await openStats(page);
  assert(/No answers yet/.test(stats(page).textContent) && !shown($(page, ".practice-form")), "an empty page explains how it fills");
  viewButton(page, "Practise").click();
  await settle();
  await answerInTwoClasses(page);
  await openStats(page);
  await choose(page, "#pstats-course", "BIOL 201");
  await choose(page, "#pstats-subject", "programming"); // BIOL 201 was practised as science, so nothing fits both
  assert($(page, "#pstats-subject").value === "programming", "the menu offers every subject area with answers");
  assert(/No answers match/.test(stats(page).textContent), "filters that leave nothing say so");
  assert($$(page, ".pstats button").some((b) => b.textContent.trim() === "Clear filters"), "with a way out");
}));

test("practice tab: Your stats uses the colour-coded look, is readable, and fits a phone without sideways scrolling", () => onPracticeTab(async (page) => {
  await answerInTwoClasses(page);
  await openStats(page);
  const hues = new Set($$(page, ".pstats-tile").map((tile) => hueOf(page, tile)));
  assert(hues.size === 4, `each tile has its own hue, got ${hues.size} hues`);
  assert($$(page, ".pstats-tile .why-icon").length === 4, "each tile has an icon");
  readable(page);
  const doc = page.document.documentElement;
  assert(doc.scrollWidth <= doc.clientWidth + 1, `the page is ${doc.scrollWidth}px wide in a ${doc.clientWidth}px window`);
}));

test("practice tab: topic and idea names in Your stats never squeeze to a letter per line, at any window width", () => onPracticeTab(async () => {
  // From the student (2026-11-15): in their own browser the Topics table showed each topic one letter per line.
  localStorage.setItem(BANK_KEY, JSON.stringify(addSampleData(emptyBank())));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    await openStats(page);
    for (const width of [380, 620, 700, 820, 1000, 1300]) {
      page.frameElement.style.width = `${width}px`;
      await settle();
      const names = $$(page, ".pstats-topic-link, .pstats-idea-concept, .pstats-topic-cell");
      // Squeezed: narrow and broken over more than two lines (a short name like “sorting” is narrow but on one line).
      const lines = (node) => node.getBoundingClientRect().height / Number.parseFloat(page.getComputedStyle(node).lineHeight || "20");
      const squeezed = names.filter((node) => node.getBoundingClientRect().width < 90 && lines(node) > 2.5);
      assert(squeezed.length === 0, `at ${width}px, ${squeezed.length} names are squeezed, e.g. “${squeezed[0]?.textContent}”`);
      const doc = page.document.documentElement;
      assert(doc.scrollWidth <= doc.clientWidth + 1, `at ${width}px the page scrolls sideways`);
    }
  });
}));

// ---------- broader categories (step A) ----------
// The student's finish line (2026-11-15): a new set shows a category on each question; Your stats groups the ideas
// under categories with numbers that add up; older ideas leave "Not grouped yet" with the next request on their topic
// (2026-11-20: sorted inside that request at no extra cost, so the "Group my ideas" button and its request are gone).

/** The set without categories, as sets made before categories were asked for. */
const UNGROUPED_SET = { ...SET, questions: SET.questions.map(({ category, ...question }) => question) };
const GROUPS = { groups: [
  { idea: "Base cases", category: "Stopping recursion" }, { idea: "Memory use", category: "Cost of recursion" },
  { idea: "The call stack", category: "How calls run" }, { idea: "Tracing recursion", category: "How calls run" },
] };

test("practice tab: each question shows its broader category above its idea", () => onPracticeTab(async (page) => {
  fakeServer(page);
  await makeSet(page);
  const first = card(page, 0);
  assert(first.querySelector(".practice-category")?.textContent === "Stopping recursion", "the category shows on the question");
  assert(first.querySelector(".practice-category").compareDocumentPosition(first.querySelector(".practice-concept")) & page.Node.DOCUMENT_POSITION_FOLLOWING, "above the idea");
  // On a topic with no categories yet (the same ideas on this topic would take the categories they already have).
  fakeServer(page, { body: { set: UNGROUPED_SET } });
  await clickIn(bar(page), "More settings");
  type(page, "#practice-topic", "a new topic");
  await clickIn(bar(page), "Start a new set");
  await until(() => card(page, 0) && !card(page, 0).querySelector(".practice-category"), "a set without categories");
  assert(card(page, 0).querySelector(".practice-concept")?.textContent === "Base cases", "a question with no category still shows its idea");
}));

test("practice tab: new requests send the categories already used on the topic, so the AI reuses them", () => onPracticeTab(async (page) => {
  const server = fakeServer(page);
  await makeSet(page);
  assert(server.calls[0].request.categories.length === 0, "nothing to reuse at first");
  await clickIn(bar(page), "Add to this set");
  await until(() => server.calls.length === 2, "the add request");
  const sent = server.calls[1].request.categories;
  assert(["Stopping recursion", "Cost of recursion", "How calls run"].every((name) => sent.includes(name)), `the topic's categories are sent: ${sent}`);
  await until(() => $$(page, ".practice-question").length === 8, "the added questions");
  await shape(page, 2, "Make harder");
  await until(() => server.calls.length === 3, "the change request");
  assert(server.calls[2].request.basedOn.category === "How calls run", `a changed question keeps its category: ${JSON.stringify(server.calls[2].request.basedOn)}`);
}));

test("practice tab: Your stats lists categories that open to their ideas, with numbers that add up, and filters by one", () => onPracticeTab(async (page) => {
  await answerInTwoClasses(page);
  await openStats(page);
  const rows = $$(page, ".pstats-category");
  const names = rows.map((row) => row.querySelector(".pstats-category-name").textContent);
  assert(names.includes("Stopping recursion") && names.includes("Cost of recursion") && names.includes("How calls run"), `categories: ${names}`);
  const answered = rows.reduce((sum, row) => sum + Number(row.querySelector(".pstats-category-answered").textContent), 0);
  assert(answered === Number(tiles(page).Answered), `the categories add up to the total: ${answered}`);
  const stopping = rows.find((row) => row.querySelector(".pstats-category-name").textContent === "Stopping recursion" && /CS 124/.test(row.querySelector(".pstats-course").textContent));
  stopping.querySelector("summary").click();
  await settle();
  assert(stopping.open && /Base cases/.test(stopping.querySelector(".pstats-category-ideas").textContent), "a category opens to its ideas");
  assert(tableRows(page, ".pstats-ideas").every((row) => row.some((cell) => /recursion|Not grouped/i.test(cell))), "the ideas table names each idea's category");
  const option = [...$(page, "#pstats-category").options].find((o) => /How calls run/.test(o.textContent));
  await choose(page, "#pstats-category", option.value);
  assert(tiles(page).Answered === "1", `only that category: ${JSON.stringify(tiles(page))}`);
}));

test("practice tab: older ideas with no category are sorted inside the next question request on their topic, with no request of their own", () => onPracticeTab(async (page) => {
  const first = fakeServer(page, { body: { set: UNGROUPED_SET } });
  await makeSet(page);
  assert(first.calls[0].request.ungrouped.length === 0, "nothing older to sort at first");
  await clickIn(card(page, 0), "A base case");
  await clickIn(card(page, 1), "True");
  await openStats(page);
  assert($$(page, ".pstats-category-name").map((n) => n.textContent).join() === "Not grouped yet", "older ideas start ungrouped");
  assert(!$$(page, ".pstats button").some((b) => /Group my ideas/.test(b.textContent)), "there is no Group my ideas button to press");
  assert(/next time you practise/i.test($(page, ".pstats-group-note")?.textContent ?? ""), `it says when they will be sorted: “${$(page, ".pstats-group-note")?.textContent}”`);
  viewButton(page, "Practise").click();
  await settle();
  const next = fakeServer(page, { body: { set: { ...UNGROUPED_SET, ...GROUPS } } }); // its questions bring no categories, so only the groups can sort them
  await clickIn(bar(page), "Add to this set");
  await until(() => $$(page, ".practice-question").length === 8, "the added questions");
  assert(next.calls.length === 1 && next.calls[0].url.endsWith("/practice"), `one request, for questions: ${next.calls.map((c) => c.url)}`);
  assert(next.calls[0].request.ungrouped.join() === "Base cases,Memory use,The call stack,Tracing recursion", `the older ideas ride along, by name: ${next.calls[0].request.ungrouped}`);
  assert(!JSON.stringify(next.calls[0].request.ungrouped).includes("A base case"), "only idea names, never answers");
  assert(card(page, 0).querySelector(".practice-category")?.textContent === "Stopping recursion", "the older questions show their new categories");
  await openStats(page);
  const names = $$(page, ".pstats-category-name").map((n) => n.textContent);
  assert(names.includes("Stopping recursion") && names.includes("Cost of recursion") && !names.includes("Not grouped yet"), `ideas moved into categories: ${names}`);
}));

test("practice tab: an idea that already has a category keeps it, whatever a later reply says", () => onPracticeTab(async (page) => {
  fakeServer(page, { body: { set: { ...SET, groups: [{ idea: "Base cases", category: "Something else" }] } } });
  await makeSet(page);
  await clickIn(bar(page), "Add to this set");
  await until(() => $$(page, ".practice-question").length === 8, "the added questions");
  assert(card(page, 0).querySelector(".practice-category")?.textContent === "Stopping recursion", "Base cases stays under its category");
}));

test("practice tab: answering a question from a set filed before levels were kept records the set's level", () => onPracticeTab(async () => {
  // A set saved with answer slots that already have an attempt but no level, as sets made earlier on 2026-11-15 were.
  const request = { course: "CS 124", subject: "", topic: "recursion", material: "", focus: "", kinds: ["multiple-choice", "true-false", "short-answer", "problem"], count: 5, difficulty: "challenging" };
  const slot = (i) => ({ picked: null, typed: "", revealed: false, checkedTyped: null, grade: null, feedback: null, attempt: `old-${i}`, about: { course: "CS 124", topic: "recursion", subject: "" } });
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ form: request, lastRequest: request, set: SET, progress: SET.questions.map((_, i) => slot(i)), batches: [], formOpen: false }));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    await clickIn(card(page, 0), "A base case");
    const bank = JSON.parse(localStorage.getItem(BANK_KEY));
    const results = Object.values(bank.topics).flatMap((topic) => topic.questions.flatMap((kept) => kept.results));
    assert(results.length === 1 && results[0].level === "challenging", `recorded at the set's level: ${JSON.stringify(results)}`);
  });
}));


test("practice tab: the AI's short topic label heads the topic in How you're doing and Your stats", () => onPracticeTab(async (page) => {
  fakeServer(page, { body: { set: { ...SET, topicLabel: "Recursive functions" } } });
  await makeSet(page);
  assert(/Recursive functions/.test(panel(page).querySelector("summary").textContent), `the panel names the label: “${panel(page).querySelector("summary").textContent}”`);
  await clickIn(card(page, 0), "A base case");
  await openStats(page);
  const [row] = $$(page, ".pstats-topics tbody tr");
  assert(row.querySelector(".pstats-topic-link").textContent === "Recursive functions", "the topic's header is the label");
  assert(/recursion/.test(row.querySelector(".pstats-typed")?.textContent ?? ""), "with what was typed underneath");
}));

// Short topic names (2026-11-20): plain code names a topic until the AI's free name arrives, and the student can rename it.
test("practice tab: a long typed topic the AI has not named is headed by a short name made in code", () => onPracticeTab(async (page) => {
  fakeServer(page); // the stand-in set carries no topicLabel, as when the AI leaves it out
  await makeSet(page, "Indigenous federal U.S policy and its effects today");
  assert(/Indigenous federal U\.S\. policy/.test(panel(page).querySelector("summary").textContent) && !/effects today/.test(panel(page).querySelector("summary").textContent),
    `the panel names the short name: “${panel(page).querySelector("summary").textContent}”`);
  await clickIn(card(page, 0), "A base case");
  await openStats(page);
  const [row] = $$(page, ".pstats-topics tbody tr");
  assert(row.querySelector(".pstats-topic-link").textContent === "Indigenous federal U.S. policy", `the topic's header: ${row.querySelector(".pstats-topic-link").textContent}`);
  assert(/effects today/.test(row.querySelector(".pstats-typed")?.textContent ?? ""), "with what was typed underneath");
}));

const FEDERAL_KEY = "hist 277|indigenous federal policy in the past and its modern legacy"; // a sample topic named "Federal Indian policy"
const topicHeading = (page) => $(page, ".pstats-hero h3").textContent;

test("practice tab: Rename topic on a topic page renames it everywhere, with no AI request, and keeps it", () => onPracticeTab(async () => {
  localStorage.setItem(BANK_KEY, JSON.stringify(addSampleData(emptyBank())));
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats" }));
  await inAppFrame(async (page) => {
    const requests = [];
    page.fetch = async (...args) => { requests.push(args); throw new Error("no AI request expected"); };
    await clickText(page, ".tab", "Practice");
    $$(page, ".pstats-topic-link").find((b) => b.dataset.topic === FEDERAL_KEY).click();
    await settle();
    assert(topicHeading(page) === "Federal Indian policy", `the topic page: ${topicHeading(page)}`);
    await clickIn($(page, ".pstats-hero"), "Rename topic");
    const field = $(page, ".pstats-topic-rename input");
    assert(field && field.value === "Federal Indian policy", "a box opens with the name in it");
    assert(page.document.activeElement === field, "with the cursor in it");
    field.value = "  ";
    await clickIn($(page, ".pstats-topic-rename"), "Save");
    assert(/name/i.test($(page, ".pstats-topic-rename .error")?.textContent ?? ""), "an empty name is refused with a reason");
    $(page, ".pstats-topic-rename input").value = "US policy toward tribes";
    await clickIn($(page, ".pstats-topic-rename"), "Save");
    assert(!$(page, ".pstats-topic-rename"), "the box closes");
    assert(topicHeading(page) === "US policy toward tribes", `the header has the new name: ${topicHeading(page)}`);
    assert($(page, ".pstats-trail [aria-current='page']").textContent === "US policy toward tribes", "and so does the trail");
    assert(/Renamed “Federal Indian policy” to “US policy toward tribes”/.test($(page, ".pstats-topic-status")?.textContent ?? ""), "it says what changed");
    await clickIn($(page, ".pstats-hero"), "Rename topic");
    await clickIn($(page, ".pstats-topic-rename"), "Cancel");
    assert(!$(page, ".pstats-topic-rename") && topicHeading(page) === "US policy toward tribes", "Cancel closes the box and keeps the name");
    $(page, ".pstats-back").click();
    // Back steps back in the browser's history, which the browser reports a moment later (see PLAN.md, Problems, 2026-11-29).
    await until(() => $$(page, ".pstats-topic-link").some((b) => b.dataset.topic === FEDERAL_KEY), "the topics table after stepping back");
    assert($$(page, ".pstats-topic-link").find((b) => b.dataset.topic === FEDERAL_KEY).textContent === "US policy toward tribes", "the topics table has the new name");
    assert(requests.length === 0, "no AI request was made");
  });
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    assert($$(page, ".pstats-topic-link").find((b) => b.dataset.topic === FEDERAL_KEY).textContent === "US policy toward tribes", "still there after a reload");
  });
}));

/** One real answer of the student's own in the bank, for checking that sample data leaves it alone. */
const answerOneReal = () => localStorage.setItem(BANK_KEY, JSON.stringify({ version: 2, topics: { "x|y": { course: "X", topic: "y", subject: "", questions: [
  { key: "mine", question: { kind: "true-false", concept: "Mine", prompt: "Mine?" }, addedAt: 1, results: [{ outcome: "right", at: Date.now(), attempt: "real", level: "standard" }] },
] } } }));

test("practice tab: sample data is a testing tool for the student only, shown at ?dev on this computer", () => onPracticeTab(async () => {
  // From the student (2026-11-19): "I didn't want the adding and removing sample data to be available to any user I
  // just want it available as a sort of debugging tool ... I can personally use for testing."
  assert(devToolsOn("http://localhost:8123/?dev#practice") && devToolsOn("http://127.0.0.1:8123/index.html?dev"), "on at ?dev on this computer");
  assert(!devToolsOn("http://localhost:8123/#practice"), "off without ?dev");
  assert(!devToolsOn("https://akonwar1.github.io/study-coach/?dev"), "off on the live site, even with ?dev");
  const sampleButtons = (page) => [...page.document.querySelectorAll(".pstats button")].filter((b) => /sample data/.test(b.textContent));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    await openStats(page);
    assert($(page, ".pstats-empty"), "the empty page");
    assert(sampleButtons(page).length === 0 && !$(page, ".pstats-dev"), "has no sample buttons for an ordinary user");
  });
  await answerOneReal();
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    assert(tiles(page).Answered === "1" && sampleButtons(page).length === 0, "nor once there are answers");
  });
}));

test("practice tab: at ?dev, Testing tools at the top of Your stats add and remove sample data and say what each press did", () => onPracticeTab(async () => {
  // From the student (2026-11-19): pressing Add or Remove showed no change on the page. The buttons had sat at the foot
  // of a long page, and the change showed at the top, out of view; now every press says what it did beside the buttons.
  await answerOneReal();
  const answersSaved = () => Object.values(JSON.parse(localStorage.getItem(BANK_KEY)).topics).flatMap((topic) => topic.questions.flatMap((kept) => kept.results));
  const box = (page) => $(page, ".pstats-dev");
  const said = (page) => box(page).querySelector("[role='status']").textContent;
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    await openStats(page);
    assert(box(page), "the Testing tools box is there");
    assert(box(page).compareDocumentPosition($(page, ".pstats-filters")) & page.Node.DOCUMENT_POSITION_FOLLOWING, "above the filters, so it is never out of view at the foot of the page");
    await clickIn(box(page), "Add sample data");
    const added = answersSaved().length - 1;
    assert(added >= 80 && answersSaved().some((result) => result.attempt === "real"), `sample saved beside the real answer: ${added}`);
    assert(said(page).includes(`Added ${added} sample answers`), `it says what it added: “${said(page)}”`);
    assert(Number(tiles(page).Answered) === added + 1, `the numbers change at once: ${tiles(page).Answered}`);
    await clickIn(box(page), "Add sample data");
    assert(answersSaved().length === added + 1, "adding again never doubles it");
    assert(/already/i.test(said(page)), `and says the sample was already in: “${said(page)}”`);
  }, "./index.html?dev");
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    assert(/sample answers are included/i.test($(page, ".pstats-sample")?.textContent ?? ""), "without ?dev, a notice still says the sample is mixed in");
    assert([...page.document.querySelectorAll(".pstats button")].every((b) => b.textContent.trim() !== "Add sample data"), "with no Add button");
  });
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    await clickIn(box(page), "Remove sample data");
    assert(answersSaved().length === 1 && answersSaved()[0].attempt === "real", "only the real answer is left");
    assert(/Removed \d+ sample answers/.test(said(page)) && /your own answers are untouched \(1 answer\)/i.test(said(page)), `it says what it removed and what is kept: “${said(page)}”`);
    assert(tiles(page).Answered === "1" && !$(page, ".pstats-sample"), "the numbers and the notice change at once");
    await clickIn(box(page), "Remove sample data");
    assert(/no sample/i.test(said(page)), `removing again says there was none: “${said(page)}”`);
  }, "./index.html?dev");
  localStorage.removeItem(BANK_KEY);
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    await clickIn(box(page), "Add sample data");
    assert(Number(tiles(page).Answered) >= 80, "from an empty page too");
  }, "./index.html?dev");
}));

test("practice tab: adding sample data clears Your stats' filters, so the sample is in view, and says so", () => onPracticeTab(async () => {
  // From the student (2026-11-19): in their own Chrome, Add and Remove "aren't actually doing anything". The sample was
  // saved, but their class and topic filters (set to their own class) hid every sample answer, so no number changed.
  await answerOneReal();
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats", statsFilters: { course: "X", topic: "x|y", subject: "", category: "", days: 7, sort: "lowest" } }));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    assert(/X/.test($(page, ".pstats-showing")?.textContent ?? ""), "the filters start on the student's own class");
    const box = $(page, ".pstats-dev");
    await clickIn(box, "Add sample data");
    assert(Number(tiles(page).Answered) >= 80, `the sample is in the numbers at once: ${tiles(page).Answered}`);
    assert(/every class and topic, all time/.test($(page, ".pstats-showing").textContent), `the filters are cleared: “${$(page, ".pstats-showing").textContent}”`);
    assert(/filters were cleared/i.test($(page, ".pstats-dev [role='status']").textContent), "and the line says the filters were cleared");
    assert(JSON.parse(localStorage.getItem(PRACTICE_KEY)).statsFilters.course === "", "and that is saved");
  }, "./index.html?dev");
}));

/** Your stats' category row named `name` (on any topic), or undefined. */
const categoryRow = (page, name) => $$(page, ".pstats-category").find((row) => row.querySelector(".pstats-category-name").textContent === name);
const openCategory = async (page, name) => {
  const row = categoryRow(page, name);
  if (!row.open) row.querySelector("summary").click();
  await settle();
  return categoryRow(page, name);
};
const ideasIn = (row) => [...row.querySelectorAll(".pstats-category-ideas tbody th")].map((th) => th.textContent);
const categoryStatus = (page) => $(page, ".pstats-category-status").textContent;
/** Picks the choice reading `choice` in the Move to menu of `idea` inside `row`, the way a person would. */
const pickMove = async (page, row, idea, choice) => {
  const menu = [...row.querySelectorAll(".pstats-category-ideas tbody tr")].find((tr) => tr.querySelector("th").textContent === idea).querySelector("select.pstats-move");
  menu.value = [...menu.options].find((option) => option.textContent === choice).value;
  menu.dispatchEvent(new page.Event("change", { bubbles: true }));
  await settle();
};

test("practice tab: Your stats renames a category and moves an idea to another one, with no AI request, and keeps it", () => onPracticeTab(async () => {
  // Step B of broader categories (agreed 2026-11-15): the AI names categories, and the student can change them.
  localStorage.setItem(BANK_KEY, JSON.stringify(addSampleData(emptyBank())));
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats" }));
  await inAppFrame(async (page) => {
    const requests = [];
    page.fetch = async (...args) => { requests.push(args); throw new Error("no AI request expected"); };
    await clickText(page, ".tab", "Practice");
    let row = await openCategory(page, "Recursion and memory");
    assert(ideasIn(row).sort().join() === "Memory use,The call stack", `its ideas: ${ideasIn(row)}`);
    await clickIn(row, "Rename category");
    row = categoryRow(page, "Recursion and memory");
    const field = row.querySelector(".pstats-rename input");
    assert(field && field.value === "Recursion and memory", "a box opens with the name in it");
    assert(page.document.activeElement === field, "with the cursor in it");
    field.value = "   ";
    await clickIn(row, "Save");
    row = categoryRow(page, "Recursion and memory");
    assert(/name/i.test(row.querySelector(".pstats-rename .error")?.textContent ?? ""), "an empty name is refused with a reason");
    row.querySelector(".pstats-rename input").value = "Stack and memory";
    await clickIn(row, "Save");
    row = categoryRow(page, "Stack and memory");
    assert(row && !categoryRow(page, "Recursion and memory"), "the row has its new name");
    assert(row.open, "and stays open");
    assert(/Renamed “Recursion and memory” to “Stack and memory”/.test(categoryStatus(page)), `it says so: “${categoryStatus(page)}”`);
    assert([...$(page, "#pstats-category").options].some((option) => /^Stack and memory/.test(option.textContent)), "the Category filter has the new name");
    const callStack = $$(page, ".pstats-ideas tbody tr").find((tr) => tr.querySelector(".pstats-idea-concept").textContent === "The call stack");
    assert(/Stack and memory/.test(callStack.textContent), "and so does the ideas table");

    const choices = [...row.querySelector("select.pstats-move").options].map((option) => option.textContent);
    assert(choices.includes("Writing and tracing recursion") && choices.includes("New category…") && !choices.includes("Stack and memory"), `Move to offers the topic's other categories and a new one: ${choices}`);
    assert(!choices.includes("Merge sort"), "not another topic's categories");
    await pickMove(page, row, "Memory use", "Writing and tracing recursion");
    assert(ideasIn(categoryRow(page, "Writing and tracing recursion")).includes("Memory use"), "the idea is counted under its new category");
    assert(!ideasIn(categoryRow(page, "Stack and memory")).includes("Memory use"), "and no longer under the old one");
    assert(categoryRow(page, "Writing and tracing recursion").open, "the category it moved to opens, so it can be seen arriving");
    assert(/Moved “Memory use” to “Writing and tracing recursion”/.test(categoryStatus(page)), `it says so: “${categoryStatus(page)}”`);

    row = categoryRow(page, "Writing and tracing recursion");
    await pickMove(page, row, "Base cases", "New category…");
    row = categoryRow(page, "Writing and tracing recursion");
    const newField = row.querySelector(".pstats-move-new input");
    assert(newField, "New category… opens a box for the name");
    newField.value = "Stopping recursion";
    await clickIn(row.querySelector(".pstats-move-new"), "Move");
    const stopping = categoryRow(page, "Stopping recursion");
    assert(stopping && ideasIn(stopping).join() === "Base cases", "the idea is in its new category");
    assert(requests.length === 0, "no AI request was made");
  });
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    assert(categoryRow(page, "Stack and memory") && categoryRow(page, "Stopping recursion"), "both changes are still there after a reload");
    const writing = await openCategory(page, "Writing and tracing recursion");
    assert(ideasIn(writing).includes("Memory use"), "the move too");
  });
}));

test("practice tab: a category named “new” can be chosen in Move to like any other", () => onPracticeTab(async () => {
  // Found 2026-11-19: “New category…” and a category called “new” shared one value in the menu, so choosing the
  // category opened the box for a new name instead of moving the idea.
  localStorage.setItem(BANK_KEY, JSON.stringify(addSampleData(emptyBank())));
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats" }));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    await clickIn(await openCategory(page, "Recursion and memory"), "Rename category");
    const row = categoryRow(page, "Recursion and memory");
    row.querySelector(".pstats-rename input").value = "new";
    await clickIn(row, "Save");
    const writing = await openCategory(page, "Writing and tracing recursion");
    await pickMove(page, writing, "Base cases", "new");
    assert(!$(page, ".pstats-move-new"), "no box for a new name opens");
    assert(ideasIn(categoryRow(page, "new")).includes("Base cases"), "the idea moves into “new”");
  });
}));

test("practice tab: renaming a category to one the topic already has merges them, and says so", () => onPracticeTab(async () => {
  localStorage.setItem(BANK_KEY, JSON.stringify(addSampleData(emptyBank())));
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats" }));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    await clickIn(await openCategory(page, "Recursion and memory"), "Rename category");
    const row = categoryRow(page, "Recursion and memory");
    row.querySelector(".pstats-rename input").value = "writing and tracing recursion";
    await clickIn(row, "Save");
    assert(!categoryRow(page, "Recursion and memory"), "the old category is gone");
    assert(ideasIn(categoryRow(page, "Writing and tracing recursion")).length === 4, "all four ideas are in the one left");
    assert(/joined/i.test(categoryStatus(page)), `it says they were merged: “${categoryStatus(page)}”`);
  });
}));

test("practice tab: readable in this colour scheme, before and after the questions arrive", () => onPracticeTab(async (page) => {
  readable(page);
  fakeServer(page);
  await makeSet(page);
  await clickIn(bar(page), "More settings");
  readable(page);
  await clickIn(bar(page), "More settings");
  await clickIn(card(page, 0), "A loop");
  card(page, 0).querySelector("details.practice-all-notes").open = true;
  await clickIn(card(page, 1), "True");
  type(page, ".practice-question:nth-of-type(3) textarea", "calls waiting");
  await clickIn(card(page, 2), "Check my answer");
  type(page, ".practice-question:nth-of-type(4) textarea", "3 * 2 = 5");
  await clickIn(card(page, 3), "Check my answer");
  await clickIn(card(page, 3), "Get AI feedback");
  await until(() => $$(page, ".practice-ai-feedback").length === 2, "the feedback");
  await shape(page, 0, "Make easier");
  await until(() => $$(page, ".practice-question").length === 5, "an easier question");
  readable(page);
}));

// Topic names step 3 (2026-11-20): the same topic typed two ways in one class becomes one topic, with no extra AI request.
test("practice tab: a topic typed two ways in one class is one topic in Your stats, with every answer, and no extra AI request", () => onPracticeTab(async (page) => {
  const server = fakeServer(page, { body: { set: { ...SET, topicLabel: "Federal Indian policy" } } });
  type(page, "#practice-course", "HIST 277");
  await makeSet(page, "federal Indian policy");
  assert(server.calls[0].request.otherTopics.length === 0, "no other topics in the class yet");
  await clickIn(card(page, 0), "A base case");
  await clickIn(bar(page), "More settings");
  type(page, "#practice-topic", "indigenous federal policy in the past and its modern legacy");
  await clickIn(bar(page), "Start a new set");
  await until(() => server.calls.length === 2 && card(page, 0) && !/Right/.test(card(page, 0).textContent), "the new set");
  assert(server.calls[1].request.otherTopics.join() === "Federal Indian policy", `the class's other topic names ride along: ${server.calls[1].request.otherTopics}`);
  await clickIn(card(page, 1), "True");
  await openStats(page);
  const rows = $$(page, ".pstats-topics tbody tr");
  assert(rows.length === 1, `one topic row: ${rows.map((row) => row.textContent)}`);
  assert(rows[0].querySelector(".pstats-topic-link").textContent === "Federal Indian policy", "under its name");
  const typed = rows[0].querySelector(".pstats-typed")?.textContent ?? "";
  assert(/federal Indian policy/.test(typed) && /modern legacy/.test(typed), `both wordings kept as detail: ${typed}`);
  assert(tiles(page).Answered === "2", `both answers counted: ${tiles(page).Answered}`);
  assert(server.calls.length === 2, "only the two question requests were made");
}));

test("practice tab: renaming a topic to another topic's name in the class joins them and says so", () => onPracticeTab(async () => {
  const treaties = { course: "HIST 277", topic: "treaties", subject: "humanities" };
  const bank = recordResult(addSampleData(emptyBank()), treaties, { kind: "true-false", concept: "Treaties", prompt: "Treaties were made with tribes.", answer: "True" }, "right", { attempt: "mine", level: "standard" });
  localStorage.setItem(BANK_KEY, JSON.stringify(bank));
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats" }));
  await inAppFrame(async (page) => {
    page.fetch = async () => { throw new Error("no AI request expected"); };
    await clickText(page, ".tab", "Practice");
    const before = $$(page, ".pstats-topics tbody tr").length;
    $$(page, ".pstats-topic-link").find((b) => b.dataset.topic === "hist 277|treaties").click();
    await settle();
    await clickIn($(page, ".pstats-hero"), "Rename topic");
    $(page, ".pstats-topic-rename input").value = "Federal Indian policy";
    await clickIn($(page, ".pstats-topic-rename"), "Save");
    assert(topicHeading(page) === "Federal Indian policy", `the page shows the joined topic: ${topicHeading(page)}`);
    assert(/joined/i.test($(page, ".pstats-topic-status")?.textContent ?? ""), `it says the topics joined: ${$(page, ".pstats-topic-status")?.textContent}`);
    const sub = $(page, ".pstats-hero-sub").textContent;
    assert(/“indigenous federal policy in the past and its modern legacy” and “treaties”/.test(sub), `each wording typed is shown on the page in its own quotes: ${sub}`);
    $(page, ".pstats-back").click();
    await until(() => !$(page, ".pstats-hero"), "the main page"); // the browser's Back, which the button uses, is not instant
    const after = $$(page, ".pstats-topics tbody tr").length;
    assert(after === before - 1, `one row fewer in the topics table: ${before} before, ${after} after`);
  });
}));

// Subtopics (2026-11-20). The student: related topics "united under 'great depression' but still retained their more
// distinctive topic names as sub categories for further organization", each subtopic with a page of its own.
/** Two sets in HIST 101 on two sides of the Great Depression, one answer each; returns the stand-in server's calls. */
async function answerTwoSubtopics(page) {
  let server = fakeServer(page, { body: { set: { ...SET, topicLabel: "Great Depression on farms", broadTopic: "Great Depression" } } });
  const calls = server.calls;
  type(page, "#practice-course", "HIST 101");
  await makeSet(page, "causes of the Great Depression on farmers");
  await clickIn(card(page, 0), "A base case");
  server = fakeServer(page, { body: { set: { ...SET, topicLabel: "Depression bank failures", broadTopic: "Great Depression" } } });
  await clickIn(bar(page), "More settings");
  type(page, "#practice-topic", "effects of the Great Depression on banks");
  await clickIn(bar(page), "Start a new set");
  await until(() => server.calls.length === 1 && card(page, 0) && !/Right/.test(card(page, 0).textContent), "the new set");
  await clickIn(card(page, 1), "True");
  return [...calls, ...server.calls];
}

test("practice tab: related topics in a class are one broad topic in Your stats, listing their subtopics, with no extra AI request", () => onPracticeTab(async (page) => {
  const calls = await answerTwoSubtopics(page);
  assert(calls.length === 2, `only the two question requests: ${calls.length}`);
  assert(calls[1].request.broadTopics.join() === "Great Depression" && calls[1].request.otherTopics.join() === "Great Depression on farms", `the names ride along: ${JSON.stringify(calls[1].request)}`);
  await openStats(page);
  const rows = $$(page, ".pstats-topics tbody tr");
  assert(rows.length === 1 && rows[0].querySelector(".pstats-topic-link").textContent === "Great Depression", `one broad topic row: ${rows.map((row) => row.textContent)}`);
  const subs = rows[0].querySelector(".pstats-subtopic-names")?.textContent ?? "";
  assert(/Great Depression on farms/.test(subs) && /Depression bank failures/.test(subs), `its subtopics are named under it: ${subs}`);
  assert(rows[0].querySelector("[data-label='Answered']").textContent === "2", "with both answers counted");
}));

test("practice tab: a broad topic's page lists its subtopics, each opening a page of its own, and Back steps out one page at a time", () => onPracticeTab(async (page) => {
  await answerTwoSubtopics(page);
  await openStats(page);
  $(page, ".pstats-topic-link").click();
  await settle();
  assert(topicHeading(page) === "Great Depression", `the broad topic's page: ${topicHeading(page)}`);
  const subRows = $$(page, ".pstats-subtopics tbody tr");
  assert(subRows.length === 2, `a Subtopics table with both: ${subRows.length}`);
  const farms = subRows.find((row) => /Great Depression on farms/.test(row.textContent));
  assert(/farmers/.test(farms.textContent) && farms.querySelector("[data-label='Answered']").textContent === "1", "each with what was typed and its own numbers");
  const faint = faintText(page, $(page, ".pstats-subtopics-section")); // the header's gradient is beyond the checker, so the new table is checked
  assert(faint.length === 0, `the Subtopics table is readable: ${faint.slice(0, 4).join("; ")}`);
  farms.querySelector(".pstats-subtopic-link").click();
  await settle();
  assert(topicHeading(page) === "Great Depression on farms", `the subtopic's own page: ${topicHeading(page)}`);
  const trail = $(page, ".pstats-trail").textContent;
  assert(/Great Depression\s*›\s*Great Depression on farms/.test(trail), `the trail: ${trail}`);
  assert($(page, ".pstats-hero-sub").textContent.includes("Subtopic of Great Depression"), `it says what it belongs to: ${$(page, ".pstats-hero-sub").textContent}`);
  assert($(page, ".pstats-hero .pstats-hero-tab").textContent === "Subtopic", "its folder tab says Subtopic");
  [...$(page, ".pstats-trail").querySelectorAll("button")].find((b) => b.textContent === "Great Depression").click();
  await until(() => topicHeading(page) === "Great Depression", "the broad topic's page again");
  $(page, ".pstats-back").click();
  await until(() => !$(page, ".pstats-hero"), "the main page");
}));

test("practice tab: Rename topic on a broad topic's page renames it for every subtopic, with no AI request", () => onPracticeTab(async (page) => {
  await answerTwoSubtopics(page);
  page.fetch = async () => { throw new Error("no AI request expected"); };
  await openStats(page);
  $(page, ".pstats-topic-link").click();
  await settle();
  await clickIn($(page, ".pstats-hero"), "Rename topic");
  $(page, ".pstats-topic-rename input").value = "The Depression";
  await clickIn($(page, ".pstats-topic-rename"), "Save");
  assert(topicHeading(page) === "The Depression", `renamed: ${topicHeading(page)}`);
  assert(/Renamed “Great Depression” to “The Depression”/.test($(page, ".pstats-topic-status").textContent), "it says what changed");
  assert($$(page, ".pstats-subtopics tbody tr").length === 2, "both subtopics are still under it");
}));

// A level for every question (2c-1+++, 2026-11-29). The student: "I don't like how the mix of difficulty questions get
// placed in their own category. Ideally each question would have its own difficulty established at a level that could
// be sorted at an individual scale." They chose a level tag on each card, a Level filter, and each idea's levels.
const LEVELED_SET = { ...SET, questions: SET.questions.map((question, i) => ({ ...question, level: ["intro", "standard", "challenging", "challenging"][i] })) };

test("practice tab: in a set asked for at A mix, each card shows its own level and each answer is saved at it", () => onPracticeTab(async (page) => {
  fakeServer(page, { body: { set: LEVELED_SET } });
  await makeSet(page);
  const tag = (i) => card(page, i).querySelector(".practice-q-level");
  assert(tag(0)?.textContent === "Getting started" && tag(1)?.textContent === "Like the homework" && tag(2)?.textContent === "Like a hard exam question", `each card names its level: ${[0, 1, 2].map((i) => tag(i)?.textContent)}`);
  assert(tag(0).previousElementSibling?.classList.contains("practice-q-label"), "on its own line, right under the number and kind");
  readable(page);
  await clickIn(card(page, 0), "A base case");
  await clickIn(card(page, 1), "False");
  const bank = JSON.parse(localStorage.getItem(BANK_KEY));
  const levels = Object.values(bank.topics).flatMap((topic) => topic.questions.flatMap((kept) => kept.results.map((result) => result.level)));
  assert(levels.sort().join() === "intro,standard", `each answer at its question's level, none at “A mix”: ${levels}`);
  await openStats(page);
  const rows = $$(page, ".pstats-levels tbody th").map((th) => th.textContent);
  assert(rows.join() === "Getting started,Like the homework", `By level shows only real levels: ${rows}`);
}));

test("practice tab: Your stats has a Level menu that narrows every number, and each idea shows its answers at each level", () => onPracticeTab(async () => {
  const bank = emptyBank();
  const about = { course: "CS 124", topic: "recursion", subject: "programming" };
  [["intro", "right"], ["challenging", "missed"], ["challenging", "right"]].forEach(([level, outcome], i) => recordResult(bank, about, LEVELED_SET.questions[0], outcome, { at: Date.now() - i, attempt: `l${i}`, level }));
  localStorage.setItem(BANK_KEY, JSON.stringify(bank));
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats" }));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    const menu = $(page, "#pstats-level");
    assert(menu, "a Level menu sits with the other filters");
    assert([...menu.options].map((option) => option.textContent).join() === "All levels,Getting started,Like a hard exam question", `only levels with answers: ${[...menu.options].map((o) => o.textContent)}`);
    assert(menu.closest(".pstats-filter").dataset.kind === "level" && menu.closest(".pstats-filter").querySelector("label svg"), "in the level hue, with the level icon, like the other menus");
    // The student (2026-11-29): tags under each idea made "a large clump of bright words"; they wanted it "coherent,
    // easily readable, and accessible", so each level is a plain column of right out of answered, "—" with none. The
    // table had no room for three more columns, so a Summary / By level switch swaps them in for the less needed ones.
    const headings = () => $$(page, ".pstats-ideas thead th").map((th) => th.textContent);
    const view = (label) => $$(page, ".pstats-idea-view button").find((b) => b.textContent.trim() === label);
    assert(view("Summary")?.getAttribute("aria-pressed") === "true" && headings().join() === "Idea,Right,Latest,Last practised", `the table opens as a summary: ${headings()}`);
    await clickIn($(page, ".pstats-idea-view"), "By level");
    assert(view("By level").getAttribute("aria-pressed") === "true", "By level shows as chosen");
    assert(headings().join() === "Idea,Right,Getting started,Like homework,Like a hard exam", `a column per level in place of latest and last practised: ${headings()}`);
    const wrap = $(page, ".pstats-ideas").closest(".pstats-table-wrap");
    assert(wrap.scrollWidth <= wrap.clientWidth + 1, `the table still fits without scrolling sideways: ${wrap.scrollWidth} > ${wrap.clientWidth}`);
    assert(JSON.parse(localStorage.getItem(PRACTICE_KEY)).statsFilters.ideaView === "levels", "the choice is kept like the sort");
    const row = $(page, ".pstats-ideas tbody tr");
    const levelCell = (label) => row.querySelector(`td[data-label="${label}"]`);
    assert(levelCell("Getting started")?.textContent === "1/1" && levelCell("Like a hard exam")?.textContent === "1/2" && levelCell("Like a hard exam").querySelector("[data-band]")?.dataset.band === "middle", `right of answered per level: ${levelCell("Getting started")?.textContent}, ${levelCell("Like a hard exam")?.textContent}`);
    const none = levelCell("Like homework").querySelector("span");
    assert(none.textContent === "—" && none.getAttribute("aria-label") === "No answers at Like the homework", "a level with no answers is a quiet dash, read out in words");
    assert(levelCell("Like a hard exam").querySelector("span").getAttribute("aria-label") === "Like a hard exam question: 1 of 2 right", "and the numbers are read out in words too");
    assert(!row.querySelector(".pstats-idea-levels"), "no tags under the idea's name");
    // The student (2026-11-29): the scores felt "out of place or to the side", unclear "which statistic is a part of which
    // difficulty". Each score sits centred under its own heading, and the three level columns are the same width.
    page.frameElement.style.width = "1000px"; // a desktop width, where the table has its headings (a phone shows cards)
    await settle();
    const middle = (node) => { const box = node.getBoundingClientRect(); return box.left + box.width / 2; };
    const levelHeads = $$(page, ".pstats-ideas thead th").slice(-3);
    levelHeads.forEach((head) => {
      const score = levelCell(head.textContent).querySelector("span");
      assert(Math.abs(middle(score) - middle(head)) <= 2, `“${score.textContent}” sits under “${head.textContent}”: ${Math.round(middle(score))} vs ${Math.round(middle(head))}`);
    });
    const widths = levelHeads.map((head) => head.getBoundingClientRect().width);
    assert(Math.max(...widths) - Math.min(...widths) <= 2, `the level columns are the same width: ${widths.map(Math.round)}`);
    menu.value = "challenging";
    menu.dispatchEvent(new page.Event("change"));
    await settle();
    const answered = $(page, ".pstats-tile[data-kind='sessions'] .pstats-tile-value").textContent;
    assert(answered === "2", `only the hard answers are counted: ${answered}`);
    assert($$(page, ".pstats-levels tbody th").map((th) => th.textContent).join() === "Like a hard exam question", "By level shows that level alone");
    assert(/Like a hard exam question/.test($(page, ".pstats-showing").textContent), "Showing names the level");
    assert(JSON.parse(localStorage.getItem(PRACTICE_KEY)).statsFilters.level === "challenging", "the choice is saved like the other filters");
    readable(page);
    await clickIn($(page, ".pstats-filters"), "Clear filters");
    assert($(page, "#pstats-level").value === "", "Clear filters clears the level too");
  });
}));

test("practice tab: the ideas table reads at a glance: the idea first, where it sits beneath, colour where it means something", () => onPracticeTab(async () => {
  // The student (2026-11-29): the Ideas section was "almost like a dull wall of text ... monotonous and visually makes
  // it hard for my eyes to differentiate pieces of information". Each row now has one strong name, a quiet line under
  // it, and colours that match the topic page's ring: green 70% and up, amber from 40%, coral below.
  const bank = emptyBank();
  const about = { course: "CS 124", topic: "recursion", subject: "programming" };
  const [base, memory, stack] = LEVELED_SET.questions;
  [[base, "right"], [base, "right"], [memory, "right"], [memory, "missed"], [stack, "missed"], [stack, "missed"]]
    .forEach(([question, outcome], i) => recordResult(bank, about, question, outcome, { at: Date.now() - i, attempt: `w${i}`, level: question.level }));
  localStorage.setItem(BANK_KEY, JSON.stringify(bank));
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ view: "stats", statsFilters: { sort: "highest" } }));
  await inAppFrame(async (page) => {
    await clickText(page, ".tab", "Practice");
    const rows = $$(page, ".pstats-ideas tbody tr");
    const name = rows[0].querySelector("th");
    assert(name.querySelector(".pstats-idea-concept")?.textContent === "Base cases", "the idea's name leads the row");
    assert(name.querySelector(".pstats-idea-where")?.textContent === "Stopping recursion · Recursion · CS 124", `its category, topic and class on one quiet line beneath: “${name.querySelector(".pstats-idea-where")?.textContent}”`);
    const look = (node) => page.getComputedStyle(node);
    assert(parseFloat(look(name.querySelector(".pstats-idea-where")).fontSize) < parseFloat(look(name.querySelector(".pstats-idea-concept")).fontSize), "the line beneath is smaller than the name");
    const badge = (row) => row.querySelector("td[data-label='Right'] .pstats-badge");
    assert(rows.map((row) => badge(row)?.dataset.band).join() === "good,middle,low", `% right is coloured by how it is going: ${rows.map((row) => badge(row)?.dataset.band)}`);
    assert(badge(rows[1]).textContent === "50%" && /1 of 2/.test(rows[1].querySelector("td[data-label='Right']").textContent), "with the number and how many of how many");
    assert(look(badge(rows[0])).backgroundColor !== look(badge(rows[2])).backgroundColor, "the colours really differ");
    const marks = rows[0].querySelectorAll(".pstats-mark");
    assert(marks.length === 2 && look(marks[0]).borderRadius !== "0px" && look(marks[0]).backgroundColor !== "rgba(0, 0, 0, 0)", "the latest answers are small coloured dots");
    assert(look(rows[0]).backgroundColor !== look(rows[1]).backgroundColor, "rows alternate in shade, so the eye can follow one across");
    const wrap = $(page, ".pstats-ideas").closest(".pstats-table-wrap");
    assert(wrap.scrollWidth <= wrap.clientWidth + 1, `the summary fits without scrolling sideways: ${wrap.scrollWidth} > ${wrap.clientWidth}`);
    readable(page);
  });
}));

// ---------- weak spots handled automatically (2c-2, part A) ----------

// A second set from the stand-in server, with new wordings, so a question brought back from the bank can be told apart.
const NEXT_SET = { title: "More recursion", questions: SET.questions.map((q) => ({ ...q, prompt: `${q.prompt} (new)` })) };
const fitNoteShown = (page) => { const note = $(page, ".practice-fit-note"); return shown(note) ? note.textContent : ""; };
const reviewCards = (page) => $$(page, ".practice-question").filter((node) => node.querySelector(".practice-q-review"));
const fitBox = (page, label) => $$(page, ".practice-fit input[type=checkbox]").find((box) => box.closest("label").textContent.includes(label));
/** Makes a first set on recursion and misses its Base cases question (and gets the true-false one right). */
async function missBaseCases(page) {
  fakeServer(page);
  type(page, "#practice-course", "CS 124");
  await makeSet(page);
  await clickIn(card(page, 0), "A loop");
  await clickIn(card(page, 1), "False");
}

test("practice tab: a new set on a topic already practised brings back a missed question and aims new ones at its idea, and says so", () => onPracticeTab(async (page) => {
  await missBaseCases(page);
  const server = fakeServer(page, { body: { set: NEXT_SET } });
  await clickIn(bar(page), "Start a new set");
  await until(() => $$(page, ".practice-question").length > 0 && $(page, ".practice-set h3")?.textContent === "More recursion", "the new set");
  const [{ request }] = server.calls;
  assert(request.count === 4, `only the gap is asked of the AI (5 asked, 1 brought back): ${request.count}`);
  assert(request.weakIdeas?.[0]?.idea === "Base cases" && request.weakIdeas[0].right === 0, `new questions aimed at the missed idea: ${JSON.stringify(request.weakIdeas)}`);
  assert(request.avoid.includes("What stops a recursive function?"), "the AI is told not to write the brought-back question again");
  const back = reviewCards(page);
  assert(back.length === 1 && /What stops a recursive function\?$/.test(back[0].querySelector(".practice-prompt").textContent.trim()), `the missed question is back, word for word: ${back.map((node) => node.textContent)}`);
  assert(/Back for review/.test(back[0].querySelector(".practice-q-review").textContent), "and says why it is there");
  assert(!/Not quite/.test(back[0].textContent), "unanswered, ready to try again");
  const note = fitNoteShown(page);
  assert(/1 question you missed came back/.test(note) && /Base cases \(0 of 1 right\)/.test(note), `one line says what was adjusted and why: ${note}`);
  readable(page);
  await clickIn(back[0], "A base case");
  const bank = JSON.parse(localStorage.getItem(BANK_KEY));
  const kept = Object.values(bank.topics).flatMap((topic) => topic.questions).find((q) => q.key === "what stops a recursive function");
  assert(kept.results.map((result) => result.outcome).join() === "missed,right", `the new answer joins the old one: ${JSON.stringify(kept.results)}`);
}));

test("practice tab: the line about what was adjusted opens the switches that change it", () => onPracticeTab(async (page) => {
  await missBaseCases(page);
  fakeServer(page, { body: { set: NEXT_SET } });
  await clickIn(bar(page), "Start a new set");
  await until(() => fitNoteShown(page), "the line");
  await clickIn($(page, ".practice-fit-note"), "Change");
  assert(isShown(page, $(page, ".practice-fit")), "More settings opens with the two switches in view");
}));

test("practice tab: two switches, on at first, turn off bringing questions back and aiming, and are remembered", () => onPracticeTab(async (page) => {
  const review = fitBox(page, "Bring back questions to review");
  const aim = fitBox(page, "Aim new questions at my weak ideas");
  assert(review?.checked && aim?.checked, "both switches are in the form, and on");
  assert($(page, ".practice-fit").getAttribute("data-kind") === "practice", "in the practice colour, like the rest of the tab");
  review.click();
  await settle();
  const fresh = await reloadPractice(page);
  assert(!fitBox(fresh, "Bring back questions to review").checked && fitBox(fresh, "Aim new questions at my weak ideas").checked, "the choice is kept through a reload");
  await missBaseCases(fresh);
  const server = fakeServer(fresh, { body: { set: NEXT_SET } });
  await clickIn(bar(fresh), "Start a new set");
  await until(() => $(fresh, ".practice-set h3")?.textContent === "More recursion", "the new set");
  assert(server.calls[0].request.count === 5 && reviewCards(fresh).length === 0, "only new questions");
  assert(server.calls[0].request.weakIdeas?.[0]?.idea === "Base cases", "still aimed at the weak idea");
  assert(!/came back/.test(fitNoteShown(fresh)), `nothing claims a question came back: ${fitNoteShown(fresh)}`);
}));

test("practice tab: a focus typed by the student wins over the weak spots, and the line says so", () => onPracticeTab(async (page) => {
  await missBaseCases(page);
  const server = fakeServer(page, { body: { set: NEXT_SET } });
  type(page, "#practice-adjust-focus", "only tail recursion");
  await clickIn(bar(page), "Start a new set");
  await until(() => $(page, ".practice-set h3")?.textContent === "More recursion", "the new set");
  const { request } = server.calls[0];
  assert(request.count === 5 && request.weakIdeas.length === 0 && reviewCards(page).length === 0, `nothing adjusted: ${JSON.stringify(request)}`);
  assert(/Following your focus/.test(fitNoteShown(page)), `the line names the reason: ${fitNoteShown(page)}`);
}));

test("practice tab: adding to a set never brings back a question already in it, and a first set on a topic is asked as it was", () => onPracticeTab(async (page) => {
  const first = fakeServer(page);
  type(page, "#practice-course", "CS 124");
  await makeSet(page);
  assert(first.calls[0].request.count === 5 && first.calls[0].request.weakIdeas.length === 0 && !fitNoteShown(page), "a topic never practised: nothing adjusted or said");
  await clickIn(card(page, 0), "A loop");
  const server = fakeServer(page, { body: { set: NEXT_SET } });
  await clickIn(bar(page), "Add to this set");
  await until(() => $$(page, ".practice-question").length > 4, "the added questions");
  assert(server.calls[0].request.count === 5 && reviewCards(page).length === 0, "the missed question is still in the set, so it is not added twice");
}));

// The student (2026-11-29): class, subject area and topic are "important and essential pieces of information the user
// should be able to access right away and not through a more settings section". So with a set showing, they sit in the
// adjust bar itself, each labelled and editable, and More settings keeps only the notes and the weak-spot switches.
test("practice tab: with a set showing, class, subject area and topic are in the bar itself, not behind More settings", () => onPracticeTab(async (page) => {
  type(page, "#practice-course", "CS 124");
  const subject = $(page, "#practice-subject");
  subject.value = "programming";
  subject.dispatchEvent(new page.Event("change", { bubbles: true }));
  fakeServer(page);
  await makeSet(page);
  assert($(page, ".practice-form").hidden, "More settings is folded");
  const fields = { course: "#practice-adjust-course", subject: "#practice-adjust-subject", topic: "#practice-adjust-topic" };
  for (const [name, selector] of Object.entries(fields)) {
    const node = $(page, selector);
    assert(isShown(page, node) && bar(page).contains(node), `${name} shows in the bar`);
    assert(page.document.querySelector(`label[for="${node.id}"]`)?.textContent.trim(), `${name} has a label`);
  }
  assert($(page, fields.course).value === "CS 124" && $(page, fields.subject).value === "programming" && $(page, fields.topic).value === "recursion", "filled in with what was asked for");
  type(page, fields.topic, "sorting");
  assert($(page, "#practice-topic").value === "sorting", "the form keeps in step");
  const server = fakeServer(page, { body: { set: NEXT_SET } });
  await clickIn(bar(page), "Start a new set");
  await until(() => server.calls.length === 1, "the request");
  assert(server.calls[0].request.topic === "sorting" && server.calls[0].request.course === "CS 124" && server.calls[0].request.subject === "programming", `the bar's class, subject and topic are sent: ${JSON.stringify(server.calls[0].request)}`);
  const fresh = await reloadPractice(page);
  assert(fresh.document.querySelector(fields.topic).value === "sorting", "kept through a reload");
  readable(fresh);
}));

// ---------- Worth revisiting (2c-2, part B) ----------
// Quiet on purpose: the student did not want due dates or scheduling to "add pressure onto some people" (2026-11-29).

const revisitBox = (page) => { const box = $(page, ".practice-revisit"); return shown(box) ? box : null; };
const revisitSwitch = (page) => fitBox(page, "Show topics worth revisiting");
/** Puts a bank with `entries` ([about, question, outcome]) in place and reopens the tab with no set. */
async function withBank(page, entries) {
  const bank = emptyBank();
  entries.forEach(([about, question, outcome], i) => recordResult(bank, about, question, outcome, { at: Date.now() - 60_000 + i, attempt: `seed${i}` }));
  localStorage.setItem(BANK_KEY, JSON.stringify(bank));
  localStorage.removeItem(PRACTICE_KEY);
  return reloadPractice(page);
}
const RECURSION_ABOUT = { course: "CS 124", topic: "recursion", subject: "" };

test("practice tab: Worth revisiting names a topic with a missed question under the set, and Practise starts it with that question back", () => onPracticeTab(async (page) => {
  await missBaseCases(page);
  assert(!revisitBox(page), "the topic being practised is not suggested");
  type(page, "#practice-adjust-topic", "sorting");
  fakeServer(page, { body: { set: NEXT_SET } });
  await clickIn(bar(page), "Start a new set");
  await until(() => revisitBox(page), "Worth revisiting");
  const box = revisitBox(page);
  assert(box.compareDocumentPosition($(page, ".practice-set")) & page.Node.DOCUMENT_POSITION_PRECEDING, "with a set open it sits under the questions");
  assert(/Worth revisiting/.test(box.textContent) && /recursion/i.test(box.textContent) && /CS 124/.test(box.textContent) && /Base cases/.test(box.textContent), `names the topic, its class and the idea: ${box.textContent}`);
  assert(!/\bdue\b|overdue|late|behind|days?\b|\d+ (questions?|ideas?)/i.test(box.textContent), `no dates, schedule words or counts: ${box.textContent}`);
  assert(box.getAttribute("data-kind") === "practice", "in the practice colour");
  readable(page);
  const server = fakeServer(page, { body: { set: NEXT_SET } });
  await clickIn(box, "Practise");
  await until(() => server.calls.length === 1 && reviewCards(page).length === 1, "a set on recursion");
  assert(server.calls[0].request.topic === "recursion" && server.calls[0].request.course === "CS 124" && server.calls[0].request.count === 4, `one press starts a set on that topic, fitted by step A: ${JSON.stringify(server.calls[0].request)}`);
  assert($(page, "#practice-adjust-topic").value === "recursion", "the bar shows the topic now practised");
}));

test("practice tab: with no set open, Worth revisiting sits above the form", () => onPracticeTab(async (page) => {
  const fresh = await withBank(page, [[RECURSION_ABOUT, SET.questions[0], "missed"]]);
  const box = revisitBox(fresh);
  assert(box && box.compareDocumentPosition($(fresh, ".practice-form")) & fresh.Node.DOCUMENT_POSITION_FOLLOWING, "above the form");
  readable(fresh);
}));

test("practice tab: Worth revisiting does not show at all when nothing is ready to come back", () => onPracticeTab(async (page) => {
  const fresh = await withBank(page, [[RECURSION_ABOUT, SET.questions[0], "right"]]);
  assert(!revisitBox(fresh) && !$(fresh, ".practice-revisit")?.textContent.trim(), "no box and no empty message");
}));

test("practice tab: a switch hides Worth revisiting, and the choice is remembered", () => onPracticeTab(async (page) => {
  const fresh = await withBank(page, [[RECURSION_ABOUT, SET.questions[0], "missed"]]);
  assert(revisitBox(fresh) && revisitSwitch(fresh)?.checked, "on at first");
  revisitSwitch(fresh).click();
  await settle();
  assert(!revisitBox(fresh), "hidden at once");
  const again = await reloadPractice(fresh);
  assert(!revisitSwitch(again).checked && !revisitBox(again), "still hidden after a reload");
}));
