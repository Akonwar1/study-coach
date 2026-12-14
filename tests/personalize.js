// “Fit it to my situation”, the optional personalizing dialog on library cards and method pages.
import { renderPersonalizer } from "../src/personalize-view.js";
import { createPlanPath } from "../src/plan-path.js";
import { makePlan, personalizableQuestions } from "../src/plan.js";
import { ALL_QUESTIONS } from "../src/questions.js";
import { assert, test } from "./harness.js";
import { crunchQuiz, hueOf, inAppFrame, kindHue, LAPTOP, plainMethod, readable, recall, resolvedColour, settle, stepTitles, takeQuiz, withCleanSession } from "./helpers.js";

// From the method library or a method page there is no quiz, so personalizing is optional: a folded-away panel that
// asks only what the method can adjust to, starts from any quiz answers, and never stands in the way of the plain button.
const libraryCardFor = (page, name) => [...page.document.querySelectorAll(".library-card")].find((card) => card.querySelector("h3").textContent === name);

const openLibrary = async (page) => {
  [...page.document.querySelectorAll(".tab")].find((tab) => tab.textContent.includes("Method library")).click();
  await settle();
};

const openPanel = (root) => {
  root.querySelector("button.personalize-open").click();
  return root.querySelector("dialog.personalize-dialog");
};

const chipFor = (panel, label) => [...panel.querySelectorAll(".pick")].find((chip) => chip.textContent === label);

const pickedLabels = (panel) => [...panel.querySelectorAll('.pick[aria-pressed="true"]')].map((chip) => chip.textContent);

const questionOptions = (id) => ALL_QUESTIONS.find((q) => q.id === id).options;

test("a method offers to personalize only the questions its rules use, never the subject, which the library asks for itself", () => {
  assert(personalizableQuestions(recall).join() === "horizon,struggle,task", `got ${personalizableQuestions(recall)}`);
  assert(personalizableQuestions(plainMethod).length === 0, "a method with no rules has nothing to ask");
  const made = { adapt: [{ when: { task: ["apply"], material: ["facts"] } }, { when: { subject: ["language"] } }, { when: { horizon: ["soon"] } }] };
  assert(personalizableQuestions(made).join() === "material,horizon,task", `got ${personalizableQuestions(made)}`);
});

test("a library card offers personalizing, folded away and marked optional, only for methods that can adjust", () => inAppFrame(async (page) => {
  await openLibrary(page);
  const card = libraryCardFor(page, "Active Recall");
  const trigger = card.querySelector("button.personalize-open");
  assert(trigger && !card.querySelector("dialog.personalize-dialog").open, "Active Recall's card should offer personalizing, with the panel closed");
  assert(/fit it to my situation/i.test(trigger.textContent) && /optional/i.test(trigger.textContent), `button: ${trigger.textContent}`);
  assert(renderPersonalizer({ method: plainMethod, state: { choices: {} }, getSituation: () => ({}), onStart() {} }) === null, "a method with no rules should offer no personalizing");
}));

// The student's report: the “Fit it to my situation” boxes did not line up with their neighbours in a row, unlike the
// “Start guided session” and “Read the full story” buttons, which made the library look chaotic.
test("in each row of the library, the “Fit it to my situation” boxes line up with each other and match in size", () => inAppFrame(async (page) => {
  page.frameElement.style.width = "1100px"; // desktop width, so the cards sit side by side
  await openLibrary(page);
  const cards = [...page.document.querySelectorAll(".library-card")].filter((card) => card.querySelector("button.personalize-open"));
  const rows = new Map();
  for (const card of cards) {
    const key = Math.round(card.getBoundingClientRect().top);
    rows.set(key, [...(rows.get(key) ?? []), card]);
  }
  assert([...rows.values()].some((row) => row.length > 1), "the check needs at least two cards in a row");
  const problems = [];
  for (const row of rows.values()) {
    const boxes = row.map((card) => card.querySelector("button.personalize-open").getBoundingClientRect());
    const starts = row.map((card) => [...card.querySelectorAll("button")].find((b) => b.textContent === "Start guided session").getBoundingClientRect());
    const names = row.map((card) => card.querySelector("h3").textContent).join(" / ");
    if (new Set(boxes.map((box) => Math.round(box.top))).size > 1) problems.push(`${names}: boxes at different heights (${boxes.map((b) => Math.round(b.top))})`);
    if (new Set(boxes.map((box) => Math.round(box.width))).size > 1) problems.push(`${names}: boxes of different widths`);
    if (row.some((card, i) => starts[i].top - boxes[i].bottom > 16)) problems.push(`${names}: a box floats far above its buttons`);
  }
  assert(problems.length === 0, problems.slice(0, 4).join("; "));
}));

