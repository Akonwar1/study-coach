import { button, el } from "./dom.js";
import { GOAL_RANGE_TEXT, buildEntry, cleanEntries, loggingThreshold, parseGoalHours, shouldLogStopped } from "./history.js";
import { renderHistoryScreen } from "./history-view.js";
import { renderMethodPage } from "./method-page.js";
import { METHOD_PAGES, hasMethodPage } from "./method-pages.js";
import { renderEvidenceBadge, renderEvidencePanel, renderEvidenceTag } from "./evidence-view.js";
import { evidenceFor } from "./evidence-strength.js";
import { renderIcon } from "./icons.js";
import { drawMastheadScene } from "./masthead-art.js";
import { playEntrance } from "./motion.js";
import { startSky } from "./sky.js";
import { setUpThemeSwitch } from "./theme.js";
import { describeAnswers, describeSituation, explainRecommendation } from "./explain.js";
import { FILTER_GROUPS, NO_FILTERS, describeFit, filterMethods, hasActiveFilters } from "./library.js";
import { METHODS } from "./methods.js";
import { makePlan, personalizableQuestions } from "./plan.js";
import { renderPersonalizer } from "./personalize-view.js";
import { renderPlanPreview } from "./plan-view.js";
import { createPracticeScreen, guideSwitchOn, setGuideSwitch } from "./practice-view.js";
import { cleanBank, topicEntryOf } from "./question-bank.js";
import { ALL_QUESTIONS, SUBJECT_QUESTION } from "./questions.js";
import { recommend, validateAnswers } from "./recommend.js";
import { isComplete, isResumable, nextStep, pauseTimer, startSession, upgradeSession } from "./session.js";
import { focusName, focusNote, focusTopics, hasFocusStep, pickFocus } from "./session-focus.js";
import { renderSession, stopTicking } from "./session-view.js";
import { WIDE_QUERY, isWide } from "./side-layout.js";
import {
  addHistoryEntry, clearActiveSession, deleteHistoryEntry, loadActiveSession, loadHistory, loadQuestionBank, loadWeeklyGoal, saveActiveSession, saveWeeklyGoal,
} from "./storage.js";

const main = document.getElementById("main");
const methodById = (id) => METHODS.find((m) => m.id === id);

const VIEWS = ["coach", "library", "history", "practice"];
const METHOD_ROUTE = "#method/";

/** The method whose page the address asks for (#method/<id>), or null. */
function routeMethodId() {
  const id = location.hash.startsWith(METHOD_ROUTE) ? location.hash.slice(METHOD_ROUTE.length) : "";
  return hasMethodPage(id) ? id : null;
}

let view = VIEWS.find((id) => location.hash === `#${id}`) ?? "coach";
let methodPageId = routeMethodId(); // the method page on screen, or null
if (methodPageId) view = "library"; // a shared link opens the page with the library tab highlighted
let pageOpenedInApp = false; // true when we pushed the page ourselves, so Back can use the browser's history
let libraryFilters = { ...NO_FILTERS };
let answers = {};
let stepIndex = 0; // which question we're on; ALL_QUESTIONS.length means "show results"
let errorMessage = "";
let activeSession = null; // the guided session on screen, or null
let finishedEntry = null; // the session just ended, for the "well done" screen
let finishedThreshold = 0; // the timer minutes that session needed to be logged when ended early
let finishedLogged = false; // whether finishedEntry was added to the history (an early finish only is if enough was done)
let saveFailed = false;
let goalError = "";
let pendingDeleteKey = null; // the history entry waiting for "Yes, delete"
let selectedDayKey = null; // the day shown in the history tab; null means the day of the latest session
let shownMonth = null; // { year, month } shown in the history calendar; null follows the selected day
let keepScroll = false; // set by changes made in place (delete, goal, calendar) so the page does not jump to the top

function show(...nodes) {
  main.replaceChildren(...nodes);
  if (!keepScroll) {
    window.scrollTo({ top: 0 });
    playEntrance(main); // a new screen: its numbers count up and its bars grow in, once
  }
  keepScroll = false;
}

/** Redraws the current screen without scrolling to the top, for changes the student made in place. */
function refresh() {
  keepScroll = true;
  render();
}

// ---------- home: questions, resume banner, recent sessions ----------

