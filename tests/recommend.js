// Which methods the quiz answers recommend: the scoring, the task and subject questions, and students with no particular problem.
import { FILTER_GROUPS } from "../src/library.js";
import { METHODS } from "../src/methods.js";
import { QUESTIONS, SUBJECT_QUESTION } from "../src/questions.js";
import { recommend, validateAnswers } from "../src/recommend.js";
import { assert, test } from "./harness.js";
import { idsOf, inAppFrame, takeQuiz } from "./helpers.js";

const topId = (answers) => recommend(answers)[0].method.id;

test("returns two recommendations by default, best first", () => {
  const results = recommend({ material: "facts", horizon: "week", struggle: "forget" });
  assert(results.length === 2, `expected 2, got ${results.length}`);
  assert(results[0].score >= results[1].score, "results not sorted");
});

test("forgetting facts with weeks to go suggests spaced repetition", () => {
  const id = topId({ material: "facts", horizon: "long", struggle: "forget" });
  assert(id === "spaced-repetition", `got ${id}`);
});

test("cramming tomorrow never suggests spaced repetition or distributed practice", () => {
  for (const material of idsOf("material")) {
    for (const struggle of idsOf("struggle")) {
      const ids = recommend({ material, horizon: "soon", struggle }).map((r) => r.method.id);
      assert(!ids.includes("spaced-repetition") && !ids.includes("distributed-practice"),
        `${material}/${struggle} got ${ids}`);
    }
  }
});

test("not being able to tell what you know suggests Active Recall, with Try First as the second option for facts and reading", () => {
  for (const material of ["facts", "reading"]) {
    const ids = recommend({ material, horizon: "week", struggle: "unsure" }, 3).map((r) => r.method.id);
    assert(ids.includes("try-first"), `${material}: got ${ids}`);
  }
  assert(recommend({ material: "facts", horizon: "week", struggle: "unsure" }, 2)[0].method.id === "active-recall", "Active Recall stays first");
  assert(!recommend({ material: "problems", horizon: "week", struggle: "forget" }, 2).some((r) => r.method.id === "try-first"), "not offered for problems when you forget");
});

test("not understanding problems suggests Worked Examples, and Problem First when there is no deadline", () => {
  const ids = (horizon) => recommend({ material: "problems", horizon, struggle: "confused" }, 2).map((r) => r.method.id);
  assert(ids("week").join() === "worked-examples,self-explanation", `week: ${ids("week")}`);
  assert(ids("soon").join() === "worked-examples,self-explanation", `soon: ${ids("soon")}`);
  assert(ids("none").join() === "problem-first,worked-examples", `none: ${ids("none")}`);
  assert(ids("long").join() === "problem-first,worked-examples", `long: ${ids("long")}`);
});

test("not being able to focus suggests Pomodoro", () => {
  const id = topId({ material: "reading", horizon: "week", struggle: "focus" });
  assert(id === "pomodoro", `got ${id}`);
});

test("Pomodoro is not recommended when focus is not the problem", () => {
  for (const struggle of ["forget", "confused", "unsure"]) {
    const ids = recommend({ material: "facts", horizon: "week", struggle }, METHODS.length).slice(0, 2).map((r) => r.method.id);
    assert(!ids.includes("pomodoro"), `${struggle} got ${ids}`);
  }
});

test("not understanding a concept suggests the Feynman technique", () => {
  const id = topId({ material: "concepts", horizon: "week", struggle: "confused" });
  assert(id === "feynman", `got ${id}`);
});

test("every recommendation explains why", () => {
  for (const result of recommend({ material: "problems", horizon: "none", struggle: "unsure" })) {
    assert(result.reasons.length > 0, `${result.method.id} has no reasons`);
  }
});

test("incomplete answers are rejected", () => {
  assert(validateAnswers({ material: "facts" }) !== null, "missing answers accepted");
  let threw = false;
  try { recommend({ material: "facts" }); } catch { threw = true; }
  assert(threw, "recommend did not throw");
});

