// The results screen: how each recommendation is explained, and its colours, rows and readability.
import { describeAnswers, describeSituation, explainRecommendation } from "../src/explain.js";
import { METHODS } from "../src/methods.js";
import { QUESTIONS } from "../src/questions.js";
import { recommend } from "../src/recommend.js";
import { assert, test } from "./harness.js";
import { hueOf, idsOf, inAppFrame, onSharedScreen, readable, recall, takeQuiz, wordCount } from "./helpers.js";

// ---------- explaining each recommendation ----------
// What is true for every method (what you said, what is probably going on) is said once, at the top.
// Each card holds only what is specific to that method, in short labelled rows, so two cards never read alike.
const explainAll = (answers, count = 2) => {
  const results = recommend(answers, count);
  return results.map((result, rank) => ({ result, explanation: explainRecommendation(answers, result, rank, results[0]) }));
};

const rowFor = (explanation, kind) => explanation.rows.find((row) => row.kind === kind);

const struggleOption = (id) => QUESTIONS.find((q) => q.id === "struggle").options.find((o) => o.id === id);

test("every method says in its own words how it helps with each problem it is recommended for", () => {
  for (const method of METHODS) {
    const helps = method.why.helps ?? {};
    const expected = [...method.fit.struggle, ...(method.requiresStruggle ? [] : ["none"])];
    assert(JSON.stringify(Object.keys(helps).sort()) === JSON.stringify(expected.sort()), `${method.id} has ${Object.keys(helps)}, expected ${expected}`);
    for (const [struggle, sentence] of Object.entries(helps)) {
      const words = wordCount(sentence);
      assert(words >= 12 && words <= 40, `${method.id}/${struggle} is ${words} words`);
    }
  }
});

test("every problem on the quiz says in plain words what is probably going on", () => {
  for (const option of QUESTIONS.find((q) => q.id === "struggle").options) {
    assert(option.diagnosis, `${option.id} has no diagnosis`);
    const words = wordCount(option.diagnosis);
    assert(words >= 15 && words <= 45, `${option.id} diagnosis is ${words} words`);
  }
});

test("every method says why it suits each kind of material and task it is recommended for", () => {
  for (const method of METHODS) {
    const material = Object.keys(method.why.fitsMaterial ?? {}).sort().join();
    const task = Object.keys(method.why.fitsTask ?? {}).sort().join();
    assert(material === [...method.fit.material].sort().join(), `${method.id} material: has “${material}”, fits “${method.fit.material}”`);
    assert(task === [...(method.fit.task ?? [])].sort().join(), `${method.id} task: has “${task}”, fits “${method.fit.task ?? []}”`);
    for (const sentence of [...Object.values(method.why.fitsMaterial ?? {}), ...Object.values(method.why.fitsTask ?? {})]) {
      const words = wordCount(sentence);
      assert(words >= 10 && words <= 35, `${method.id}: “${sentence}” is ${words} words`);
    }
  }
});

test("the recap lists what you answered in your own words, and skips what you did not answer", () => {
  const recap = describeAnswers({ material: "problems", horizon: "week", struggle: "confused", subject: "quantitative" });
  const answerTexts = recap.map((item) => item.answer);
  for (const label of ["Problems to solve", "3 days to 2 weeks", "It doesn’t make sense to me", "Math, physics or engineering"]) {
    assert(answerTexts.includes(label), `missing ${label} in ${answerTexts}`);
  }
  assert(recap.length === 4, `expected 4 items, got ${recap.length}`);
});

test("your situation quotes your problem, says what is probably going on, and what your deadline allows", () => {
  const situation = describeSituation({ material: "reading", horizon: "week", struggle: "unsure" });
  assert(situation.said === "You said: “I can’t tell what I actually know”.", `said: ${situation.said}`);
  assert(situation.diagnosis === struggleOption("unsure").diagnosis, `diagnosis: ${situation.diagnosis}`);
  assert(situation.timeline.includes("a few days to two weeks"), `timeline: ${situation.timeline}`);
});

test("with nothing in the way, your situation says so and why a well-supported method is still a good choice", () => {
  const situation = describeSituation({ material: "facts", horizon: "long", struggle: "none" });
  assert(situation.said.includes("nothing in particular"), `said: ${situation.said}`);
  assert(situation.diagnosis === struggleOption("none").diagnosis, "no diagnosis for nothing in the way");
});

