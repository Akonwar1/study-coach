// Checks on the test tools themselves.
import { assert, selectTests, test } from "./harness.js";

const sample = [
  { name: "Pomodoro: a deadline changes nothing", file: "adapt/pomodoro.js" },
  { name: "the quiz scrolls", file: "quiz.js" },
  { name: "Feynman: forgetting", file: "adapt/feynman.js" },
  { name: "the quiz shows each hint", file: "quiz.js" },
];
const names = (filter) => selectTests(sample, filter).map((t) => t.name).join(" | ");

test("npm test -- <words> runs only the tests whose names contain one of the words, ignoring case", () => {
  assert(names({ words: [] }) === sample.map((t) => t.name).join(" | "), "no words should run every test");
  assert(names({ words: ["pomodoro"] }) === "Pomodoro: a deadline changes nothing", `got ${names({ words: ["pomodoro"] })}`);
  assert(names({ words: ["SCROLLS", "feynman"] }) === "the quiz scrolls | Feynman: forgetting", `got ${names({ words: ["SCROLLS", "feynman"] })}`);
  assert(names({ words: ["nothing matches this"] }) === "", "a word that matches nothing should run nothing");
});

test("npm test -- <file>.js runs only the tests in that file, and can be combined with words", () => {
  assert(names({ files: ["quiz.js"] }) === "the quiz scrolls | the quiz shows each hint", `got ${names({ files: ["quiz.js"] })}`);
  assert(names({ files: ["pomodoro.js"] }) === "Pomodoro: a deadline changes nothing", "a method's rule cases are found by their file name alone");
  assert(names({ files: ["adapt/feynman.js", "quiz.js"] }) === "the quiz scrolls | Feynman: forgetting | the quiz shows each hint", `got ${names({ files: ["adapt/feynman.js", "quiz.js"] })}`);
  assert(names({ files: ["quiz.js"], words: ["hint"] }) === "the quiz shows each hint", "a file and a word should both have to match");
  assert(names({ files: ["iz.js"] }) === "", "part of a file name is not a file");
  assert(names({ files: ["no-such-file.js"] }) === "", "a file with no tests should run nothing");
});