// The student's follow-up: with the boxes lined up across rows, the three controls inside each card
// (“Fit it to my situation”, “Start guided session”, “Read the full story”) still had different lengths, which felt chaotic.
test("on every library card, the three controls at the bottom share one width, one height and one left edge", () => inAppFrame(async (page) => {
  for (const width of ["1100px", "380px"]) {
    page.frameElement.style.width = width;
    await openLibrary(page);
    const problems = [];
    for (const card of page.document.querySelectorAll(".library-card")) {
      const controls = [card.querySelector("button.personalize-open"), ...card.querySelectorAll(".library-card-actions > *")].filter(Boolean);
      const boxes = controls.map((control) => control.getBoundingClientRect());
      const name = card.querySelector("h3").textContent;
      if (controls.length < 2) continue;
      if (new Set(boxes.map((box) => Math.round(box.width))).size > 1) problems.push(`${name} at ${width}: widths ${boxes.map((b) => Math.round(b.width))}`);
      if (new Set(boxes.map((box) => Math.round(box.height))).size > 1) problems.push(`${name} at ${width}: heights ${boxes.map((b) => Math.round(b.height))}`);
      if (new Set(boxes.map((box) => Math.round(box.left))).size > 1) problems.push(`${name} at ${width}: left edges differ`);
    }
    assert(problems.length === 0, problems.slice(0, 4).join("; "));
  }
}));

test("the plain start button on a library card still starts the standard steps, with no extra work", () => withCleanSession(() => inAppFrame(async (page) => {
  await openLibrary(page);
  [...libraryCardFor(page, "Active Recall").querySelectorAll("button")].find((b) => b.textContent === "Start guided session").click();
  await settle();
  assert(page.document.querySelector(".progress").textContent.includes(`step 1 of ${recall.session.length}`), "wrong step count");
  assert(!page.document.querySelector(".step-adjusted"), "a standard session was marked as adjusted");
})));

test("the panel asks one optional question per adjustment, starts with nothing chosen, and shows the plan as you choose", () => inAppFrame(async (page) => {
  await openLibrary(page);
  const panel = openPanel(libraryCardFor(page, "Active Recall"));
  const groups = [...panel.querySelectorAll("fieldset")];
  assert(groups.map((group) => group.getAttribute("data-kind")).join() === "horizon,struggle,task", `questions: ${groups.map((g) => g.getAttribute("data-kind"))}`);
  for (const group of groups) {
    const options = questionOptions(group.getAttribute("data-kind"));
    assert(group.querySelectorAll(".pick").length === options.length, `${group.getAttribute("data-kind")}: ${group.querySelectorAll(".pick").length} choices for ${options.length} answers`);
  }
  assert(pickedLabels(panel).length === 0 && panel.textContent.includes("standard steps"), "nothing should be chosen at first, and the preview should say standard");
  chipFor(panel, "Today to 2 days").click();
  await settle();
  const expected = makePlan(recall, { horizon: "soon" });
  assert(chipFor(panel, "Today to 2 days").getAttribute("aria-pressed") === "true" && panel.querySelector(".plan-change")?.getAttribute("data-kind") === "horizon", "choosing a deadline should show the deadline change");
  assert(panel.querySelector(".your-plan").textContent.includes(`${expected.steps.length} steps`), "the preview should count the steps");
  chipFor(panel, "I can’t get started").click();
  await settle();
  assert(panel.querySelector(".your-plan").textContent.includes("8 steps"), "choosing “can't get started” should add the opening step");
  chipFor(panel, "Today to 2 days").click();
  await settle();
  assert(pickedLabels(panel).join() === "I can’t get started" && panel.querySelectorAll(".plan-change").length === 1, "choosing a chosen answer again should clear it");
}));

test("“Start with my plan” runs the plan you chose", () => withCleanSession(() => inAppFrame(async (page) => {
  await openLibrary(page);
  const panel = openPanel(libraryCardFor(page, "Active Recall"));
  chipFor(panel, "Today to 2 days").click();
  chipFor(panel, "I can’t get started").click();
  await settle();
  [...panel.querySelectorAll("button")].find((b) => b.textContent === "Start with my plan").click();
  await settle();
  const expected = makePlan(recall, { horizon: "soon", struggle: "start", subject: "other" });
  assert(stepTitles(page).join("|") === expected.steps.map((step) => step.title).join("|"), `steps: ${stepTitles(page)}`);
  assert(page.document.querySelector(".step-adjusted"), "the opening step should say it was adjusted");
})));

