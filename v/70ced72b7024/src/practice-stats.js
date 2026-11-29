// Your stats: plain numbers from every answer in the question bank (src/question-bank.js), so the student can see how
// they are doing in a class, subject area, topic, question type, level or idea, over a chosen time range. Every number
// is a count or a percentage of a count, never a score made up from weights, so it can be checked against what the
// student did (their ask, 2026-11-15: "quantifiable and real data ... easy, reliable, and intuitive"). No AI request.
import { isQuestionLevel, PRACTICE_KINDS, QUESTION_LEVELS } from "./practice.js";
import { broadKeyOf, broadNameOf, categoryFor, ideaCategories, subjectName, topicKey, topicLabelOf, topicWordings } from "./question-bank.js";
import { SUBJECT_QUESTION } from "./questions.js";

const DAY = 86_400_000;
// How many of an idea's latest answers are shown as marks.
const LAST_SHOWN = 5;
const squash = (text) => String(text ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const tidy = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const startOfDay = (time) => { const day = new Date(time); day.setHours(0, 0, 0, 0); return day.getTime(); };
/** Whole-number % of `part` in `whole`, or null when there is nothing to divide by (so no percentage is made up). */
const percentOf = (part, whole) => (whole === 0 ? null : Math.round((100 * part) / whole));
export const UNGROUPED = "Not grouped yet";
/** A category's key: its topic and its name, since two topics can use the same name. Ungrouped ideas have the name "". */
export const categoryKeyOf = (topic, name) => `${topic}\n${squash(name)}`;
const categoryKey = (row) => categoryKeyOf(row.topicKey, row.category);

/**
 * Every answer in the bank as one flat row, with what it was about. `rowKey` is the row it counts towards in the topics
 * table: its broad topic (groupKey) when two or more topics with answers share it (subtopics, 2026-11-20), else its
 * own topic, so a lone topic looks as it always did. Worked out over the whole bank, so filters never change it.
 */
function answerRows(bank) {
  const rows = flatRows(bank);
  const subtopics = new Map();
  for (const row of rows) subtopics.set(row.groupKey, (subtopics.get(row.groupKey) ?? new Set()).add(row.topicKey));
  return rows.map((row) => ({ ...row, rowKey: subtopics.get(row.groupKey).size > 1 ? row.groupKey : row.topicKey }));
}

function flatRows(bank) {
  return Object.values(bank.topics).flatMap((entry) => {
    const key = topicKey(entry);
    const known = ideaCategories(entry);
    return entry.questions.flatMap((kept) => kept.results.map((result) => ({
      outcome: result.outcome,
      at: result.at,
      level: isQuestionLevel(result.level) ? result.level : null, // the question's own level; never "A mix" (2c-1+++)
      kind: kept.question.kind,
      concept: tidy(kept.question.concept) || "Other questions",
      category: categoryFor(entry, kept.question, known),
      question: `${key}\n${kept.key}`,
      topicKey: key,
      course: entry.course,
      topic: topicLabelOf(entry), // the short label where there is one
      typed: topicWordings(entry).join(" · "), // every wording typed in the form for it (more than one once topics joined)
      wordings: topicWordings(entry),
      groupKey: broadKeyOf(entry), // its broad topic, shared by its subtopics
      group: broadNameOf(entry),
      subject: entry.subject,
    })));
  });
}

/** Whether a row fits the class, subject area, topic, category and level chosen ("" for any). */
const fits = (row, { course = "", subject = "", topic = "", category = "", level = "" }) =>
  (!course || squash(row.course) === squash(course)) && (!subject || row.subject === subject) && (!topic || row.topicKey === topic || row.groupKey === topic)
  && (!category || categoryKey(row) === category) && (!level || row.level === level);

/** Right, close and missed counts, how many in all, and % right out of all of them. */
function countsOf(rows) {
  const count = (outcome) => rows.filter((row) => row.outcome === outcome).length;
  const right = count("right");
  return { answered: rows.length, right, close: count("close"), missed: count("missed"), percentRight: percentOf(right, rows.length) };
}

/** The questions whose most recent answer (at any time) was close or missed: what waits for review. */
function waitingForReview(rows) {
  const latest = new Map();
  for (const row of rows) if (!latest.has(row.question) || row.at > latest.get(row.question).at) latest.set(row.question, row);
  return new Set([...latest.values()].filter((row) => row.outcome !== "right").map((row) => row.question));
}

/** Rows grouped by `keyOf`, keeping the first row of each group for its labels. */
function groupBy(rows, keyOf) {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups.entries()];
}

