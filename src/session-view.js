import { button, el } from "./dom.js";
import { describeFit } from "./library.js";
import { formatClock, goToStep, isTimerRunning, pauseTimer, previousStep, remainingMs, resetTimer, skipStep, startTimer, stepRemainingMs } from "./session.js";
import { renderIcon } from "./icons.js";
import { renderAdjustedNotes } from "./plan-view.js";
import { playChime, primeSound } from "./sound.js";
import { loadChime, saveChime } from "./storage.js";
import { sideCard, withSide } from "./side-layout.js";
import { renderStepStrip, renderVisual } from "./visuals.js";

const APP_TITLE = "Study Coach";
const MINUTE_MS = 60_000;
let tickHandle = null;
// Which panels are open, remembered between steps so reading the method's description is not undone by moving on.
const openPanels = { about: false, steps: false };
// Whether the list under the practice line's Change button is open, kept while the screen redraws.
let focusChoicesOpen = false;

/** Stops the clock; call whenever the session screen is replaced. */
export function stopTicking() {
  clearInterval(tickHandle);
  tickHandle = null;
  document.title = APP_TITLE;
}

function panel(name, title, children) {
  const node = el("details", { className: `session-panel ${name}` }, [el("summary", { text: title }), ...children]);
  node.open = openPanels[name];
  node.addEventListener("toggle", () => { openPanels[name] = node.open; });
  return node;
}

function renderAboutPanel(method, onReadMore) {
  const fit = describeFit(method);
  return panel("about", "About this method", [
    el("p", { className: "panel-lead", text: method.tagline }),
    el("h4", { className: "panel-heading", text: "What it is" }),
    el("p", { text: method.def }),
    el("h4", { className: "panel-heading", text: "In plain terms" }),
    el("p", { text: method.why.intuition }),
    el("h4", { className: "panel-heading", text: "What the research says" }),
    el("p", { text: method.why.science }),
    el("p", { className: "library-fit" }, [el("strong", { text: "Helps when: " }), fit.struggle]),
    el("p", { className: "library-fit" }, [el("strong", { text: "Suits: " }), fit.material]),
    ...(onReadMore ? [button(`Read the full page on ${method.name}`, { onClick: onReadMore })] : []),
  ]);
}

const STATUS_LABEL = { done: "Done", skipped: "Skipped", todo: "" };

/** Every step of the session with its minutes and whether it is done, skipped or the current one; a press opens that step. */
function renderStepList(steps, session, onPick) {
  const items = steps.map((step, index) => {
    const isCurrent = index === session.stepIndex;
    const status = isCurrent ? "You are here" : STATUS_LABEL[session.statuses[index]];
    const row = el("button", {
      className: `step-row${isCurrent ? " current" : ""}`,
      attrs: { type: "button", ...(isCurrent ? { "aria-current": "step" } : {}) },
    }, [
      el("span", { className: "step-row-title", text: `${index + 1}. ${step.title}` }),
      el("span", { className: "step-row-meta", text: [step.minutes > 0 ? `${step.minutes} min` : "no timer", status].filter(Boolean).join(" · ") }),
    ]);
    row.addEventListener("click", () => onPick(index));
    return el("li", {}, [row]);
  });
  return el("ol", { className: "step-list" }, items);
}



/** A two-step "are you sure" for ending the session early, so one stray tap cannot end it. */
function renderFinishEarly(onFinishEarly) {
  const ask = el("button", { className: "link-btn", text: "Finish early", attrs: { type: "button" } });
  const confirm = el("div", { className: "confirm-row", attrs: { hidden: "" } }, [
    el("span", { text: "End this session now?" }),
    button("Yes, finish", { onClick: onFinishEarly }),
  ]);
  const keep = button("Keep going", {
    onClick: () => {
      confirm.hidden = true;
      ask.hidden = false;
    },
  });
  confirm.append(keep);
  ask.addEventListener("click", () => {
    ask.hidden = true;
    confirm.hidden = false;
  });
  return [ask, confirm];
}

/**
 * The quiet line under the progress line naming the practised topic the session is fitted to (weak spots, part C),
 * with Change opening a short list: each practised topic with weak ideas, none for this session, or off for all.
 * `focus` = { name ("" when none is chosen), current (the chosen topic's index in topics, or -1), topics: [label],
 * onPick(index or null), onTurnOff() }.
 */
