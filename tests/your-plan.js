// The plan a session follows when it starts from the quiz: the “Your plan” preview and the adjusted-step notes.
import { renderPlanPreview } from "../src/plan-view.js";
import { makePlan, plannedMinutes } from "../src/plan.js";
import { assert, test } from "./harness.js";
import { activeKey, clickText, crunchPlan, crunchQuiz, hueOf, inAppFrame, kindHue, onSharedScreen, plainMethod, readable, recall, stepTitles, takeQuiz, withCleanSession } from "./helpers.js";

const onCrunchResults = (check) => onSharedScreen("crunch results", (page) => takeQuiz(page, crunchQuiz), check);

const onPredictStep = (check) => withCleanSession(() => onSharedScreen("crunch predict step", async (page) => {
  await takeQuiz(page, crunchQuiz);
  await clickText(page, ".result-card.top button", "Start guided session");
  for (let i = 0; i < crunchPlan.steps.findIndex((step) => step.id === "predict"); i += 1) await clickText(page, "button", "Next step");
}, check));

test("the recommended method's card previews your plan: its steps, minutes and what changed for you", () => onCrunchResults(async (page) => {
  const preview = page.document.querySelector(".result-card.top .your-plan");
  assert(preview, "the card has no “Your plan” section");
  assert(preview.textContent.includes(`${crunchPlan.steps.length} steps`) && preview.textContent.includes(`${plannedMinutes(crunchPlan.steps)} min`), `preview says: ${preview.textContent.slice(0, 120)}`);
  const rows = [...preview.querySelectorAll(".plan-change")];
  assert(rows.length === crunchPlan.changes.length && rows.length >= 2, `${rows.length} change rows for ${crunchPlan.changes.length} changes`);
  crunchPlan.changes.forEach((change, i) => {
    assert(rows[i].getAttribute("data-kind") === change.kind && rows[i].textContent.includes(change.summary), `row ${i} does not show the ${change.kind} change`);
  });
}));

test("the plan preview fits the look of the results screen: a hue and icon per change, matching the situation chips, and no sideways scrolling", () => onCrunchResults(async (page) => {
  const preview = page.document.querySelector(".result-card.top .your-plan");
  assert(preview.querySelector(".why-icon svg"), "the plan section has no icon");
  for (const row of preview.querySelectorAll(".plan-change")) {
    const kind = row.getAttribute("data-kind");
    assert(row.querySelector(".why-icon svg"), `${kind} change has no icon`);
    const chip = page.document.querySelector(`.answer-chips li[data-kind="${kind}"]`);
    assert(chip && hueOf(page, row) === hueOf(page, chip) && hueOf(page, row) !== "", `${kind} change is not in its chip's colour`);
  }
  assert(new Set([...preview.querySelectorAll(".plan-change")].map((row) => hueOf(page, row))).size === crunchPlan.changes.length, "changes for different answers share a colour");
  assert(preview.scrollWidth <= preview.clientWidth + 1, `the preview is ${preview.scrollWidth}px wide in ${preview.clientWidth}px`);
  readable(page);
}));

test("a method that does not adjust to the answers yet shows its standard steps and does not claim to be tailored", () => {
  const preview = renderPlanPreview(plainMethod, makePlan(plainMethod, { subject: "other", struggle: "focus" }));
  assert(preview.textContent.includes("standard steps"), "the preview should say these are the standard steps");
  assert(!preview.querySelector(".plan-change"), "an unadjusted method should list no changes");
});

test("starting from the card runs the plan that was previewed, and the saved session keeps it", () => withCleanSession(() => inAppFrame(async (page) => {
  await takeQuiz(page, crunchQuiz);
  await clickText(page, ".result-card.top button", "Start guided session");
  assert(page.document.querySelector(".progress").textContent.includes(`step 1 of ${crunchPlan.steps.length}`), `progress: ${page.document.querySelector(".progress").textContent}`);
  assert(stepTitles(page).join("|") === crunchPlan.steps.map((step) => step.title).join("|"), `steps: ${stepTitles(page)}`);
  assert(!stepTitles(page).includes("Schedule your next review"), "the standard schedule step is still there");
  assert(!page.document.querySelector(".step-adjusted"), "an unchanged first step is marked as adjusted");
  assert(JSON.parse(localStorage.getItem(activeKey)).plan.steps.length === crunchPlan.steps.length, "the plan was not saved with the session");
})));

test("a step that was changed says so and why, in the colour of the answer behind it", () => onPredictStep(async (page) => {
  const note = page.document.querySelector(".step-adjusted");
  assert(note && note.textContent.includes("Adjusted for what’s in your way"), `note: ${note?.textContent}`);
  assert(note.textContent.includes(crunchPlan.changes.find((change) => change.kind === "struggle").because), "the note does not give the reason");
  assert(hueOf(page, note) === kindHue(page, "struggle"), "the note is not in the colour of the answer behind it");
}));

test("the adjusted-step note is readable and fits the session screen", () => onPredictStep(async (page) => {
  const note = page.document.querySelector(".step-adjusted");
  assert(note.querySelector(".why-icon svg"), "the note has no icon");
  readable(page);
  assert(note.scrollWidth <= note.clientWidth + 1, "the note scrolls sideways");
}));

test("pausing and resuming a tailored session keeps its steps", () => withCleanSession(() => inAppFrame(async (page) => {
  await takeQuiz(page, crunchQuiz);
  await clickText(page, ".result-card.top button", "Start guided session");
  await clickText(page, "button", "Next step");
  await clickText(page, "button", "Pause and exit (you can resume later)");
  assert(page.document.querySelector(".banner-detail").textContent.includes(`step 2 of ${crunchPlan.steps.length}`), `banner: ${page.document.querySelector(".banner-detail")?.textContent}`);
  await clickText(page, "button", "Resume");
  assert(stepTitles(page).join("|") === crunchPlan.steps.map((step) => step.title).join("|"), "the resumed session lost its plan");
})));

test("a session started from a method page, with no quiz answers, runs the standard steps", () => withCleanSession(() => inAppFrame(async (page) => {
  await clickText(page, "button", "Start guided session");
  assert(page.document.querySelector(".progress").textContent.includes(`step 1 of ${recall.session.length}`), "wrong step count");
  assert(stepTitles(page).join("|") === recall.session.map((step) => step.title).join("|"), "the steps differ from the method's own");
  assert(!page.document.querySelector(".step-adjusted"), "a standard step is marked as adjusted");
}, "./index.html#method/active-recall")));
