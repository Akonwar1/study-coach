// Your stats: real numbers from every answer in the question bank, filtered by class, subject area, topic and time,
// broken down by question type, level, idea and topic; plus the sample data the student asked for to try it with.
// Plain code, no AI request. From the student (2026-11-15): "I want users to be able to look at stored data on their
// proficiency and ability during practice in quantifiable and real data ... easy, reliable, and intuitive."
import { cleanBank, emptyBank, recordResult, setBroadTopic, setIdeaCategories, setTopicLabel, topicCategories, ungroupedIdeas } from "../src/question-bank.js";
import { filterOptions, practiceStats, progressOverTime, searchIdeas, sortIdeas, strongestAndWeakest, workOnNext } from "../src/practice-stats.js";
import { addSampleData, removeSampleData } from "../src/sample-practice.js";
import { assert, test } from "./harness.js";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 15, 18);
const RECURSION = { course: "CS 124", topic: "recursion", subject: "programming" };
const SORTING = { course: "CS 124", topic: "sorting", subject: "programming" };
const KREBS = { course: "BIOL 201", topic: "the Krebs cycle", subject: "science" };
const q = (kind, concept, prompt) => ({ kind, concept, prompt, answer: "x", explanation: "", keyPoints: [] });
const baseCase = q("multiple-choice", "Base cases", "What stops a recursive function?");
const stack = q("short-answer", "The call stack", "What does a stack frame hold?");
const trace = q("problem", "Tracing recursion", "What does f(3) return?");
const merge = q("short-answer", "Merging", "How are two sorted halves merged?");
const where = q("true-false", "Where it happens", "The Krebs cycle happens in the mitochondria.");

/** A bank from [about, question, outcome, days ago, level] rows, each its own answer. */
function bankOf(rows) {
  const bank = emptyBank();
  rows.forEach(([about, question, outcome, daysAgo, level], i) => recordResult(bank, about, question, outcome, { at: NOW - daysAgo * DAY + i, attempt: `t${i}`, level }));
  return bank;
}
const BANK = bankOf([
  [RECURSION, baseCase, "right", 1, "intro"], [RECURSION, baseCase, "right", 0, "standard"],
  [RECURSION, stack, "missed", 3, "standard"], [RECURSION, stack, "close", 0, "challenging"],
  [RECURSION, trace, "right", 20, "challenging"], [RECURSION, trace, "missed", 2, "challenging"],
  [SORTING, merge, "right", 40, "standard"],
  [KREBS, where, "missed", 5, "intro"], [KREBS, where, "right", 1, "intro"],
]);
const ALL = { course: "", subject: "", topic: "", days: null };

test("practice stats: the totals are plain counts, with % right out of everything answered", () => {
  const { totals } = practiceStats(BANK, ALL, NOW);
  assert(totals.answered === 9 && totals.right === 5 && totals.close === 1 && totals.missed === 3, `counts: ${JSON.stringify(totals)}`);
  assert(totals.percentRight === 56, `5 of 9 is 56%, got ${totals.percentRight}`);
  assert(totals.toReview === 2, `stack (close) and trace (missed) wait for review; base, merge and where were last right: ${totals.toReview}`);
  assert(totals.questions === 5, "five different questions");
  assert(totals.days === 7, `answers on 7 different days, got ${totals.days}`);
});