function savedSession() {
  const stored = loadActiveSession();
  const session = upgradeSession(methodById(stored?.methodId), stored);
  return isResumable(session, METHODS) ? session : null;
}

function renderResumeBanner(session) {
  const method = methodById(session.methodId);
  return el("div", { className: "banner" }, [
    el("p", { className: "banner-title", text: `Session in progress: ${method.name}` }),
    el("p", { className: "banner-detail", text: `You were on step ${session.stepIndex + 1} of ${session.plan.steps.length}.` }),
    el("div", { className: "banner-actions" }, [
      button("Resume", { primary: true, onClick: () => openSession(session) }),
      button("Discard", {
        onClick: () => {
          logStoppedSession(session);
          clearActiveSession();
          render();
        },
      }),
    ]),
  ]);
}

function renderHistory() {
  const history = loadHistory();
  if (history.length === 0) return null;
  const rows = history.slice(0, 5).map((entry) =>
    el("li", {}, [
      el("span", { className: "history-method", text: entry.methodName }),
      el("span", { className: "history-meta", text: `${new Date(entry.completedAt).toLocaleDateString()} · ${entry.minutes} min${entry.completed === false ? " · stopped early" : ""}` }),
    ]),
  );
  return el("section", { className: "history" }, [
    el("h3", { text: "Recent sessions" }),
    el("ul", { className: "history-list" }, rows),
  ]);
}

function renderQuestion() {
  const question = ALL_QUESTIONS[stepIndex];
  const isLast = stepIndex === ALL_QUESTIONS.length - 1;
  const selected = answers[question.id];

  const options = question.options.map((option) => {
    const choice = el("button", {
      className: "option",
      attrs: { type: "button", "aria-pressed": String(selected === option.id) },
    }, [
      el("span", { className: "option-label", text: option.label }),
      ...(option.hint ? [el("span", { className: "option-hint", text: option.hint })] : []),
    ]);
    choice.addEventListener("click", () => {
      answers[question.id] = option.id;
      errorMessage = "";
      refresh(); // stay where you are: the Next button is just below the options
    });
    return choice;
  });

  const back = button("Back", {
    disabled: stepIndex === 0,
    onClick: () => {
      stepIndex -= 1;
      errorMessage = "";
      render();
    },
  });

  const next = button(isLast ? "Get my recommendation" : "Next", {
    primary: true,
    onClick: () => {
      if (!selected) {
        errorMessage = "Please choose an answer to continue.";
      } else if (isLast) {
        errorMessage = validateAnswers(answers) ?? "";
        if (!errorMessage) stepIndex = ALL_QUESTIONS.length;
      } else {
        stepIndex += 1;
        errorMessage = "";
      }
      render();
    },
  });

  const resumable = stepIndex === 0 ? savedSession() : null;
  const history = stepIndex === 0 ? renderHistory() : null;

  show(
    ...(resumable ? [renderResumeBanner(resumable)] : []),
    el("section", { className: "question", attrs: { "data-kind": question.id } }, [
      el("p", { className: "progress", text: `Question ${stepIndex + 1} of ${ALL_QUESTIONS.length}` }),
      el("div", { className: "progress-bar" }, [
        el("span", { attrs: { style: `width:${((stepIndex + 1) / ALL_QUESTIONS.length) * 100}%` } }),
      ]),
      el("div", { className: "question-head" }, [renderIcon(question.id), el("h2", { text: question.prompt })]),
      el("div", { className: "options", attrs: { role: "group", "aria-label": question.prompt } }, options),
      ...(errorMessage ? [el("p", { className: "error", text: errorMessage, attrs: { role: "alert" } })] : []),
      el("div", { className: "nav-row" }, [back, next]),
    ]),
    ...(history ? [history] : []),
  );
}

// ---------- results ----------

function renderHowTo(method) {
  return [
    el("h4", { className: "steps-title", text: "How to do it" }),
    el("ol", { className: "steps" }, method.steps.map((step) => el("li", { text: step }))),
    el("p", { className: "evidence", text: method.evidence }),
  ];
}

/** The method's description, steps and source, folded away so a card can be scanned before it is read. */
function renderHowItWorks(method) {
  return el("details", { className: "how-it-works" }, [
    el("summary", { text: "How it works" }),
    el("p", { text: method.def }),
    el("ol", { className: "steps" }, method.steps.map((step) => el("li", { text: step }))),
    el("p", { className: "evidence", text: method.evidence }),
  ]);
}

