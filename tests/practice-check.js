// Checking a written answer in the app itself, with no AI request: which of a question's key points the answer
// mentions, whether a worked problem's final number matches, and the mark that suggests.
import { checkWrittenAnswer, findNumbers, mentions } from "../src/practice-check.js";
import { assert, test } from "./harness.js";

const shortQuestion = {
  kind: "short-answer",
  prompt: "Why does a recursive function need a base case?",
  answer: "A base case is a case answered directly, so the calls stop instead of going on forever.",
  keyPoints: [
    { point: "A case answered without another call", terms: ["base case", "stopping condition", "directly"] },
    { point: "Without it the calls never stop", terms: ["forever", "infinite", "never stop", "stack overflow"] },
  ],
};
const problemQuestion = {
  kind: "problem",
  prompt: "Trace factorial(3).",
  answer: "6",
  steps: ["factorial(3) = 3 * factorial(2)", "factorial(2) = 2", "3 * 2 = 6"],
  keyPoints: [{ point: "Each call multiplies by one less", terms: ["multiply", "times", "*"] }],
};

test("practice check: a term matches whatever its case, plural or ending", () => {
  assert(mentions("Base Cases stop it", "base case"), "plural and capitals");
  assert(mentions("it is recursing", "recursion"), "a shared stem of 4+ letters counts");
  assert(mentions("the calls were waiting", "wait"), "-ing endings");
  assert(mentions("it runs infinitely", "infinite"), "word families");
  assert(!mentions("the case is basic", "base case"), "every word of a phrase must be there");
  assert(!mentions("a loop", "base case"), "unrelated words do not match");
  assert(mentions("3 * 2", "*"), "a symbol term matches the symbol");
});

test("practice check: key points the answer mentions are ticked, the rest are listed as not found", () => {
  const half = checkWrittenAnswer(shortQuestion, "You need a base case.");
  assert(half.points.length === 2, `two key points, got ${half.points.length}`);
  assert(half.points[0].found && !half.points[1].found, `first found, second not: ${JSON.stringify(half.points)}`);
  assert(half.suggested === "partly", `half the points should suggest Partly, got ${half.suggested}`);
  assert(checkWrittenAnswer(shortQuestion, "The base case stops it, otherwise it recurses forever.").suggested === "got", "all points: Got it");
  assert(checkWrittenAnswer(shortQuestion, "Because loops are slow.").suggested === "missed", "no points: Missed it");
});

test("practice check: an empty answer is not checked or marked", () => {
  const empty = checkWrittenAnswer(shortQuestion, "   ");
  assert(empty.points.length === 0 && empty.number === null && empty.suggested === null, `got ${JSON.stringify(empty)}`);
});

test("practice check: a question saved before key points existed is still checked without crashing", () => {
  const old = checkWrittenAnswer({ kind: "short-answer", prompt: "?", answer: "calls" }, "some calls");
  assert(old.points.length === 0 && old.suggested === null, `nothing to check against, got ${JSON.stringify(old)}`);
});

test("practice check: a worked problem's last number is compared with the answer", () => {
  const right = checkWrittenAnswer(problemQuestion, "3 * 2 = 6");
  assert(right.number?.match === true && right.number.expected === 6 && right.number.given === 6, `got ${JSON.stringify(right.number)}`);
  assert(right.suggested === "got", "a matching final number suggests Got it");
  const wrong = checkWrittenAnswer(problemQuestion, "3 * 1 = 3, then 3 * 2 = 5");
  assert(wrong.number?.match === false && wrong.number.given === 5, `the last number is the answer given, got ${JSON.stringify(wrong.number)}`);
  assert(wrong.suggested === "partly", "a wrong number with the right method suggests Partly");
  assert(checkWrittenAnswer(problemQuestion, "I think it is 7").suggested === "missed", "a wrong number and no method: Missed it");
  assert(checkWrittenAnswer(problemQuestion, "6.0").number.match, "6.0 is 6");
  assert(checkWrittenAnswer(problemQuestion, "I'm not sure").number === null, "no number given: no number check");
  const twoNumbers = checkWrittenAnswer({ ...problemQuestion, answer: "between 2 and 4" }, "3");
  assert(twoNumbers.number === null, "an answer with more than one number is not compared");
});

test("practice check: numbers are read with signs, decimals and thousands commas", () => {
  assert(findNumbers("x = -2.5, then 1,024 bytes").join() === "-2.5,1024", `got ${findNumbers("x = -2.5, then 1,024 bytes")}`);
  assert(findNumbers("6 calls").join() === "6", "units after the number are fine");
});