test("with nothing chosen, “Start with my plan” runs the standard steps", () => withCleanSession(() => inAppFrame(async (page) => {
  await openLibrary(page);
  const panel = openPanel(libraryCardFor(page, "Active Recall"));
  [...panel.querySelectorAll("button")].find((b) => b.textContent === "Start with my plan").click();
  await settle();
  assert(stepTitles(page).length === recall.session.length && !page.document.querySelector(".step-adjusted"), "nothing chosen should mean the standard steps");
})));

test("quiz answers fill the panel in, can be changed, and the plain start button still ignores them", () => withCleanSession(() => inAppFrame(async (page) => {
  await takeQuiz(page, crunchQuiz);
  await openLibrary(page);
  const card = libraryCardFor(page, "Active Recall");
  const panel = openPanel(card);
  assert(pickedLabels(panel).join() === "Today to 2 days,I can’t tell what I actually know,Remember it exactly", `filled in: ${pickedLabels(panel)}`);
  assert(/quiz/i.test(panel.textContent) && panel.querySelectorAll(".plan-change").length === 2, "the panel should say where the answers came from and preview them");
  [...card.querySelectorAll("button")].find((b) => b.textContent === "Start guided session").click();
  await settle();
  assert(stepTitles(page).length === recall.session.length, "the plain button should give the standard steps even after a quiz");
})));

test("a method page offers the same optional personalizing and starts the plan you choose", () => withCleanSession(() => inAppFrame(async (page) => {
  assert(page.document.querySelector(".page-hero button.personalize-open"), "the offer should be in the page's header");
  const panel = openPanel(page.document.querySelector(".page-hero"));
  chipFor(panel, "I can’t tell what I actually know").click();
  await settle();
  [...panel.querySelectorAll("button")].find((b) => b.textContent === "Start with my plan").click();
  await settle();
  assert(stepTitles(page).includes("Predict your score"), `steps: ${stepTitles(page)}`);
}, "./index.html#method/active-recall")));

test("what you chose in the panel survives changing a library filter", () => inAppFrame(async (page) => {
  await openLibrary(page);
  const panel = openPanel(libraryCardFor(page, "Active Recall"));
  chipFor(panel, "Remember it exactly").click();
  await settle();
  const filter = page.document.querySelector("#filter-material");
  filter.value = "facts";
  filter.dispatchEvent(new page.Event("change"));
  await settle();
  const again = openPanel(libraryCardFor(page, "Active Recall"));
  assert(pickedLabels(again).join() === "Remember it exactly", "the panel lost what you chose when the library redrew");
}));

// The student's report: opening “Fit it to my situation” stretched the library card and the screen, which made the rest
// of the page harder to reach. The panel is now a dialog over the page, so nothing behind it moves.
test("opening the panel does not stretch the card or the page, or move anything on them", () => inAppFrame(async (page) => {
  await openLibrary(page);
  const card = libraryCardFor(page, "Active Recall");
  const start = [...card.querySelectorAll("button")].find((b) => b.textContent === "Start guided session");
  const before = { page: page.document.documentElement.scrollHeight, card: card.getBoundingClientRect().height, start: start.getBoundingClientRect().top + page.scrollY };
  const panel = openPanel(card);
  chipFor(panel, "Today to 2 days").click();
  chipFor(panel, "I can’t get started").click();
  await settle();
  const after = { page: page.document.documentElement.scrollHeight, card: card.getBoundingClientRect().height, start: start.getBoundingClientRect().top + page.scrollY };
  assert(panel.open, "the panel should be open");
  assert(JSON.stringify(after) === JSON.stringify(before), `layout moved: before ${JSON.stringify(before)}, after ${JSON.stringify(after)}`);
}));

test("the panel fits on the screen and its start button stays in view, however much the preview shows (phone and laptop)", async () => {
  for (const size of [undefined, LAPTOP]) {
    await inAppFrame(async (page) => {
      await openLibrary(page);
      const panel = openPanel(libraryCardFor(page, "Active Recall"));
      for (const label of ["Today to 2 days", "I can’t get started", "Explain it in my own words"]) chipFor(panel, label).click();
      await settle();
      const where = size ? "laptop" : "phone";
      const box = panel.getBoundingClientRect();
      assert(box.top >= 0 && box.bottom <= page.innerHeight && box.left >= 0 && box.right <= page.innerWidth, `${where}: the panel is at ${JSON.stringify(box)} on a ${page.innerWidth}×${page.innerHeight} screen`);
      const starts = visibleStart(panel);
      assert(starts.length === 1, `${where}: expected one visible start button`);
      const start = starts[0].getBoundingClientRect();
      assert(start.top >= box.top && start.bottom <= box.bottom && start.bottom <= page.innerHeight, `${where}: the start button is not in view`);
      const scroller = panel.querySelector(size ? ".personalize-questions" : ".personalize-body");
      assert(scroller.scrollHeight > scroller.clientHeight, `${where}: the content should scroll inside the panel instead of pushing the start button off screen`);
      assert(page.getComputedStyle(page.document.body).overflow === "hidden", "the page behind should not scroll while the panel is open");
    }, "./index.html", size);
  }
});

