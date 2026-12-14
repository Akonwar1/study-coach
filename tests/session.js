// Guided sessions: steps, timers, saving and resuming, step text for each subject, and the side column on wide screens.
import { METHODS } from "../src/methods.js";
import { SUBJECT_QUESTION } from "../src/questions.js";
import { elapsedMinutes, formatClock, goToStep, hasWalkthrough, isComplete, isResumable, isTimerRunning, nextStep, pauseTimer, previousStep, remainingMs, resetTimer, skipStep, startSession, startTimer, upgradeSession } from "../src/session.js";
import { renderSession, stopTicking } from "../src/session-view.js";
import { chimeLog } from "../src/sound.js";
import { loadChime, saveChime } from "../src/storage.js";
import { resolveSteps } from "../src/tailor.js";
import { assert, test } from "./harness.js";
import { inAppFrame, LAPTOP, MIN, readable, recall, settle, startSessionFrom, until, withCleanSession } from "./helpers.js";

// ---------- guided sessions ----------

test("every method with a walkthrough has titled steps and sane timers", () => {
  const guided = METHODS.filter(hasWalkthrough);
  assert(guided.length === METHODS.length, `only ${guided.length} of ${METHODS.length} methods have walkthroughs`);
  for (const method of guided) {
    for (const step of method.session) {
      assert(step.title && step.instruction, `${method.id} has an incomplete step`);
      assert(Number.isFinite(step.minutes) && step.minutes >= 0, `${method.id} has a bad timer`);
    }
  }
});

test("every method explains itself in plain terms and with the research, for the session's About panel", () => {
  for (const method of METHODS) {
    for (const field of ["intuition", "science"]) {
      const text = method.why?.[field];
      assert(typeof text === "string" && text.length > 150, `${method.id} needs a real why.${field}`);
    }
  }
});

test("each method's advertised minutes match the sum of its step timers", () => {
  for (const method of METHODS) {
    const total = method.session.reduce((sum, step) => sum + step.minutes, 0);
    assert(total === method.minutes, `${method.id} says ${method.minutes} min but its steps add up to ${total}`);
  }
});

// Recall's step 1 has no timer; step 2 has 5 minutes. These helpers move through it at a fixed clock.
const onStepTwo = () => nextStep(startSession(recall, 0), 0);

test("a new session starts on step 1 with a paused timer when the step has one", () => {
  const first = startSession(recall, 1000);
  assert(first.stepIndex === 0 && first.timers[0] === null, "step 1 of active recall has no timer");
  assert(first.timers.length === recall.session.length && first.statuses.every((status) => status === "todo"), "every step starts untouched");
  const second = onStepTwo();
  assert(remainingMs(second, 0) === 5 * MIN && !isTimerRunning(second), "step 2 should be a paused 5:00 timer");
});

test("a running timer counts down by wall-clock time", () => {
  const session = startTimer(onStepTwo(), 10_000);
  assert(isTimerRunning(session), "timer should be running");
  assert(remainingMs(session, 10_000 + 60_000) === 4 * MIN, "should have 4:00 left after one minute");
});

test("pausing freezes the remaining time and resuming continues from it", () => {
  let session = startTimer(onStepTwo(), 0);
  session = pauseTimer(session, 2 * MIN);
  assert(remainingMs(session, 99 * MIN) === 3 * MIN, "paused timer should not keep counting");
  session = startTimer(session, 100 * MIN);
  assert(remainingMs(session, 101 * MIN) === 2 * MIN, "should resume from 3:00");
});

test("a timer that ran out while the tab was closed shows zero, not a negative", () => {
  const session = startTimer(onStepTwo(), 0);
  assert(remainingMs(session, 60 * MIN) === 0, "expired timer should read 0");
});

test("next marks the step done, back works, and step 1 can't go back", () => {
  const start = startSession(recall, 0);
  assert(previousStep(start, 0) === start, "back from step 1 should do nothing");
  const stepTwo = startTimer(nextStep(start, 0), 0);
  const stepThree = nextStep(stepTwo, MIN);
  assert(!isTimerRunning(stepThree), "new step should not inherit a running timer");
  assert(stepThree.statuses[0] === "done" && stepThree.statuses[1] === "done" && stepThree.statuses[2] === "todo", `statuses ${stepThree.statuses}`);
  assert(previousStep(stepThree, MIN).stepIndex === 1, "back should return to step 2");
});