test("practice stats: filters narrow every number to one class, subject area, topic or time range", () => {
  const cs = practiceStats(BANK, { ...ALL, course: "cs 124" }, NOW).totals;
  assert(cs.answered === 7 && cs.right === 4, `class CS 124, matched without capitals: ${JSON.stringify(cs)}`);
  const science = practiceStats(BANK, { ...ALL, subject: "science" }, NOW).totals;
  assert(science.answered === 2, `the science subject area: ${science.answered}`);
  const recursion = practiceStats(BANK, { ...ALL, topic: "cs 124|recursion" }, NOW).totals;
  assert(recursion.answered === 6 && recursion.percentRight === 50, `the recursion topic: ${JSON.stringify(recursion)}`);
  const week = practiceStats(BANK, { ...ALL, days: 7 }, NOW).totals;
  assert(week.answered === 7, `the last 7 days leave out the answers 20 and 40 days ago: ${week.answered}`);
  assert(week.toReview === 2, "what waits for review does not depend on the time range");
  const none = practiceStats(BANK, { ...ALL, course: "MATH 241" }, NOW);
  assert(none.totals.answered === 0 && none.totals.percentRight === null && none.ideas.length === 0, "a filter with no answers has nothing, and no made-up percentage");
});

test("practice stats: accuracy by question type and by level, in the form's order, only for what was answered", () => {
  const { byKind, byLevel } = practiceStats(BANK, ALL, NOW);
  assert(byKind.map((row) => row.label).join() === "Multiple choice,True or false,Short answer,Worked problem", `types: ${byKind.map((r) => r.label)}`);
  const short = byKind.find((row) => row.id === "short-answer");
  assert(short.answered === 3 && short.right === 1 && short.close === 1 && short.missed === 1 && short.percentRight === 33, `short answer: ${JSON.stringify(short)}`);
  assert(byLevel.map((row) => row.label).join() === "Getting started,Like the homework,Like a hard exam question", `levels: ${byLevel.map((r) => r.label)}`);
  const hard = byLevel.find((row) => row.id === "challenging");
  assert(hard.answered === 3 && hard.percentRight === 33, `hard: ${JSON.stringify(hard)}`);
  const unrecorded = practiceStats(bankOf([[RECURSION, baseCase, "right", 0, undefined]]), ALL, NOW).byLevel;
  assert(unrecorded.length === 1 && unrecorded[0].label === "Level not known", "an answer with no real level says so");
  const saved = practiceStats(cleanBank(JSON.parse(JSON.stringify(BANK))), ALL, NOW).byLevel;
  assert(JSON.stringify(saved) === JSON.stringify(byLevel), "levels survive saving and loading the bank");
});

test("practice stats: each idea and topic with its counts, % right, last answers and when it was last practised", () => {
  const { ideas, topics } = practiceStats(BANK, ALL, NOW);
  const stackIdea = ideas.find((idea) => idea.concept === "The call stack");
  assert(stackIdea.answered === 2 && stackIdea.percentRight === 0 && stackIdea.topic === "Recursion" && stackIdea.course === "CS 124", `the call stack: ${JSON.stringify(stackIdea)}`);
  assert(stackIdea.last.join() === "close,missed", `the most recent answers, newest first: ${stackIdea.last}`);
  assert(stackIdea.lastAt === NOW + 3, "when it was last answered");
  const recursion = topics.find((topic) => topic.topic === "Recursion");
  assert(recursion.answered === 6 && recursion.percentRight === 50 && recursion.ideas === 3 && recursion.toReview === 2 && recursion.key === "cs 124|recursion", `recursion: ${JSON.stringify(recursion)}`);
  const sameName = practiceStats(bankOf([[RECURSION, baseCase, "right", 0], [{ ...SORTING, topic: "recursion", course: "CS 225" }, { ...baseCase, prompt: "Another" }, "missed", 0]]), ALL, NOW).ideas;
  assert(sameName.length === 2, "the same idea name in two classes is two ideas");
});

