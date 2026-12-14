// History: what a session logs, the totals, streak and charts, and the History screen.
import { renderHistoryScreen } from "../src/history-view.js";
import { buildEntry, byMethod, bySubject, cleanEntries, formatMinutes, groupByDay, loggingThreshold, minutesPerDay, monthCells, parseGoalHours, shouldLogStopped, startOfWeek, streakDays, summarize, timerProgressMinutes } from "../src/history.js";
import { METHODS } from "../src/methods.js";
import { goToStep, nextStep, pauseTimer, skipStep, startSession, startTimer } from "../src/session.js";
import { assert, test } from "./harness.js";
import { MIN, recall } from "./helpers.js";

const DAY = 24 * 60 * MIN;

const NOON = new Date(2026, 9, 14, 12, 0, 0).getTime(); // Wednesday 14 October 2026

const entry = (daysBack, minutes, extra = {}) =>
  ({ methodId: "feynman", methodName: "Feynman Technique", subject: "science", startedAt: NOON - daysBack * DAY - minutes * MIN, completedAt: NOON - daysBack * DAY, minutes, ...extra });

const pomodoro = METHODS.find((m) => m.id === "pomodoro");

test("a stopped session is only logged once enough of the method's timer is done", () => {
  const threshold = loggingThreshold(pomodoro.session);
  assert(threshold > 3 && threshold < 30, `odd Pomodoro threshold ${threshold}`);
  // Pomodoro: step 1 has no timer, step 2 is the 25-minute focus block.
  const session = goToStep(startSession(pomodoro, 0, "other"), 1, 0);
  assert(!shouldLogStopped(session, 5 * MIN), "an untouched focus timer should not count");
  const halfway = pauseTimer(startTimer(session, 0), 15 * MIN);
  assert(timerProgressMinutes(halfway, 0) === 15, "15 of 25 focus minutes done");
  assert(shouldLogStopped(halfway, 0), "15 minutes of focus should count");
});

test("progress counts time run on any step, whichever order they were done in, and skipped untouched steps count nothing", () => {
  const focus = startTimer(goToStep(startSession(pomodoro, 0), 1, 0), 0);
  const jumped = goToStep(pauseTimer(focus, 10 * MIN), 3, 10 * MIN); // 10 min of focus, then on to the check-in
  assert(timerProgressMinutes(jumped, 99 * MIN) === 10, "time on a step we left should still count");
  const skipped = skipStep(jumped, 10 * MIN);
  assert(timerProgressMinutes(skipped, 99 * MIN) === 10, "skipping an untimed step adds nothing");
});

test("long methods need more progress than short ones before a stopped session counts", () => {
  const sq3r = METHODS.find((m) => m.id === "sq3r");
  const distributed = METHODS.find((m) => m.id === "distributed-practice");
  assert(loggingThreshold(sq3r.session) > loggingThreshold(distributed.session), "threshold should scale with the method");
});

test("entries record whether the session was finished, with steps and subject", () => {
  const session = { ...nextStep(startSession(recall, 0, "language"), 0), startedAt: 0 };
  const stopped = buildEntry({ method: recall, session, now: 10 * MIN, completed: false });
  assert(stopped.completed === false && stopped.stepsDone === 1 && stopped.totalSteps === recall.session.length, "stopped entry fields");
  assert(stopped.subject === "language" && stopped.minutes >= 1, "stopped entry subject or minutes");
  const finished = buildEntry({ method: recall, session, now: 500 * 60 * MIN, completed: true });
  assert(finished.completed === true && finished.stepsDone === recall.session.length, "finished entry fields");
  assert(finished.minutes <= 2 * 20, `a session left overnight should be capped, got ${finished.minutes}`);
});

test("totals, this week and the streak add up", () => {
  const entries = [entry(0, 30), entry(1, 20), entry(2, 10, { completed: false }), entry(5, 60)];
  const stats = summarize(entries, NOON);
  assert(stats.totalMinutes === 120 && stats.sessions === 4 && stats.finishedSessions === 3, JSON.stringify(stats));
  assert(stats.weekMinutes === 60, `Mon-Wed should be 60, got ${stats.weekMinutes}`);
  assert(stats.streak === 3, `streak should be 3, got ${stats.streak}`);
  assert(new Date(startOfWeek(NOON)).getDay() === 1, "the week should start on Monday");
});

test("a streak survives a day with no session yet today, but not a gap", () => {
  assert(streakDays([entry(1, 15), entry(2, 15)], NOON) === 2, "should count back from yesterday");
  assert(streakDays([entry(2, 15), entry(3, 15)], NOON) === 0, "a missed day ends the streak");
  assert(streakDays([], NOON) === 0, "no sessions, no streak");
});

test("the daily chart covers the last N days and sums sessions on the same day", () => {
  const days = minutesPerDay([entry(0, 30), entry(0, 15), entry(3, 20)], 14, NOON);
  assert(days.length === 14 && days[13].isToday && !days[0].isToday, "wrong day range");
  assert(days[13].minutes === 45 && days[10].minutes === 20 && days[12].minutes === 0, `got ${days.map((d) => d.minutes)}`);
});

