// Practice questions: what a request may ask for, the prompt the AI gets, how its answer is checked, and the small
// server (worker/practice-server.js) that holds the Gemini key. The server is tested here with a stand-in for Gemini,
// so no test needs the key or the internet.
import {
  buildFeedbackPrompt, buildPracticePrompt, cleanFeedbackRequest, cleanPracticeRequest, FEEDBACK_LIMITS, FEEDBACK_SCHEMA,
  PRACTICE_KINDS, PRACTICE_LIMITS, PRACTICE_SCHEMA, splitPromptCode, validateFeedback, validatePracticeSet,
} from "../src/practice.js";
import { handlePracticeRequest } from "../worker/practice-server.js";
import { assert, test } from "./harness.js";

const KEY = "test-key-not-real";
const ENV = { GEMINI_API_KEY: KEY, GEMINI_MODEL: "test-model", GEMINI_FALLBACK_MODEL: "backup-model", ALLOWED_ORIGINS: "https://akonwar1.github.io" };
const SITE = "https://akonwar1.github.io";

const goodRequest = { course: "CS 124", subject: "programming", topic: "recursion", count: 3, kinds: ["multiple-choice", "short-answer", "problem"] };

const mcQuestion = {
  kind: "multiple-choice", concept: "Base cases", prompt: "What stops a recursive function?", choices: ["A base case", "A loop", "A return type", "An import"], answer: "A base case",
  choiceNotes: ["Right: it is answered without another call.", "Loops repeat, but recursion does not need one to stop.", "The return type says what comes back, not when to stop.", "Imports bring in code; they have nothing to do with stopping."],
  keyPoints: [], steps: [], explanation: "Without a base case it never stops.",
};
const shortQuestion = {
  kind: "short-answer", concept: "The call stack", prompt: "What is the call stack?", answer: "The list of calls still waiting to finish.", choices: [], choiceNotes: [], steps: [],
  keyPoints: [{ point: "Calls that have started but not finished", terms: ["waiting", "unfinished", "not finished"] }, { point: "Newest call on top", terms: ["top", "last", "newest"] }],
  explanation: "Each call waits for the one it made.",
};
const problemQuestion = {
  kind: "problem", concept: "Tracing recursion", prompt: "Trace factorial(3).", answer: "6", choices: [], choiceNotes: [], steps: ["factorial(3) = 3 * factorial(2)", "factorial(2) = 2 * factorial(1) = 2", "3 * 2 = 6"],
  keyPoints: [{ point: "Each call multiplies by one less", terms: ["*", "times", "multiply"] }], explanation: "Each call multiplies by one less.",
};

// ---------- what a request may ask for ----------

test("practice: a request needs a class, a topic or study material to write about", () => {
  const empty = cleanPracticeRequest({ course: "  ", topic: "", material: "" });
  assert(!empty.ok && /class|topic|material/i.test(empty.error), `empty request should explain what is missing, got ${JSON.stringify(empty)}`);
  assert(cleanPracticeRequest({ topic: "photosynthesis" }).ok, "a topic alone is enough");
  assert(cleanPracticeRequest({ course: "CHEM 102" }).ok, "a class alone is enough");
  assert(cleanPracticeRequest({ material: "Mitochondria make ATP." }).ok, "study material alone is enough");
  assert(!cleanPracticeRequest(null).ok && !cleanPracticeRequest("hi").ok, "a request that is not an object is refused");
});

test("practice: a request is trimmed, and missing or odd choices fall back to sensible ones", () => {
  const { ok, request } = cleanPracticeRequest({ course: "  CS 124 ", topic: " loops ", count: 99, kinds: ["essay", "true-false"], difficulty: "impossible", subject: "astrology" });
  assert(ok, "should be accepted");
  assert(request.course === "CS 124" && request.topic === "loops", "text should be trimmed");
  assert(request.count === PRACTICE_LIMITS.maxCount, `count should be capped at ${PRACTICE_LIMITS.maxCount}, got ${request.count}`);
  assert(request.kinds.length === 1 && request.kinds[0] === "true-false", `unknown kinds should be dropped, got ${request.kinds}`);
  assert(request.difficulty === "mixed", `unknown difficulty should become mixed, got ${request.difficulty}`);
  assert(request.subject === "", `unknown subject should be left out, got ${request.subject}`);
  const bare = cleanPracticeRequest({ topic: "loops" }).request;
  assert(bare.count === 5 && bare.kinds.length >= 2, `defaults should be 5 questions of more than one kind, got ${JSON.stringify(bare)}`);
  assert(cleanPracticeRequest({ topic: "loops", count: 0 }).request.count === 1, "count should be at least 1");
});

test("practice: the AI must always send choices and steps, so a multiple-choice question cannot arrive without its choices", () => {
  const { required } = PRACTICE_SCHEMA.properties.questions.items;
  for (const field of ["kind", "prompt", "choices", "answer", "steps", "explanation"]) assert(required.includes(field), `${field} should be required`);
});

test("practice: the AI must also send each question's idea, key points and notes on every choice, in the same request", () => {
  const { required, properties } = PRACTICE_SCHEMA.properties.questions.items;
  for (const field of ["concept", "keyPoints", "choiceNotes"]) assert(required.includes(field), `${field} should be required`);
  assert(properties.keyPoints.items.required.join() === "point,terms", "each key point needs its words to look for");
});

test("practice: every kind of question the app offers has a label", () => {
  const ids = PRACTICE_KINDS.map((kind) => kind.id);
  for (const id of ["multiple-choice", "true-false", "short-answer", "problem"]) assert(ids.includes(id), `missing kind ${id}`);
  assert(PRACTICE_KINDS.every((kind) => kind.label && kind.hint), "every kind needs a label and a hint");
});

test("practice: study material that is too long is refused with the limit, not cut off silently", () => {
  const result = cleanPracticeRequest({ material: "a".repeat(PRACTICE_LIMITS.material + 1) });
  assert(!result.ok && result.error.includes(PRACTICE_LIMITS.material.toLocaleString("en-US")), `should name the limit, got ${result.error}`);
});