test("jumping away pauses the timer and coming back finds the time left", () => {
  let session = startTimer(onStepTwo(), 0);
  session = goToStep(session, 3, 2 * MIN);
  assert(session.stepIndex === 3 && !isTimerRunning(session), "arrived on step 4 with its own idle timer");
  assert(session.timers[1].endsAt === null && session.timers[1].remainingMs === 3 * MIN, "step 2 should be paused with 3:00 left");
  session = goToStep(session, 1, 50 * MIN);
  assert(remainingMs(session, 99 * MIN) === 3 * MIN, "step 2 still has 3:00 left, however long we were away");
  assert(session.statuses.join() === onStepTwo().statuses.join(), "jumping must not change any step's status");
});

test("jumping to a step that does not exist does nothing", () => {
  const session = onStepTwo();
  for (const index of [-1, recall.session.length, 1.5, NaN]) assert(goToStep(session, index, 0) === session, `moved to ${index}`);
});

test("skipping marks the step skipped, starting its timer later brings it back, and reset restores the full time", () => {
  let session = skipStep(nextStep(startSession(recall, 0), 0), 0);
  assert(session.stepIndex === 2 && session.statuses[1] === "skipped", `statuses ${session.statuses}`);
  session = startTimer(goToStep(session, 1, 0), 0);
  assert(session.statuses[1] === "todo", "a skipped step you start working on is no longer skipped");
  session = pauseTimer(session, 2 * MIN);
  assert(remainingMs(resetTimer(session), 99 * MIN) === 5 * MIN, "reset should give the full 5:00 back, paused");
});

test("going past the last step completes the session", () => {
  let session = startSession(recall, 0);
  for (let i = 0; i < recall.session.length; i += 1) {
    assert(!isComplete(session), `complete too early at step ${i + 1}`);
    session = nextStep(session, 0);
  }
  assert(isComplete(session), "should be complete after the last step");
});

test("elapsed time is at least one minute and rounds to the nearest minute", () => {
  assert(elapsedMinutes({ startedAt: 0 }, 5_000) === 1, "very short sessions count as 1 minute");
  assert(elapsedMinutes({ startedAt: 0 }, 21 * MIN + 20_000) === 21, "should round to 21");
});

test("a saved session survives JSON round-tripping and is resumable", () => {
  const session = startTimer(nextStep(startSession(recall, 5000), 5500), 6000);
  const restored = JSON.parse(JSON.stringify(session));
  assert(isResumable(restored, METHODS), "round-tripped session should be resumable");
  assert(remainingMs(restored, 6000 + MIN) === 4 * MIN, "timer should still be correct after restore");
});

test("corrupted or outdated saved sessions are not resumable", () => {
  const good = startSession(recall, 0);
  const bad = [
    null, "text", {}, { ...good, methodId: "no-such-method" },
    { ...good, stepIndex: 99 }, { ...good, stepIndex: -1 }, { ...good, stepIndex: 1.5 },
    { ...good, startedAt: "yesterday" },
    { ...good, timers: good.timers.map((timer, i) => (i === 1 ? { remainingMs: "soon", endsAt: null } : timer)) },
    { ...good, timers: good.timers.slice(1) }, { ...good, statuses: good.statuses.map(() => "finished") }, { ...good, statuses: undefined },
  ];
  for (const session of bad) assert(!isResumable(session, METHODS), `accepted ${JSON.stringify(session)}`);
});

test("a session saved with the old single timer is upgraded and keeps its place and time", () => {
  const old = { methodId: recall.id, subject: "science", startedAt: 0, stepIndex: 2, timer: { remainingMs: 3 * MIN, endsAt: null } };
  assert(!isResumable(old, METHODS), "the old shape should need upgrading first");
  const upgraded = upgradeSession(recall, old);
  assert(isResumable(upgraded, METHODS), "upgraded session should resume");
  assert(upgraded.stepIndex === 2 && remainingMs(upgraded, 0) === 3 * MIN, "place or time lost in the upgrade");
  assert(upgraded.statuses.join() === recall.session.map((step, i) => (i < 2 ? "done" : "todo")).join(), `statuses ${upgraded.statuses}`);
  assert(upgraded.timer === undefined, "old field should be gone");
  assert(upgradeSession(recall, upgraded) === upgraded, "an already-new session is left alone");
});

test("clock text is minutes:seconds", () => {
  assert(formatClock(25 * MIN) === "25:00", "25:00");
  assert(formatClock(65_000) === "1:05", "1:05");
  assert(formatClock(0) === "0:00", "0:00");
  assert(formatClock(59_100) === "1:00", "partial seconds round up");
});

