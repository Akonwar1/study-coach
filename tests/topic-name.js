// Short topic names (PLAN.md 2c-1++ b, agreed 2026-11-20). The student: topics should be named "simply by AI or an
// algorithm" with no extra input, and Gemini kept for practice questions. So plain code names every topic from what was
// typed, the AI's name arrives free inside the question request and replaces it, and a name the student types wins.
import {
  addQuestions, broadKeyOf, broadNameOf, broadTopicNames, cleanBank, emptyBank, otherTopicNames, recordResult, renameBroadTopic, renameTopic, setBroadTopic, setIdeaCategories,
  setTopicLabel, topicCategories, topicEntryOf, topicKey, topicLabelOf, topicStanding, topicWordings,
} from "../src/question-bank.js";
import { shortTopicName } from "../src/topic-name.js";
import { assert, test } from "./harness.js";

const NOW = Date.UTC(2026, 10, 20, 15);
const LONG = { course: "HIST 277", topic: "Indigenous federal U.S policy and its effects today" };
const question = { kind: "true-false", concept: "Removal", prompt: "The Indian Removal Act was passed in 1830.", answer: "True", explanation: "", keyPoints: [] };

test("topic names: a long typed topic gets a short name from plain code, with no AI request", () => {
  const cases = [
    ["Indigenous federal U.S policy and its effects today", "Indigenous federal U.S. policy"],
    ["indigenous federal policy in the past and its modern legacy", "Indigenous federal policy"],
    ["the causes and effects of the Great Depression on American farmers", "Great Depression"],
    ["causes of the French Revolution and the rise of Napoleon", "French Revolution"],
    ["partial derivatives and the chain rule for my midterm", "Partial derivatives"],
    ["photosynthesis (light reactions, calvin cycle)", "Photosynthesis"],
    ["binary search trees, insertion and deletion", "Binary search trees"],
    ["chapter 7: thermodynamics and entropy", "Thermodynamics and entropy"],
    ["exam 2 review cell biology mitosis meiosis", "Cell biology mitosis meiosis"],
    ["what is a derivative", "Derivative"],
    ["the Krebs cycle", "Krebs cycle"],
  ];
  for (const [typed, expected] of cases) assert(shortTopicName(typed) === expected, `“${typed}” → “${shortTopicName(typed)}”, expected “${expected}”`);
});

test("topic names: a short typed topic keeps its words, only starting with a capital", () => {
  for (const [typed, expected] of [["stacks", "Stacks"], ["supply and demand", "Supply and demand"], ["Newton's laws of motion", "Newton's laws of motion"], ["  recursion  in   java ", "Recursion in java"]]) {
    assert(shortTopicName(typed) === expected, `“${typed}” → “${shortTopicName(typed)}”`);
  }
  assert(shortTopicName("") === "" && shortTopicName("   ") === "" && shortTopicName(null) === "", "nothing typed gives no name");
});

test("topic names: a code name is at most 4 words, never ends on a small word, and is never empty when words were typed", () => {
  const typed = [
    "big O notation and time complexity of sorting algorithms", "how the immune system fights viruses", "World War 2 pacific theater",
    "the civil rights movement in the 1960s especially MLK", "organic chemistry reaction mechanisms SN1 SN2 E1 E2", "the", "how to",
    "a long list of words with nothing to cut at all here", "intro to the history of the united states of america from 1776 to 1865",
  ];
  for (const topic of typed) {
    const name = shortTopicName(topic);
    assert(name.length > 0, `“${topic}” got no name`);
    assert(name.split(" ").length <= 4, `“${topic}” → “${name}” is longer than 4 words`);
    assert(!/\s(?:a|an|and|as|at|by|for|from|in|of|on|or|the|to|vs|with)$/i.test(name), `“${topic}” → “${name}” ends on a small word`);
  }
});

test("topic names: a topic with no name yet shows the code name, and the AI's name from a question set replaces it", () => {
  const bank = emptyBank();
  addQuestions(bank, LONG, [question], NOW);
  assert(topicLabelOf(bank.topics[topicKey(LONG)]) === "Indigenous federal U.S. policy", `code name until the AI names it: ${topicLabelOf(bank.topics[topicKey(LONG)])}`);
  setTopicLabel(bank, LONG, "Federal Indian policy");
  assert(topicLabelOf(bank.topics[topicKey(LONG)]) === "Federal Indian policy", "the AI's name replaces the code name");
  setTopicLabel(bank, LONG, "US Indian policy");
  assert(topicLabelOf(bank.topics[topicKey(LONG)]) === "Federal Indian policy", "and stays, so the header does not change from set to set");
  addQuestions(bank, { course: "CS 124", topic: "recursion" }, [question], NOW);
  assert(topicLabelOf(bank.topics["cs 124|recursion"]) === "Recursion", "a one-word topic is shown with a capital");
  addQuestions(bank, { course: "CS 124", topic: "" }, [question], NOW);
  assert(topicLabelOf(bank.topics["cs 124|"]) === "No topic given", "a class with no topic says so");
});