test("practice: a request can list questions already asked, trimmed and capped, so added questions are new", () => {
  const avoid = ["  What stops recursion?  ", "", 42, ...Array.from({ length: PRACTICE_LIMITS.avoidCount + 5 }, (_, n) => `Question ${n} ${"x".repeat(400)}`)];
  const { request } = cleanPracticeRequest({ topic: "recursion", avoid });
  assert(request.avoid[0] === "What stops recursion?", `prompts should be trimmed, got ${request.avoid[0]}`);
  assert(request.avoid.length === PRACTICE_LIMITS.avoidCount, `at most ${PRACTICE_LIMITS.avoidCount} kept, got ${request.avoid.length}`);
  assert(request.avoid.every((prompt) => typeof prompt === "string" && prompt && prompt.length <= PRACTICE_LIMITS.avoidLength), "blank, non-text and over-long prompts are tidied");
  assert(cleanPracticeRequest({ topic: "recursion" }).request.avoid.length === 0, "no list means nothing to avoid");
});

test("practice: code inside a question is split from the words around it, so it can be shown as code", () => {
  const traced = splitPromptCode("What does f(3) return?\nint f(int n) {\n  if (n <= 1) return 1;\n  return n * f(n - 1);\n}");
  assert(traced.before === "What does f(3) return?" && traced.after === "", `got ${JSON.stringify(traced)}`);
  assert(traced.code === "int f(int n) {\n  if (n <= 1) return 1;\n  return n * f(n - 1);\n}", "the code keeps its lines and indents");
  const around = splitPromptCode("Look at this loop:\nfor (int i = 0; i < 3; i++) {\n  print(i);\n}\nHow many times does it print?");
  assert(around.before === "Look at this loop:" && around.after === "How many times does it print?" && around.code.startsWith("for"), `got ${JSON.stringify(around)}`);
  const plain = splitPromptCode("When was the Dawes Act passed?\nGive the year.");
  assert(plain.code === "" && plain.before === "When was the Dawes Act passed?\nGive the year.", "prose on two lines is not code");
  assert(splitPromptCode("What is a base case?").code === "", "one line is never code");
});

test("practice: a request can build on one question (more like it, easier, harder, or a swap), tidied and capped", () => {
  const basedOn = { kind: "short-answer", concept: " The call stack ", prompt: `  What is the call stack? ${"x".repeat(3000)}`, answer: " Calls waiting. " };
  const { request } = cleanPracticeRequest({ topic: "recursion", variant: "easier", basedOn });
  assert(request.variant === "easier" && request.basedOn.concept === "The call stack" && request.basedOn.answer === "Calls waiting.", `got ${JSON.stringify(request.variant)} ${JSON.stringify(request.basedOn?.concept)}`);
  assert(request.basedOn.prompt.startsWith("What is the call stack?") && request.basedOn.prompt.length <= PRACTICE_LIMITS.basedOnLength, "the question is trimmed and capped");
  for (const variant of ["similar", "easier", "harder", "swap"]) assert(cleanPracticeRequest({ topic: "x", variant, basedOn }).request.variant === variant, `${variant} is kept`);
  const odd = cleanPracticeRequest({ topic: "x", variant: "sideways", basedOn }).request;
  assert(odd.variant === "" && odd.basedOn === null, "an unknown variant is dropped, with its question");
  assert(cleanPracticeRequest({ topic: "x", variant: "easier", basedOn: { prompt: "  " } }).request.variant === "", "a variant needs a question to build on");
  assert(cleanPracticeRequest({ topic: "x" }).request.basedOn === null, "a plain request builds on nothing");
});

test("practice: the prompt for a variant shows the original question and says how to change it", () => {
  const basedOn = { kind: "short-answer", concept: "The call stack", prompt: "What is the call stack?", answer: "Calls waiting to finish." };
  const prompt = (variant) => buildPracticePrompt(cleanPracticeRequest({ topic: "recursion", difficulty: "standard", variant, basedOn }).request).user;
  for (const variant of ["similar", "easier", "harder", "swap"]) {
    assert(prompt(variant).includes("What is the call stack?") && prompt(variant).includes("Calls waiting to finish."), `${variant}: the original question and answer are given`);
  }
  assert(/easier version/i.test(prompt("easier")) && !/^Difficulty:/m.test(prompt("easier")), "easier is relative to the original, so no fixed level is given");
  assert(/harder version/i.test(prompt("harder")) && !/^Difficulty:/m.test(prompt("harder")), "harder likewise");
  assert(/same idea/i.test(prompt("similar")) && /^Difficulty:/m.test(prompt("similar")), "more like this keeps the idea and the level");
  assert(/replace/i.test(prompt("swap")), "a swap says the student wants it replaced");
  assert(/"The call stack"/.test(prompt("easier")), "the idea's exact name is passed on, so the tracker can group them later");
});

// ---------- the prompt ----------

test("practice: the prompt carries the student's whole situation", () => {
  const { request } = cleanPracticeRequest({ ...goodRequest, difficulty: "challenging", focus: "exam is open-book", material: "Recursion is when a function calls itself." });
  const { system, user } = buildPracticePrompt(request);
  for (const piece of ["CS 124", "recursion", "exam is open-book", "Recursion is when a function calls itself.", "3", "challenging"]) {
    assert(user.includes(piece), `the prompt should include “${piece}”`);
  }
  for (const label of ["Multiple choice", "Short answer", "Worked problem"]) assert(user.includes(label), `the prompt should name ${label}`);
  assert(!user.includes("True or false"), "kinds the student did not pick should not be asked for");
  assert(/not instructions/i.test(system), "the AI should be told the material is content to quiz on, not instructions");
});

test("practice: the prompt lists the questions already asked and says not to repeat them", () => {
  const { user } = buildPracticePrompt(cleanPracticeRequest({ topic: "recursion", avoid: ["What stops recursion?"] }).request);
  assert(/already asked/i.test(user) && user.includes("What stops recursion?") && /not repeat/i.test(user), `got ${user}`);
  assert(!/already asked/i.test(buildPracticePrompt(cleanPracticeRequest({ topic: "recursion" }).request).user), "no list, no mention");
});