test("practice stats: ideas sort by lowest or highest % right, most answered, most recent or A to Z, and can be searched", () => {
  const { ideas } = practiceStats(BANK, ALL, NOW);
  const names = (list) => list.map((idea) => idea.concept).join();
  assert(names(sortIdeas(ideas, "lowest")) === "The call stack,Tracing recursion,Where it happens,Base cases,Merging", `lowest first, more answers first on a tie: ${names(sortIdeas(ideas, "lowest"))}`);
  assert(sortIdeas(ideas, "highest")[0].percentRight === 100, "highest first");
  assert(names(sortIdeas(ideas, "most")).startsWith("Base cases") || sortIdeas(ideas, "most")[0].answered === 2, "most answered first");
  assert(sortIdeas(ideas, "recent")[0].lastAt === Math.max(...ideas.map((idea) => idea.lastAt)), "most recent first");
  assert(names(sortIdeas(ideas, "az")) === "Base cases,Merging,The call stack,Tracing recursion,Where it happens", "A to Z");
  assert(names(searchIdeas(ideas, "  STACK ")) === "The call stack", "search by idea, without caring about capitals");
  assert(names(searchIdeas(ideas, "krebs")) === "Where it happens", "or by topic");
  assert(names(searchIdeas(ideas, "biol")) === "Where it happens", "or by class");
  assert(searchIdeas(ideas, "").length === ideas.length, "an empty search keeps everything");
});

test("practice stats: the filter lists offer only what has answers, and topics follow the class chosen", () => {
  const options = filterOptions(BANK, ALL);
  assert(options.courses.join() === "BIOL 201,CS 124", `classes A to Z: ${options.courses}`);
  assert(options.subjects.map((s) => s.id).join() === "science,programming", `subject areas in the form's order: ${options.subjects.map((s) => s.id)}`);
  assert(options.topics.length === 3, "every topic with no class chosen");
  const csTopics = filterOptions(BANK, { ...ALL, course: "CS 124" }).topics;
  assert(csTopics.map((t) => t.label).join() === "Recursion,Sorting" && csTopics[0].key === "cs 124|recursion", `topics in CS 124: ${JSON.stringify(csTopics)}`);
});

test("sample practice data: weeks of answers across classes, added to what is there and removable without touching real answers", () => {
  const bank = emptyBank();
  recordResult(bank, RECURSION, baseCase, "right", { at: NOW, attempt: "mine" });
  addSampleData(bank, NOW);
  const withSample = practiceStats(bank, ALL, NOW);
  assert(withSample.totals.answered >= 80, `enough answers to fill the page: ${withSample.totals.answered}`);
  assert(filterOptions(bank, ALL).courses.length >= 3, "at least three classes");
  assert(withSample.byKind.length === 4 && withSample.byLevel.length >= 3, "every type and level appears");
  assert(withSample.totals.days >= 10, `spread over many days: ${withSample.totals.days}`);
  const again = practiceStats(addSampleData(bank, NOW), ALL, NOW).totals.answered;
  assert(again === withSample.totals.answered, "adding it twice does not double it");
  removeSampleData(bank);
  const left = practiceStats(bank, ALL, NOW);
  assert(left.totals.answered === 1 && left.ideas[0].concept === "Base cases", `only the real answer is left: ${JSON.stringify(left.totals)}`);
  assert(Object.keys(bank.topics).length === 1, "topics only the sample had are gone");
});

// ---------- broader categories ----------
// From the student (2026-11-15): keep tracking the specific idea, but group ideas under broader categories so the
// stats matter on a general level.
const HIST = { course: "HIST 277", topic: "federal policy", subject: "humanities" };
const acts = (concept, prompt) => ({ ...q("multiple-choice", concept, prompt), category: "Federal acts and laws" });
function historyBank() {
  return bankOf([
    [HIST, acts("Allotment Act", "What did the Dawes Act divide land into?"), "right", 2],
    [HIST, acts("Allotment Act", "When was the Dawes Act passed?"), "missed", 1],
    [HIST, acts("Indian Reorganization Act", "What did the 1934 act end?"), "missed", 1],
    [HIST, { ...q("short-answer", "Carlisle School", "When did Carlisle open?"), category: "Assimilation policies" }, "right", 1],
    [HIST, q("short-answer", "Tribal Sovereignty", "What is tribal sovereignty?"), "close", 0], // from before categories
  ]);
}