test("closing the panel with its button or by tapping outside it starts nothing and keeps what you chose", () => inAppFrame(async (page) => {
  await openLibrary(page);
  const card = libraryCardFor(page, "Active Recall");
  let panel = openPanel(card);
  chipFor(panel, "No deadline").click();
  panel.querySelector("button.personalize-close").click();
  assert(!panel.open && !page.document.querySelector(".progress"), "the close button should only close the panel");
  panel = openPanel(card);
  assert(pickedLabels(panel).join() === "No deadline", "closing lost what you chose");
  panel.click();
  assert(!panel.open, "tapping outside the panel should close it");
  assert(!page.document.querySelector(".progress"), "closing should not start a session");
}));

test("the panel fits the look of the app: a colour and icon per question, big touch targets, readable, and no sideways scrolling", () => inAppFrame(async (page) => {
  await openLibrary(page);
  const card = libraryCardFor(page, "Active Recall");
  const panel = openPanel(card);
  chipFor(panel, "Today to 2 days").click();
  await settle();
  const hues = new Set();
  for (const group of panel.querySelectorAll("fieldset")) {
    const kind = group.getAttribute("data-kind");
    assert(group.querySelector("legend .why-icon svg"), `${kind} has no icon`);
    assert(hueOf(page, group) === kindHue(page, kind), `${kind} is not in its own colour`);
    hues.add(hueOf(page, group));
  }
  assert(hues.size === 3, "each question should have its own colour");
  const picked = chipFor(panel, "Today to 2 days");
  assert(page.getComputedStyle(picked).borderTopColor === resolvedColour(page, panel, "var(--hue)") || page.getComputedStyle(picked).borderTopColor === resolvedColour(page, picked.parentElement, "var(--hue)"), "the chosen answer should take its question's colour");
  for (const chip of panel.querySelectorAll(".pick")) assert(chip.getBoundingClientRect().height >= 40, `“${chip.textContent}” is only ${chip.getBoundingClientRect().height}px tall`);
  assert(card.scrollWidth <= card.clientWidth + 1 && panel.scrollWidth <= panel.clientWidth + 1, "the card scrolls sideways with the panel open");
  readable(page);
}));

// ---------- the plan in view while choosing (2026-12-01) ----------
// The preview sat under the questions, so it was only seen by scrolling. On a wide window it sits beside them; on a
// narrow one a line above “Start with my plan” sums it up, follows each choice and jumps to the full preview.

// The student on the first wide layout (2026-12-01): the answers looked “jumbled”, “clumped together” and the empty
// space did not help. Chosen fix (option D of four drawn): the questions scroll on their own on the left, each in a
// section with its colour down the side and its answers in a list; the plan and the start button stay on the right.
const wideDialog = async (page) => {
  await openLibrary(page);
  const panel = openPanel(libraryCardFor(page, "Active Recall"));
  await settle();
  return panel;
};
const visibleStart = (panel) => [...panel.querySelectorAll("button")].filter((b) => b.textContent === "Start with my plan" && b.getClientRects().length > 0);

test("dialog, wide window: the plan sits beside the questions and is in view without scrolling", () => inAppFrame(async (page) => {
  const panel = await wideDialog(page);
  const body = panel.querySelector(".personalize-body").getBoundingClientRect();
  const plan = panel.querySelector(".personalize-preview").getBoundingClientRect();
  const question = panel.querySelector(".personalize-question").getBoundingClientRect();
  assert(plan.left >= question.right, `the plan should be beside the questions (plan left ${Math.round(plan.left)}, questions right ${Math.round(question.right)})`);
  assert(plan.top < body.bottom - 80 && plan.top >= body.top, "the plan should start within the dialog's visible area");
}, "./index.html", LAPTOP));