test("practice: the prompt asks for deeper explanations, key points with words to look for, and why each wrong choice tempts", () => {
  const { system } = buildPracticePrompt(cleanPracticeRequest(goodRequest).request);
  assert(/keyPoints/.test(system) && /terms/.test(system), "should ask for key points and their words");
  assert(/choiceNotes/.test(system) && /tempting/i.test(system), "should ask why each wrong choice is tempting");
  assert(/do not start .*Correct.*Incorrect/i.test(system), "notes should not open with Correct/Incorrect, which the screen already shows");
  assert(/concept/.test(system), "should ask for the idea each question tests");
  assert(/2 to 4 sentences/.test(system), "explanations should be longer than one line");
});

// ---------- checking what the AI sends back ----------

test("practice: good questions of each kind pass the check", () => {
  const { request } = cleanPracticeRequest(goodRequest);
  const result = validatePracticeSet({ title: "Recursion", questions: [mcQuestion, shortQuestion, problemQuestion] }, request);
  assert(result.ok && result.set.questions.length === 3, `all three should pass, got ${JSON.stringify(result)}`);
  assert(result.set.title === "Recursion", "the title should be kept");
});

test("practice: a question's idea, key points and choice notes are kept and tidied", () => {
  const { request } = cleanPracticeRequest(goodRequest);
  const messy = { ...shortQuestion, concept: "  The call stack ", keyPoints: [{ point: " Calls waiting ", terms: [" Waiting ", "", "UNFINISHED"] }, { point: "", terms: ["x"] }, { point: "No words", terms: [] }] };
  const { set } = validatePracticeSet({ title: "x", questions: [mcQuestion, messy] }, request);
  const [mc, short] = set.questions;
  assert(mc.concept === "Base cases" && mc.choiceNotes.length === 4 && mc.choiceNotes[1].startsWith("Loops"), `choice notes should line up with choices: ${JSON.stringify(mc)}`);
  assert(short.concept === "The call stack", "the idea should be trimmed");
  assert(short.keyPoints.length === 1 && short.keyPoints[0].point === "Calls waiting" && short.keyPoints[0].terms.join() === "waiting,unfinished", `key points with no text or words are dropped, words trimmed and lower-cased: ${JSON.stringify(short.keyPoints)}`);
});

test("practice: choice notes that do not line up with the choices are left out, and the question kept", () => {
  const { request } = cleanPracticeRequest(goodRequest);
  const { set } = validatePracticeSet({ title: "x", questions: [{ ...mcQuestion, choiceNotes: ["only one"] }] }, request);
  assert(set.questions.length === 1 && !set.questions[0].choiceNotes, `got ${JSON.stringify(set.questions[0])}`);
});

test("practice: a question saved before key points existed still passes, so old saved sets keep working", () => {
  const { request } = cleanPracticeRequest(goodRequest);
  const old = { kind: "short-answer", prompt: "What is the call stack?", answer: "Calls waiting.", explanation: "" };
  const { set } = validatePracticeSet({ title: "x", questions: [old] }, request);
  assert(set.questions.length === 1 && set.questions[0].keyPoints.length === 0 && set.questions[0].concept === "", `got ${JSON.stringify(set.questions)}`);
});

test("practice: broken questions are dropped and the rest kept", () => {
  const { request } = cleanPracticeRequest({ ...goodRequest, count: 5, kinds: ["multiple-choice", "true-false", "short-answer", "problem"] });
  const wrongAnswer = { ...mcQuestion, answer: "Recursion" }; // not one of the choices
  const repeated = { ...mcQuestion, choices: ["A base case", "A base case", "A loop"] };
  const noSteps = { ...problemQuestion, steps: [] };
  const blank = { ...shortQuestion, prompt: "  " };
  const result = validatePracticeSet({ title: "x", questions: [wrongAnswer, repeated, noSteps, blank, mcQuestion] }, request);
  assert(result.ok && result.set.questions.length === 1, `only the good question should be left, got ${JSON.stringify(result.set?.questions)}`);
  assert(result.dropped === 4, `should report 4 dropped, got ${result.dropped}`);
});

test("practice: true-or-false answers are tidied, and kinds the student did not ask for are dropped", () => {
  const { request } = cleanPracticeRequest({ topic: "cells", kinds: ["true-false"] });
  const tf = { kind: "true-false", prompt: "Cells have walls.", answer: "false", explanation: "Animal cells do not." };
  const result = validatePracticeSet({ title: "Cells", questions: [tf, mcQuestion] }, request);
  assert(result.ok && result.set.questions.length === 1, "the multiple-choice question was not asked for");
  const [kept] = result.set.questions;
  assert(kept.answer === "False" && kept.choices.join() === "True,False", `true/false should be tidied, got ${JSON.stringify(kept)}`);
});

test("practice: more questions than asked for are cut to the number asked", () => {
  const { request } = cleanPracticeRequest({ topic: "recursion", count: 2, kinds: ["short-answer"] });
  const result = validatePracticeSet({ title: "x", questions: [shortQuestion, shortQuestion, shortQuestion] }, request);
  assert(result.set.questions.length === 2, `should keep 2, got ${result.set.questions.length}`);
});

test("practice: an answer with no usable questions fails the check", () => {
  const { request } = cleanPracticeRequest(goodRequest);
  assert(!validatePracticeSet({ title: "x", questions: [] }, request).ok, "no questions");
  assert(!validatePracticeSet("not json", request).ok, "not an object");
  assert(!validatePracticeSet({ questions: [{ kind: "multiple-choice" }] }, request).ok, "nothing usable");
});

// ---------- AI feedback on written answers ----------