test("unknown answers are rejected", () => {
  assert(validateAnswers({ material: "nope", horizon: "soon", struggle: "forget" }) !== null, "bad value accepted");
});

// ---------- what you will have to do with the material ----------
const problemsUnsure = { material: "problems", horizon: "week", struggle: "unsure" };

test("the quiz asks what you will have to do with the material", () => {
  const question = QUESTIONS.find((q) => q.id === "task");
  assert(question, "no task question");
  const ids = question.options.map((o) => o.id);
  for (const id of ["recall", "explain", "apply", "mixed"]) assert(ids.includes(id), `missing option ${id}`);
});

test("the task answer is optional, and an unknown task is rejected", () => {
  assert(validateAnswers(problemsUnsure) === null, "task should be optional");
  assert(validateAnswers({ ...problemsUnsure, task: "nope" }) !== null, "bad task accepted");
});

test("having to remember it exactly moves Active Recall ahead for problems you cannot judge", () => {
  assert(topId({ ...problemsUnsure, task: "recall" }) === "active-recall", `got ${topId({ ...problemsUnsure, task: "recall" })}`);
});

test("having to explain it moves an explanation method ahead", () => {
  assert(topId({ ...problemsUnsure, task: "explain" }) === "self-explanation", `problems: ${topId({ ...problemsUnsure, task: "explain" })}`);
  const concepts = { material: "concepts", horizon: "week", struggle: "unsure" };
  assert(topId(concepts) === "active-recall", "baseline changed");
  assert(topId({ ...concepts, task: "explain" }) === "feynman", `concepts: ${topId({ ...concepts, task: "explain" })}`);
});

test("having to solve new problems keeps problem methods on top", () => {
  const ids = recommend({ ...problemsUnsure, task: "apply" }, 2).map((r) => r.method.id).sort().join();
  assert(ids === "interleaving,self-explanation", `got ${ids}`);
});

test("not sure what the task is changes nothing", () => {
  for (const answers of [problemsUnsure, { material: "facts", horizon: "long", struggle: "forget" }]) {
    const without = recommend(answers, 3).map((r) => r.method.id).join();
    const mixed = recommend({ ...answers, task: "mixed" }, 3).map((r) => r.method.id).join();
    assert(without === mixed, `${without} vs ${mixed}`);
  }
});

test("the recommendation says when it matches what you will have to do", () => {
  const top = recommend({ ...problemsUnsure, task: "explain" })[0];
  assert(top.reasons.some((reason) => reason.includes("explain")), `reasons: ${top.reasons}`);
});

// ---------- students with no particular problem ----------
const NOTHING = { struggle: "none" };

test("the quiz lets you say nothing is getting in your way, or that your material is a mix", () => {
  assert(idsOf("struggle").includes("none"), "no “nothing in particular” option on the struggle question");
  assert(idsOf("material").includes("mixed"), "no “a mix” option on the material question");
});

test("every material and deadline works with nothing in the way, and every result explains itself", () => {
  for (const material of idsOf("material")) {
    for (const horizon of idsOf("horizon")) {
      const answers = { material, horizon, ...NOTHING };
      assert(validateAnswers(answers) === null, `${material}/${horizon} rejected`);
      const results = recommend(answers);
      assert(results.length === 2, `${material}/${horizon} gave ${results.length} results`);
      for (const result of results) assert(result.reasons.length > 0, `${material}/${horizon}: ${result.method.id} has no reason`);
    }
  }
});

test("with nothing in the way, no method that fixes a specific problem is recommended", () => {
  for (const material of idsOf("material")) {
    for (const horizon of idsOf("horizon")) {
      const ids = recommend({ material, horizon, ...NOTHING }).map((r) => r.method.id);
      assert(!ids.includes("pomodoro") && !ids.includes("distributed-practice"), `${material}/${horizon} got ${ids}`);
    }
  }
});