function renderFocusLine(focus) {
  const toggle = button(focus.name ? "Change" : "Choose", { onClick: () => { focusChoicesOpen = !focusChoicesOpen; draw(); } });
  toggle.classList.add("session-focus-change");
  const line = el("div", { className: "session-focus", attrs: { "data-kind": "practice" } });
  const pick = (action) => { focusChoicesOpen = false; action(); };
  const choice = (label, onClick, pressed = false) => {
    const node = button(label, { onClick });
    node.setAttribute("aria-pressed", String(pressed));
    return node;
  };
  function draw() {
    toggle.setAttribute("aria-expanded", String(focusChoicesOpen));
    line.replaceChildren(
      el("p", { className: "session-focus-what" }, [
        renderIcon("review"),
        el("span", { text: focus.name ? `Fitted to your practice on ${focus.name}` : "Not fitted to a topic you’ve practised" }),
        toggle,
      ]),
      ...(focusChoicesOpen ? [el("div", { className: "session-focus-choices", attrs: { role: "group", "aria-label": "Fit this session to" } }, [
        ...focus.topics.map((label, index) => choice(label, () => pick(() => focus.onPick(index)), index === focus.current)),
        choice("None for this session", () => pick(() => focus.onPick(null)), !focus.name),
        choice("Turn off for all sessions", () => pick(focus.onTurnOff)),
      ])] : []),
    );
  }
  draw();
  return line;
}

/** The box naming the weak ideas on a method's focus step: note = { heading, text }. */
function renderFocusNote(note) {
  return el("div", { className: "step-note practice-focus", attrs: { "data-kind": "practice" } }, [
    el("p", { className: "mindset-label" }, [renderIcon("review"), note.heading]),
    el("p", { text: note.text }),
  ]);
}

/**
 * Shows one step of a guided session and returns the screen's element.
 * The steps come from the session's own plan (see plan.js), already tailored to the student's subject and answers.
 * onUpdate(session) is called with every change so the caller can save and redraw;
 * onNext() moves on (the caller decides when the session is finished); onFinishEarly() ends it now;
 * onReadMore() (optional) opens the method's in-depth page; onLeave() goes home with the session saved.
 * focus (optional, see renderFocusLine) fits the session to a practised topic; focus.note(stepId) is the weak-ideas
 * box for a step, or null.
 * wide: the window has room for a side column (see side-layout.js), which then holds the timer and the steps;
 * otherwise they sit in the page as a timer block and an "All steps" panel.
 */