test("topic names: Rename topic gives the student's own name, which no later AI name replaces, and it is kept", () => {
  const bank = emptyBank();
  addQuestions(bank, LONG, [question], NOW);
  setTopicLabel(bank, LONG, "Federal Indian policy");
  const result = renameTopic(bank, LONG, "  US policy   toward tribes ");
  assert(!result.error && result.from === "Federal Indian policy" && result.name === "US policy toward tribes", `renamed: ${JSON.stringify(result)}`);
  setTopicLabel(bank, LONG, "Indian policy");
  const saved = cleanBank(JSON.parse(JSON.stringify(bank)));
  assert(topicLabelOf(saved.topics[topicKey(LONG)]) === "US policy toward tribes", "the student's name stays through a later set and saving");
  assert(saved.topics[topicKey(LONG)].topic === LONG.topic, "what was typed is kept too");
});

test("topic names: Rename topic refuses an empty or over-long name, or a topic that is not there, and changes nothing", () => {
  const bank = emptyBank();
  addQuestions(bank, LONG, [question], NOW);
  assert(/name/i.test(renameTopic(bank, LONG, "   ").error ?? ""), "an empty name is refused with a reason");
  assert(/60/.test(renameTopic(bank, LONG, "x".repeat(61)).error ?? ""), "an over-long name says the limit");
  assert(renameTopic(bank, { course: "X", topic: "nowhere" }, "Name").error, "a topic that is not in the bank");
  assert(topicLabelOf(bank.topics[topicKey(LONG)]) === "Indigenous federal U.S. policy", "the name did not change");
});

// Step 3 (agreed 2026-11-20): the same topic typed two ways in one class becomes one topic, everywhere, for good (the
// student chose "Everywhere" over joining only in Your stats). The AI is shown the class's other topic names inside the
// question request and copies one only when the meaning is the same. The student: "If it is generally the same then 1
// topic, otherwise if there is a distinction they should stay separate with names that make the difference clear."
// So only a name the AI or the student gave joins topics; plain code cannot tell meanings apart, so its names never do.
const SHORT = { course: "HIST 277", topic: "federal Indian policy" };
const WORDY = { course: "HIST 277", topic: "indigenous federal policy in the past and its modern legacy" };
const removal = question;
const allotment = { ...question, concept: "Allotment", prompt: "The Dawes Act divided reservations into allotments." };

test("topic names: two wordings with the same name in one class become one topic, with every answer and both wordings", () => {
  const bank = emptyBank();
  recordResult(bank, SHORT, removal, "right", { at: NOW, attempt: "a1", level: "standard" });
  setTopicLabel(bank, SHORT, "Federal Indian policy");
  setIdeaCategories(bank, SHORT, [{ idea: "Removal", category: "Federal acts and laws" }]);
  recordResult(bank, WORDY, allotment, "missed", { at: NOW + 1, attempt: "b1", level: "standard" });
  setTopicLabel(bank, WORDY, "federal indian policy"); // the AI copied the name, whatever its capitals
  assert(Object.keys(bank.topics).length === 1, `one topic: ${Object.keys(bank.topics)}`);
  const entry = topicEntryOf(bank, WORDY);
  assert(entry && entry === topicEntryOf(bank, SHORT), "either wording finds it");
  assert(topicLabelOf(entry) === "Federal Indian policy", `the first name stays: ${topicLabelOf(entry)}`);
  assert(topicWordings(entry).join(" | ") === `${SHORT.topic} | ${WORDY.topic}`, `both wordings kept: ${topicWordings(entry)}`);
  assert(topicStanding(bank, WORDY).answered === 2, "both answers count, from either wording");
  assert(topicCategories(bank, WORDY).includes("Federal acts and laws"), "the categories are shared");
  recordResult(bank, WORDY, allotment, "right", { at: NOW + 2, attempt: "b2", level: "standard" });
  assert(Object.keys(bank.topics).length === 1 && topicStanding(bank, SHORT).answered === 2 && entry.questions.find((kept) => kept.question.concept === "Allotment").results.length === 2,
    "a later answer typed the second way goes to the same topic");
  const saved = cleanBank(JSON.parse(JSON.stringify(bank)));
  assert(Object.keys(saved.topics).length === 1 && topicEntryOf(saved, WORDY) && topicWordings(topicEntryOf(saved, WORDY)).length === 2, "kept through saving");
});