/**
 * The numbers for `filters` ({ course, subject, topic, category, level, days }; "" or null for any, days 7, 30 or null for all time):
 *   totals  { answered, right, close, missed, percentRight, toReview, questions, days, firstAt }
 *   byKind  one row per question type answered, in the form's order
 *   byLevel one row per level answered, then "Level not known" for any answer without one
 *   categories one row per broader category within a topic, weakest first and "Not grouped yet" last, each with its ideas
 *   ideas   one row per idea (a concept within a topic), with its category, its latest answers newest first, and its
 *           counts at each level answered (`levels`, in level order)
 *   topics  one row per topic (a subtopic, where it shares a broad topic), most recently practised first
 *   groups  the topics table: one row per broad topic with two or more subtopics answered (key "group:…", numbers
 *           combined, its subtopics' rows in `subtopics`, latest first), and each other topic's own row (no subtopics)
 * What waits for review ignores the time range: it is about the latest answer to each question.
 */
export function practiceStats(bank, filters, now = Date.now()) {
  const inScope = answerRows(bank).filter((row) => fits(row, filters));
  const from = filters.days ? startOfDay(now) - (filters.days - 1) * DAY : -Infinity;
  const rows = inScope.filter((row) => row.at >= from);
  const review = waitingForReview(inScope);
  const totals = {
    ...countsOf(rows),
    toReview: review.size,
    questions: new Set(rows.map((row) => row.question)).size,
    days: new Set(rows.map((row) => startOfDay(row.at))).size,
    firstAt: rows.length === 0 ? null : Math.min(...rows.map((row) => row.at)),
  };
  const byKind = PRACTICE_KINDS.map((kind) => ({ id: kind.id, label: kind.label, ...countsOf(rows.filter((row) => row.kind === kind.id)) }))
    .filter((row) => row.answered > 0);
  const byLevel = levelRows(rows, [...QUESTION_LEVELS, { id: null, label: "Level not known", short: "Level not known" }]);
  const ideas = groupBy(rows, (row) => `${row.topicKey}\n${squash(row.concept)}`).map(([, group]) => {
    const newest = [...group].sort((a, b) => b.at - a.at);
    return {
      concept: group[0].concept, topic: group[0].topic, typed: group[0].typed, course: group[0].course, topicKey: group[0].topicKey, category: group[0].category || UNGROUPED,
      ...countsOf(group), last: newest.slice(0, LAST_SHOWN).map((row) => row.outcome), lastAt: newest[0].at, levels: levelRows(group, QUESTION_LEVELS),
    };
  });
  const topics = groupBy(rows, (row) => row.topicKey).map(([key, group]) => ({
    key, course: group[0].course, topic: group[0].topic, typed: group[0].typed, wordings: group[0].wordings, subject: group[0].subject, ...countsOf(group),
    ideas: new Set(group.map((row) => squash(row.concept))).size,
    toReview: [...review].filter((question) => question.startsWith(`${key}\n`)).length,
    ungrouped: new Set(group.filter((row) => !row.category).map((row) => squash(row.concept))).size,
    lastAt: Math.max(...group.map((row) => row.at)),
  })).sort((a, b) => b.lastAt - a.lastAt);
  const groups = groupBy(rows, (row) => row.rowKey).map(([key, group]) => {
    if (!key.startsWith("group:")) return { ...topics.find((topic) => topic.key === key), subtopics: [] };
    const subtopics = topics.filter((topic) => group.some((row) => row.topicKey === topic.key));
    return {
      key, course: group[0].course, topic: group[0].group, typed: "", wordings: [], subject: group[0].subject, ...countsOf(group),
      ideas: subtopics.reduce((sum, topic) => sum + topic.ideas, 0),
      toReview: subtopics.reduce((sum, topic) => sum + topic.toReview, 0),
      ungrouped: subtopics.reduce((sum, topic) => sum + topic.ungrouped, 0),
      lastAt: Math.max(...group.map((row) => row.at)), subtopics,
    };
  }).sort((a, b) => b.lastAt - a.lastAt);
  const categories = groupBy(rows, categoryKey).map(([key, group]) => {
    const questions = new Set(group.map((row) => row.question));
    const ideasIn = ideas.filter((idea) => `${idea.topicKey}\n${squash(idea.category === UNGROUPED ? "" : idea.category)}` === key);
    return {
      key, name: group[0].category || UNGROUPED, grouped: Boolean(group[0].category), topicKey: group[0].topicKey, topic: group[0].topic, course: group[0].course,
      ...countsOf(group), toReview: [...review].filter((question) => questions.has(question)).length,
      ideas: sortIdeas(ideasIn, "lowest"), lastAt: Math.max(...group.map((row) => row.at)),
    };
  }).sort((a, b) => Number(b.grouped) - Number(a.grouped) || a.percentRight - b.percentRight || b.answered - a.answered || a.name.localeCompare(b.name));
  return { totals, byKind, byLevel, categories, ideas, topics, groups };
}