/** The evidence rating tag with its one-line note, or nothing for a method without a rating. */
function evidenceTag(method) {
  const tag = renderEvidenceTag(method.id);
  return tag ? [tag] : [];
}

/** A "Read the full story" button if this method has an in-depth page, otherwise nothing. */
function readMoreLink(method) {
  return hasMethodPage(method.id) ? [button("Read the full story", { onClick: () => openMethodPage(method.id) })] : [];
}

/** One labelled row: which part of your situation, what you answered, and what this method does for it. */
function renderWhyRow({ kind, question, answer, text }, extras = []) {
  return el("li", { className: "why-row", attrs: { "data-kind": question } }, [
    renderIcon(question),
    el("div", { className: "why-kind" }, [
      el("span", { className: "why-category", text: kind }),
      ...(typeof answer === "string" ? [el("strong", { className: "why-answer", text: answer })] : [answer]),
    ]),
    el("div", {}, [el("p", { className: "why-text", text }), ...extras]),
  ]);
}

/** The "how well proven" row: the rating, what the research shows, and what to keep in mind. */
function renderProvenRow(method) {
  const evidence = evidenceFor(method.id);
  if (!evidence) return [];
  const row = { kind: "How well proven", question: "proven", answer: renderEvidenceBadge(method.id), text: evidence.backed };
  return [renderWhyRow(row, [el("p", { className: "why-caution", text: `Worth knowing: ${evidence.note.text}` })])];
}

function renderResultCard(result, rank, results) {
  const { method } = result;
  const isTop = rank === 0;
  const explanation = explainRecommendation(answers, result, rank, results[0]);
  const startAction = button("Start guided session", { primary: true, onClick: () => beginSession(method, answers) });

  return el("article", { className: `result-card${isTop ? " top" : ""}` }, [
    el("p", { className: "badge", text: isTop ? "Start with this" : "Also worth trying" }),
    el("h3", { text: method.name }),
    el("p", { className: "method-tagline", text: method.tagline }),
    el("span", { className: "duration", text: `about ${method.minutes} min per session` }),
    ...(explanation.comparison ? [el("p", { className: "comparison", text: explanation.comparison })] : []),
    el("section", { className: "why-this-fits" }, [
      el("h4", { text: "Why this fits you" }),
      el("ul", { className: "why-rows" }, [...explanation.rows.map((row) => renderWhyRow(row)), ...renderProvenRow(method)]),
    ]),
    renderPlanPreview(method, makePlan(method, answers)),
    renderHowItWorks(method),
    el("div", { className: "card-action" }, [startAction, ...readMoreLink(method)]),
  ]);
}

/** What the student answered and what is going on, said once for every recommendation below it. */
function renderSituation() {
  const { said, diagnosis, timeline } = describeSituation(answers);
  return el("section", { className: "situation" }, [
    el("h2", { text: "Your situation" }),
    el("ul", { className: "answer-chips" }, describeAnswers(answers).map(({ id, answer }) => el("li", { text: answer, attrs: { "data-kind": id } }))),
    el("p", { className: "said", text: said }),
    el("p", { text: diagnosis }),
    ...(timeline ? [el("p", { className: "situation-deadline", text: timeline })] : []),
  ]);
}

function renderResults() {
  show(
    el("p", { className: "results-intro", text: "Based on your answers, here is where I’d start." }),
    renderSituation(),
    ...recommend(answers).map(renderResultCard),
    el("div", { className: "nav-row" }, [
      button("Change my answers", {
        onClick: () => {
          stepIndex = 0;
          render();
        },
      }),
      button("Start over", {
        primary: true,
        onClick: () => {
          answers = {};
          stepIndex = 0;
          render();
        },
      }),
    ]),
  );
}

// ---------- guided session ----------

/** Logs a session that is being abandoned, but only if enough of it was done to count as study. */
function logStoppedSession(session) {
  const method = methodById(session.methodId);
  const now = Date.now();
  if (shouldLogStopped(session, now)) addHistoryEntry(buildEntry({ method, session, now, completed: false }));
}