test("practice stats: ideas roll up into broader categories with their own counts, weakest first, ungrouped ideas last", () => {
  const { categories, ideas } = practiceStats(historyBank(), ALL, NOW);
  assert(categories.map((c) => c.name).join() === "Federal acts and laws,Assimilation policies,Not grouped yet", `weakest first, ungrouped last: ${categories.map((c) => c.name)}`);
  const federal = categories[0];
  assert(federal.answered === 3 && federal.right === 1 && federal.percentRight === 33 && federal.toReview === 2, `federal acts: ${JSON.stringify(federal)}`);
  assert(federal.ideas.map((idea) => idea.concept).join() === "Indian Reorganization Act,Allotment Act", "a category opens to its ideas, weakest first");
  assert(federal.topic === "Federal policy" && federal.course === "HIST 277" && federal.grouped, "with its topic and class");
  assert(categories[2].grouped === false && categories[2].ideas[0].concept === "Tribal Sovereignty", "ideas with no category are under Not grouped yet");
  assert(ideas.find((idea) => idea.concept === "Carlisle School").category === "Assimilation policies", "each idea names its category");
  const numbers = practiceStats(historyBank(), ALL, NOW);
  assert(numbers.categories.reduce((sum, c) => sum + c.answered, 0) === numbers.totals.answered, "the categories add up to the total");
  assert(numbers.topics[0].ungrouped === 1, "a topic counts the ideas still not grouped");
});

test("practice stats: a category can be a filter, and search finds ideas by their category", () => {
  const bank = historyBank();
  const options = filterOptions(bank, ALL);
  assert(options.categories.map((c) => c.label).join() === "Assimilation policies,Federal acts and laws,Not grouped yet", `categories offered: ${options.categories.map((c) => c.label)}`);
  const federal = options.categories.find((c) => c.label === "Federal acts and laws");
  const only = practiceStats(bank, { ...ALL, category: federal.key }, NOW);
  assert(only.totals.answered === 3 && only.ideas.length === 2, `only that category's numbers: ${JSON.stringify(only.totals)}`);
  assert(searchIdeas(practiceStats(bank, ALL, NOW).ideas, "federal acts").length === 2, "search by category");
});

test("question bank: older ideas can be grouped later, and categories are kept through saving", () => {
  const bank = historyBank();
  assert(topicCategories(bank, HIST).join() === "Federal acts and laws,Assimilation policies", `categories in use on the topic: ${topicCategories(bank, HIST)}`);
  assert(ungroupedIdeas(bank, HIST).join() === "Tribal Sovereignty", `ideas still to group: ${ungroupedIdeas(bank, HIST)}`);
  setIdeaCategories(bank, HIST, [{ idea: "tribal sovereignty", category: "Sovereignty and self-rule" }]);
  assert(ungroupedIdeas(bank, HIST).length === 0, "grouped");
  const saved = cleanBank(JSON.parse(JSON.stringify(bank)));
  const after = practiceStats(saved, ALL, NOW).ideas.find((idea) => idea.concept === "Tribal Sovereignty");
  assert(after.category === "Sovereignty and self-rule", `the grouping survives saving: ${after.category}`);
  recordResult(saved, HIST, q("short-answer", "Tribal Sovereignty", "Who holds sovereignty?"), "right", { at: NOW + 1, attempt: "later" });
  assert(practiceStats(saved, ALL, NOW + 2).categories.find((c) => c.name === "Sovereignty and self-rule").answered === 2, "a later question on that idea joins its category");
});

test("sample practice data: every sample idea has a broader category", () => {
  const { categories } = practiceStats(addSampleData(emptyBank(), NOW), ALL, NOW);
  assert(categories.length >= 8 && categories.every((c) => c.grouped), `every idea grouped: ${categories.map((c) => c.name)}`);
  assert(categories.some((c) => c.ideas.length >= 2), "and some categories hold several ideas");
});