/** One row per level in `levels` with answers among `rows`: { id, label, short, answered, right, close, missed, percentRight }. */
function levelRows(rows, levels) {
  return levels.map((level) => ({ id: level.id, label: level.label, short: level.short, ...countsOf(rows.filter((row) => row.level === level.id)) }))
    .filter((row) => row.answered > 0);
}

// How the ideas table can be sorted: the menu's choices and how each orders two ideas.
export const IDEA_SORTS = [
  { id: "lowest", label: "Lowest % right", compare: (a, b) => a.percentRight - b.percentRight || b.answered - a.answered },
  { id: "highest", label: "Highest % right", compare: (a, b) => b.percentRight - a.percentRight || b.answered - a.answered },
  { id: "most", label: "Most answered", compare: (a, b) => b.answered - a.answered || b.lastAt - a.lastAt },
  { id: "recent", label: "Most recent", compare: (a, b) => b.lastAt - a.lastAt },
  { id: "az", label: "A to Z", compare: () => 0 },
];

/** The ideas in the order `by` names (an IDEA_SORTS id); ties go A to Z by idea, then topic. */
export function sortIdeas(ideas, by) {
  const sort = IDEA_SORTS.find((option) => option.id === by) ?? IDEA_SORTS[0];
  return [...ideas].sort((a, b) => sort.compare(a, b) || a.concept.localeCompare(b.concept) || a.topic.localeCompare(b.topic));
}

/** The ideas whose name, category, topic or class contains `text`, without caring about capitals; all of them if it is empty. */
export function searchIdeas(ideas, text) {
  const wanted = squash(text);
  return wanted ? ideas.filter((idea) => squash(`${idea.concept} ${idea.category} ${idea.topic} ${idea.typed} ${idea.course}`).includes(wanted)) : ideas;
}

/**
 * What the filter menus offer: only classes, subject areas, topics, categories and levels with answers. Topics follow
 * the class and subject area chosen, categories the topic too, and levels all of those, so a menu never offers one
 * that would show nothing.
 */
export function filterOptions(bank, filters) {
  const rows = answerRows(bank);
  const courses = new Map(rows.filter((row) => row.course).map((row) => [squash(row.course), row.course]));
  const subjects = SUBJECT_QUESTION.options.filter((option) => rows.some((row) => row.subject === option.id))
    .map((option) => ({ id: option.id, label: subjectName(option.id) }));
  // Broad topics, as the topics table lists them: a lone topic under its own name.
  const topics = new Map(rows.filter((row) => fits(row, { course: filters.course, subject: filters.subject }))
    .map((row) => [row.rowKey, { key: row.rowKey, label: row.rowKey === row.groupKey ? row.group : row.topic, course: row.course }]));
  const categories = new Map(rows.filter((row) => fits(row, { course: filters.course, subject: filters.subject, topic: filters.topic }))
    .map((row) => [categoryKey(row), { key: categoryKey(row), label: row.category || UNGROUPED, grouped: Boolean(row.category), topic: row.topic }]));
  const levelsIn = new Set(rows.filter((row) => fits(row, { course: filters.course, subject: filters.subject, topic: filters.topic, category: filters.category })).map((row) => row.level));
  return {
    levels: QUESTION_LEVELS.filter((level) => levelsIn.has(level.id)).map(({ id, label }) => ({ id, label })),
    courses: [...courses.values()].sort((a, b) => a.localeCompare(b)),
    subjects,
    topics: [...topics.values()].sort((a, b) => a.label.localeCompare(b.label) || a.course.localeCompare(b.course)),
    categories: [...categories.values()].sort((a, b) => Number(b.grouped) - Number(a.grouped) || a.label.localeCompare(b.label) || a.topic.localeCompare(b.topic)),
  };
}