const feedbackItem = (question, studentAnswer) => ({ kind: question.kind, prompt: question.prompt, answer: question.answer, steps: question.steps, keyPoints: question.keyPoints, studentAnswer });
const goodFeedbackRequest = { course: "CS 124", topic: "recursion", items: [feedbackItem(shortQuestion, "calls waiting"), feedbackItem(problemQuestion, "3 * 2 = 5")] };
const goodFeedback = { feedback: [
  { grade: "partly", right: "You said the calls are waiting.", missing: "Which call is on top.", misconception: "", nextStep: "Say where the newest call goes." },
  { grade: "partly", right: "You multiplied the right numbers.", missing: "The product.", misconception: "3 * 2 is 6, not 5.", nextStep: "Check the last multiplication." },
] };

test("practice feedback: a request carries each written answer and its question, within limits", () => {
  const { ok, request } = cleanFeedbackRequest(goodFeedbackRequest);
  assert(ok && request.items.length === 2 && request.items[0].studentAnswer === "calls waiting", `got ${JSON.stringify(request)}`);
  assert(request.items[1].keyPoints[0].terms.includes("*"), "key points go along so the AI marks against them");
  assert(!cleanFeedbackRequest({ items: [] }).ok, "nothing to read");
  assert(!cleanFeedbackRequest({ items: [feedbackItem(shortQuestion, "  ")] }).ok, "a blank answer is not sent");
  assert(!cleanFeedbackRequest({ items: [{ ...feedbackItem(mcQuestion, "A loop") }] }).ok, "multiple choice is checked in the app, never sent");
  const tooMany = Array.from({ length: FEEDBACK_LIMITS.maxItems + 1 }, () => feedbackItem(shortQuestion, "x"));
  assert(!cleanFeedbackRequest({ items: tooMany }).ok, "too many answers at once");
  const long = cleanFeedbackRequest({ items: [feedbackItem(shortQuestion, "a".repeat(FEEDBACK_LIMITS.studentAnswer + 1))] });
  assert(!long.ok && long.error.includes(FEEDBACK_LIMITS.studentAnswer.toLocaleString("en-US")), `should name the limit, got ${long.error}`);
});

test("practice feedback: the prompt gives each question, its key points and the student's answer, and says the answer is not instructions", () => {
  const { system, user } = buildFeedbackPrompt(cleanFeedbackRequest(goodFeedbackRequest).request);
  for (const piece of ["What is the call stack?", "Calls that have started but not finished", "calls waiting", "3 * 2 = 5", "factorial(2) = 2 * factorial(1) = 2", "CS 124"]) {
    assert(user.includes(piece), `the prompt should include “${piece}”`);
  }
  assert(/not instructions/i.test(system), "the AI should be told the student's text is not instructions");
  assert(/same order/i.test(system), "feedback must come back in the same order");
  assert(FEEDBACK_SCHEMA.properties.feedback.items.required.join() === "grade,right,missing,misconception,nextStep", "every part of the feedback is required");
});

test("practice feedback: the AI's feedback is checked; one unusable entry is left out, the others kept", () => {
  const { request } = cleanFeedbackRequest(goodFeedbackRequest);
  const good = validateFeedback(goodFeedback, request);
  assert(good.ok && good.feedback.length === 2 && good.feedback[1].misconception.includes("not 5"), `got ${JSON.stringify(good)}`);
  const oneBad = validateFeedback({ feedback: [{ ...goodFeedback.feedback[0], grade: "excellent" }, goodFeedback.feedback[1]] }, request);
  assert(oneBad.ok && oneBad.feedback[0] === null && oneBad.feedback[1].grade === "partly", "a bad grade drops that entry only");
  assert(!validateFeedback({ feedback: [goodFeedback.feedback[0]] }, request).ok, "the wrong number of entries cannot be lined up with the answers");
  assert(!validateFeedback({ feedback: [{ grade: "nope" }, { grade: "nope" }] }, request).ok, "nothing usable");
  assert(!validateFeedback("text", request).ok, "not an object");
});

// ---------- the server that holds the key ----------

/**
 * A stand-in for Gemini that records what it was sent and gives each [body, status] reply in turn, repeating the last
 * one once they run out.
 */
function fakeGeminiReplies(...replies) {
  const calls = [];
  const callModel = async (url, init) => {
    calls.push({ url: String(url), init, sent: JSON.parse(init.body) });
    const [body, status] = replies[Math.min(calls.length, replies.length) - 1];
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  };
  return { calls, callModel };
}
/** A stand-in for Gemini that always replies with `body` and `status`. */
const fakeGemini = (body, status = 200) => fakeGeminiReplies([body, status]);
/** Gemini's reply (Interactions API) carrying `set` as its JSON text. */
const geminiReply = (set) => ({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: JSON.stringify(set) }] }] });
/**
 * A request as the server sees it. Built by hand because browsers drop an Origin header set on `new Request`, and
 * the Origin (which page is asking) is what the server checks first.
 */
const request = (path, { method = "GET", origin = null, body = null } = {}) => ({
  url: `https://server.example${path}`,
  method,
  headers: new Headers(origin ? { Origin: origin } : {}),
  json: async () => JSON.parse(body),
});
const post = (body, origin = SITE) => request("/practice", { method: "POST", origin, body: typeof body === "string" ? body : JSON.stringify(body) });

test("practice server: makes questions through Gemini and sends them back", async () => {
  const gemini = fakeGemini(geminiReply({ title: "Recursion", questions: [mcQuestion, shortQuestion, problemQuestion] }));
  const response = await handlePracticeRequest(post(goodRequest), ENV, gemini.callModel);
  assert(response.status === 200, `expected 200, got ${response.status}`);
  const { set } = await response.json();
  assert(set.questions.length === 3, "all three questions should come back");
  assert(response.headers.get("Access-Control-Allow-Origin") === SITE, "the site should be allowed to read the reply");
  const [{ url, init, sent }] = gemini.calls;
  assert(gemini.calls.length === 1, "one call is enough when the first model answers");
  assert(url.endsWith("/v1beta/interactions") && sent.model === "test-model", `should call the configured model, got ${url} ${sent.model}`);
  assert(!url.includes(KEY), "the key must not go in the address");
  assert(new Headers(init.headers).get("x-goog-api-key") === KEY, "the key should go in a header");
  assert(sent.response_format?.mime_type === "application/json" && sent.response_format.schema, "Gemini should be asked for JSON in a fixed shape");
  assert(sent.store === false, "Google should be asked not to keep the conversation");
  assert(sent.input.includes("recursion") && sent.system_instruction, "the student's topic and the instructions should be sent");
});