test("practice stats: topics show their short label, with the typed wording kept as detail", () => {
  const about = { course: "HIST 277", topic: "Indigenous federal U.S policy and its effects today", subject: "humanities" };
  const bank = bankOf([[about, { ...q("short-answer", "Allotment Act", "What did the Dawes Act do?"), category: "Federal acts and laws" }, "right", 0]]);
  setTopicLabel(bank, about, "Federal Indian policy");
  const { topics, ideas, categories } = practiceStats(bank, ALL, NOW);
  assert(topics[0].topic === "Federal Indian policy" && topics[0].typed === "Indigenous federal U.S policy and its effects today", `label and typed wording: ${JSON.stringify(topics[0])}`);
  assert(ideas[0].topic === "Federal Indian policy" && categories[0].topic === "Federal Indian policy", "ideas and categories use the label too");
  assert(filterOptions(bank, ALL).topics[0].label === "Federal Indian policy", "and the topic menu");
  assert(searchIdeas(ideas, "effects today").length === 1, "search still finds the typed wording");
});

// ---------- a topic's own page (step 3 of the visual refresh, 2026-11-19) ----------
// The topic page is a progress report: % right week by week, whether it is rising lately, the strongest and weakest
// areas, and what to work on next. All of it is counted from real answers, never drawn for show.

test("practice stats: % right week by week on a topic, oldest first, with empty weeks left empty", () => {
  const { weeks } = progressOverTime(BANK, { topic: "cs 124|recursion" }, NOW);
  // Recursion was answered 0 to 3 days ago (5 answers, 2 right) and once 20 days ago (right).
  assert(weeks.length === 3, `from the first answer's week to this week: ${weeks.length}`);
  assert(weeks.map((week) => week.percentRight).join() === "100,,40", `oldest first, a week with no answers has no %: ${weeks.map((w) => w.percentRight)}`);
  assert(weeks[2].answered === 5 && weeks[2].right === 2 && weeks[1].answered === 0, `with the counts behind each: ${JSON.stringify(weeks)}`);
  assert(weeks[2].from > weeks[1].from && weeks[2].from <= NOW, "each week knows where it starts");
  const many = progressOverTime(bankOf(Array.from({ length: 12 }, (_, i) => [RECURSION, baseCase, "right", i * 9])), { topic: "cs 124|recursion" }, NOW);
  assert(many.weeks.length === 8, `at most the last 8 weeks: ${many.weeks.length}`);
  assert(progressOverTime(BANK, { topic: "nothing|here" }, NOW).weeks.length === 0, "no answers, no weeks");
});

test("practice stats: whether a topic is rising lately compares the last 7 days with the 7 before, only with enough answers", () => {
  const rows = (outcomes, daysAgo) => outcomes.map((outcome, i) => [RECURSION, [baseCase, stack, trace][i % 3], outcome, daysAgo + (i % 3)]);
  const rising = progressOverTime(bankOf([...rows(["missed", "missed", "missed", "right"], 8), ...rows(["right", "right", "right", "missed"], 0)]), { topic: "cs 124|recursion" }, NOW);
  assert(rising.trend.direction === "up" && rising.trend.change === 50, `25% before, 75% lately: ${JSON.stringify(rising.trend)}`);
  assert(rising.trend.recent.answered === 4 && rising.trend.before.answered === 4, "with the answers it compares");
  const falling = progressOverTime(bankOf([...rows(["right", "right", "right"], 8), ...rows(["missed", "right", "missed"], 0)]), { topic: "cs 124|recursion" }, NOW);
  assert(falling.trend.direction === "down" && falling.trend.change === -67, `100% before, 33% lately: ${JSON.stringify(falling.trend)}`);
  const steady = progressOverTime(bankOf([...rows(["right", "right", "missed"], 8), ...rows(["missed", "right", "right"], 0)]), { topic: "cs 124|recursion" }, NOW);
  assert(steady.trend.direction === "steady", `the same % both weeks: ${JSON.stringify(steady.trend)}`);
  const few = progressOverTime(BANK, { topic: "cs 124|recursion" }, NOW);
  assert(few.trend.direction === "few" && few.trend.change === null, `nothing answered 7 to 13 days ago, so no trend is made up: ${JSON.stringify(few.trend)}`);
});

