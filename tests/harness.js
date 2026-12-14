// The smallest possible test framework: tests register themselves here, and tests.html runs them and shows the results.
export const tests = [];
let loadingFile = null;
/** Called by tests.html before it loads each test file, so every test remembers the file it came from. */
export const loading = (file) => { loadingFile = file; };
export const test = (name, fn) => tests.push({ name, fn, file: loadingFile });
export const assert = (condition, message) => { if (!condition) throw new Error(message); };

const inFile = (file, wanted) => file === wanted || (file ?? "").endsWith(`/${wanted}`);
/**
 * The tests to run: those in any of `files` (a file name like "quiz.js", or "pomodoro.js" for adapt/pomodoro.js), whose
 * names contain any of `words`, ignoring case. An empty list does not narrow anything.
 */
export const selectTests = (all, { words = [], files = [] }) => all.filter(({ name, file }) =>
  (files.length === 0 || files.some((wanted) => inFile(file, wanted))) &&
  (words.length === 0 || words.some((word) => name.toLowerCase().includes(word.toLowerCase()))));