// ---------- subject tailoring ----------
const selfExplanation = METHODS.find((m) => m.id === "self-explanation");

test("steps change with the subject, and unknown subjects get the default text", () => {
  const exampleFor = (subject) => resolveSteps(selfExplanation, subject)[2].example;
  assert(exampleFor("programming") !== exampleFor("humanities"), "programming and humanities share an example");
  assert(exampleFor("nonsense") === exampleFor("other"), "unknown subject should fall back to the default");
});

test("every subject resolves to plain text for every step of every method", () => {
  for (const method of METHODS.filter(hasWalkthrough)) {
    for (const subject of SUBJECT_QUESTION.options.map((o) => o.id)) {
      for (const step of resolveSteps(method, subject)) {
        for (const field of ["instruction", "mindset", "example", "tip"]) {
          assert(step[field] === undefined || typeof step[field] === "string" && step[field].length > 0,
            `${method.id}/${subject}: ${step.title} has a bad ${field}`);
        }
      }
    }
  }
});

test("every Active Recall step says how to think, and the recall step differs for maths and programming", () => {
  for (const subject of SUBJECT_QUESTION.options.map((o) => o.id)) {
    for (const step of resolveSteps(recall, subject)) {
      assert(step.mindset && step.mindset.length > 100, `${subject}: "${step.title}" has no real mindset note`);
    }
  }
  const recallStepMindset = (subject) => resolveSteps(recall, subject)[3].mindset;
  assert(recallStepMindset("quantitative") !== recallStepMindset("humanities"), "maths shares the default recall mindset");
  assert(recallStepMindset("programming") !== recallStepMindset("quantitative"), "programming shares the maths recall mindset");
});

test("a session remembers its subject and old saved sessions without one still resume", () => {
  assert(startSession(recall, 0, "science").subject === "science", "subject not stored");
  const { subject, ...old } = startSession(recall, 0);
  assert(isResumable(old, METHODS), "session saved before subjects existed was rejected");
});

// ---------- the side column on wide screens (visual refresh 4a, option E) ----------
// Only what is used while working through a step goes to the side, and it stays in view: the timer and the steps.
// About and the practice line stay in the page (with them in the side, the timer started below the window).

/** Draws one step of an Active Recall session (step 2 has a timer, step 1 has none) and stops its clock afterwards. */
function drawSession(stepIndex, extra = {}) {
  const session = goToStep(startSession(recall, 0), stepIndex, 0);
  const node = renderSession({ method: recall, subject: "science", subjectLabel: "", session, onUpdate() {}, onNext() {}, onFinishEarly() {}, onLeave() {}, onReadMore() {}, ...extra });
  stopTicking();
  return node;
}
const sideTitled = (node, title) => [...node.querySelectorAll(".side-card")].find((card) => card.querySelector("h3")?.textContent === title);

test("session, wide screen: the timer and then the steps stay in view in the side column; About and the practice line stay in the page", () => {
  let picked = null;
  const focus = { name: "Cell respiration", current: 0, topics: ["Cell respiration"], onPick() {}, onTurnOff() {}, note: () => null };
  const node = drawSession(1, { wide: true, focus, onUpdate: (session) => { picked = session.stepIndex; } });
  const column = node.querySelector(".side-layout > .side-column");
  const keep = column?.querySelector(":scope > .side-keep");
  assert(keep && column.firstElementChild === keep, "the side column should hold only the part that stays in view");
  const timer = sideTitled(keep, "Timer");
  assert(keep.firstElementChild === timer, "the timer should come first");
  assert(timer.querySelector("[role='timer']")?.textContent === "5:00", "the step's 5:00 timer should be in the side column");
  assert([...timer.querySelectorAll("button")].some((b) => b.textContent === "Start timer"), "Start timer belongs with the clock");
  const rows = sideTitled(keep, "Steps").querySelectorAll(".step-row");
  assert(rows.length === recall.session.length && rows[1].getAttribute("aria-current") === "step", "one row per step, with this one marked");
  rows[3].click();
  assert(picked === 3, "a step in the list should open that step");
  const main = node.querySelector(".side-main");
  assert(main.querySelector(".session-panel.about") && main.querySelector(".session-focus")?.textContent.includes("Cell respiration"), "About and the practice line stay in the page");
  assert(!main.querySelector(".session-panel.steps, .timer-block"), "the page should not repeat the timer or the steps");
  assert(main.querySelector("h2").textContent === recall.session[1].title, "the step itself stays in the main column");
});