/** Starts a guided session. `situation` is what the plan is tailored to: the quiz answers, or just a subject when there are none. */
function beginSession(method, situation = { subject: answers.subject }) {
  if (methodPageId) {
    // Starting from a method page: leave the page for good, so exiting the session lands on the tab, not the page.
    methodPageId = null;
    history.replaceState(null, "", view === "coach" ? location.pathname + location.search : `#${view}`);
  }
  const replaced = savedSession(); // starting fresh replaces a session that was left unfinished
  if (replaced) logStoppedSession(replaced);
  const session = startSession(method, Date.now(), situation.subject, makePlan(method, situation));
  // Weak spots, part C: the practised topic whose weak ideas the session names, picked with nothing to press.
  session.focus = hasFocusStep(method.id) ? pickFocus(cleanBank(loadQuestionBank()), situation.subject) : null;
  openSession(session);
}

function openSession(session) {
  activeSession = session;
  saveFailed = !saveActiveSession(session);
  render();
}

/** Saves and redraws. Changes on the same step (timer buttons) keep the scroll position; moving to another step goes to the top. */
function updateSession(session) {
  keepScroll = session.stepIndex === activeSession.stepIndex;
  openSession(session);
}

function advanceSession() {
  const method = methodById(activeSession.methodId);
  const moved = nextStep(activeSession, Date.now());
  if (isComplete(moved)) finishSession(method, moved, true);
  else updateSession(moved);
}

/** Ends the session. An early finish is added to the history only if enough of the timers were done (see shouldLogStopped). */
function finishSession(method, session, completed) {
  const now = Date.now();
  finishedEntry = buildEntry({ method, session, now, completed });
  finishedLogged = completed || shouldLogStopped(session, now);
  finishedThreshold = loggingThreshold(session.plan.steps);
  saveFailed = finishedLogged ? !addHistoryEntry(finishedEntry) : false;
  clearActiveSession();
  activeSession = null;
  render();
}

function leaveSession() {
  activeSession = null;
  stepIndex = 0;
  render();
}

/** Opens a method's page from inside a session: the timer is paused and saved, and Back returns to the session. */
function readMoreFromSession(methodId) {
  saveActiveSession(pauseTimer(activeSession, Date.now()));
  openMethodPage(methodId, { fromSession: true });
}

/**
 * What the session screen needs to fit the session to a practised topic (see renderFocusLine in session-view.js), or
 * null when the switch is off, the method has no step for it, or nothing practised has weak ideas. Read fresh from
 * the bank on every redraw, so the ideas follow the latest practice.
 */
function sessionFocus(method) {
  if (!hasFocusStep(method.id) || !guideSwitchOn()) return null;
  const bank = cleanBank(loadQuestionBank());
  const topics = focusTopics(bank);
  if (topics.length === 0) return null;
  const about = activeSession.focus && typeof activeSession.focus.course === "string" && typeof activeSession.focus.topic === "string" ? activeSession.focus : null;
  const chosen = about ? topicEntryOf(bank, about) : null;
  return {
    name: focusName(bank, about),
    current: topics.findIndex((topic) => topicEntryOf(bank, topic.about) === chosen),
    topics: topics.map((topic) => (topic.course ? `${topic.name} (${topic.course})` : topic.name)),
    note: (stepId) => focusNote(bank, about, method.id, stepId),
    onPick: (index) => updateSession({ ...activeSession, focus: index === null ? null : topics[index].about }),
    onTurnOff: () => { setGuideSwitch(false); updateSession(activeSession); },
  };
}

function renderSessionScreen() {
  const method = methodById(activeSession.methodId);
  const subject = SUBJECT_QUESTION.options.find((option) => option.id === activeSession.subject);
  const screen = renderSession({
    method,
    subject: activeSession.subject,
    subjectLabel: subject && subject.id !== "other" ? subject.label : "",
    session: activeSession,
    focus: sessionFocus(method),
    onUpdate: updateSession,
    onNext: advanceSession,
    onFinishEarly: () => finishSession(method, activeSession, false),
    onReadMore: hasMethodPage(method.id) ? () => readMoreFromSession(method.id) : undefined,
    onLeave: leaveSession,
    wide: isWide(),
  });
  show(
    ...(saveFailed ? [el("p", { className: "error", text: "This browser couldn’t save your progress, so closing the tab will lose this session." })] : []),
    screen,
  );
}