test("breakdowns rank methods and subjects by minutes", () => {
  const entries = [entry(0, 10), entry(1, 40, { methodId: "pomodoro", methodName: "Pomodoro Technique", subject: "programming" }), entry(2, 15)];
  assert(byMethod(entries)[0].label === "Pomodoro Technique" && byMethod(entries)[1].sessions === 2, "method ranking");
  assert(bySubject(entries)[0].label.startsWith("Programming"), "subject ranking");
  const old = [{ methodName: "Active Recall", minutes: 20, completedAt: NOON }];
  assert(bySubject(old)[0].label === "Not recorded", "entries from before subjects need a label");
});

test("weekly goal text must be a sensible number of hours", () => {
  assert(parseGoalHours("5") === 300 && parseGoalHours(" 2.5 ") === 150, "valid goals");
  for (const bad of ["", "abc", "0", "-3", "101", "NaN"]) assert(parseGoalHours(bad) === null, `accepted "${bad}"`);
});

test("corrupted history entries are ignored and minutes read well", () => {
  const cleaned = cleanEntries([entry(0, 10), null, { methodName: "x", minutes: "lots", completedAt: 1 }, "text", { minutes: 5 }]);
  assert(cleaned.length === 1, `kept ${cleaned.length}`);
  assert(cleanEntries(undefined).length === 0, "non-list input");
  assert(formatMinutes(45) === "45 min" && formatMinutes(60) === "1 h" && formatMinutes(125) === "2 h 05 min", "minute formatting");
});

const noop = () => {};

/** What the History screen needs besides its entries and selection: a fixed day, no goal, and handlers that do nothing. */
const historyScreenBase = {
  now: NOON, goalMinutes: null, goalError: "", shownMonth: null,
  handlers: { onSetGoal: noop, onClearGoal: noop, onAskDelete: noop, onCancelDelete: noop, onConfirmDelete: noop, onPickDay: noop, onShowMonth: noop, onGoCoach: noop },
};

test("the history screen shows an empty state, stopped sessions, and asks before deleting", () => {
  const base = { ...historyScreenBase, selectedKey: null };
  const empty = renderHistoryScreen({ ...base, entries: [], pendingDeleteKey: null });
  assert(empty.textContent.includes("No sessions yet"), "empty state missing");
  const entries = [entry(0, 30), entry(1, 12, { completed: false, stepsDone: 2, totalSteps: 6 })];
  const sameDay = [entries[0], { ...entries[1], completedAt: entries[0].completedAt - MIN }];
  const screen = renderHistoryScreen({ ...base, entries: sameDay, pendingDeleteKey: null });
  assert(screen.textContent.includes("Stopped at step 3 of 6") && screen.textContent.includes("Finished"), "log badges missing");
  assert(![...screen.querySelectorAll("button")].some((b) => b.textContent === "Yes, delete"), "should not ask before Delete is pressed");
  const key = `${entries[0].startedAt}-${entries[0].completedAt}`;
  const asking = renderHistoryScreen({ ...base, entries, pendingDeleteKey: key });
  assert([...asking.querySelectorAll("button")].filter((b) => b.textContent === "Yes, delete").length === 1, "should ask once for the chosen entry");
});

test("sessions group by day and a month lays out Monday-first", () => {
  const byDay = groupByDay([entry(0, 30), entry(0, 15), entry(3, 20)]);
  assert(byDay.size === 2 && byDay.get("2026-10-14").minutes === 45 && byDay.get("2026-10-14").entries.length === 2, "grouping");
  const october = monthCells(2026, 9); // 1 October 2026 is a Thursday
  assert(october.slice(0, 3).every((cell) => cell === null) && october[3].day === 1 && october[3].key === "2026-10-01", "leading blanks");
  assert(october.length === 3 + 31 && october.at(-1).key === "2026-10-31", "length of month");
  assert(monthCells(2026, 5)[0].day === 1, "June 2026 starts on a Monday, so no blanks");
});

test("the history screen shows the selected day's sessions, and the chart labels every day", () => {
  const entries = [entry(0, 30), entry(3, 20, { methodName: "Pomodoro Technique" })];
  const base = { ...historyScreenBase, entries, pendingDeleteKey: null };
  const latest = renderHistoryScreen({ ...base, selectedKey: null });
  assert(latest.querySelector(".day-panel").textContent.includes("Feynman Technique"), "the latest day should be selected by default");
  const older = renderHistoryScreen({ ...base, selectedKey: "2026-10-11" });
  assert(older.querySelector(".day-panel").textContent.includes("Pomodoro Technique") && !older.querySelector(".day-panel").textContent.includes("Feynman"), "picking an older day");
  const quiet = renderHistoryScreen({ ...base, selectedKey: "2026-10-09" });
  assert(quiet.querySelector(".day-panel").textContent.includes("No sessions logged"), "empty day message");
  const labels = [...latest.querySelectorAll(".chart-weekday")].map((node) => node.textContent);
  assert(labels.length === 14 && labels.every((text) => text.length >= 3), `weekday labels should be names, got ${labels}`);
});