test("dialog, wide window: only the questions scroll; the plan stays put while they do", () => inAppFrame(async (page) => {
  const panel = await wideDialog(page);
  const questions = panel.querySelector(".personalize-questions");
  assert(questions.scrollHeight > questions.clientHeight + 20, "the questions should be taller than their column, so it scrolls");
  const planTop = panel.querySelector(".personalize-preview").getBoundingClientRect().top;
  questions.scrollTop = 200;
  await settle();
  assert(questions.scrollTop > 0, "the questions column should scroll");
  assert(Math.abs(panel.querySelector(".personalize-preview").getBoundingClientRect().top - planTop) < 1, "the plan should not move when the questions scroll");
}, "./index.html", LAPTOP));

test("dialog, wide window: each question is a section with its colour down the side, and its answers run down a list", () => inAppFrame(async (page) => {
  const panel = await wideDialog(page);
  for (const group of panel.querySelectorAll(".personalize-question")) {
    const style = page.getComputedStyle(group);
    assert(parseFloat(style.borderLeftWidth) >= 2 && style.borderLeftColor === resolvedColour(page, group, "var(--hue)"), `${group.dataset.kind}: no coloured side`);
    const picks = [...group.querySelectorAll(".pick")].map((pick) => pick.getBoundingClientRect());
    assert(new Set(picks.map((box) => Math.round(box.left))).size === 1, `${group.dataset.kind}: answers should line up in one list`);
    assert(new Set(picks.map((box) => Math.round(box.width))).size === 1, `${group.dataset.kind}: answers should share one width`);
  }
}, "./index.html", LAPTOP));

test("dialog, wide window: the one start button sits with the plan, and the plan's panel reaches the foot of the dialog", () => inAppFrame(async (page) => {
  const panel = await wideDialog(page);
  const starts = visibleStart(panel);
  assert(starts.length === 1, `expected one visible start button, got ${starts.length}`);
  const side = panel.querySelector(".personalize-side").getBoundingClientRect();
  const start = starts[0].getBoundingClientRect();
  assert(start.left >= side.left && start.bottom <= side.bottom, "the start button should be in the plan's column");
  assert(Math.abs(side.bottom - panel.getBoundingClientRect().bottom) < 3, "the plan's panel should reach the foot of the dialog");
}, "./index.html", LAPTOP));

test("dialog, narrow window: one start button, kept by the foot of the dialog as before", () => inAppFrame(async (page) => {
  await openLibrary(page);
  const panel = openPanel(libraryCardFor(page, "Active Recall"));
  await settle();
  const starts = visibleStart(panel);
  assert(starts.length === 1 && starts[0].closest(".personalize-actions"), "on a phone the start button belongs at the foot");
}));

test("dialog, narrow window: a line above the start button sums up the plan, follows each choice and opens the full plan", () => inAppFrame(async (page) => {
  await openLibrary(page);
  const panel = openPanel(libraryCardFor(page, "Active Recall"));
  await settle();
  const line = panel.querySelector(".personalize-actions .personalize-summary");
  assert(line && page.getComputedStyle(line).display !== "none", "a summary line should show by the start button");
  assert(line.textContent.includes(`${recall.session.length} steps`) && /standard/i.test(line.textContent), `line: ${line.textContent}`);
  chipFor(panel, "I can’t get started").click();
  await settle();
  assert(line.textContent.includes("8 steps") && /1 change/.test(line.textContent), `after a choice: ${line.textContent}`);
  [...line.querySelectorAll("button")].find((b) => /see/i.test(b.textContent)).click();
  await settle();
  const body = panel.querySelector(".personalize-body").getBoundingClientRect();
  const plan = panel.querySelector(".personalize-preview").getBoundingClientRect();
  assert(plan.top >= body.top - 1 && plan.top < body.bottom, "See the plan should bring the full plan into view");
}));

// ---------- a motif for the dialog (2026-12-01) ----------
// The student found layout D “a little too plain” and chose option E of two drawn: a dotted path with one stop per step
// of the plan, steps the answers changed drawn larger in that answer's colour, ending at a small flag, in the plan
// panel's empty space on a wide window; and faint ruled lines in the header, like an index card. Decoration only.

// The student on the first path (2026-12-01): the route looked “practically straight yet also ... jagged and weird”;
// switching answers quickly made the dots “blink” and look “rough and jittery”; and the deadline only lit the last dot,
// which made that important choice “feel pointless”. So: one fixed trail; the drawing is kept and its stops travel along
// the trail instead of being redrawn; and the deadline shows as markers along the trail. (Moving the flag closer for a
// close deadline bunched the stops up, which the student said brings up “confinement, anxiety, or disorganization”.)
const translateOf = (node) => (node.getAttribute("transform").match(/translate\(([-\d.]+)[ ,]+([-\d.]+)\)/) ?? []).slice(1).map(Number);
const atOf = (node) => Number(node.getAttribute("data-at")); // where a part is headed, as a fraction of the trail
const liveStops = (path) => [...path.node.querySelectorAll(".path-stop:not(.leaving)")];
const liveMarks = (path) => [...path.node.querySelectorAll(".path-mark:not(.leaving)")];