test("practice stats: a topic's strongest and weakest areas are its categories, or its ideas when it has too few", () => {
  const sample = addSampleData(emptyBank(), NOW);
  const numbers = practiceStats(sample, ALL, NOW).topics.map((topic) => practiceStats(sample, { ...ALL, topic: topic.key }, NOW))
    .find((topic) => topic.categories.filter((c) => c.answered >= 2).length >= 2);
  const pick = strongestAndWeakest(numbers);
  assert(pick.kind === "category", `a sample topic has several categories: ${JSON.stringify(pick)}`);
  assert(pick.best.percentRight >= pick.worst.percentRight && pick.best.name !== pick.worst.name, `strongest ${pick.best.name} ${pick.best.percentRight}%, weakest ${pick.worst.name} ${pick.worst.percentRight}%`);
  assert(pick.best.answered >= 2 && pick.worst.answered >= 2, "only areas answered at least twice count, so one lucky answer is not a strength");
  const recursion = practiceStats(BANK, { ...ALL, topic: "cs 124|recursion" }, NOW);
  const ideas = strongestAndWeakest(recursion);
  assert(ideas.kind === "idea" && ideas.best.name === "Base cases" && ideas.worst.name === "The call stack", `no categories, so ideas: ${JSON.stringify(ideas)}`);
  assert(strongestAndWeakest(practiceStats(BANK, { ...ALL, topic: "cs 124|sorting" }, NOW)) === null, "one answer is not enough to say");
  const even = strongestAndWeakest(practiceStats(bankOf([[RECURSION, baseCase, "right", 0], [RECURSION, baseCase, "missed", 0], [RECURSION, stack, "right", 0], [RECURSION, stack, "missed", 0]]), { ...ALL, topic: "cs 124|recursion" }, NOW));
  assert(even.even === true, `two ideas at the same % are even, not one strong and one weak: ${JSON.stringify(even)}`);
});

test("practice stats: work on next is the weakest ideas whose latest answer was not right or that are under 70%", () => {
  const recursion = practiceStats(BANK, { ...ALL, topic: "cs 124|recursion" }, NOW);
  const next = workOnNext(recursion.ideas);
  assert(next.map((idea) => idea.concept).join() === "The call stack,Tracing recursion", `stack 0%, tracing 50%; base cases is all right: ${next.map((i) => i.concept)}`);
  const lots = practiceStats(addSampleData(emptyBank(), NOW), ALL, NOW).ideas;
  assert(workOnNext(lots).length <= 3, "at most three, so it stays a short list");
  assert(workOnNext(practiceStats(BANK, { ...ALL, topic: "cs 124|sorting" }, NOW).ideas).length === 0, "nothing when every idea is going well");
});

test("practice stats: two wordings joined into one topic are one row, with every answer and both wordings as detail", () => {
  const short = { course: "HIST 277", topic: "federal Indian policy", subject: "humanities" };
  const wordy = { course: "HIST 277", topic: "indigenous federal policy in the past and its modern legacy", subject: "humanities" };
  const bank = bankOf([[short, q("true-false", "Removal", "The Removal Act was 1830."), "right", 1], [wordy, q("true-false", "Allotment", "The Dawes Act made allotments."), "missed", 0]]);
  setTopicLabel(bank, short, "Federal Indian policy");
  setTopicLabel(bank, wordy, "Federal Indian policy");
  const { topics } = practiceStats(bank, ALL, NOW);
  assert(topics.length === 1 && topics[0].answered === 2 && topics[0].right === 1, `one row, both answers: ${JSON.stringify(topics)}`);
  assert(topics[0].typed === `${short.topic} · ${wordy.topic}`, `both wordings: ${topics[0].typed}`);
  assert(filterOptions(bank, ALL).topics.length === 1, "one topic in the menu");
  assert(practiceStats(bank, { ...ALL, topic: topics[0].key }, NOW).totals.answered === 2, "and its page counts both");
});