function describeEnding(entry) {
  if (entry.completed !== false) {
    return { badge: "Session complete", heading: `Nice work. You finished ${entry.methodName}.`, saved: "Saved to your recent sessions." };
  }
  const saved = finishedLogged
    ? "Saved to your history as stopped early."
    : `Not added to your history: it logs an early finish once about ${finishedThreshold} minutes of timers are done.`;
  return { badge: "Session ended", heading: `You ended ${entry.methodName} early.`, saved };
}

function renderDone() {
  const entry = finishedEntry;
  const ending = describeEnding(entry);
  show(
    el("section", { className: "done" }, [
      el("div", { className: "done-head" }, [
        el("span", { className: "done-icon" }, [renderIcon("done")]),
        el("p", { className: "badge", text: ending.badge }),
      ]),
      el("h2", { text: ending.heading }),
      el("p", { text: `That took about ${entry.minutes} minute${entry.minutes === 1 ? "" : "s"}.` }),
      el("p", {
        className: saveFailed ? "error" : "saved-note",
        text: saveFailed ? "This browser couldn’t save the session to your history." : ending.saved,
      }),
      el("div", { className: "nav-row" }, [
        button("Study again", {
          onClick: () => {
            finishedEntry = null;
            stepIndex = 0;
            render();
          },
        }),
      ]),
    ]),
  );
}

// ---------- method library ----------

function renderFilterSelect(group) {
  const id = `filter-${group.id}`;
  const select = el("select", { attrs: { id } }, [
    el("option", { text: "Any", attrs: { value: "" } }),
    ...group.options.map((option) => el("option", { text: option.label, attrs: { value: option.id } })),
  ]);
  select.value = libraryFilters[group.id];
  select.addEventListener("change", () => {
    libraryFilters = { ...libraryFilters, [group.id]: select.value };
    render();
  });
  return el("div", { className: "filter-field", attrs: { "data-kind": group.id } }, [
    el("label", { attrs: { for: id } }, [renderIcon(group.id), group.prompt]),
    select,
  ]);
}

function renderSubjectPicker() {
  const select = el("select", { attrs: { id: "library-subject" } }, SUBJECT_QUESTION.options.map((option) =>
    el("option", { text: option.label, attrs: { value: option.id } }),
  ));
  select.value = answers.subject ?? "other";
  select.addEventListener("change", () => {
    answers.subject = select.value;
  });
  return el("div", { className: "filter-field", attrs: { "data-kind": "subject" } }, [
    el("label", { attrs: { for: "library-subject" } }, [renderIcon("subject"), "Subject for guided sessions"]),
    select,
  ]);
}

const personalizing = new Map(); // method id -> the personalizing panel's state, kept so redrawing the library does not lose it

/** The panel's state for a method, started from the quiz answers it can use and started over if those answers change. */
function personalizingState(method) {
  const seed = Object.fromEntries(personalizableQuestions(method).filter((id) => answers[id]).map((id) => [id, answers[id]]));
  const seededFrom = JSON.stringify(seed);
  let state = personalizing.get(method.id);
  if (state?.seededFrom !== seededFrom) {
    state = { choices: seed, fromQuiz: Object.keys(seed).length > 0, seededFrom };
    personalizing.set(method.id, state);
  }
  return state;
}

/** The optional “fit it to my situation” offer for a method the student picked themselves, or nothing if it cannot adjust. */
function personalizer(method) {
  const panel = renderPersonalizer({
    method,
    state: personalizingState(method),
    getSituation: () => ({ subject: answers.subject }),
    onStart: (situation) => beginSession(method, situation),
  });
  return panel ? [panel] : [];
}

/** Pressing a card's tag shows only methods with it; pressing the chosen tag again shows them all. */
function chooseTag(tag) {
  libraryFilters = { ...libraryFilters, tag: libraryFilters.tag === tag ? "" : tag };
  render();
}

function renderTagFilter(tag, kind) {
  const chosen = libraryFilters.tag === tag;
  const press = el("button", {
    className: `tag tag-filter ${kind}`,
    text: tag,
    attrs: { type: "button", "aria-pressed": String(chosen), title: chosen ? "Show every method" : `Show only methods tagged ${tag}` },
  });
  press.addEventListener("click", () => chooseTag(tag));
  return el("li", {}, [press]);
}