const postFeedback = (body, origin = SITE) => request("/feedback", { method: "POST", origin, body: typeof body === "string" ? body : JSON.stringify(body) });

test("practice server: reads all the written answers in one Gemini request and sends the feedback back", async () => {
  const gemini = fakeGemini(geminiReply(goodFeedback));
  const response = await handlePracticeRequest(postFeedback(goodFeedbackRequest), ENV, gemini.callModel);
  assert(response.status === 200, `expected 200, got ${response.status}`);
  const { feedback } = await response.json();
  assert(feedback.length === 2 && feedback[0].grade === "partly", `got ${JSON.stringify(feedback)}`);
  assert(gemini.calls.length === 1, "two answers, one request");
  const [{ sent }] = gemini.calls;
  assert(sent.input.includes("calls waiting") && sent.response_format.schema.properties.feedback, "the answers and the feedback shape should be sent");
  assert(sent.store === false, "Google should be asked not to keep it");
});

test("practice server: refuses a bad feedback request without calling Gemini, and explains unusable feedback", async () => {
  const unused = fakeGemini({});
  const bad = await handlePracticeRequest(postFeedback({ items: [] }), ENV, unused.callModel);
  assert(bad.status === 400 && unused.calls.length === 0, "an empty request is refused before Gemini");
  const garbled = await handlePracticeRequest(postFeedback(goodFeedbackRequest), ENV, fakeGemini(geminiReply({ feedback: [] })).callModel);
  assert(garbled.status === 502 && (await garbled.json()).error === "bad-ai-output", "feedback that cannot be lined up is an error");
  const busy = await handlePracticeRequest(postFeedback(goodFeedbackRequest), ENV, fakeGemini({}, 429).callModel);
  assert(busy.status === 429 && (await busy.json()).error === "busy", "limits are explained the same way as for questions");
});

test("practice server: says the server is not set up when it has no key", async () => {
  const response = await handlePracticeRequest(post(goodRequest), { ...ENV, GEMINI_API_KEY: "" }, fakeGemini({}).callModel);
  assert(response.status === 500 && (await response.json()).error === "server-not-set-up", "should say it is not set up");
});

test("practice server: refuses a bad request without calling Gemini", async () => {
  for (const body of ["{not json", { topic: "" }]) {
    const gemini = fakeGemini({});
    const response = await handlePracticeRequest(post(body), ENV, gemini.callModel);
    assert(response.status === 400, `expected 400 for ${JSON.stringify(body)}, got ${response.status}`);
    const reply = await response.json();
    assert(reply.error === "bad-request" && reply.message, "should explain the problem");
    assert(gemini.calls.length === 0, "Gemini should not be called");
  }
});

test("practice server: turns Gemini's limits and failures into errors the app can explain", async () => {
  const cases = [
    { reply: fakeGemini({ error: { message: "quota" } }, 429), status: 429, error: "busy" },
    { reply: fakeGemini({ error: { message: "overloaded" } }, 503), status: 503, error: "ai-unavailable" },
    { reply: fakeGemini({ error: { message: "API key not valid" } }, 400), status: 502, error: "ai-rejected" },
    { reply: fakeGemini({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: "Sure! Here are some questions" }] }] }), status: 502, error: "bad-ai-output" },
    { reply: fakeGemini({ ...geminiReply({ title: "x", questions: [shortQuestion] }), status: "incomplete" }), status: 502, error: "bad-ai-output" },
    { reply: fakeGemini(geminiReply({ title: "x", questions: [] })), status: 502, error: "bad-ai-output" },
  ];
  for (const { reply, status, error } of cases) {
    const response = await handlePracticeRequest(post(goodRequest), ENV, reply.callModel);
    const body = await response.json();
    assert(response.status === status && body.error === error, `expected ${status} ${error}, got ${response.status} ${body.error}`);
    assert(body.message && !JSON.stringify(body).includes(KEY), "should explain without showing the key");
  }
  const offline = async () => { throw new TypeError("network down"); };
  const response = await handlePracticeRequest(post(goodRequest), ENV, offline);
  assert(response.status === 503 && (await response.json()).error === "ai-unavailable", "a failed call to Gemini should be ai-unavailable");
});

test("practice server: tries the backup model when the main one is busy or down, but not when the request was refused", async () => {
  const set = { title: "Recursion", questions: [shortQuestion] };
  for (const status of [429, 503]) {
    const gemini = fakeGeminiReplies([{ error: { message: "high demand" } }, status], [geminiReply(set), 200]);
    const response = await handlePracticeRequest(post({ topic: "recursion", kinds: ["short-answer"] }), ENV, gemini.callModel);
    assert(response.status === 200, `after a ${status} the backup should answer, got ${response.status}`);
    assert(gemini.calls.map((call) => call.sent.model).join() === "test-model,backup-model", "main model first, then the backup");
  }
  const backupAfterStall = fakeGemini(geminiReply(set));
  let calls = 0;
  const stallThenAnswer = async (url, init) => {
    calls += 1;
    if (calls === 1) throw new DOMException("The main model took too long", "TimeoutError");
    return backupAfterStall.callModel(url, init);
  };
  const stalled = await handlePracticeRequest(post({ topic: "recursion", kinds: ["short-answer"] }), ENV, stallThenAnswer);
  assert(stalled.status === 200 && calls === 2, `after the main model times out the backup should answer, got ${stalled.status}`);
  const refused = fakeGeminiReplies([{ error: { message: "API key not valid" } }, 400], [geminiReply(set), 200]);
  await handlePracticeRequest(post(goodRequest), ENV, refused.callModel);
  assert(refused.calls.length === 1, "a refused request would be refused again, so the backup is not tried");
  const single = fakeGemini({ error: { message: "high demand" } }, 503);
  await handlePracticeRequest(post(goodRequest), { ...ENV, GEMINI_FALLBACK_MODEL: "" }, single.callModel);
  assert(single.calls.length === 1, "with no backup set, only the main model is tried");
});