test("session, wide screen: a step with no timer has no Timer card, and the steps still show", () => {
  const node = drawSession(0, { wide: true });
  assert(!sideTitled(node, "Timer") && sideTitled(node, "Steps"), "step 1 has no timer, but the steps still show");
});

test("session, narrow screen: no side column; the panels and the timer stay in the page as before", () => {
  const node = drawSession(1);
  assert(!node.querySelector(".side-layout, .side-card"), "a narrow screen should look as it did");
  assert(node.querySelector(".session-panels") && node.querySelector(".timer-block [role='timer']"), "the panels and the timer belong in the page");
});

test("session in a laptop window: the timer stays in view while you scroll, and narrowing the window puts it back in the page on the same step", () => withCleanSession(() => inAppFrame(async (page) => {
  await startSessionFrom(page);
  await clickNext(page);
  const doc = page.document;
  const keep = doc.querySelector(".side-keep");
  assert(keep?.querySelector("[role='timer']"), "the timer should be in the side column in a laptop window");
  assert(keep.getBoundingClientRect().left >= doc.querySelector(".side-main").getBoundingClientRect().right, "the side column sits right of the step");
  page.scrollTo(0, doc.querySelector(".side-layout").getBoundingClientRect().top + page.scrollY + 100);
  await settle();
  assert(Math.abs(keep.getBoundingClientRect().top - 16) <= 2, `the timer should stay 16 px from the top, got ${keep.getBoundingClientRect().top}`);
  const step = doc.querySelector(".session h2").textContent;
  page.frameElement.style.width = "800px";
  await until(() => doc.querySelector(".timer-block [role='timer']") && !doc.querySelector(".side-layout"), "the timer to move back into the page");
  assert(doc.querySelector(".session h2").textContent === step, "narrowing the window should keep the same step");
}, "./index.html", LAPTOP)));

test("session in a laptop window is readable: the side column's text has enough contrast", () => withCleanSession(() => inAppFrame(async (page) => {
  await startSessionFrom(page);
  await clickNext(page);
  assert(page.document.querySelector(".side-card"), "no side column to check");
  readable(page);
}, "./index.html", LAPTOP)));

async function clickNext(page) {
  [...page.document.querySelectorAll(".nav-row button")].find((b) => b.textContent === "Next step").click();
  await settle();
}

// ---------- a chime when a step's time is up (2026-12-01) ----------
// One soft chime when a running timer reaches 0:00 while the page is open, never for a step that was already over
// when drawn, and none when the switch by the timer is off (remembered in this browser).

/** Draws step 2 of Active Recall with its timer running and `leftMs` to go, waits `waitMs`, and returns how many chimes played. */
async function chimesWhileRunning(leftMs, waitMs) {
  const now = Date.now();
  const started = goToStep(startSession(recall, now), 1, now);
  const session = { ...started, timers: started.timers.map((timer, i) => (i === 1 ? { remainingMs: leftMs, endsAt: now + leftMs } : timer)) };
  const before = chimeLog.played;
  const node = renderSession({ method: recall, subject: "science", subjectLabel: "", session, onUpdate() {}, onNext() {}, onFinishEarly() {}, onLeave() {}, onReadMore() {} });
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  stopTicking();
  return { played: chimeLog.played - before, node };
}

const withChimeSetting = async (on, check) => {
  const was = loadChime();
  saveChime(on);
  try { await check(); } finally { saveChime(was); }
};

test("session: a running timer that reaches 0:00 plays one chime", () => withChimeSetting(true, async () => {
  const { played } = await chimesWhileRunning(300, 1300);
  assert(played === 1, `expected one chime, got ${played}`);
}));

test("session: a step already over when drawn plays no chime", () => withChimeSetting(true, async () => {
  const { played } = await chimesWhileRunning(0, 700);
  assert(played === 0, `expected none, got ${played}`);
}));

test("session: with the chime switched off, time running out is silent, and the switch by the timer says so", () => withChimeSetting(false, async () => {
  const { played, node } = await chimesWhileRunning(300, 1300);
  assert(played === 0, `expected none, got ${played}`);
  const box = node.querySelector(".timer-block input.chime-switch");
  assert(box && !box.checked, "the timer should have a chime switch, shown off");
  box.checked = true;
  box.dispatchEvent(new Event("change"));
  assert(loadChime() === true, "turning the switch on should be remembered");
}));
