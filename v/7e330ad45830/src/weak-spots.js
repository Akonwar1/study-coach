// Weak spots handled automatically (PLAN.md, AI practice step 2c-2, part A, 2026-11-29). The student asked that the
// app note weak areas on its own, with no extra effort from them, while they keep "freedom in what / how they choose
// to study or practice". So when a set is asked for on a topic already practised, plain code (no AI request):
//  - brings back questions from the bank to try again: a miss or a partly right answer right away, a right answer
//    after 1, 3, 7 and then 16 days (the gaps of the app's Spaced Repetition method), each right answer in a row
//    pushing it further out. A question missed again after coming back is not repeated word for word; its idea gets
//    a new question instead. At most half the set comes back, so new material keeps arriving.
//  - aims the new questions at the weakest ideas (up to 3 that are not yet Solid), sent with the question request.
//  - says what it did in one plain line (fitNote), with no dates or schedule words, since the student did not want
//    scheduling to add pressure.
// The student's own choices always win: a typed focus or pasted notes switch all of it off for that set, a chosen
// level or kinds limit what comes back, and two switches (form.review, form.aim) turn each part off for good.
//
// Part B, "Worth revisiting" (worthRevisiting): up to 3 other topics with questions ready to come back, or an idea
// missed again after coming back (which step A aims new questions at), each named with the ideas worth another look.
// Shown quietly on the Practice tab, with no dates, counts or schedule words, and nothing at all when none qualify.
import { questionKey, topicEntryOf, topicLabelOf, topicStanding } from "./question-bank.js";

/** Days before a question answered right comes back, by how many right answers in a row it has had (1, 2, 3, 4+). */
export const REVIEW_DAYS = [1, 3, 7, 16];
// How many weak ideas a request names at most.
const WEAK_IDEAS = 3;
const DAY = 86_400_000;
// "After 3 days" means about 3 days: an answer given an hour later in the day than now still counts.
const SLACK = 3_600_000;

const isRight = (result) => result.outcome === "right";
const byTime = (results) => [...results].sort((a, b) => a.at - b.at);
const plural = (n, word) => `${n} ${n === 1 ? word : `${word}s`}`;

/**
 * Whether a kept question should come back now, and how urgently: { missed, overdue } or null. A question whose last
 * two answers were both not right is left for its idea to get a new question instead.
 */
function dueness(kept, now) {
  const results = byTime(kept.results);
  const last = results.at(-1);
  if (!last) return null;
  if (!isRight(last)) {
    const before = results.at(-2);
    return before && !isRight(before) ? null : { missed: true, overdue: now - last.at };
  }
  let streak = 0;
  while (streak < results.length && isRight(results[results.length - 1 - streak])) streak += 1;
  const wait = REVIEW_DAYS[Math.min(streak, REVIEW_DAYS.length) - 1] * DAY;
  return now - last.at >= wait - SLACK ? { missed: false, overdue: (now - last.at) / wait } : null;
}

/** The questions to bring back: misses first, then the longest-waiting right answers, one per idea before a second. */
function reviewPicks(entry, form, limit, exclude, now) {
  const skip = new Set(exclude.map(questionKey));
  const candidates = entry.questions
    .filter((kept) => form.kinds.includes(kept.question.kind) && !skip.has(kept.key))
    .filter((kept) => form.difficulty === "mixed" || kept.question.level === form.difficulty)
    .map((kept) => ({ kept, due: dueness(kept, now) }))
    .filter(({ due }) => due)
    .sort((a, b) => Number(b.due.missed) - Number(a.due.missed) || b.due.overdue - a.due.overdue);
  const picked = [];
  // Round by round, at most one question per idea in each, so the set is not one idea over and over.
  while (picked.length < limit && candidates.length > 0) {
    const round = new Set();
    for (const candidate of [...candidates]) {
      const idea = String(candidate.kept.question.concept ?? "").toLowerCase();
      if (picked.length >= limit || round.has(idea)) continue;
      round.add(idea);
      picked.push(candidate);
      candidates.splice(candidates.indexOf(candidate), 1);
    }
  }
  return picked;
}

/**
 * The weakest ideas on the topic `about` names: up to 3 not yet Solid, weakest first, each
 * { idea, right, answered, level }. Used to aim new questions (step A) and named in guided sessions (part C).
 */
export function weakIdeasOf(bank, about) {
  return (topicStanding(bank, about)?.ideas ?? [])
    .filter((idea) => idea.level.id !== "solid" && idea.concept !== "Other questions")
    .slice(0, WEAK_IDEAS)
    .map((idea) => ({ idea: idea.concept, right: idea.right, answered: idea.right + idea.close + idea.missed, level: idea.level.id }));
}