test("plan path: one stop per step, changed steps in their answer's colour, and safe for a one-step plan", () => {
  const plan = makePlan(recall, { struggle: "start", horizon: "soon" });
  const path = createPlanPath();
  path.update(plan, "soon");
  const stops = liveStops(path);
  assert(stops.length === plan.steps.length, `${stops.length} stops for ${plan.steps.length} steps`);
  plan.steps.forEach((step, i) => {
    const kind = step.adjustedFor?.[0]?.kind ?? null;
    assert(stops[i].getAttribute("data-kind") === kind && stops[i].classList.contains("changed") === Boolean(kind), `step ${i + 1}: expected ${kind ?? "unchanged"}`);
  });
  assert(path.node.getAttribute("aria-hidden") === "true", "the drawing is decoration, hidden from screen readers");
  const single = createPlanPath();
  single.update({ ...plan, steps: plan.steps.slice(0, 1) }, undefined);
  assert(!single.node.outerHTML.includes("NaN"), "a one-step plan should draw without broken numbers");
});

// The trail went from a wave (“jagged and weird”) to a horseshoe of straight runs (“artificial and impersonal”); now it
// wanders like a footpath, drawn as one smooth curve so it can never kink.
test("plan path: the trail is one fixed, smooth curve, whatever the plan", () => {
  const roads = [[{}, undefined], [{ struggle: "start" }, "soon"], [{ task: "apply" }, "none"]].map(([answers, horizon]) => {
    const path = createPlanPath();
    path.update(makePlan(recall, answers), horizon);
    return path.node.querySelector(".path-road").getAttribute("d");
  });
  assert(new Set(roads).size === 1, "the trail should not change shape between plans");
  assert(/^M[-\d.]+ [-\d.]+( C[-\d.]+ [-\d.]+, [-\d.]+ [-\d.]+, [-\d.]+ [-\d.]+)+$/.test(roads[0]), `the trail should be one run of smooth curves: ${roads[0].slice(0, 80)}`);
  assert(!/[HVLA]/.test(roads[0]), "no straight runs or circle arcs");
});

test("plan path: the deadline adds markers along the trail, more for a later deadline; the flag stays at the end", () => {
  const plan = makePlan(recall, {});
  const drawFor = (horizon) => {
    const path = createPlanPath();
    path.update(plan, horizon);
    const flag = path.node.querySelector(".path-flag-group");
    return { marks: liveMarks(path).length, hidden: flag.classList.contains("hidden"), neutral: flag.classList.contains("neutral"), flagAt: atOf(flag), lastAt: atOf(liveStops(path).at(-1)) };
  };
  const soon = drawFor("soon"), week = drawFor("week"), long = drawFor("long"), none = drawFor("none"), unset = drawFor(undefined);
  assert(soon.marks >= 1 && soon.marks < week.marks && week.marks < long.marks, `markers: ${soon.marks}, ${week.marks}, ${long.marks}`);
  for (const [name, r] of Object.entries({ soon, week, long })) assert(!r.hidden && !r.neutral && r.flagAt === 1 && r.lastAt === 1, `${name}: an amber flag at the end, with the last step there`);
  assert(none.marks === 0 && none.hidden && none.lastAt === 1, "no deadline: no markers and no flag");
  assert(unset.marks === 0 && !unset.hidden && unset.neutral, "no answer yet: no markers and a plain grey flag");
});

test("plan path: the steps spread evenly along the whole trail whatever the deadline, never bunched up", async () => {
  const drawn = [];
  for (const horizon of ["soon", "week", "long", "none", undefined]) {
    const path = createPlanPath();
    path.update(makePlan(recall, { struggle: "start" }), horizon);
    drawn.push([horizon, path]);
  }
  await new Promise((resolve) => setTimeout(resolve, 600)); // let the stops arrive
  for (const [horizon, path] of drawn) {
    const places = liveStops(path).map(translateOf);
    const gaps = places.slice(1).map((p, i) => Math.hypot(p[0] - places[i][0], p[1] - places[i][1]));
    assert(Math.min(...gaps) >= 28, `${horizon ?? "unanswered"}: neighbouring stops only ${Math.round(Math.min(...gaps))} apart`);
  }
});