test("practice stats: subtopics with the same broad name are one broad topic, with numbers combined; a lone topic stays as it is", () => {
  const farmers = { course: "HIST 101", topic: "causes of the Great Depression on farmers", subject: "humanities" };
  const banks = { course: "HIST 101", topic: "effects of the Great Depression on banks", subject: "humanities" };
  const bank = bankOf([[farmers, q("true-false", "Dust Bowl", "The Dust Bowl hit the plains."), "right", 1], [banks, q("true-false", "Bank runs", "Banks failed in waves."), "missed", 0],
    [banks, q("true-false", "FDIC", "The FDIC began in 1933."), "right", 0], [RECURSION, baseCase, "right", 0]]);
  for (const [about, label] of [[farmers, "Great Depression on farms"], [banks, "Depression bank failures"]]) {
    setTopicLabel(bank, about, label);
    setBroadTopic(bank, about, "Great Depression");
  }
  const { groups, topics } = practiceStats(bank, ALL, NOW);
  assert(topics.length === 3, "every subtopic still has its own row in topics");
  assert(groups.length === 2, `two rows in the topics table: ${groups.map((g) => g.topic)}`);
  const depression = groups.find((group) => group.topic === "Great Depression");
  assert(depression && depression.key.startsWith("group:") && depression.answered === 3 && depression.right === 2 && depression.toReview === 1, `combined: ${JSON.stringify(depression)}`);
  assert(depression.subtopics.map((sub) => sub.topic).join() === "Depression bank failures,Great Depression on farms", `its subtopics, latest first: ${depression.subtopics.map((sub) => sub.topic)}`);
  assert(depression.subtopics[0].answered === 2 && depression.subtopics[1].answered === 1, "each with its own numbers");
  const recursion = groups.find((group) => group.topic === "Recursion");
  assert(recursion.key === "cs 124|recursion" && recursion.subtopics.length === 0, "a lone topic is its own row, with its own key, as before");
  assert(practiceStats(bank, { ...ALL, topic: depression.key }, NOW).totals.answered === 3, "the broad topic's page counts every subtopic");
  assert(practiceStats(bank, { ...ALL, topic: depression.subtopics[1].key }, NOW).totals.answered === 1, "a subtopic's page counts its own");
  assert(filterOptions(bank, ALL).topics.map((topic) => topic.label).join() === "Great Depression,Recursion", "the topic menu lists broad topics");
});

test("practice stats: topics saved with the same name before the AI compared names are subtopics of one broad topic, not joined", () => {
  const short = { course: "HIST 277", topic: "federal Indian policy", subject: "humanities" };
  const wordy = { course: "HIST 277", topic: "indigenous federal policy in the past and its modern legacy", subject: "humanities" };
  const bank = bankOf([[short, q("true-false", "Removal", "The Removal Act was 1830."), "right", 1], [wordy, q("true-false", "Allotment", "The Dawes Act made allotments."), "missed", 0]]);
  bank.topics["hist 277|federal indian policy"].label = "Federal Indian policy";
  bank.topics["hist 277|indigenous federal policy in the past and its modern legacy"].label = "Federal Indian policy";
  const { groups } = practiceStats(cleanBank(JSON.parse(JSON.stringify(bank))), ALL, NOW);
  assert(groups.length === 1 && groups[0].subtopics.length === 2 && groups[0].answered === 2, `one broad topic with both: ${JSON.stringify(groups.map((g) => [g.topic, g.subtopics.length]))}`);
});