/**
 * How a set asked for with `form` ({ course, topic, focus, material, kinds, count, difficulty, review, aim }) should
 * be fitted to the student's weak spots. `exclude` lists questions already in the set. Returns
 * { review: [question], missedBack, weakIdeas: [{ idea, right, answered, level }], newCount, skipped }, where
 * `newCount` is how many new questions to ask the AI for and `skipped` is "focus" or "notes" when the student's own
 * choice switched the fitting off for a topic that had something to fit (else null).
 */
export function fitSet(bank, form, now = Date.now(), { exclude = [] } = {}) {
  const none = { review: [], missedBack: 0, weakIdeas: [], newCount: form.count, skipped: null };
  const entry = topicEntryOf(bank, form);
  if (!entry) return none;
  const picks = form.review === false ? [] : reviewPicks(entry, form, Math.floor(form.count / 2), exclude, now);
  const weakIdeas = form.aim === false ? [] : weakIdeasOf(bank, form);
  const skipped = String(form.focus ?? "").trim() ? "focus" : String(form.material ?? "").trim() ? "notes" : null;
  if (picks.length === 0 && weakIdeas.length === 0) return none;
  if (skipped) return { ...none, skipped };
  return {
    review: picks.map(({ kept }) => ({ ...kept.question })),
    missedBack: picks.filter(({ due }) => due.missed).length,
    weakIdeas,
    newCount: form.count - picks.length,
    skipped: null,
  };
}

/** "A, B and C" */
export const listOf = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** One plain line saying what was fitted and why, or "" when nothing was. No dates or schedule words. */
export function fitNote(fit) {
  if (fit.skipped === "focus") return "Following your focus, so nothing was brought back or aimed at your weak ideas.";
  if (fit.skipped === "notes") return "Following your notes, so nothing was brought back or aimed at your weak ideas.";
  const parts = [];
  const back = fit.review.length;
  if (back > 0) {
    if (fit.missedBack === back) parts.push(`${plural(back, "question")} you missed came back`);
    else if (fit.missedBack === 0) parts.push(`${plural(back, "question")} came back for review`);
    else parts.push(`${plural(back, "question")} came back for review (${fit.missedBack} you missed)`);
  }
  if (fit.weakIdeas.length > 0) {
    const ideas = listOf(fit.weakIdeas.map((idea) => `${idea.idea} (${idea.right} of ${idea.answered} right)`));
    parts.push(`${back > 0 ? "new ones" : "New questions"} lean toward ${ideas}`);
  }
  if (parts.length === 0) return "";
  const line = parts.join(" · ");
  return `${line[0].toUpperCase()}${line.slice(1)}.`;
}

/** The kept question's readiness for "Worth revisiting": due to come back, or missed twice in a row (its idea is aimed at). */
function readiness(kept, now) {
  const due = dueness(kept, now);
  if (due) return due;
  const last = byTime(kept.results).at(-1);
  return last && !isRight(last) ? { missed: true, overdue: now - last.at } : null;
}

/**
 * Up to 3 topics worth another look, not counting the one `current` ({ course, topic }) names: each with questions
 * ready to come back (see dueness) or an idea missed again after coming back. Topics with misses come first. Each is
 * { about: { course, topic, subject } as typed, name (its header), course, ideas: up to 3 idea names, misses first }.
 */
export function worthRevisiting(bank, current, now = Date.now()) {
  const skip = current ? topicEntryOf(bank, current) : null;
  const topics = [];
  for (const entry of Object.values(bank.topics)) {
    if (entry === skip) continue;
    const ready = entry.questions
      .map((kept) => ({ kept, ready: readiness(kept, now) }))
      .filter(({ ready }) => ready)
      .sort((a, b) => Number(b.ready.missed) - Number(a.ready.missed) || b.ready.overdue - a.ready.overdue);
    if (ready.length === 0) continue;
    const ideas = new Map();
    for (const { kept } of ready) {
      const name = String(kept.question.concept ?? "").trim();
      if (name && !ideas.has(name.toLowerCase())) ideas.set(name.toLowerCase(), name);
    }
    const topic = { about: { course: entry.course, topic: entry.topic, subject: entry.subject ?? "" }, name: topicLabelOf(entry), course: entry.course, ideas: [...ideas.values()].slice(0, WEAK_IDEAS) };
    topics.push({ topic, ...ready[0].ready }); // the most pressing question decides the topic's place
  }
  return topics
    .sort((a, b) => Number(b.missed) - Number(a.missed) || b.overdue - a.overdue)
    .slice(0, 3)
    .map(({ topic }) => topic);
}