test("topic names: topics join only in the same class and only when the names match", () => {
  const bank = emptyBank();
  addQuestions(bank, SHORT, [removal], NOW);
  setTopicLabel(bank, SHORT, "Federal Indian policy");
  addQuestions(bank, { course: "PS 101", topic: "tribal sovereignty" }, [removal], NOW);
  setTopicLabel(bank, { course: "PS 101", topic: "tribal sovereignty" }, "Federal Indian policy");
  addQuestions(bank, WORDY, [allotment], NOW);
  setTopicLabel(bank, WORDY, "Federal Indian policy today");
  assert(Object.keys(bank.topics).length === 3, `another class or another name stays apart: ${Object.keys(bank.topics)}`);
});

test("topic names: names made in plain code never join topics, since code cannot tell whether the meaning is the same", () => {
  const farmers = { course: "HIST 101", topic: "causes of the Great Depression on farmers" };
  const banks = { course: "HIST 101", topic: "effects of the Great Depression on banks" };
  const bank = emptyBank();
  recordResult(bank, farmers, removal, "right", { at: NOW, attempt: "a1", level: "standard" });
  recordResult(bank, banks, allotment, "missed", { at: NOW + 1, attempt: "b1", level: "standard" });
  setTopicLabel(bank, banks, ""); // the AI left the name out
  assert(topicLabelOf(topicEntryOf(bank, farmers)) === topicLabelOf(topicEntryOf(bank, banks)), "both have the same code name");
  assert(Object.keys(bank.topics).length === 2, `but stay two topics: ${Object.keys(bank.topics)}`);
});

test("topic names: two topics saved before step 3 with the same name stay apart, since those names were given without comparing", () => {
  const bank = emptyBank();
  recordResult(bank, SHORT, removal, "right", { at: NOW, attempt: "a1", level: "standard" });
  recordResult(bank, WORDY, allotment, "missed", { at: NOW + 1, attempt: "b1", level: "standard" });
  bank.topics[topicKey(SHORT)].label = "Federal Indian policy"; // as saved before step 3: two rows with one name
  bank.topics[topicKey(WORDY)].label = "Federal Indian policy";
  const saved = cleanBank(JSON.parse(JSON.stringify(bank)));
  assert(Object.keys(saved.topics).length === 2, `left for the student to join with Rename topic: ${Object.keys(saved.topics)}`);
});

test("topic names: renaming a topic to another topic's name in the class joins them under the name typed, and says so", () => {
  const bank = emptyBank();
  recordResult(bank, SHORT, removal, "right", { at: NOW, attempt: "a1", level: "standard" });
  setTopicLabel(bank, SHORT, "Federal Indian policy");
  recordResult(bank, WORDY, allotment, "missed", { at: NOW + 1, attempt: "b1", level: "standard" });
  setTopicLabel(bank, WORDY, "US Indian policy");
  const result = renameTopic(bank, WORDY, "federal Indian Policy");
  assert(!result.error && result.joined === "Federal Indian policy", `it says what it joined: ${JSON.stringify(result)}`);
  assert(Object.keys(bank.topics).length === 1 && result.key === Object.keys(bank.topics)[0], "one topic, and its key is given back for the open page");
  assert(topicLabelOf(topicEntryOf(bank, SHORT)) === "federal Indian Policy", "the name the student typed wins");
  assert(topicStanding(bank, SHORT).answered === 2, "with both answers");
  setTopicLabel(bank, WORDY, "Something else");
  assert(topicLabelOf(topicEntryOf(bank, WORDY)) === "federal Indian Policy", "a later AI name still does not replace it");
  assert(renameTopic(bank, SHORT, "Federal policy").joined === undefined, "a plain rename joins nothing");
  addQuestions(bank, { course: "HIST 277", topic: "treaties with tribes" }, [removal], NOW);
  const toCodeName = renameTopic(bank, SHORT, "treaties with tribes");
  assert(toCodeName.joined === "Treaties with tribes" && Object.keys(bank.topics).length === 1, "the student can join a topic still headed by a code name, since they judged the meaning");
});

// Subtopics (2026-11-20): topics with the same broad name in a class are subtopics of one broad topic. They keep their
// own names, questions and categories (they are grouped, not joined), and the broad name comes free with each set.
const FARMERS = { course: "HIST 101", topic: "causes of the Great Depression on farmers" };
const BANKS = { course: "HIST 101", topic: "effects of the Great Depression on banks" };

