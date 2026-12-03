// Weak spots in guided sessions (PLAN.md, AI practice step 2c-2, part C, 2026-11-29). The student asked that the app
// note weak areas on its own and adjust what each feature gives, with no extra effort from them, while they keep the
// freedom to study what they choose. So when a guided session starts, plain code (no AI request):
//  - picks the topic practised most recently that has weak ideas, one in the quiz's subject area when one was given
//    (a subject area with nothing practised in it picks nothing, so ideas from another class are never named);
//  - names that topic's weakest ideas (up to 3, from the question bank) on the one step per method where the student
//    chooses or works on material, with a sentence saying how that method would use them.
// The session saves which topic it chose (session.focus, { course, topic, subject } or null), and the student can
// change it, choose none, or turn it off for all sessions (the practice form's `guide` switch, on unless turned off).
// The ideas are read from the bank each time a step is drawn, so they follow the latest practice.
import { topicEntryOf, topicLabelOf, topicStanding } from "./question-bank.js";
import { listOf, weakIdeasOf } from "./weak-spots.js";

export { weakIdeasOf };

// Which step of each method names the weak ideas, and how. `say(one)` finishes the note: `one` is true when there is a
// single idea, so the sentence can say "this idea" and "it". Try First and Problem First are left out: both are for
// material not studied yet, and weak ideas come from material already practised.
const FOCUS = {
  "active-recall": { step: "choose", say: (one) => `If your material covers ${one ? "it" : "them"}, build today’s chunk around ${one ? "this idea" : "one of these"}.` },
  "spaced-repetition": { step: "gather", say: (one) => `Put ${one ? "it" : "them"} on cards first, so ${one ? "it gets" : "they get"} the most reviews.` },
  "dual-coding": { step: "pick", say: (one) => `If ${one ? "it is" : "one of these is"} a process, a sequence or parts of a whole, make ${one ? "it" : "that one"} your topic.` },
  feynman: { step: "name", say: (one) => `Try ${one ? "this idea" : "one of these"} as your concept: the places your explanation stalls may show why the answers went wrong.` },
  "elaborative-interrogation": { step: "pick", say: (one) => `Take your first facts from ${one ? "this idea" : "these ideas"}, and ask why each one is true.` },
  "self-explanation": { step: "gather", say: (one) => `Choose a worked solution or passage on ${one ? "this idea" : "one of these"}.` },
  sq3r: { step: "question", say: (one) => `Where the chapter covers ${one ? "it" : "them"}, turn ${one ? "it" : "each one"} into a question too.` },
  interleaving: { step: "choose", say: (one) => (one
    ? "Put problems on this idea in the mix, especially if you confuse it with another topic."
    : "Put problems on these ideas in the mix, especially any two you tend to confuse.") },
  pomodoro: { step: "set-up", say: (one) => `A round on ${one ? "this idea" : "one of these"} would be a good use of the time.` },
  "distributed-practice": { step: "list", say: (one) => `Put ${one ? "it" : "them"} on your list and give ${one ? "it" : "them"} an early session, so ${one ? "it gets" : "they get"} the most revisits.` },
  "worked-examples": { step: "collect", say: (one) => `Pick a problem type that tests ${one ? "this idea" : "one of these"}.` },
};

/** The step id that names weak ideas, per method id. */
export const FOCUS_STEPS = Object.fromEntries(Object.entries(FOCUS).map(([methodId, { step }]) => [methodId, step]));

/** Whether a method has a step that names weak ideas. */
export const hasFocusStep = (methodId) => Boolean(FOCUS[methodId]);

/**
 * The practised topics that have weak ideas, most recently practised first: each
 * { about: { course, topic, subject }, name (its header), course }.
 */
export function focusTopics(bank) {
  return Object.values(bank?.topics ?? {})
    .map((entry) => ({ entry, standing: topicStanding(bank, entry) }))
    .filter(({ entry }) => weakIdeasOf(bank, entry).length > 0)
    .sort((a, b) => b.standing.lastPracticed - a.standing.lastPracticed)
    .map(({ entry }) => ({ about: { course: entry.course, topic: entry.topic, subject: entry.subject ?? "" }, name: topicLabelOf(entry), course: entry.course }));
}

/**
 * The topic a new session names weak ideas from: the latest one with weak ideas, in the subject area `subject` when
 * one is given (not "other"); null if there is none.
 */
export function pickFocus(bank, subject) {
  const topics = focusTopics(bank);
  const given = subject && subject !== "other";
  const match = given ? topics.find((topic) => topic.about.subject === subject) : topics[0];
  return match ? { ...match.about } : null;
}

/** "Recursion (CS 124)": how the session names a topic, or "" when the bank no longer has it. */
export function focusName(bank, about) {
  const entry = about ? topicEntryOf(bank, about) : null;
  if (!entry) return "";
  return entry.course ? `${topicLabelOf(entry)} (${entry.course})` : topicLabelOf(entry);
}

/**
 * The note for one step of a session fitted to `about`: { heading, text }, or null when this is not the method's
 * focus step or the topic has no weak ideas left.
 */
export function focusNote(bank, about, methodId, stepId) {
  const focus = FOCUS[methodId];
  if (!about || !focus || focus.step !== stepId) return null;
  const ideas = weakIdeasOf(bank, about);
  if (ideas.length === 0) return null;
  const named = listOf(ideas.map((idea) => `${idea.idea} (${idea.right} of ${idea.answered} right)`));
  return {
    heading: `From your practice on ${focusName(bank, about)}`,
    text: `${ideas.length === 1 ? "Your weakest idea there" : "Your weakest ideas there"}: ${named}. ${focus.say(ideas.length === 1)}`,
  };
}
