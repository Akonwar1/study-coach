// What the Practice tab keeps in the browser (src/storage.js): the form, the current set and the answers so far, which
// view is open and Your stats' filters, and how to read it back safely. The screen itself is src/practice-view.js.
import { cleanPracticeRequest, PRACTICE_KINDS, PRACTICE_LIMITS, validatePracticeSet } from "./practice.js";
import { cleanStatsFilters } from "./stats-view.js";
import { loadPracticeState } from "./storage.js";

// `review`, `aim`, `revisit` and `guide` are the weak-spot switches, on unless the student turns them off (2c-2).
// `guide` is read by guided sessions (src/session-focus.js), which name weak ideas in their steps while it is on.
export const DEFAULT_FORM = { course: "", subject: "", topic: "", material: "", focus: "", kinds: ["multiple-choice", "short-answer"], count: 5, difficulty: "mixed", review: true, aim: true, revisit: true, guide: true };

// Per question: the choice picked, or for a written answer what is typed, whether it has been checked and shown,
// the text that was checked (so an edit can be spotted), the student's mark, and the AI's feedback with the text it
// was about. Older saved progress lacks the last two; `?? ""` / `?? null` in src/practice-view.js and src/practice-question.js treat that as "not yet". Once the
// question is in the bank, its slot also holds `attempt` (names this answer, so a changed mark replaces its result)
// `about` (the class, topic and subject it is filed under) and `level` (the level the set was asked at). A question
// brought back from the bank to review has `review: true` in its slot, so its card says why it is there.
export const blankProgress = (set) => set.questions.map(() => ({ picked: null, typed: "", revealed: false, checkedTyped: null, grade: null, feedback: null }));
// A set that has been added to can hold more questions, and more kinds, than its last request asked for, so a saved
// set is checked against these looser limits. Its questions keep the levels they were saved with, whatever level the
// last request asked for, so it is checked as "A mix".
export const SAVED_SET_LIMITS = { kinds: PRACTICE_KINDS.map((kind) => kind.id), count: PRACTICE_LIMITS.maxSet, difficulty: "mixed" };

/** The saved state if it still makes sense (a set that passes the check, one answer slot per question), else a fresh one. */
export function restore(initialSubject) {
  const saved = loadPracticeState();
  // Which view is open, whether How you're doing is folded, and Your stats' filters: kept even without a set.
  const views = {
    view: saved?.view === "stats" || saved?.view === "standing" ? "stats" : "practise", // "standing" was its first name
    standingOpen: saved?.standingOpen !== false,
    statsFilters: cleanStatsFilters(saved?.statsFilters),
  };
  const fresh = { form: { ...DEFAULT_FORM, subject: initialSubject ?? "" }, set: null, progress: [], batches: [], lastRequest: null, formOpen: true, fitNote: "", ...views };
  if (!saved || typeof saved !== "object") return fresh;
  const form = { ...fresh.form, ...(saved.form ?? {}) };
  const request = cleanPracticeRequest(saved.lastRequest ?? {});
  const checked = request.ok && saved.set ? validatePracticeSet(saved.set, { ...request.request, ...SAVED_SET_LIMITS }) : { ok: false };
  if (!checked.ok || !Array.isArray(saved.progress) || saved.progress.length !== checked.set.questions.length) return { ...fresh, form };
  const size = checked.set.questions.length;
  const batches = Array.isArray(saved.batches)
    ? saved.batches.filter((batch) => Number.isInteger(batch?.from) && batch.from >= 0 && batch.from < size && typeof batch.label === "string")
    : [];
  // The settings start folded once there is a set; they open from the adjust bar.
  const fitLine = typeof saved.fitNote === "string" ? saved.fitNote : "";
  return { form, set: checked.set, progress: saved.progress, batches, lastRequest: request.request, formOpen: false, fitNote: fitLine, ...views };
}