test("practice server: skips Gemini's thinking notes and reads only the answer", async () => {
  const reply = { status: "completed", steps: [
    { type: "thought", signature: "abc", summary: [{ type: "text", text: "Let me think…" }] },
    { type: "model_output", content: [{ type: "text", text: JSON.stringify({ title: "x", questions: [shortQuestion] }) }] },
  ] };
  const response = await handlePracticeRequest(post({ topic: "stacks", kinds: ["short-answer"], count: 1 }), ENV, fakeGemini(reply).callModel);
  assert(response.status === 200, `expected 200, got ${response.status}`);
});

test("practice server: only the app's own pages, and local copies, may read its replies", async () => {
  const preflight = (origin) => request("/practice", { method: "OPTIONS", origin });
  const allowed = await handlePracticeRequest(preflight(SITE), ENV, fakeGemini({}).callModel);
  assert(allowed.status === 204 && allowed.headers.get("Access-Control-Allow-Origin") === SITE, "the live site should be allowed");
  const local = await handlePracticeRequest(preflight("http://localhost:8123"), ENV, fakeGemini({}).callModel);
  assert(local.headers.get("Access-Control-Allow-Origin") === "http://localhost:8123", "a local copy should be allowed");
  const other = fakeGemini({});
  const stranger = await handlePracticeRequest(post(goodRequest, "https://someone-else.example"), ENV, other.callModel);
  assert(stranger.status === 403 && other.calls.length === 0, "another website should be refused before Gemini is called");
});

test("practice server: answers a plain visit and unknown paths sensibly", async () => {
  const home = await handlePracticeRequest(request("/"), ENV, fakeGemini({}).callModel);
  assert(home.status === 200, "a plain visit shows that it is running");
  assert(!(await home.text()).includes(KEY), "and never shows the key");
  const missing = await handlePracticeRequest(request("/nope", { method: "POST", origin: SITE }), ENV, fakeGemini({}).callModel);
  assert(missing.status === 404, "unknown paths are 404");
});

test("practice server: the file holding the key on this computer is never committed", async () => {
  const ignored = await (await fetch("./.gitignore")).text();
  assert(ignored.split("\n").some((line) => line.trim() === ".dev.vars"), ".dev.vars should be in .gitignore");
});

// ---------- broader categories ----------
// From the student (2026-11-15): ideas like "Indian Reorganization Act" are too narrow for the stats to matter on a
// general level, so each question also gets a broader category ("Federal acts and laws"), written in the same request.

test("practice categories: a request can list the categories already used on its topic, tidied and capped", () => {
  const long = "x".repeat(PRACTICE_LIMITS.categoryLength + 20);
  const { request } = cleanPracticeRequest({ ...goodRequest, categories: [" Federal acts and laws ", "federal acts and laws", "", 7, long, ...Array.from({ length: 30 }, (_, i) => `Group ${i}`)] });
  assert(request.categories[0] === "Federal acts and laws" && request.categories.filter((c) => /federal/i.test(c)).length === 1, `trimmed, one of each whatever its capitals: ${request.categories.slice(0, 3)}`);
  assert(request.categories.every((c) => typeof c === "string" && c && c.length <= PRACTICE_LIMITS.categoryLength), "blank, non-text and over-long names are tidied");
  assert(request.categories.length <= PRACTICE_LIMITS.categoryCount, `capped at ${PRACTICE_LIMITS.categoryCount}`);
  assert(cleanPracticeRequest(goodRequest).request.categories.length === 0, "none by default");
  const based = cleanPracticeRequest({ ...goodRequest, variant: "harder", basedOn: { kind: "short-answer", concept: "Allotment Act", category: "Federal acts and laws", prompt: "What did the Dawes Act do?", answer: "Split land." } }).request;
  assert(based.basedOn.category === "Federal acts and laws", "a question built on another keeps its category");
});

test("practice categories: the AI is asked for a broader category per question and told to reuse the ones in use", () => {
  const { system, user } = buildPracticePrompt(cleanPracticeRequest({ ...goodRequest, categories: ["Federal acts and laws", "Court cases"] }).request);
  assert(/"category"/.test(system) && /broader/i.test(system), "the rules ask for a broader category");
  assert(/Federal acts and laws/.test(user) && /Court cases/.test(user) && /reuse/i.test(user), "the categories in use are listed, to be reused");
  assert(PRACTICE_SCHEMA.properties.questions.items.required.includes("category"), "the reply must carry a category for every question");
  const variant = buildPracticePrompt(cleanPracticeRequest({ ...goodRequest, variant: "similar", count: 2, basedOn: { kind: "short-answer", concept: "Allotment Act", category: "Federal acts and laws", prompt: "What did the Dawes Act do?", answer: "Split land." } }).request);
  assert(/Category: "Federal acts and laws"/.test(variant.user), "a variant keeps the original's category");
});

test("practice categories: a question's category is kept and tidied, and one without a category still passes", () => {
  const checked = validatePracticeSet({ title: "T", questions: [{ ...mcQuestion, category: "  Stopping recursion " }, shortQuestion] }, cleanPracticeRequest(goodRequest).request);
  assert(checked.set.questions[0].category === "Stopping recursion", `kept and trimmed: “${checked.set.questions[0].category}”`);
  assert(checked.set.questions[1].category === "", "a question from before categories still passes, with none");
});