test("plan path: changing the plan keeps the drawing and moves its stops, never redrawing them", () => {
  const path = createPlanPath();
  path.update(makePlan(recall, {}), undefined);
  const node = path.node, before = liveStops(path);
  path.update(makePlan(recall, { struggle: "start" }), "soon");
  const after = liveStops(path);
  assert(path.node === node, "the same drawing should be kept");
  assert(after.length === before.length + 1 && before.every((stop, i) => after[i] === stop), "the existing stops should be kept and moved, with one added");
  path.update(makePlan(recall, {}), undefined);
  assert(liveStops(path).length === before.length && node.querySelectorAll(".path-stop.leaving").length === 1, "a removed step should fade out, not vanish");
});

// Moving straight to its new place, a stop cut across a bend; it should travel along the road instead.
test("plan path: a stop that moves travels along the trail, never across it", async () => {
  const path = createPlanPath();
  document.body.append(path.node); // in the page, so animation frames run
  try {
    path.update(makePlan(recall, {}), "long");
    await new Promise((resolve) => setTimeout(resolve, 600));
    const stop = liveStops(path)[4];
    path.update(makePlan(recall, { struggle: "start" }), "long"); // one more step: every stop moves back along the trail
    const seen = [];
    for (let i = 0; i < 12; i++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      seen.push(translateOf(stop));
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
    seen.push(translateOf(stop));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    assert(reduced || new Set(seen.map(String)).size >= 3, "the stop should glide through several places, not jump");
    const road = path.node.querySelector(".path-road");
    const trail = Array.from({ length: 400 }, (_, i) => road.getPointAtLength((i / 399) * road.getTotalLength()));
    const onTrail = ([x, y]) => trail.some((p) => Math.hypot(p.x - x, p.y - y) < 1.2);
    const off = seen.filter((point) => !onTrail(point));
    assert(off.length === 0, `points off the trail: ${off.slice(0, 3).map(String).join(" | ")}`);
  } finally {
    path.node.remove();
  }
});

// The student (2026-12-01): picking only a deadline, the marks “appear and slide down the line then disappear right
// away”; and ticks across the trail looked “almost parallel to the path where it bends”. So the marks are short amber
// stretches of the trail itself, a new one fades in where it belongs, and it stays.
const shownOpacity = (node) => getComputedStyle(node).opacity;
const onRoad = (road) => {
  const total = road.getTotalLength();
  const trail = Array.from({ length: 800 }, (_, i) => road.getPointAtLength((i / 799) * total));
  return (x, y) => trail.some((p) => Math.hypot(p.x - x, p.y - y) < 1.2);
};

test("plan path: each deadline mark is a short stretch of the trail itself, so it follows every bend", async () => {
  const path = createPlanPath();
  document.body.append(path.node);
  try {
    path.update(makePlan(recall, {}), "long");
    await new Promise((resolve) => setTimeout(resolve, 700));
    const isOnRoad = onRoad(path.node.querySelector(".path-road"));
    for (const mark of liveMarks(path)) {
      const stretch = mark.querySelector("path");
      assert(stretch, "a mark should be drawn as a piece of the trail");
      const length = stretch.getTotalLength();
      assert(length > 6 && length < 30, `a mark should be a short stretch, not ${Math.round(length)} long`);
      for (let i = 0; i <= 10; i++) {
        const p = stretch.getPointAtLength((i / 10) * length);
        assert(isOnRoad(p.x, p.y), `mark at ${atOf(mark).toFixed(2)} leaves the trail at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}`);
      }
    }
  } finally {
    path.node.remove();
  }
});

test("plan path: picking a deadline fades its marks in where they belong, and they stay", async () => {
  const path = createPlanPath();
  document.body.append(path.node);
  try {
    path.update(makePlan(recall, {}), undefined);
    await new Promise((resolve) => setTimeout(resolve, 100));
    path.update(makePlan(recall, {}), "week");
    const marks = liveMarks(path);
    const firstPlaces = marks.map((mark) => mark.querySelector("path").getAttribute("d"));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    assert(liveMarks(path).length === marks.length && marks.every((mark) => mark.isConnected), "the marks should still be there a second later");
    assert(marks.every((mark, i) => mark.querySelector("path").getAttribute("d") === firstPlaces[i]), "a new mark should start where it belongs, not slide there");
    assert(marks.every((mark) => Number(shownOpacity(mark)) === 1), `the marks should be fully shown: ${marks.map(shownOpacity).join(", ")}`);
  } finally {
    path.node.remove();
  }
});

// With 7 steps and 5 marks every mark sat exactly under a step and was hidden; marks keep clear of the stops.
test("plan path: no deadline mark is hidden under a step, for any deadline or number of steps", async () => {
  const plans = [{}, { struggle: "start" }, { task: "apply" }, { struggle: "start", task: "apply" }].map((answers) => makePlan(recall, answers));
  const drawn = [];
  for (const plan of plans) {
    for (const horizon of ["soon", "week", "long"]) {
      const path = createPlanPath();
      path.update(plan, horizon);
      drawn.push([plan.steps.length, horizon, path]);
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 700));
  for (const [steps, horizon, path] of drawn) {
    const stops = liveStops(path).map(translateOf);
    for (const mark of liveMarks(path)) {
      const ends = mark.querySelector("path").getAttribute("d").match(/[-\d.]+ [-\d.]+/g).map((pair) => pair.split(" ").map(Number));
      const nearest = Math.min(...ends.flatMap(([x, y]) => stops.map(([sx, sy]) => Math.hypot(sx - x, sy - y))));
      assert(nearest >= 11, `${steps} steps, ${horizon}: a mark runs under a step (${nearest.toFixed(1)} away)`);
    }
  }
});

test("dialog, wide window: the path sits under the start button and follows each choice without being redrawn", () => inAppFrame(async (page) => {
  const panel = await wideDialog(page);
  const path = panel.querySelector(".personalize-side svg.plan-path");
  assert(path && path.getClientRects().length > 0, "the path should show in the plan's panel");
  const start = visibleStart(panel)[0].getBoundingClientRect();
  assert(path.getBoundingClientRect().top >= start.bottom, "the path belongs under the start button");
  const first = path.querySelector(".path-stop");
  chipFor(panel, "I can’t get started").click();
  chipFor(panel, "Today to 2 days").click();
  await settle();
  assert(panel.querySelector(".personalize-side svg.plan-path") === path && path.querySelector(".path-stop") === first, "choosing should move the drawing, not replace it");
  assert(path.querySelectorAll(".path-stop:not(.leaving)").length === 8 && path.querySelector('.changed[data-kind="struggle"]'), "the opening step added by the answer should show, in its colour");
  assert(path.querySelectorAll(".path-mark:not(.leaving)").length >= 1, "a deadline should add markers along the trail");
}, "./index.html", LAPTOP));

// The student's screenshot (2026-12-01): the header's ruled lines ran through the title. Like writing on an index card,
// each line of text sits on a rule: no rule crosses the letters, and one runs along the foot of each line of text.
test("dialog: the header's rules never cross the title or the method's name; each sits on one (phone and laptop)", async () => {
  for (const size of [undefined, LAPTOP]) {
    await inAppFrame(async (page) => {
      await openLibrary(page);
      const panel = openPanel(libraryCardFor(page, "Active Recall"));
      await settle();
      const head = panel.querySelector(".personalize-head");
      const style = page.getComputedStyle(head);
      const rule = parseFloat(style.getPropertyValue("--rule"));
      assert(rule > 0, "the header should say its rule spacing in --rule");
      const top = head.getBoundingClientRect().top + parseFloat(style.paddingTop);
      const rules = Array.from({ length: 6 }, (_, k) => top + (k + 1) * rule - 0.5);
      for (const text of [head.querySelector("h3"), head.querySelector(".personalize-method")]) {
        const range = page.document.createRange();
        range.selectNodeContents(text);
        for (const box of range.getClientRects()) {
          const letters = [box.top, box.top + box.height * 0.72];
          const crossing = rules.find((y) => y > letters[0] && y < letters[1]);
          assert(crossing === undefined, `${size ? "laptop" : "phone"}: a rule crosses “${text.textContent}” (${(crossing - box.top).toFixed(1)}px into it)`);
          assert(rules.some((y) => y >= letters[1] && y <= box.bottom + 4), `${size ? "laptop" : "phone"}: “${text.textContent}” should sit on a rule`);
        }
      }
    }, "./index.html", size);
  }
});

test("dialog: the header has faint ruled lines; on a phone the path stays out of the way", () => inAppFrame(async (page) => {
  await openLibrary(page);
  const panel = openPanel(libraryCardFor(page, "Active Recall"));
  await settle();
  assert(page.getComputedStyle(panel.querySelector(".personalize-head")).backgroundImage.includes("repeating-linear-gradient"), "the header should be ruled");
  const path = panel.querySelector("svg.plan-path");
  assert(!path || path.getClientRects().length === 0, "on a phone the path should not show");
}));