export function renderSession({ method, subject, subjectLabel, session, focus = null, onUpdate, onNext, onFinishEarly, onReadMore, onLeave, wide = false }) {
  stopTicking();
  const now = Date.now();
  const steps = session.plan.steps;
  const step = steps[session.stepIndex];
  const visual = step.visual ? renderVisual(step.visual, { subject }) : null;
  const fractions = steps.map((s, index) => {
    const left = stepRemainingMs(session, index, now);
    return left === null ? 0 : 1 - left / (s.minutes * MINUTE_MS);
  });
  const goTo = (index) => onUpdate(goToStep(session, index, Date.now()));
  const strip = renderStepStrip(steps, session.stepIndex, { statuses: session.statuses, fractions, onPick: goTo });
  const isLastStep = session.stepIndex === steps.length - 1;
  const focusNote = focus?.note(step.id) ?? null;

  const clock = el("p", { className: "clock", attrs: { role: "timer" } });
  const status = el("p", { className: "clock-status" });
  const toggle = button("", {
    primary: true,
    onClick: () => {
      const clicked = Date.now();
      if (!isTimerRunning(session) && loadChime()) primeSound(); // sound is only allowed after a press
      onUpdate(isTimerRunning(session) ? pauseTimer(session, clicked) : startTimer(session, clicked));
    },
  });
  const reset = el("button", { className: "link-btn compact", text: "Reset timer", attrs: { type: "button" } });
  reset.addEventListener("click", () => onUpdate(resetTimer(session)));
  const chimeBox = el("input", { className: "chime-switch", attrs: { type: "checkbox" } });
  chimeBox.checked = loadChime();
  chimeBox.addEventListener("change", () => saveChime(chimeBox.checked));
  const chimeSwitch = el("label", { className: "chime-label" }, [chimeBox, "Chime when time’s up"]);

  // The chime plays only when the clock is seen reaching 0:00 here, never for a step that was already over when drawn.
  let counting = isTimerRunning(session) && remainingMs(session, now) > 0;
  function refreshTimer() {
    const left = remainingMs(session, Date.now());
    const full = step.minutes * MINUTE_MS;
    clock.textContent = formatClock(left);
    const finished = left === 0;
    if (finished && counting && loadChime()) playChime();
    counting = !finished && isTimerRunning(session);
    const fraction = 1 - left / full;
    strip.update(fraction);
    visual?.update?.(fraction);
    const running = isTimerRunning(session) && !finished;
    clock.classList.toggle("running", running);
    clock.classList.toggle("finished", finished);
    toggle.hidden = finished;
    reset.hidden = left === full;
    toggle.textContent = running ? "Pause timer" : left < full ? "Resume timer" : "Start timer";
    status.textContent = finished ? "Time’s up. Move on when you’re ready." : running ? "" : "Timer paused. Press start when you begin this step.";
    document.title = finished ? `Time’s up · ${APP_TITLE}` : APP_TITLE;
  }

  const hasTimer = session.timers[session.stepIndex] !== null;
  const timerParts = [clock, status, toggle, reset, chimeSwitch];
  if (hasTimer) {
    refreshTimer();
    tickHandle = setInterval(refreshTimer, 500);
  }

  const back = button("Back", { disabled: session.stepIndex === 0, onClick: () => onUpdate(previousStep(session, Date.now())) });
  const next = button(isLastStep ? "Finish session" : "Next step", { primary: true, onClick: onNext });
  const skip = el("button", { className: "link-btn", text: "Skip this step", attrs: { type: "button" } });
  skip.addEventListener("click", () => onUpdate(skipStep(session, Date.now())));
  const leave = el("button", { className: "link-btn", text: "Pause and exit (you can resume later)", attrs: { type: "button" } });
  leave.addEventListener("click", onLeave);

  const progress = el("p", { className: "progress", text: `${method.name}${subjectLabel ? ` for ${subjectLabel}` : ""} · step ${session.stepIndex + 1} of ${steps.length}` });
  const stepContent = [
    el("h2", { text: step.title }),
    ...renderAdjustedNotes(step),
    ...(visual ? [el("div", { className: "visual-wrap" }, [visual.node])] : []),
    el("p", { className: "instruction", text: step.instruction }),
    ...(focusNote ? [renderFocusNote(focusNote)] : []),
    ...(step.mindset ? [el("div", { className: "step-note mindset" }, [el("p", { className: "mindset-label", text: "How to think about it" }), el("p", { text: step.mindset })])] : []),
    ...(step.example ? [el("p", { className: "step-note example", text: `Example: ${step.example}` })] : []),
    ...(step.tip ? [el("p", { className: "step-note tip", text: `Tip: ${step.tip}` })] : []),
  ];
  const ending = [
    el("div", { className: "nav-row" }, [back, next]),
    el("div", { className: "session-exits" }, [...(isLastStep ? [] : [skip]), ...renderFinishEarly(onFinishEarly), leave]),
  ];

  if (wide) {
    // Only what is used while working through a step goes to the side, and it stays in view: the timer and the steps.
    // About and the practice line stay in the page, so the timer is the first thing in the side column (2026-11-30).
    return el("section", { className: "session" }, [withSide([
      progress,
      ...(focus ? [renderFocusLine(focus)] : []),
      strip.node,
      el("div", { className: "session-panels" }, [renderAboutPanel(method, onReadMore)]),
      ...stepContent,
      ...ending,
    ], {
      label: `${method.name} session`,
      keep: [...(hasTimer ? [sideCard("coach", "Timer", timerParts, "side-timer")] : []), sideCard("coach", "Steps", [renderStepList(steps, session, goTo)], "side-steps")],
    })]);
  }

  return el("section", { className: "session" }, [
    progress,
    ...(focus ? [renderFocusLine(focus)] : []),
    strip.node,
    el("div", { className: "session-panels" }, [renderAboutPanel(method, onReadMore), panel("steps", "All steps", [renderStepList(steps, session, goTo)])]),
    ...stepContent,
    ...(hasTimer ? [el("div", { className: "timer-block" }, timerParts)] : []),
    ...ending,
  ]);
}