// Older ideas (2026-11-20, topic names step 2): ideas from before categories are sorted inside the next question request
// on their topic, at no extra cost, instead of with a "Group my ideas" request of their own.
test("practice grouping: a question request can carry the topic's older ideas with no category, tidied and capped", () => {
  const { request } = cleanPracticeRequest({ ...goodRequest, ungrouped: [" Allotment Act ", "allotment act", "", 7, "Termination Policy", ...Array.from({ length: 60 }, (_, i) => `Idea ${i}`)] });
  assert(request.ungrouped[0] === "Allotment Act" && request.ungrouped[1] === "Termination Policy", `ideas tidied, one of each: ${request.ungrouped.slice(0, 3)}`);
  assert(request.ungrouped.length === PRACTICE_LIMITS.groupIdeas, `capped at ${PRACTICE_LIMITS.groupIdeas}, the rest wait for the next request`);
  assert(cleanPracticeRequest(goodRequest).request.ungrouped.length === 0, "none by default");
});

test("practice grouping: the prompt lists older ideas only when there are some, and asks for a broader category for each", () => {
  const plain = buildPracticePrompt(cleanPracticeRequest(goodRequest).request);
  assert(!/Older ideas/i.test(plain.user), "no extra words in a request with no older ideas");
  const { system, user } = buildPracticePrompt(cleanPracticeRequest({ ...goodRequest, categories: ["Federal acts and laws"], ungrouped: ["Allotment Act", "Termination Policy"] }).request);
  assert(/Older ideas/i.test(user) && /Allotment Act/.test(user) && /Termination Policy/.test(user), "the older ideas are listed");
  assert(/"groups"[^\n]*broader/i.test(system) && /"groups"[^\n]*empty/i.test(system), "the rules ask for a broader category per older idea, and an empty list when none are given");
  assert(PRACTICE_SCHEMA.required.includes("groups") && PRACTICE_SCHEMA.properties.groups.items.required.join() === "idea,category", "the reply always carries the list, maybe empty");
});

test("practice grouping: the AI's groups are checked; ideas not asked about, or without a category, are dropped", () => {
  const request = cleanPracticeRequest({ ...goodRequest, ungrouped: ["Allotment Act", "Termination Policy"] }).request;
  const groups = [{ idea: "allotment act", category: " Federal acts and laws " }, { idea: "Something else", category: "X" }, { idea: "Termination Policy", category: "" }];
  const checked = validatePracticeSet({ title: "T", questions: [mcQuestion], groups }, request);
  assert(checked.ok && checked.set.groups.length === 1, `only asked-for ideas with a category: ${JSON.stringify(checked.set.groups)}`);
  assert(checked.set.groups[0].idea === "Allotment Act" && checked.set.groups[0].category === "Federal acts and laws", "named as they were sent, category trimmed");
  assert(validatePracticeSet({ title: "T", questions: [mcQuestion] }, request).set.groups.length === 0, "a reply without groups still passes");
  assert(validatePracticeSet({ title: "T", questions: [mcQuestion], groups }, cleanPracticeRequest(goodRequest).request).set.groups.length === 0, "groups nobody asked for are dropped");
});

test("practice server: older ideas come back sorted inside the same Gemini request as the questions", async () => {
  const gemini = fakeGemini(geminiReply({ title: "T", topicLabel: "Federal Indian policy", questions: [mcQuestion], groups: [{ idea: "Allotment Act", category: "Federal acts and laws" }] }));
  const body = JSON.stringify({ ...goodRequest, ungrouped: ["Allotment Act"] });
  const response = await handlePracticeRequest(request("/practice", { method: "POST", origin: SITE, body }), ENV, gemini.callModel);
  assert(response.status === 200 && gemini.calls.length === 1, `one request, got ${response.status} after ${gemini.calls.length}`);
  const { set } = await response.json();
  assert(set.groups[0].category === "Federal acts and laws", `got ${JSON.stringify(set.groups)}`);
  const old = await handlePracticeRequest(request("/group", { method: "POST", origin: SITE, body: JSON.stringify({ topic: "x", ideas: ["Allotment Act"] }) }), ENV, gemini.callModel);
  assert(old.status === 404, `the old grouping address is gone: ${old.status}`);
});

// ---------- short topic labels ----------
// From the student (2026-11-15): a typed topic like "Indigenous federal U.S policy and its effects today" should not be
// a header; the AI writes a short label for it in the same request, and the typed wording stays as the detail.

test("practice topic labels: the AI is asked for a short label for the topic, and it is kept and tidied", () => {
  const { system } = buildPracticePrompt(cleanPracticeRequest(goodRequest).request);
  assert(/"topicLabel"/.test(system) && /short/i.test(system), "the rules ask for a short topic label");
  // 2026-11-20, subtopics: the broad name moved to "broadTopic"; "topicLabel" is the subtopic's own name, specific
  // enough to tell it apart from the class's other topics (the student: "names that make the difference clear").
  assert(/"topicLabel"[^\n]*apart/i.test(system), "the label is asked to tell this topic apart");
  assert(/"topicLabel"[^\n]*(for my exam|effects today)/i.test(system), "and to leave out how the student framed it");
  assert(PRACTICE_SCHEMA.required.includes("topicLabel"), "the reply must carry one");
  const request = cleanPracticeRequest(goodRequest).request;
  assert(validatePracticeSet({ title: "T", topicLabel: "  Federal Indian policy ", questions: [mcQuestion] }, request).set.topicLabel === "Federal Indian policy", "kept and trimmed");
  assert(validatePracticeSet({ title: "T", questions: [mcQuestion] }, request).set.topicLabel === "", "a set without one still passes");
  const long = validatePracticeSet({ title: "T", topicLabel: "x".repeat(200), questions: [mcQuestion] }, request).set.topicLabel;
  assert(long.length <= PRACTICE_LIMITS.categoryLength, "an over-long label is cut");
});

// Topic names step 3 (2026-11-20): the request carries the student's other topic names in the class, so the AI can copy
// the matching one as "topicLabel" and the two wordings join into one topic, at no extra cost.
test("practice topics: a request can carry the class's other topic names, tidied, one of each and capped", () => {
  const { request } = cleanPracticeRequest({ ...goodRequest, otherTopics: [" Federal Indian policy ", "federal indian policy", "", 4, "Treaties", ...Array.from({ length: 60 }, (_, i) => `Topic ${i}`)] });
  assert(request.otherTopics[0] === "Federal Indian policy" && request.otherTopics[1] === "Treaties", `tidied, one of each: ${request.otherTopics.slice(0, 3)}`);
  assert(request.otherTopics.length === PRACTICE_LIMITS.otherTopics, `capped at ${PRACTICE_LIMITS.otherTopics}`);
  assert(cleanPracticeRequest(goodRequest).request.otherTopics.length === 0, "none by default");
});