function renderLibraryCard(method) {
  const fit = describeFit(method);
  return el("article", { className: "library-card", attrs: { "data-rating": evidenceFor(method.id)?.rating ?? "Unrated" } }, [
    el("div", { className: "library-card-head" }, [
      el("h3", { text: method.name }),
      el("span", { className: "duration", text: `~${method.minutes} min` }),
    ]),
    el("p", { className: "method-tagline", text: method.tagline }),
    el("ul", { className: "tags", attrs: { "aria-label": "Tags" } }, [
      ...method.tags.helps.map((tag) => renderTagFilter(tag, "helps")),
      ...method.tags.how.map((tag) => renderTagFilter(tag, "how")),
    ]),
    ...evidenceTag(method),
    el("details", {}, [
      el("summary", { text: "Details and steps" }),
      el("p", { text: method.def }),
      el("p", { className: "library-fit" }, [el("strong", { text: "Helps when: " }), fit.struggle]),
      el("p", { className: "library-fit" }, [el("strong", { text: "Suits: " }), fit.material]),
      ...renderHowTo(method),
    ]),
    ...personalizer(method),
    el("div", { className: "library-card-actions" }, [
      button("Start guided session", { primary: true, onClick: () => beginSession(method) }),
      ...readMoreLink(method),
    ]),
  ]);
}

/** The chosen tag, by the count, with a cross that clears it. */
function renderTagChip(tag) {
  const chip = el("button", { className: "tag-chip", attrs: { type: "button", "aria-label": `Stop showing only methods tagged ${tag}` } }, [
    el("span", { text: `Tagged ${tag}` }),
    el("span", { className: "tag-chip-x", text: "×", attrs: { "aria-hidden": "true" } }),
  ]);
  chip.addEventListener("click", () => chooseTag(tag));
  return chip;
}

function renderLibrary() {
  const matches = filterMethods(METHODS, libraryFilters);
  const clear = button("Clear filters", {
    onClick: () => {
      libraryFilters = { ...NO_FILTERS };
      render();
    },
  });
  const cards = matches.length
    ? el("div", { className: "library-grid" }, matches.map(renderLibraryCard))
    : el("p", { className: "empty", text: "No methods match all of those filters. Try choosing “Any” for one of them." });

  show(
    el("section", { className: "library" }, [
      el("h2", { text: "Method library" }),
      el("div", { className: "library-filters" }, [...FILTER_GROUPS.map(renderFilterSelect), renderSubjectPicker()]),
      el("div", { className: "library-status" }, [
        el("p", { className: "library-count", text: `Showing ${matches.length} of ${METHODS.length} methods`, attrs: { role: "status" } }),
        ...(libraryFilters.tag ? [renderTagChip(libraryFilters.tag)] : []),
        ...(hasActiveFilters(libraryFilters) ? [clear] : []),
      ]),
      el("p", { className: "tag-key" }, [
        el("span", { className: "tag helps", text: "Filled" }), " tags: what it helps with. ",
        el("span", { className: "tag how", text: "Outlined" }), " tags: how it works. Press a tag to show only methods with it.",
      ]),
      renderEvidencePanel({ methods: METHODS, hasPage: hasMethodPage, onOpen: openMethodPage }),
      cards,
    ]),
  );
}

// ---------- practice tab ----------

let practiceScreen = null; // built once and kept, so what the student typed survives switching tabs

function renderPracticeTab() {
  practiceScreen ??= createPracticeScreen({ initialSubject: answers.subject });
  show(practiceScreen);
}

// ---------- history tab ----------

function renderHistoryTab() {
  const handlers = {
    onSetGoal(text) {
      const minutes = parseGoalHours(text);
      if (minutes === null) {
        goalError = `Enter a number of hours between ${GOAL_RANGE_TEXT}.`;
      } else {
        goalError = saveWeeklyGoal(minutes) ? "" : "This browser couldn’t save your goal.";
      }
      refresh();
    },
    onClearGoal() {
      goalError = saveWeeklyGoal(null) ? "" : "This browser couldn’t remove your goal.";
      refresh();
    },
    onAskDelete(key) {
      pendingDeleteKey = key;
      refresh();
    },
    onCancelDelete() {
      pendingDeleteKey = null;
      refresh();
    },
    onConfirmDelete(entry) {
      pendingDeleteKey = null;
      deleteHistoryEntry(entry);
      refresh();
    },
    onPickDay(key) {
      selectedDayKey = key;
      shownMonth = null;
      pendingDeleteKey = null;
      refresh();
    },
    onShowMonth(year, month) {
      const shown = new Date(year, month, 1); // month -1 or 12 rolls over into the neighbouring year
      shownMonth = { year: shown.getFullYear(), month: shown.getMonth() };
      refresh();
    },
    onGoCoach: () => switchView("coach"),
  };
  show(renderHistoryScreen({
    entries: cleanEntries(loadHistory()),
    now: Date.now(),
    goalMinutes: loadWeeklyGoal(),
    goalError,
    pendingDeleteKey,
    selectedKey: selectedDayKey,
    shownMonth,
    handlers,
  }));
}