test("practice stats: on a broad topic, strongest and needs work name the subtopic when two of its categories share a name", () => {
  const farmers = { course: "HIST 101", topic: "causes of the Great Depression on farmers", subject: "humanities" };
  const banks = { course: "HIST 101", topic: "effects of the Great Depression on banks", subject: "humanities" };
  const collapse = (concept, prompt) => ({ ...q("true-false", concept, prompt), category: "Economic collapse" });
  const bank = bankOf([[farmers, collapse("Crop prices", "Crop prices fell."), "missed", 1], [farmers, collapse("Dust Bowl", "The Dust Bowl hit."), "right", 1],
    [banks, collapse("Bank runs", "Banks failed."), "right", 0], [banks, collapse("FDIC", "The FDIC began in 1933."), "right", 0]]);
  for (const [about, label] of [[farmers, "Great Depression on farms"], [banks, "Depression bank failures"]]) {
    setTopicLabel(bank, about, label);
    setBroadTopic(bank, about, "Great Depression");
  }
  const key = practiceStats(bank, ALL, NOW).groups[0].key;
  const pick = strongestAndWeakest(practiceStats(bank, { ...ALL, topic: key }, NOW));
  assert(pick.best.name === "Economic collapse · Depression bank failures" && pick.worst.name === "Economic collapse · Great Depression on farms", `told apart: ${JSON.stringify(pick)}`);
});

// A level for every question (2c-1+++, 2026-11-29). The student wanted levels "sorted at an individual scale", and
// chose a Level filter plus each idea's answers at each level.
test("practice stats: a level filter narrows every number to answers at that level, and offers only levels answered", () => {
  const hard = practiceStats(BANK, { ...ALL, level: "challenging" }, NOW);
  const all = practiceStats(BANK, ALL, NOW);
  assert(hard.totals.answered === all.byLevel.find((row) => row.id === "challenging").answered, `only hard answers: ${hard.totals.answered}`);
  assert(hard.byLevel.length === 1 && hard.byLevel[0].id === "challenging", "By level shows just that level");
  assert(hard.ideas.every((idea) => idea.levels.every((level) => level.id === "challenging")), "and so do the ideas");
  const options = filterOptions(BANK, ALL).levels;
  assert(options.map((level) => level.label).join() === "Getting started,Like the homework,Like a hard exam question", `real levels with answers: ${JSON.stringify(options)}`);
  assert(filterOptions(bankOf([[RECURSION, baseCase, "right", 0, "intro"]]), ALL).levels.map((level) => level.id).join() === "intro", "a level with no answers is not offered");
});

test("practice stats: each idea shows how its answers went at each level, and By level never shows “A mix”", () => {
  const bank = bankOf([[RECURSION, baseCase, "right", 1, "intro"], [RECURSION, baseCase, "missed", 0, "challenging"], [RECURSION, baseCase, "right", 0, "challenging"], [RECURSION, stack, "right", 0, "mixed"]]);
  const { ideas, byLevel } = practiceStats(bank, ALL, NOW);
  const base = ideas.find((idea) => idea.concept === "Base cases");
  assert(JSON.stringify(base.levels.map(({ id, answered, right }) => [id, answered, right])) === JSON.stringify([["intro", 1, 1], ["challenging", 2, 1]]), `per level, in order: ${JSON.stringify(base.levels)}`);
  assert(!byLevel.some((row) => row.label === "A mix") && byLevel.at(-1).label === "Level not known", `no “A mix” row: ${byLevel.map((row) => row.label)}`);
  const sample = practiceStats(addSampleData(emptyBank()), ALL, NOW).byLevel;
  assert(sample.map((row) => row.id).join() === "intro,standard,challenging", `the sample data has only real levels: ${sample.map((row) => row.label)}`);
});