test("a card has a row for your problem first, then one for each other answer the method fits, each in your own words", () => {
  const answers = { material: "reading", horizon: "week", struggle: "unsure", task: "explain" };
  const sqr = explainAll(answers, METHODS.length).find((r) => r.result.method.id === "sq3r");
  const kinds = sqr.explanation.rows.map((row) => row.kind);
  assert(kinds.join() === "For your problem,For your material,For your task,For your deadline", `rows: ${kinds}`);
  const method = sqr.result.method;
  assert(rowFor(sqr.explanation, "For your problem").answer === "I can’t tell what I actually know", "problem row should show your answer");
  assert(rowFor(sqr.explanation, "For your material").answer === "Dense reading", "material row should show your answer");
  assert(rowFor(sqr.explanation, "For your material").text === method.why.fitsMaterial.reading, "material row text");
  assert(rowFor(sqr.explanation, "For your task").text === method.why.fitsTask.explain, "task row text");
  assert(rowFor(sqr.explanation, "For your deadline").text.includes(`about ${method.minutes} minutes`), "deadline row should give the session length");
});

test("the problem row is the method's own sentence for your problem, or for nothing in the way", () => {
  const [first] = explainAll({ material: "problems", horizon: "week", struggle: "confused" });
  assert(first.result.method.id === "worked-examples", `got ${first.result.method.id}`);
  assert(rowFor(first.explanation, "For your problem").text === first.result.method.why.helps.confused, "problem row text");
  const [calm] = explainAll({ material: "facts", horizon: "long", struggle: "none" });
  assert(rowFor(calm.explanation, "For your problem").text === calm.result.method.why.helps.none, "text for nothing in the way");
});

test("a method that does not target your problem says so instead of pretending it does", () => {
  const results = explainAll({ material: "facts", horizon: "week", struggle: "forget" }, METHODS.length);
  const offTarget = results.find((r) => !r.result.method.fit.struggle.includes("forget"));
  assert(/does not (directly )?target/i.test(rowFor(offTarget.explanation, "For your problem").text), `row: ${rowFor(offTarget.explanation, "For your problem").text}`);
});

test("the two recommended methods never share a sentence, so the cards read differently for every situation", () => {
  for (const material of idsOf("material")) {
    for (const horizon of idsOf("horizon")) {
      for (const struggle of idsOf("struggle")) {
        for (const task of ["recall", "explain", "apply", "mixed"]) {
          const [first, second] = explainAll({ material, horizon, struggle, task });
          const sentences = (entry) => entry.explanation.rows.filter((row) => row.kind !== "For your deadline").map((row) => row.text);
          const shared = sentences(first).filter((text) => sentences(second).includes(text));
          assert(shared.length === 0, `${material}/${horizon}/${struggle}/${task}: both cards say “${shared[0]}”`);
        }
      }
    }
  }
});

test("no explanation is the method's own description, and none repeats what your situation already says", () => {
  for (const material of idsOf("material")) {
    for (const struggle of idsOf("struggle")) {
      const answers = { material, horizon: "week", struggle, task: "explain" };
      const situation = describeSituation(answers);
      for (const { result, explanation } of explainAll(answers, 3)) {
        const text = explanation.rows.map((row) => row.text).join(" ");
        assert(!text.includes(result.method.def) && !text.includes(result.method.tagline), `${result.method.id} repeats its description`);
        assert(!text.includes(situation.diagnosis), `${result.method.id} repeats the diagnosis`);
      }
    }
  }
});

test("the best match explains nothing about ranking, and the runner-up says why it came second", () => {
  const [first, second] = explainAll({ material: "concepts", horizon: "week", struggle: "unsure" });
  assert(first.explanation.comparison === null, "the top result should not compare itself");
  assert(second.explanation.comparison?.includes(first.result.method.name), `comparison: ${second.explanation.comparison}`);
});

test("the results screen says what is going on once, at the top, and not again on each card", () => inAppFrame(async (page) => {
  await takeQuiz(page, ["Dense reading", "3 days to 2 weeks", "I can’t tell what I actually know", "Not sure, or a bit of everything", "Something else"]);
  const situation = page.document.querySelector(".situation")?.textContent ?? "";
  for (const text of ["You said: “I can’t tell what I actually know”.", struggleOption("unsure").diagnosis, "Dense reading", "3 days to 2 weeks"]) {
    assert(situation.includes(text), `the situation panel lacks “${text.slice(0, 40)}”`);
  }
  const count = page.document.body.innerText.split(struggleOption("unsure").diagnosis).length - 1;
  assert(count === 1, `the diagnosis appears ${count} times on the screen`);
  assert(page.document.querySelectorAll(".result-card .said").length === 0, "a card repeats what you said");
}));

// ---------- colour and life on the results screen ----------
// Colour is meant to carry meaning here: each part of your situation has one hue, shared by its chip and its row.
// These check that the colour exists, matches, and stays readable; whether it feels engaging is the student's call.

// The checks below only read the results screen, so they share one run through the quiz.
const RESULTS_QUIZ = ["Dense reading", "3 days to 2 weeks", "I can’t tell what I actually know", "Explain it in my own words", "Biology"];