test("topic names: a topic's broad name comes from the AI once, else is its own name, and topics sharing it are grouped, not joined", () => {
  const bank = emptyBank();
  addQuestions(bank, FARMERS, [removal], NOW);
  setTopicLabel(bank, FARMERS, "Great Depression on farms");
  assert(broadNameOf(topicEntryOf(bank, FARMERS)) === "Great Depression on farms", "with no broad name yet, its own name");
  setBroadTopic(bank, FARMERS, " Great Depression ");
  setBroadTopic(bank, FARMERS, "Economic history");
  assert(broadNameOf(topicEntryOf(bank, FARMERS)) === "Great Depression", "the first broad name stays, so the grouping does not move");
  addQuestions(bank, BANKS, [allotment], NOW);
  setTopicLabel(bank, BANKS, "Depression bank failures");
  setBroadTopic(bank, BANKS, "great depression");
  assert(Object.keys(bank.topics).length === 2, "still two topics, each with its own questions");
  assert(broadKeyOf(topicEntryOf(bank, FARMERS)) === broadKeyOf(topicEntryOf(bank, BANKS)), "in one broad topic, whatever the capitals");
  assert(broadKeyOf(topicEntryOf(bank, FARMERS)) !== broadKeyOf({ ...topicEntryOf(bank, FARMERS), course: "HIST 102" }), "a broad topic belongs to its class");
  const saved = cleanBank(JSON.parse(JSON.stringify(bank)));
  assert(broadNameOf(topicEntryOf(saved, BANKS)) === "great depression" && broadNameOf(topicEntryOf(saved, FARMERS)) === "Great Depression", "kept through saving");
});

test("topic names: the question request lists the class's broad names and the other topics' names", () => {
  const bank = emptyBank();
  addQuestions(bank, FARMERS, [removal], NOW);
  setTopicLabel(bank, FARMERS, "Great Depression on farms");
  setBroadTopic(bank, FARMERS, "Great Depression");
  addQuestions(bank, { course: "HIST 101", topic: "the new deal" }, [removal], NOW);
  addQuestions(bank, { course: "CS 124", topic: "recursion" }, [removal], NOW);
  assert(broadTopicNames(bank, BANKS).join() === "Great Depression,New deal", `broad names in the class: ${broadTopicNames(bank, BANKS)}`);
  assert(otherTopicNames(bank, BANKS).join() === "Great Depression on farms,New deal", `other topics in the class: ${otherTopicNames(bank, BANKS)}`);
  assert(!broadTopicNames(bank, FARMERS).includes("Great Depression"), "a topic's own broad name is not offered back to it alone");
});

test("topic names: renaming a broad topic renames it for every subtopic, and a name another broad topic has joins them", () => {
  const bank = emptyBank();
  for (const [about, label] of [[FARMERS, "Great Depression on farms"], [BANKS, "Depression bank failures"]]) {
    addQuestions(bank, about, [removal], NOW);
    setTopicLabel(bank, about, label);
    setBroadTopic(bank, about, "Great Depression");
  }
  const newDeal = { course: "HIST 101", topic: "new deal programs" };
  addQuestions(bank, newDeal, [removal], NOW);
  setTopicLabel(bank, newDeal, "New Deal");
  const key = broadKeyOf(topicEntryOf(bank, FARMERS));
  const renamed = renameBroadTopic(bank, key, "  The Depression ");
  assert(!renamed.error && renamed.from === "Great Depression" && renamed.name === "The Depression" && !renamed.joined, `renamed: ${JSON.stringify(renamed)}`);
  assert(broadNameOf(topicEntryOf(bank, BANKS)) === "The Depression" && renamed.key === broadKeyOf(topicEntryOf(bank, BANKS)), "every subtopic follows, and the new key is given back");
  assert(topicLabelOf(topicEntryOf(bank, FARMERS)) === "Great Depression on farms", "the subtopics keep their own names");
  const joined = renameBroadTopic(bank, renamed.key, "new deal");
  assert(joined.joined === "New Deal" && broadKeyOf(topicEntryOf(bank, newDeal)) === joined.key && broadKeyOf(topicEntryOf(bank, FARMERS)) === joined.key, `joined another broad topic: ${JSON.stringify(joined)}`);
  assert(Object.keys(bank.topics).length === 3, "grouped, not merged");
  assert(/name/i.test(renameBroadTopic(bank, joined.key, "  ").error ?? "") && renameBroadTopic(bank, "group:nowhere|x", "Y").error, "an empty name or a missing broad topic is refused");
});