// ---------- method pages ----------

function openMethodPage(methodId, { fromSession = false } = {}) {
  if (fromSession) history.replaceState({ inSession: true }, ""); // so the browser's Back button can return to the session
  history.pushState(null, "", `${METHOD_ROUTE}${methodId}`);
  pageOpenedInApp = true;
  methodPageId = methodId;
  activeSession = null;
  finishedEntry = null;
  render();
}

function leaveMethodPage() {
  if (pageOpenedInApp) history.back(); // the popstate handler redraws whatever we came from
  else switchView("library");
}

function renderMethodPageScreen() {
  const method = methodById(methodPageId);
  show(renderMethodPage({
    method,
    page: METHOD_PAGES[methodPageId],
    onBack: leaveMethodPage,
    onStart: () => beginSession(method),
    personalizer: personalizer(method),
    wide: isWide(),
    pastSessions: cleanEntries(loadHistory()).filter((entry) => entry.methodId === method.id),
  }));
}

// Screens with a side column redraw in place when the window crosses the width where the column appears.
window.matchMedia(WIDE_QUERY).addEventListener("change", () => { if (usesSideColumn()) refresh(); });

/** Whether the screen on show has a side column on a wide window: a method page or a guided session. */
const usesSideColumn = () => Boolean(activeSession) || (Boolean(methodPageId) && !finishedEntry);

window.addEventListener("popstate", (event) => {
  methodPageId = routeMethodId();
  if (!methodPageId) view = VIEWS.find((id) => location.hash === `#${id}`) ?? "coach";
  activeSession = null;
  finishedEntry = null;
  const saved = event.state?.inSession ? savedSession() : null;
  if (saved) openSession(saved);
  else render();
});

// ---------- tabs ----------

const TABS = [
  { id: "coach", label: "Coach me" },
  { id: "library", label: "Method library" },
  { id: "history", label: "History" },
  { id: "practice", label: "Practice" },
]; // each tab's colour is set by its id in styles.css

function switchView(next) {
  view = next;
  methodPageId = null;
  history.replaceState(null, "", next === "coach" ? location.pathname + location.search : `#${next}`);
  goalError = "";
  pendingDeleteKey = null;
  selectedDayKey = null;
  shownMonth = null;
  activeSession = null; // an in-progress session is already saved and can be resumed from the coach tab
  finishedEntry = null;
  render();
}

function renderTabs() {
  const tabs = TABS.map((tab) => {
    const node = el("button", {
      className: "tab",
      text: tab.label,
      attrs: { type: "button", "data-kind": tab.id, ...(view === tab.id ? { "aria-current": "page" } : {}) },
    });
    node.addEventListener("click", () => switchView(tab.id));
    return node;
  });
  document.getElementById("tabs").replaceChildren(...tabs);
}

function render() {
  stopTicking(); // only the session screen runs a clock, and it restarts its own
  renderTabs();
  drawMastheadScene(document.querySelector(".masthead-scene"), view); // a method page or session keeps its tab's scene
  document.querySelector(".app").classList.toggle("wide", view === "library" && !activeSession && !finishedEntry && !methodPageId);
  document.querySelector(".app").classList.toggle("with-side", usesSideColumn() && isWide());
  if (activeSession) renderSessionScreen();
  else if (finishedEntry) renderDone();
  else if (methodPageId) renderMethodPageScreen();
  else if (view === "library") renderLibrary();
  else if (view === "history") renderHistoryTab();
  else if (view === "practice") renderPracticeTab();
  else if (stepIndex >= ALL_QUESTIONS.length) renderResults();
  else renderQuestion();
}

setUpThemeSwitch(document.querySelector(".theme-switch"));
startSky(document.querySelector(".sky"));
render();