const onResultsScreen = (check) => onSharedScreen("results", (page) => takeQuiz(page, RESULTS_QUIZ), check);

test("nothing on the results screen picks up another screen's styling, such as a stray border", () => onResultsScreen(async (page) => {
  const bordered = [...page.document.querySelectorAll(".situation p, .why-text, .why-caution, .comparison")]
    .filter((node) => page.getComputedStyle(node).borderLeftWidth !== "0px");
  assert(bordered.length === 0, `“${bordered[0]?.textContent.slice(0, 30)}” has a left border (class “${bordered[0]?.className}”)`);
}));

test("each part of your situation has its own colour, shared by its chip and its row", () => onResultsScreen(async (page) => {
  const hue = (node) => hueOf(page, node);
  const chips = [...page.document.querySelectorAll(".situation .answer-chips li")];
  assert(chips.length === 5, `expected 5 chips, got ${chips.length}`);
  assert(new Set(chips.map(hue)).size >= 4 && chips.every((chip) => hue(chip)), `chip colours: ${chips.map(hue)}`);
  const card = page.document.querySelector(".result-card.top");
  for (const row of card.querySelectorAll(".why-row[data-kind]")) {
    const chip = chips.find((c) => c.dataset.kind === row.dataset.kind);
    if (chip) assert(hue(chip) === hue(row), `${row.dataset.kind}: chip ${hue(chip)} but row ${hue(row)}`);
  }
  assert(new Set([...card.querySelectorAll(".why-row")].map(hue)).size >= 3, "the rows should not all be one colour");
}));

test("every row has an icon, so rows can be told apart at a glance", () => onResultsScreen(async (page) => {
  for (const row of page.document.querySelectorAll(".result-card .why-row")) {
    assert(row.querySelector(".why-icon svg"), `“${row.querySelector(".why-category").textContent}” has no icon`);
  }
}));

test("the situation panel and the best match carry the app's purple-to-amber gradient", () => onResultsScreen(async (page) => {
  assert(page.getComputedStyle(page.document.querySelector(".situation")).backgroundImage.includes("linear-gradient"), "the situation panel is flat");
  const bar = page.getComputedStyle(page.document.querySelector(".result-card.top"), "::before").backgroundImage;
  assert(bar.includes("linear-gradient"), `the best match has no gradient bar (${bar})`);
}));

test("all text on the results screen is readable against its background", () => onResultsScreen(async (page) => {
  readable(page);
}));

test("the results screen eases in, and only for people who have not asked for less motion", async () => {
  const css = await (await fetch("./styles.css")).text();
  const guarded = [...css.matchAll(/@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]).join("\n");
  assert(/\.situation[^{]*\{[^}]*animation:/.test(guarded) && /\.result-card[^{]*\{[^}]*animation:/.test(guarded), "the situation panel and cards do not ease in");
  const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, "");
  assert(!/\.(situation|result-card)[^{]*\{[^}]*animation:/.test(outside), "the results animation runs even with reduced motion");
});

test("each card shows labelled rows for how it fits you, and how well proven it is", () => onResultsScreen(async (page) => {
  const [top, second] = page.document.querySelectorAll(".result-card");
  const rowText = (card, kind) => [...card.querySelectorAll(".why-row")].find((row) => row.querySelector(".why-category").textContent === kind)?.textContent ?? "";
  assert(rowText(top, "For your problem").includes(recall.why.helps.unsure), "the top card's problem row");
  assert(rowText(top, "For your problem").includes("I can’t tell what I actually know"), "the problem row should show your own answer");
  assert(rowText(top, "For your material").includes(recall.why.fitsMaterial.reading), "the top card's material row");
  assert(rowText(top, "How well proven").includes("Strong"), `evidence row: ${rowText(top, "How well proven")}`);
  assert(second.querySelectorAll(".why-row").length >= 3, "the second card should have its own rows");
  assert(rowText(second, "For your problem") !== rowText(top, "For your problem"), "the two cards give the same problem row");
}));

test("a card is short enough to scan: few words showing, none of it a wall, and the how-to is folded away until asked for", () => onResultsScreen(async (page) => {
  for (const card of page.document.querySelectorAll(".result-card")) {
    const name = card.querySelector("h3").textContent;
    const words = wordCount(card.innerText);
    assert(words <= 210, `${name} shows ${words} words before anything is opened`);
    for (const piece of card.querySelectorAll(".why-text, .comparison")) assert(wordCount(piece.innerText) <= 45, `${name}: a row is ${wordCount(piece.innerText)} words`);
    const fold = card.querySelector("details.how-it-works");
    assert(fold && !fold.open, `${name}: the how-to should be folded away`);
    assert(fold.textContent.includes(METHODS.find((m) => m.name === name).steps[0]), `${name}: the how-to lost its steps`);
  }
}));
