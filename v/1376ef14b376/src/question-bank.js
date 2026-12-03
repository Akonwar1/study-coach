// The question bank: every practice question the student has been shown, kept in this browser and grouped by what is
// being studied (class + topic), with every result (right, close = a written answer marked Partly, missed). From it,
// plain code works out the standing: per idea (a question's `concept`), per topic, and per class or subject area.
// No AI request is involved (PLAN.md, AI practice step 2c-1). Your stats (src/practice-stats.js) and 2c-2 ("Practise my
// weak spots") build on these.
//
// The bank is a plain object so it can be saved as JSON (src/storage.js):
//   { version: 2, topics: { [topicKey]: { course, topic, aliases, label, broad, subject, categories: { [idea]: category }, questions: [
//       { key, question, addedAt, results: [{ outcome, at, attempt, level }] } ] } } }
// `attempt` names one answer slot in one set, so changing a mark replaces that result instead of adding another.
// `level` is the question's own level (a QUESTION_LEVELS id: the AI marks each question, 2c-1+++), or null if unknown.
// "A mix" is never a level: answers saved at it before 2026-11-29 were removed once (version 3, see cleanBank).
// An idea's broader category comes from `categories` (set when older ideas are grouped; keyed by the idea's name in
// lower case) or else from its questions' own `category`, written by the AI with them; "" means not grouped yet.
// `label` is the topic's short name: written by the AI with the first set that had one ("Federal Indian policy"), or
// given by the student with Rename topic, and shown as the topic's header instead of the wording typed in the form.
// Until there is one, the header is a short name made in plain code from the typed wording (topic-name.js).
// The same topic typed two ways becomes one topic (step 3, 2026-11-20; the student chose to join them "Everywhere", for
// good), but only when the meaning is the same: "If it is generally the same then 1 topic, otherwise if there is a
// distinction they should stay separate with names that make the difference clear." Each question request lists the
// class's other topic names (otherTopicNames) and the AI copies one only for the same meaning, else names the
// difference; the student can also rename a topic to another's name. When either gives a topic another's name, the
// later one's questions, answers and categories move into the earlier one, and its typed wording joins `aliases`, so
// typing either wording later finds the same topic. Plain code cannot judge meaning, so its names never join topics,
// and nor do names saved before step 3, which were given without comparing. No AI request is spent on joining.
// Subtopics (2026-11-20): `broad` is the broad topic a topic belongs to ("Great Depression" for "Great Depression on
// farms"), written by the AI with the first set that had one, or by the student renaming the broad topic. Topics in a
// class with the same broad name are subtopics of one broad topic: grouped in Your stats, never joined, each keeping
// its own name, questions and categories. A topic with no broad name is its own broad topic, under its own name.
// Every function that changes a bank changes it in place and returns it.
import { isQuestionLevel } from "./practice.js";
import { SUBJECT_QUESTION } from "./questions.js";
import { shortTopicName } from "./topic-name.js";

// How much each outcome is worth when working out a strength.
const SCORE = { right: 1, close: 0.5, missed: 0 };
// Strength looks at an idea's most recent answers; each one older counts FADE times as much as the one after it.
const RECENT = 8;
const FADE = 0.7;
// Limits so the bank stays small in storage: results kept per question, questions kept per topic.
const KEEP_RESULTS = 20;
const KEEP_QUESTIONS = 200;
const LEVELS = [
  { id: "needs-work", label: "Needs work", below: 0.5 },
  { id: "getting-there", label: "Getting there", below: 0.8 },
  { id: "solid", label: "Solid", below: Infinity },
];
const DAY = 86_400_000;