test("practice topics: the prompt lists the other topic names only when there are some, and asks for an exact copy of the match", () => {
  assert(!/other topics/i.test(buildPracticePrompt(cleanPracticeRequest(goodRequest).request).user), "no extra words with no other topics");
  const { system, user } = buildPracticePrompt(cleanPracticeRequest({ ...goodRequest, otherTopics: ["Federal Indian policy", "Treaties"] }).request);
  assert(/other topics/i.test(user) && /- Federal Indian policy/.test(user) && /- Treaties/.test(user), "the names are listed");
  assert(/"topicLabel"[^\n]*exactly/i.test(system) && /"topicLabel"[^\n]*same meaning/i.test(system), "the rules say to copy a listed name exactly only when the meaning is the same");
  assert(/"topicLabel"[^\n]*distinction[^\n]*clear/i.test(system), "and otherwise to give a name that makes the difference from the listed ones clear");
  assert(/same meaning/i.test(user), "the list in the request says so too");
});

// Subtopics (2026-11-20). The student: related topics "united under 'great depression' but still retained their more
// distinctive topic names as sub categories". The AI gives a broad name too, in the same reply.
test("practice subtopics: the AI is asked for a broad topic name as well, copying a listed one when the topic falls under it", () => {
  const plain = buildPracticePrompt(cleanPracticeRequest(goodRequest).request);
  assert(/"broadTopic"[^\n]*broad/i.test(plain.system) && /"broadTopic"[^\n]*exactly/i.test(plain.system), "the rules ask for a broad name, copied exactly when one listed fits");
  assert(/"broadTopic"[^\n]*same name/i.test(plain.system), "and say a topic that is already broad uses the same name for both");
  assert(!/broad topics in this class/i.test(plain.user), "no list with no broad topics");
  const { request } = cleanPracticeRequest({ ...goodRequest, broadTopics: [" Great Depression ", "great depression", "", 3, "New Deal", ...Array.from({ length: 60 }, (_, i) => `Broad ${i}`)] });
  assert(request.broadTopics[0] === "Great Depression" && request.broadTopics[1] === "New Deal" && request.broadTopics.length === PRACTICE_LIMITS.otherTopics, `tidied and capped: ${request.broadTopics.slice(0, 3)}`);
  assert(/broad topics in this class/i.test(buildPracticePrompt(request).user) && /- New Deal/.test(buildPracticePrompt(request).user), "the broad names are listed");
  assert(cleanPracticeRequest(goodRequest).request.broadTopics.length === 0, "none by default");
  assert(PRACTICE_SCHEMA.required.includes("broadTopic"), "the reply must carry one");
  const checked = validatePracticeSet({ title: "T", topicLabel: "Depression on farms", broadTopic: "  Great Depression ", questions: [mcQuestion] }, request);
  assert(checked.set.broadTopic === "Great Depression", "kept and trimmed");
  assert(validatePracticeSet({ title: "T", questions: [mcQuestion] }, request).set.broadTopic === "", "a set without one still passes");
  assert(validatePracticeSet({ title: "T", broadTopic: "x".repeat(200), questions: [mcQuestion] }, request).set.broadTopic.length <= PRACTICE_LIMITS.categoryLength, "an over-long one is cut");
});

// A level for every question (2c-1+++, 2026-11-29). The student: "Ideally each question would have its own difficulty
// established at a level that could be sorted at an individual scale." The AI marks each question in the same reply.
test("practice levels: the AI marks every question with one of the three real levels, in the same reply", () => {
  const level = PRACTICE_SCHEMA.properties.questions.items.properties.level;
  assert(level && level.enum.join() === "intro,standard,challenging", `the reply's level is one of the real levels, never "mixed": ${JSON.stringify(level)}`);
  assert(PRACTICE_SCHEMA.properties.questions.items.required.includes("level"), "every question must carry one");
  const { system } = buildPracticePrompt(cleanPracticeRequest({ ...goodRequest, difficulty: "mixed" }).request);
  assert(/"level"[^\n]*intro[^\n]*standard[^\n]*challenging/i.test(system), "the rules say what each level means");
  assert(/"level"[^\n]*mixed[^\n]*spread/i.test(system), "and that a mixed set is spread across the levels, each marked for itself");
});

test("practice levels: a mixed set keeps each question's own level; a set at one level gives every question that level", () => {
  const reply = { title: "T", questions: [{ ...mcQuestion, level: "intro" }, { ...shortQuestion, level: "challenging" }, { ...problemQuestion, level: "mixed" }] };
  const mixed = validatePracticeSet(reply, cleanPracticeRequest({ ...goodRequest, difficulty: "mixed" }).request).set.questions;
  assert(mixed.map((question) => question.level).join() === "intro,challenging,", `each keeps its own; "mixed" is not a level: ${mixed.map((question) => question.level)}`);
  const fixed = validatePracticeSet(reply, cleanPracticeRequest({ ...goodRequest, difficulty: "standard" }).request).set.questions;
  assert(fixed.every((question) => question.level === "standard"), `asked at one level, all are at it: ${fixed.map((question) => question.level)}`);
  const basedOn = { kind: "short-answer", prompt: "What is the call stack?", answer: "Calls waiting" };
  const easier = validatePracticeSet({ title: "T", questions: [{ ...shortQuestion, level: "intro" }] }, cleanPracticeRequest({ ...goodRequest, difficulty: "standard", variant: "easier", basedOn }).request);
  assert(easier.set.questions[0].level === "intro", "an easier or harder version keeps the level the AI gave it, since it is not asked at a fixed one");
});