test("with nothing in the way, the best-supported methods come first", () => {
  assert(["active-recall", "spaced-repetition"].includes(topId({ material: "facts", horizon: "long", ...NOTHING })), "facts with time to spare");
  for (const horizon of idsOf("horizon")) {
    const top = recommend({ material: "mixed", horizon, ...NOTHING })[0].method;
    assert(top.utility === 3, `mixed/${horizon} started with ${top.id}`);
  }
});

test("a mixed kind of material still gets the answer to its problem", () => {
  assert(topId({ material: "mixed", horizon: "week", struggle: "focus" }) === "pomodoro", "focus problem should still find Pomodoro");
});

test("the library does not offer “nothing in particular” or “a mix” as filters", () => {
  assert(!FILTER_GROUPS.find((g) => g.id === "struggle").options.some((o) => o.id === "none"), "struggle filter offers none");
  assert(!FILTER_GROUPS.find((g) => g.id === "material").options.some((o) => o.id === "mixed"), "material filter offers a mix");
});

test("you can take the whole quiz without a problem and get a recommendation", () => inAppFrame(async (page) => {
  await takeQuiz(page, ["A mix, or something else", "3 days to 2 weeks", "Nothing in particular", "Not sure, or a bit of everything", "Something else"]);
  assert(page.document.querySelector(".result-card.top h3"), "no recommendation was shown");
  assert(page.document.querySelectorAll(".result-card").length === 2, "expected two recommendations");
  assert(page.document.querySelector(".result-card.top .why-row"), "the top recommendation gave no reason");
}));

// ---------- methods built for particular subjects ----------
// A method may list `fit.subject`. These use made-up methods, so adding a real subject-specific method later is data only.
const fakeMethod = (id, fit) => ({ id, name: id, utility: 2, fit: { material: ["concepts"], struggle: ["confused"], horizon: ["week"], ...fit } });

const generalMethod = fakeMethod("general-method", {});

const humanitiesMethod = fakeMethod("humanities-method", { subject: ["humanities"] });

const conceptsConfused = { material: "concepts", horizon: "week", struggle: "confused" };

const topWith = (subject) => recommend({ ...conceptsConfused, subject }, 2, [generalMethod, humanitiesMethod])[0].method.id;

test("a method built for a subject is recommended to students of that subject", () => {
  assert(topWith("humanities") === "humanities-method", `got ${topWith("humanities")}`);
});

test("a method built for a subject is not put ahead of a general one for other subjects", () => {
  for (const subject of ["quantitative", "science", "language", "programming", "other"]) {
    assert(topWith(subject) === "general-method", `${subject} got ${topWith(subject)}`);
  }
});

test("without a subject, subject-specific methods are neither favoured nor penalised", () => {
  const tied = recommend(conceptsConfused, 2, [generalMethod, humanitiesMethod]).map((r) => r.score);
  assert(tied[0] === tied[1], `scores ${tied}`);
});

test("the recommendation says when a method was built for your subject", () => {
  const top = recommend({ ...conceptsConfused, subject: "humanities" }, 1, [humanitiesMethod])[0];
  assert(top.reasons.some((reason) => reason.includes("history, literature or social science")), `reasons: ${top.reasons}`);
});

test("the subject answer changes nothing for the methods we have now", () => {
  const subjects = SUBJECT_QUESTION.options.map((o) => o.id);
  for (const material of idsOf("material")) {
    for (const struggle of idsOf("struggle")) {
      const answers = { material, horizon: "week", struggle };
      const expected = recommend(answers, 3).map((r) => r.method.id).join();
      for (const subject of subjects) assert(recommend({ ...answers, subject }, 3).map((r) => r.method.id).join() === expected, `${material}/${struggle}/${subject}`);
    }
  }
});

test("any subject a method lists is one the quiz offers", () => {
  const subjects = SUBJECT_QUESTION.options.map((o) => o.id);
  for (const method of METHODS) for (const subject of method.fit.subject ?? []) assert(subjects.includes(subject), `${method.id} lists unknown subject ${subject}`);
});