const squash = (text) => String(text ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const tidy = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const mean = (values) => (values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length);
const latest = (results) => results.reduce((last, result) => (!last || result.at > last.at ? result : last), null);

/** The same question asked again matches whatever its capitals, spacing or end punctuation. */
export const questionKey = (prompt) => squash(prompt).replace(/[\s.?!:;,]+$/, "");

/** Which group a question belongs to: its class and topic, matched without caring about capitals or spacing. */
export const topicKey = ({ course, topic }) => `${squash(course)}|${squash(topic)}`;

// Version 2 (2026-11-15): answers from before levels were kept were cleared once, at the student's request (see cleanBank).
// Version 3 (2026-11-29): answers saved at "A mix" were cleared once, with questions and topics left with none.
const BANK_VERSION = 3;
export const emptyBank = () => ({ version: BANK_VERSION, topics: {} });

/** The key of the topic `about` describes: its own key, or the key of the topic its wording was joined into. */
function keyOf(bank, about) {
  const key = topicKey(about);
  if (bank.topics[key]) return key;
  const [course, typed] = [squash(about.course), squash(about.topic)];
  return Object.keys(bank.topics).find((other) => squash(bank.topics[other].course) === course
    && (bank.topics[other].aliases ?? []).some((alias) => squash(alias) === typed)) ?? key;
}

/** The bank's entry for the topic `about` describes ({ course, topic }), whichever of its wordings was typed; null if none. */
export const topicEntryOf = (bank, about) => bank.topics[keyOf(bank, about)] ?? null;

/** The bank's entry for what `about` describes ({ course, topic, subject }), made if `create` and missing. */
function topicEntry(bank, about, create) {
  const key = keyOf(bank, about);
  if (!bank.topics[key] && create) bank.topics[key] = { course: tidy(about.course), topic: tidy(about.topic), aliases: [], subject: about.subject ?? "", questions: [] };
  const entry = bank.topics[key] ?? null;
  if (entry && about.subject && !entry.subject) entry.subject = about.subject;
  return entry;
}

/** Every wording the student typed for a topic, the first one first. */
export const topicWordings = (entry) => [entry.topic, ...(entry.aliases ?? [])];

/** Moves everything on the topic `fromKey` into `intoKey`: its wordings, questions, answers and categories. */
function mergeTopics(bank, intoKey, fromKey) {
  const [into, from] = [bank.topics[intoKey], bank.topics[fromKey]];
  const wordings = new Map([...topicWordings(into), ...topicWordings(from)].map((wording) => [squash(wording), wording]));
  wordings.delete(squash(into.topic));
  into.aliases = [...wordings.values()];
  if (!into.subject) into.subject = from.subject;
  if (!tidy(into.label) && tidy(from.label)) into.label = from.label;
  if (!tidy(into.broad) && tidy(from.broad)) into.broad = from.broad;
  into.categories = { ...from.categories, ...into.categories }; // a category the earlier topic already gave an idea wins
  for (const kept of from.questions) {
    const target = keep(into, kept.question, kept.addedAt);
    const fresh = kept.results.filter((result) => result.attempt === null || !target.results.some((earlier) => earlier.attempt === result.attempt));
    target.results.push(...fresh);
    target.results.sort((a, b) => a.at - b.at);
    target.results.splice(0, Math.max(0, target.results.length - KEEP_RESULTS));
  }
  delete bank.topics[fromKey];
}

/**
 * Joins the topic `key`, just given a name by the AI or the student, with the other topic in its class headed by that
 * name, if there is one (its header may be a code name: the AI saw it listed, and the student sees it): the one made
 * first keeps its key and wording. Returns { key } of the topic now holding it, with `joined` (the other topic's
 * header) when two were joined.
 */
function joinSameName(bank, key) {
  const entry = bank.topics[key];
  if (!entry) return { key };
  const [course, name] = [squash(entry.course), squash(topicLabelOf(entry))];
  const keys = Object.keys(bank.topics);
  const other = keys.find((candidate) => candidate !== key && squash(bank.topics[candidate].course) === course && squash(topicLabelOf(bank.topics[candidate])) === name);
  if (!other) return { key };
  const joined = topicLabelOf(bank.topics[other]);
  const [into, from] = keys.indexOf(other) < keys.indexOf(key) ? [other, key] : [key, other];
  mergeTopics(bank, into, from);
  return { key: into, joined };
}

/**
 * The headers of the student's other topics in the class `about` names, so a question request can list them and the
 * AI can copy the matching one as its topic name (which then joins the two topics). The topic itself is left out.
 */
export function otherTopicNames(bank, about) {
  const own = topicEntryOf(bank, about);
  return Object.values(bank.topics)
    .filter((entry) => entry !== own && squash(entry.course) === squash(about.course) && (tidy(entry.label) || tidy(entry.topic)))
    .map(topicLabelOf);
}

/** The kept copy of `question` in `entry`, added if it is new. Past the limit, the oldest unanswered question goes first. */
function keep(entry, question, now) {
  const key = questionKey(question.prompt);
  let kept = entry.questions.find((candidate) => candidate.key === key);
  if (!kept) {
    kept = { key, question: { ...question }, addedAt: now, results: [] };
    entry.questions.push(kept);
    if (entry.questions.length > KEEP_QUESTIONS) {
      const unanswered = entry.questions.filter((candidate) => candidate.results.length === 0 && candidate !== kept);
      const drop = (unanswered.length > 0 ? unanswered : entry.questions).reduce((oldest, candidate) => (candidate.addedAt < oldest.addedAt ? candidate : oldest));
      entry.questions.splice(entry.questions.indexOf(drop), 1);
    }
  }
  return kept;
}

/** Keeps every question in `questions` under what `about` describes, skipping any already kept. */
export function addQuestions(bank, about, questions, now = Date.now()) {
  const entry = topicEntry(bank, about, true);
  questions.forEach((question) => keep(entry, question, now));
  return bank;
}

/**
 * Records how the student did on `question` ("right", "close" or "missed"; anything else is ignored), keeping the
 * question too if it is new. A result with the same `attempt` as an earlier one replaces it (the mark was changed).
 */
export function recordResult(bank, about, question, outcome, { at = Date.now(), attempt = null, level = null } = {}) {
  if (!(outcome in SCORE)) return bank;
  const kept = keep(topicEntry(bank, about, true), question, at);
  const result = { outcome, at, attempt, level: isQuestionLevel(level) ? level : null };
  const same = attempt === null ? -1 : kept.results.findIndex((earlier) => earlier.attempt === attempt);
  if (same >= 0) kept.results[same] = result;
  else kept.results.push(result);
  kept.results.sort((a, b) => a.at - b.at);
  kept.results.splice(0, Math.max(0, kept.results.length - KEEP_RESULTS));
  return bank;
}

/** From 0 (all missed) to 1 (all right), recent answers counting more; null with nothing answered. */
export function strengthOf(results) {
  if (results.length === 0) return null;
  const recent = [...results].sort((a, b) => b.at - a.at).slice(0, RECENT);
  const weights = recent.map((_, i) => FADE ** i);
  return recent.reduce((sum, result, i) => sum + weights[i] * SCORE[result.outcome], 0) / weights.reduce((sum, weight) => sum + weight, 0);
}

/** The plain word for a strength: Needs work, Getting there or Solid. */
export const levelOf = (strength) => LEVELS.find((level) => strength < level.below);

/**
 * How the student stands on the topic `about` describes, or null if nothing on it was ever shown: each idea answered
 * (weakest first, with its strength, level and counts), how many questions are kept and answered, how many wait for
 * review (the last answer was missed or close), ideas shown but never answered, and when it was last answered.
 */
export function topicStanding(bank, about) {
  const entry = topicEntryOf(bank, about);
  return entry ? standingOf(entry) : null;
}

function standingOf(entry) {
  const answered = entry.questions.filter((kept) => kept.results.length > 0);
  const ideas = new Map();
  for (const kept of answered) {
    const id = squash(kept.question.concept);
    const idea = ideas.get(id) ?? { concept: tidy(kept.question.concept) || "Other questions", results: [], questions: 0, lastAt: 0 };
    const last = latest(kept.results);
    idea.lastAt = Math.max(idea.lastAt, last.at); // the idea keeps the wording it was first seen with, so it does not jump about
    idea.results.push(...kept.results);
    idea.questions += 1;
    ideas.set(id, idea);
  }
  const ideaList = [...ideas.values()].map(({ results, ...idea }) => {
    const strength = strengthOf(results);
    const count = (outcome) => results.filter((result) => result.outcome === outcome).length;
    // outcomes: every answer on the idea, oldest first, for the star map beside a practice question (src/star-map.js).
    const outcomes = [...results].sort((a, b) => a.at - b.at).map((result) => result.outcome);
    return { ...idea, strength, level: levelOf(strength), right: count("right"), close: count("close"), missed: count("missed"), outcomes };
  }).sort((a, b) => a.strength - b.strength || b.lastAt - a.lastAt || a.concept.localeCompare(b.concept));
  const untried = new Set(entry.questions.filter((kept) => kept.results.length === 0).map((kept) => squash(kept.question.concept)).filter((id) => id && !ideas.has(id)));
  const strength = mean(ideaList.map((idea) => idea.strength));
  return {
    course: entry.course,
    topic: entry.topic,
    subject: entry.subject,
    ideas: ideaList,
    strength,
    level: strength === null ? null : levelOf(strength),
    questions: entry.questions.length,
    answered: answered.length,
    toReview: answered.filter((kept) => latest(kept.results).outcome !== "right").length,
    notTried: untried.size,
    lastPracticed: Math.max(0, ...ideaList.map((idea) => idea.lastAt)),
  };
}

/** A subject area's name as the Practice form lists it, or "No subject area given". */
export const subjectName = (id) => SUBJECT_QUESTION.options.find((option) => option.id === id && id !== "other")?.label ?? "No subject area given";

/**
 * Each idea's broader category in `entry`, keyed by the idea's name in lower case: its grouping if it was grouped,
 * else the first category any of its questions came with. So every question on an idea shares one category, even
 * one asked before categories existed.
 */
export function ideaCategories(entry) {
  const found = new Map(Object.entries(entry.categories ?? {}).map(([idea, category]) => [idea, tidy(category)]));
  for (const kept of entry.questions) {
    const idea = squash(kept.question.concept);
    if (!found.get(idea) && tidy(kept.question.category)) found.set(idea, tidy(kept.question.category));
  }
  return found;
}

/** The broader category of `question` in `entry` (see ideaCategories); "" if not grouped yet. Pass `known` to reuse one map. */
export function categoryFor(entry, question, known = ideaCategories(entry)) {
  return known.get(squash(question.concept)) || tidy(question.category);
}

/** The categories used in `entry`, keyed by name in lower case, each in the wording first seen, oldest first. */
function categoryNames(entry, known = ideaCategories(entry)) {
  const found = new Map();
  for (const kept of entry.questions) {
    const name = categoryFor(entry, kept.question, known);
    if (name && !found.has(squash(name))) found.set(squash(name), name);
  }
  return found;
}

/** Every category used on the topic `about` describes, in the wording first seen, oldest first. */
export function topicCategories(bank, about) {
  const entry = topicEntryOf(bank, about);
  return entry ? [...categoryNames(entry).values()] : [];
}

// The student's own category names (step B, 2026-11-15: "AI names, you can change"). Their names are kept as an idea's
// grouping, which wins over the category the AI wrote on any question, so later AI questions on the idea follow them.
export const CATEGORY_NAME_LIMIT = 60;
const UNGROUPED_NAME = "Not grouped yet"; // the row for ideas with no category (practice-stats.js UNGROUPED)

/** A category name the student typed, tidied, as { name }, or { error } saying what to change. */
export function cleanCategoryName(name) {
  const cleaned = tidy(name);
  if (!cleaned) return { error: "Give the category a name." };
  if (cleaned.length > CATEGORY_NAME_LIMIT) return { error: `Keep the name to ${CATEGORY_NAME_LIMIT} characters or fewer.` };
  if (squash(cleaned) === squash(UNGROUPED_NAME)) return { error: `“${UNGROUPED_NAME}” is kept for ideas with no category. Choose another name.` };
  return { name: cleaned };
}

/**
 * Renames the category `from` on the topic `about` describes to `to`, for every idea in it, answered or not. If the
 * topic already has a category called `to` (whatever its capitals), the two merge under that one's wording. Returns
 * { from, name, merged }, or { error } with nothing changed.
 */
export function renameCategory(bank, about, from, to) {
  const cleaned = cleanCategoryName(to);
  const entry = topicEntryOf(bank, about);
  if (cleaned.error || !entry) return { error: cleaned.error ?? "That topic is not in your question bank." };
  const known = ideaCategories(entry);
  const names = categoryNames(entry, known);
  const old = squash(from);
  const existing = names.get(squash(cleaned.name));
  const merged = Boolean(existing) && squash(cleaned.name) !== old;
  const name = merged ? existing : cleaned.name;
  const ideas = new Map(entry.questions.filter((kept) => squash(categoryFor(entry, kept.question, known)) === old)
    .map((kept) => [squash(kept.question.concept), kept.question.concept]));
  setIdeaCategories(bank, about, [...ideas.values()].map((idea) => ({ idea, category: name })));
  return { from: names.get(old) ?? tidy(from), name, merged };
}

/**
 * Files the idea `idea` on the topic `about` describes, and every question on it, under the category `to`: an existing
 * one (whatever its capitals; its wording is kept) or a new one. Returns { name, created }, or { error } with nothing changed.
 */
export function moveIdea(bank, about, idea, to) {
  const cleaned = cleanCategoryName(to);
  const entry = topicEntryOf(bank, about);
  if (cleaned.error || !entry) return { error: cleaned.error ?? "That topic is not in your question bank." };
  const existing = categoryNames(entry).get(squash(cleaned.name));
  setIdeaCategories(bank, about, [{ idea, category: existing ?? cleaned.name }]);
  return { name: existing ?? cleaned.name, created: !existing };
}

/** The ideas on the topic `about` describes that have no category yet, in the order first seen. */
export function ungroupedIdeas(bank, about) {
  const entry = topicEntryOf(bank, about);
  if (!entry) return [];
  const found = new Map();
  const known = ideaCategories(entry);
  for (const kept of entry.questions) {
    const idea = tidy(kept.question.concept);
    if (idea && !categoryFor(entry, kept.question, known) && !found.has(squash(idea))) found.set(squash(idea), idea);
  }
  return [...found.values()];
}

/** Files ideas under categories on the topic `about` describes, from [{ idea, category }]; later questions on them join too. */
export function setIdeaCategories(bank, about, groups) {
  const entry = topicEntry(bank, about, true);
  entry.categories = { ...entry.categories };
  for (const { idea, category } of groups) if (tidy(idea) && tidy(category)) entry.categories[squash(idea)] = tidy(category);
  return bank;
}

/** Gives the topic `about` describes its short label, unless it already has one, so its header stays the same. */
export function setTopicLabel(bank, about, label) {
  const entry = topicEntry(bank, about, true);
  if (!entry.label && tidy(label)) {
    entry.label = tidy(label);
    joinSameName(bank, keyOf(bank, about)); // the AI copied a listed topic's name, so the meaning is the same: one topic
  }
  return bank;
}

/** A topic's header: its short label, else a short name made in code from the wording typed, else "No topic given". */
export const topicLabelOf = (entry) => tidy(entry.label) || shortTopicName(entry.topic) || "No topic given";

/** The broad topic a topic belongs to: its broad name, else its own header. */
export const broadNameOf = (entry) => tidy(entry.broad) || topicLabelOf(entry);

/** Which broad topic a topic belongs to, as a key: its class and broad name, without caring about capitals. */
export const broadKeyOf = (entry) => `group:${squash(entry.course)}|${squash(broadNameOf(entry))}`;

/** Gives the topic `about` describes its broad topic's name, unless it already has one, so its grouping stays put. */
export function setBroadTopic(bank, about, name) {
  const entry = topicEntry(bank, about, true);
  if (!tidy(entry.broad) && tidy(name)) entry.broad = tidy(name);
  return bank;
}

/**
 * The broad topic names in the class `about` names, from its other topics, so a question request can list them and
 * the AI can put a related topic under the matching one. A broad topic made only of this topic is left out.
 */
export function broadTopicNames(bank, about) {
  const own = topicEntryOf(bank, about);
  const names = new Map(Object.values(bank.topics)
    .filter((entry) => entry !== own && squash(entry.course) === squash(about.course) && (tidy(entry.label) || tidy(entry.topic)))
    .map((entry) => [squash(broadNameOf(entry)), broadNameOf(entry)]));
  return [...names.values()];
}

/** A topic or broad topic name the student typed, tidied, as { name }, or { error } saying what to change. */
function cleanTopicName(to) {
  const name = tidy(to);
  if (!name) return { error: "Give the topic a name." };
  if (name.length > CATEGORY_NAME_LIMIT) return { error: `Keep the name to ${CATEGORY_NAME_LIMIT} characters or fewer.` };
  return { name };
}

/**
 * Gives the broad topic `key` (a broadKeyOf key) the name `to`, chosen by the student, for every subtopic in it. If
 * another broad topic in the class already has that name, their subtopics are all under it now (grouped, not joined).
 * Returns { from, name, key } (key: the broad topic's new key), with `joined` (the other one's name) when two came
 * together, or { error } with nothing changed. No AI request.
 */
export function renameBroadTopic(bank, key, to) {
  const subtopics = Object.values(bank.topics).filter((entry) => broadKeyOf(entry) === key);
  if (subtopics.length === 0) return { error: "That topic is not in your question bank." };
  const cleaned = cleanTopicName(to);
  if (cleaned.error) return cleaned;
  const from = broadNameOf(subtopics[0]);
  const newKey = `group:${squash(subtopics[0].course)}|${squash(cleaned.name)}`;
  const other = newKey === key ? null : Object.values(bank.topics).find((entry) => broadKeyOf(entry) === newKey);
  subtopics.forEach((entry) => { entry.broad = cleaned.name; });
  return { from, name: cleaned.name, key: newKey, ...(other ? { joined: broadNameOf(other) } : {}) };
}

/**
 * Gives the topic `about` describes the name `to`, chosen by the student; a later AI name never replaces it, since a
 * topic keeps the label it has. If another topic in the class already has that name, the two join under the name as
 * typed. Returns { from, name, key } (key: the topic now holding it), with `joined` (the other topic's name) when two
 * joined, or { error } with nothing changed. No AI request.
 */
export function renameTopic(bank, about, to) {
  const entry = topicEntryOf(bank, about);
  if (!entry) return { error: "That topic is not in your question bank." };
  const { name, error } = cleanTopicName(to);
  if (error) return { error };
  const from = topicLabelOf(entry);
  entry.label = name;
  const { key, joined } = joinSameName(bank, keyOf(bank, about));
  bank.topics[key].label = name;
  return { from, name, key, ...(joined ? { joined } : {}) };
}

/** "today", "yesterday" or "4 days ago", by calendar day on this computer. */
export function whenLabel(at, now = Date.now()) {
  const startOf = (time) => { const day = new Date(time); day.setHours(0, 0, 0, 0); return day.getTime(); };
  const days = Math.max(0, Math.round((startOf(now) - startOf(at)) / DAY));
  return days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

/**
 * A bank read back from storage, with anything that does not fit the shape above dropped. A bank from before version 2
 * also loses the answers saved without a level, and any topic left with no answers: the student asked for those to be
 * removed (2026-11-15), because their level and category could not be known and they made Your stats look wrong.
 * A bank from before version 3 loses the answers saved at "A mix", any question left with no answers by that, and any
 * topic left with none: their real level cannot be known, and the student said to remove them (2026-11-29).
 */
export function cleanBank(raw) {
  const bank = emptyBank();
  if (!raw || typeof raw !== "object" || !raw.topics || typeof raw.topics !== "object") return bank;
  const clearOld = !(raw.version >= 2);
  const clearMixed = !(raw.version >= 3);
  for (const entry of Object.values(raw.topics)) {
    if (!entry || typeof entry !== "object" || !Array.isArray(entry.questions)) continue;
    const about = { course: typeof entry.course === "string" ? entry.course : "", topic: typeof entry.topic === "string" ? entry.topic : "", subject: typeof entry.subject === "string" ? entry.subject : "" };
    const clean = topicEntry(bank, about, true);
    if (typeof entry.label === "string" && tidy(entry.label)) clean.label ??= tidy(entry.label);
    if (typeof entry.broad === "string" && tidy(entry.broad)) clean.broad ??= tidy(entry.broad);
    if (Array.isArray(entry.aliases)) {
      const wordings = new Map([...topicWordings(clean), ...entry.aliases.filter((alias) => typeof alias === "string" && tidy(alias)).map(tidy)].map((wording) => [squash(wording), wording]));
      wordings.delete(squash(clean.topic));
      clean.aliases = [...wordings.values()];
    }
    if (entry.categories && typeof entry.categories === "object") {
      setIdeaCategories(bank, about, Object.entries(entry.categories).filter(([, category]) => typeof category === "string").map(([idea, category]) => ({ idea, category })));
    }
    for (const kept of entry.questions) {
      if (!kept || typeof kept.question?.prompt !== "string" || !kept.question.prompt.trim()) continue;
      const saved = (Array.isArray(kept.results) ? kept.results : [])
        .filter((result) => result && result.outcome in SCORE && Number.isFinite(result.at) && !(clearOld && typeof result.level !== "string"));
      const results = saved.filter((result) => !(clearMixed && result.level === "mixed"))
        .map(({ outcome, at, attempt, level }) => ({ outcome, at, attempt: typeof attempt === "string" ? attempt : null, level: isQuestionLevel(level) ? level : null }))
        .slice(-KEEP_RESULTS);
      if (saved.length > 0 && results.length === 0 && clearMixed) continue; // answered only at "A mix"
      const into = keep(clean, kept.question, Number.isFinite(kept.addedAt) ? kept.addedAt : 0);
      into.results.push(...results);
    }
  }
  if (clearOld || clearMixed) {
    for (const [key, entry] of Object.entries(bank.topics)) if (!entry.questions.some((kept) => kept.results.length > 0)) delete bank.topics[key];
  }
  return bank;
}