// ---------- a topic's own page: how it is going over time ----------

const WEEK = 7 * DAY;
// The most weeks the line on a topic page goes back, and the fewest answers in each of two weeks for a trend.
const MAX_WEEKS = 8;
const TREND_ANSWERS = 3;
// How many points % right must move between the two weeks to count as rising or falling, not steady.
const TREND_POINTS = 5;

/**
 * % right week by week for the answers fitting `about` ({ course, subject, topic, category }; the time range is not
 * used), and whether it is rising lately:
 *   weeks  one row per 7 days ({ from, answered, right, percentRight }), oldest first, from the week of the first answer
 *          to this one and at most MAX_WEEKS; a week with no answers has percentRight null, so nothing is made up
 *   trend  { recent, before, change, direction }: the last 7 days against the 7 before; direction is "up", "down",
 *          "steady", or "few" when either week has under TREND_ANSWERS answers (change is then null)
 */
export function progressOverTime(bank, about, now = Date.now()) {
  const rows = answerRows(bank).filter((row) => fits(row, about));
  const end = startOfDay(now) + DAY; // the end of today: weeks are counted back from here
  const weekOf = (row) => Math.floor((end - 1 - row.at) / WEEK); // 0 for the last 7 days, 1 for the 7 before, ...
  const span = rows.length === 0 ? 0 : Math.min(MAX_WEEKS, Math.max(...rows.map(weekOf)) + 1);
  const weeks = Array.from({ length: span }, (_, i) => {
    const back = span - 1 - i;
    return { from: end - (back + 1) * WEEK, ...countsOf(rows.filter((row) => weekOf(row) === back)) };
  });
  const recent = countsOf(rows.filter((row) => weekOf(row) === 0));
  const before = countsOf(rows.filter((row) => weekOf(row) === 1));
  const enough = recent.answered >= TREND_ANSWERS && before.answered >= TREND_ANSWERS;
  const change = enough ? recent.percentRight - before.percentRight : null;
  const direction = !enough ? "few" : change >= TREND_POINTS ? "up" : change <= -TREND_POINTS ? "down" : "steady";
  return { weeks: weeks.map(({ from, answered, right, percentRight }) => ({ from, answered, right, percentRight })), trend: { recent, before, change, direction } };
}

/**
 * A topic's strongest and weakest areas from its `numbers` (practiceStats for that topic): its categories, or its ideas
 * when fewer than two categories were answered at least twice (one lucky answer is not a strength). Each is
 * { name, answered, right, percentRight }; `even` is true when both have the same % right. Null when not even two
 * ideas have been answered twice.
 */
export function strongestAndWeakest(numbers) {
  // On a broad topic two subtopics can each have a category or idea of the same name, so a repeated name also names
  // its subtopic ("Economic collapse · Depression bank failures"); a name used once stays as it is.
  const asAreas = (rows, nameOf) => {
    const uses = new Map();
    for (const row of rows) uses.set(squash(nameOf(row)), (uses.get(squash(nameOf(row))) ?? 0) + 1);
    return rows.map((row) => ({ name: uses.get(squash(nameOf(row))) > 1 ? `${nameOf(row)} · ${row.topic}` : nameOf(row), answered: row.answered, right: row.right, percentRight: row.percentRight }));
  };
  const categories = asAreas(numbers.categories.filter((row) => row.grouped && row.answered >= 2), (row) => row.name);
  const ideas = asAreas(numbers.ideas.filter((row) => row.answered >= 2), (row) => row.concept);
  const [kind, areas] = categories.length >= 2 ? ["category", categories] : ["idea", ideas];
  if (areas.length < 2) return null;
  const sorted = [...areas].sort((a, b) => b.percentRight - a.percentRight || b.answered - a.answered || a.name.localeCompare(b.name));
  const worst = [...areas].sort((a, b) => a.percentRight - b.percentRight || b.answered - a.answered || a.name.localeCompare(b.name))[0];
  return { kind, best: sorted[0], worst, even: sorted[0].percentRight === worst.percentRight };
}

// Ideas under this % right are worth more practice even when the latest answer was right.
const WORK_ON_UNDER = 70;

/** Up to three ideas to practise next, weakest first: those whose latest answer was not right, or under WORK_ON_UNDER%. */
export function workOnNext(ideas) {
  return sortIdeas(ideas.filter((idea) => idea.last[0] !== "right" || idea.percentRight < WORK_ON_UNDER), "lowest").slice(0, 3);
}
