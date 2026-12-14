// The in-depth method pages: sections, charts, At a glance cards, the effect-size explainer, and the side column on wide screens.
import { renderBarChart } from "../src/charts.js";
import { learnersBeaten, renderEffectExplainer } from "../src/effect-size.js";
import { GLANCE_KINDS, renderGlance } from "../src/glance.js";
import { renderMethodPage } from "../src/method-page.js";
import { hasMethodPage, METHOD_PAGES } from "../src/method-pages.js";
import { METHODS } from "../src/methods.js";
import { hasWalkthrough } from "../src/session.js";
import { renderVisual } from "../src/visuals.js";
import { assert, test } from "./harness.js";
import { inAppFrame, LAPTOP, readable, recall, settle, until, withDemoHistory } from "./helpers.js";

const allCharts = () => Object.values(METHOD_PAGES).flatMap((page) => page.evidence.filter((e) => e.chart).map((e) => e.chart));

test("every method page belongs to a real method and has every section filled in", () => {
  for (const [id, page] of Object.entries(METHOD_PAGES)) {
    assert(METHODS.some((m) => m.id === id) && hasMethodPage(id), `${id} is not a method`);
    for (const part of ["glance", "history", "how", "evidence", "limits", "sources"]) {
      assert(Array.isArray(page[part]) && page[part].length > 0, `${id} has no ${part}`);
    }
    assert(page.history.every((item) => item.when && item.text.length > 40), `${id} has a thin history entry`);
    assert(page.practice && renderVisual(page.practice.visual), `${id} has no drawable diagram`);
  }
  assert(!hasMethodPage("not-a-method"), "unknown ids should have no page");
});

test("charts start at zero, never overflow, and every bar can be read as text", () => {
  assert(allCharts().length >= 12, "expected charts across the pages");
  for (const chart of allCharts()) {
    assert(chart.max > 0 && chart.source, `${chart.title} needs a max and a source`);
    for (const bar of chart.groups.flatMap((group) => group.bars)) {
      assert(bar.value >= 0 && bar.value <= chart.max, `${chart.title}: ${bar.value} does not fit 0–${chart.max}`);
    }
    const drawn = renderBarChart(chart);
    const widths = [...drawn.querySelectorAll(".barchart-fill")].map((fill) => parseFloat(fill.style.width));
    assert(widths.every((w) => w >= 0 && w <= 100), `${chart.title}: bad widths ${widths}`);
    assert([...drawn.querySelectorAll(".barchart-value")].every((v) => v.textContent.trim()), `${chart.title}: an empty value`);
  }
});

test("method page charts do not reuse the History chart's class names, whose styles would break them", () => {
  const drawn = renderBarChart(allCharts()[0]);
  const classes = [drawn, ...drawn.querySelectorAll("*")].flatMap((node) => [...node.classList]);
  assert(!classes.some((name) => name === "chart" || name.startsWith("chart-")), `clashing class in ${classes.filter((n) => n.startsWith("chart"))}`);
});

test("a bar's width is its value as a share of the chart's maximum", () => {
  const drawn = renderBarChart({ title: "t", source: "s", max: 100, unit: "%", groups: [{ label: "g", bars: [{ value: 40, label: "a" }, { value: 61, label: "b" }] }] });
  const widths = [...drawn.querySelectorAll(".barchart-fill")].map((fill) => fill.style.width);
  assert(widths.join() === "40%,61%", `got ${widths}`);
  assert([...drawn.querySelectorAll(".barchart-value")].map((v) => v.textContent).join() === "40%,61%", "values not shown");
});

test("the best-gap chart's days and percentages agree with each other", () => {
  const gapCharts = allCharts().filter((c) => c.title.startsWith("The best gap"));
  assert(gapCharts.length >= 2, "expected the chart on both the Spaced Repetition and Distributed Practice pages");
  for (const chart of gapCharts) {
    for (const group of chart.groups) {
      const delay = Number(group.label.match(/(\d+) days/)[1]);
      const [, days, percent] = group.bars[0].valueText.match(/about (\d+) days \((\d+)%\)/);
      assert(Math.round((Number(days) / delay) * 100) === Number(percent), `${group.label}: ${days} of ${delay} days is not ${percent}%`);
      assert(group.bars[0].value === Number(percent), `${group.label}: bar length disagrees with its label`);
    }
  }
});

test("every method with a guided session also has an in-depth page", () => {
  for (const method of METHODS.filter(hasWalkthrough)) assert(hasMethodPage(method.id), `${method.id} has no page`);
});

test("every chart names the study it comes from", () => {
  for (const chart of allCharts()) {
    assert(/\(\d{4}\)|et al\.|Hattie|Cepeda|Rohrer|Bahrick|Kornell|Brunmair|Albulescu|Murre|Roediger|Rowland|Jairam|Mayer|Wammes/.test(chart.source), `${chart.title}: source does not name a study`);
  }
});

test("a method page shows every section, and its buttons start a session and go back", () => {
  let started = 0;
  let wentBack = 0;
  const node = renderMethodPage({ method: recall, page: METHOD_PAGES["active-recall"], onStart: () => { started += 1; }, onBack: () => { wentBack += 1; } });
  const headings = [...node.querySelectorAll("h3")].map((h) => h.textContent);
  assert(["At a glance", "Where it came from", "How it works", "The evidence", "How strong is the evidence?", "Where it falls short", "In practice", "Sources"].every((h) => headings.includes(h)), `got ${headings}`);
  assert(node.querySelectorAll(".barchart").length >= 2 && node.querySelector(".visual"), "page is missing its charts or diagram");
  const buttons = [...node.querySelectorAll("button")];
  buttons.find((b) => b.textContent === "← Back").click();
  buttons.filter((b) => b.textContent === "Start guided session").forEach((b) => b.click());
  assert(wentBack === 1 && started >= 1, `back ${wentBack}, started ${started}`);
  assert(node.querySelectorAll(".chip").length === 8, "one jump button per section");
});

const glanceStats = () => Object.values(METHOD_PAGES).flatMap((page) => page.glance);

test("every At a glance card has a known kind, a plain-words line, a source and numbers that fit its scale", () => {
  for (const stat of glanceStats()) {
    assert(GLANCE_KINDS.includes(stat.kind), `unknown kind ${stat.kind}`);
    assert(stat.text?.length > 20 && stat.source?.length > 3, `${stat.kind} card is missing its text or source`);
    if (stat.kind === "compare") assert(stat.items.every((item) => item.value >= 0 && item.value <= stat.max), `${stat.text}: a bar does not fit`);
    if (stat.kind === "effect") assert(stat.symbol && (Number.isFinite(stat.value) || stat.range?.length === 2), `${stat.text}: needs a value or a range`);
    if (stat.kind === "dots") assert(stat.filled <= stat.total, `${stat.text}: more filled dots than dots`);
    if (stat.kind === "number" || stat.kind === "badge") assert(String(stat.value).length > 0, `${stat.text}: no value`);
  }
});

test("At a glance cards draw each kind, with bars as long as their share of the scale and the effect marker on its scale", () => {
  const drawn = renderGlance([
    { kind: "compare", items: [{ name: "a", value: 61 }, { name: "b", value: 40 }], max: 100, unit: "%", text: "of a passage recalled a week later", source: "test" },
    { kind: "effect", symbol: "g", value: 0.75, text: "average size of an effect in some studies", source: "test" },
    { kind: "dots", filled: 26, total: 30, text: "people who remembered more drawn words", source: "test" },
    { kind: "number", value: "839", text: "comparisons pooled in one review", source: "test" },
    { kind: "badge", value: "Low utility", text: "the rating from one big review", source: "test" },
  ]);
  assert(drawn.querySelectorAll(".glance-card").length === 5, "one card per stat");
  assert([...drawn.querySelectorAll(".barchart-fill")].map((f) => f.style.width).join() === "61%,40%", "bar lengths");
  assert(drawn.querySelector(".gauge-marker").style.left === "50%", "0.75 on a 0 to 1.5 scale sits halfway");
  assert(drawn.querySelectorAll(".dot.filled").length === 26 && drawn.querySelectorAll(".dot").length === 30, "dots");
  assert([...drawn.querySelectorAll(".glance-row-value")].map((v) => v.textContent).join() === "61%,40%", "value text");
});

test("effect-size cards say in plain words how many of 100 learners the average learner beat", () => {
  assert(learnersBeaten(0) === 50 && learnersBeaten(0.5) === 69 && learnersBeaten(0.85) === 80 && learnersBeaten(1.35) === 91, "known values of the normal curve");
  const drawn = renderGlance([
    { kind: "effect", symbol: "d", value: 0.85, text: "average effect of spreading practice out", source: "test" },
    { kind: "effect", symbol: "g", range: [0.3, 0.4], text: "average benefit of preparing to teach", source: "test" },
  ]);
  const plain = [...drawn.querySelectorAll(".glance-plain")].map((p) => p.textContent);
  assert(plain[0].includes("about 80 out of 100") && plain[1].includes("about 62 to 66 out of 100"), `got ${plain}`);
  assert(drawn.querySelector(".glance-big").textContent === "0.85 Cohen’s d" && drawn.querySelectorAll(".glance-big")[1].textContent === "0.30–0.40 Hedges’ g", "the symbol is spelled out");
});

test("pages that quote d or g explain them, and pages that do not leave the box out", async () => {
  const drawPage = (id) => renderMethodPage({ method: METHODS.find((m) => m.id === id), page: METHOD_PAGES[id], onBack() {}, onStart() {} });
  for (const [id, page] of Object.entries(METHOD_PAGES)) {
    const quotes = page.glance.some((stat) => stat.kind === "effect") || /Cohen|Hedges|\b[dg] = /.test(JSON.stringify(page));
    const drawn = drawPage(id);
    assert(!!drawn.querySelector(".explainer") === quotes, `${id}: the explainer should ${quotes ? "" : "not "}be there`);
    if (quotes) assert(drawn.querySelector(".explainer-pointer .link-button"), `${id}: the evidence section should point to the explainer`);
  }
  const box = renderEffectExplainer();
  assert(box.tagName === "DETAILS" && !box.open && box.querySelectorAll(".effect-ladder .glance-row").length === 4, "closed box with four steps on the ladder");
});

// ---------- the side column on wide screens (visual refresh 4a, option E: only the parts useful partway down stay in view) ----------

const NOW = new Date(2026, 10, 30, 12).getTime();
const DAY = 86_400_000;
const pastRecall = (daysAgo, minutes, completed = true) => ({ methodId: "active-recall", methodName: "Active Recall", subject: "science", startedAt: NOW - daysAgo * DAY - minutes * 60_000, completedAt: NOW - daysAgo * DAY, minutes, completed, stepsDone: 3, totalSteps: 5 });
const drawWide = (extra = {}) => renderMethodPage({ method: recall, page: METHOD_PAGES["active-recall"], onBack() {}, onStart() {}, wide: true, ...extra });
const sideCardTitled = (node, title) => [...node.querySelectorAll(".side-card")].find((card) => card.querySelector("h3")?.textContent === title);

test("method page, wide screen: Start, Fit it and the section links move from the header into a side part that stays in view", () => {
  let started = 0;
  const personalizer = document.createElement("div");
  personalizer.className = "personalize";
  const node = drawWide({ onStart: () => { started += 1; }, personalizer: [personalizer] });
  const keep = node.querySelector(".side-layout > .side-column > .side-keep");
  assert(keep, "no side column with a part that stays in view");
  const tryIt = sideCardTitled(keep, "Try it");
  assert(tryIt, "the part that stays has no Try it card");
  assert(tryIt.contains(personalizer), "Fit it to my situation should be in Try it");
  [...tryIt.querySelectorAll("button")].find((b) => b.textContent === "Start guided session").click();
  assert(started === 1, "Start guided session in the side column should start a session");
  assert(/^\d+ steps · about \d+ min, with a timer for each\.$/.test(tryIt.querySelector("p").textContent), `got “${tryIt.querySelector("p").textContent}”`);
  const links = sideCardTitled(keep, "On this page").querySelectorAll("button");
  assert(links.length === 8, `one link per section, got ${links.length}`);
  const hero = node.querySelector(".page-hero");
  assert(![...hero.querySelectorAll("button")].some((b) => b.textContent === "Start guided session") && !hero.contains(personalizer), "the header should no longer repeat Start and Fit it");
  assert(!node.querySelector("nav.chips"), "the row of section chips is replaced by On this page");
});

test("method page, wide screen: ‘You and Active Recall’ counts your past sessions with it, scrolls away, and is left out for a new user", () => {
  const node = drawWide({ pastSessions: [pastRecall(6, 20), pastRecall(2, 26, false), pastRecall(1, 23)] });
  const card = sideCardTitled(node, "You and Active Recall");
  assert(card, "no ‘You and Active Recall’ card");
  assert(card.parentElement.classList.contains("side-column") && !card.closest(".side-keep"), "the card should scroll away, outside the part that stays");
  const rows = Object.fromEntries([...card.querySelectorAll(".side-row")].map((row) => [row.children[0].textContent, row.children[1].textContent]));
  const last = new Date(NOW - DAY).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  assert(rows.Sessions === `3 · last on ${last}`, `sessions: ${rows.Sessions}`);
  assert(rows["Average length"] === "23 min", `average: ${rows["Average length"]}`);
  assert(rows["Finished every step"] === "2 of 3", `finished: ${rows["Finished every step"]}`);
  assert(!sideCardTitled(drawWide({ pastSessions: [] }), "You and Active Recall"), "a new user should not get an empty card");
});

test("method page, narrow screen: no side column, and Start and the section chips stay in the header as before", () => {
  const node = renderMethodPage({ method: recall, page: METHOD_PAGES["active-recall"], onBack() {}, onStart() {}, pastSessions: [pastRecall(1, 20)] });
  assert(!node.querySelector(".side-layout, .side-card"), "a narrow screen should look as it did");
  assert([...node.querySelector(".page-hero").querySelectorAll("button")].some((b) => b.textContent === "Start guided session"), "Start belongs in the header");
  assert(node.querySelector("nav.chips"), "the section chips belong under the header");
});

const box = (node) => node.getBoundingClientRect();

test("method page in a laptop window: the side column sits right of the page, its Try it part stays in view and the current section is marked", () => withDemoHistory(() => inAppFrame(async (page) => {
  const doc = page.document;
  const main = doc.querySelector(".side-main");
  const keep = doc.querySelector(".side-keep");
  assert(main && keep, "no side column in a laptop window");
  assert(box(keep).left >= box(main).right, "the side column should be to the right of the page");
  assert(doc.querySelector(".app").getBoundingClientRect().width > 1000, "the page should widen to make room for the side column");
  const away = [...doc.querySelectorAll(".side-card")].find((card) => card.querySelector("h3").textContent === "You and Active Recall");
  assert(away, "demo history includes Active Recall, so its card should show");
  const sources = [...doc.querySelectorAll(".page-section")].find((section) => section.querySelector("h3").textContent === "Sources");
  page.scrollTo(0, sources.offsetTop);
  await until(() => doc.querySelector(".side-toc [aria-current='true']")?.textContent === "Sources", "the Sources link to be marked as the current section");
  assert(Math.abs(box(keep).top - 16) <= 2, `Try it should stay 16 px from the top, got ${box(keep).top}`);
  assert(box(away).bottom < 0, "‘You and Active Recall’ should have scrolled away");
}, "./index.html#method/active-recall", LAPTOP)));

test("method page: narrowing the window below 1000 px puts Start back in the header without a reload", () => inAppFrame(async (page) => {
  assert(page.document.querySelector(".side-layout"), "starts wide, with a side column");
  page.frameElement.style.width = "800px";
  await until(() => !page.document.querySelector(".side-layout"), "the side column to go");
  await settle();
  assert([...page.document.querySelector(".page-hero").querySelectorAll("button")].some((b) => b.textContent === "Start guided session"), "Start should be back in the header");
}, "./index.html#method/active-recall", LAPTOP));

test("method page in a laptop window is readable: the side column's text has enough contrast", () => withDemoHistory(() => inAppFrame(async (page) => {
  assert(page.document.querySelector(".side-card"), "no side column to check");
  readable(page);
}, "./index.html#method/active-recall", LAPTOP)));

// The student (2026-11-30): a section link that scrolled smoothly through the page felt like losing control and was
// disorienting (as on the topic page, 2026-11-19). Every jump within a page lands at once, and shows where you landed.
const sectionNamed = (doc, title) => [...doc.querySelectorAll(".page-section")].find((section) => section.querySelector("h3").textContent === title);
const linkNamed = (doc, title) => [...doc.querySelectorAll(".side-link")].find((link) => link.textContent === title);

test("method page, laptop window: a section link jumps there at once, marks that link and puts the cursor on its heading", () => inAppFrame(async (page) => {
  const doc = page.document;
  linkNamed(doc, "Where it falls short").click();
  const landed = box(sectionNamed(doc, "Where it falls short")).top;
  assert(Math.abs(landed - 16) <= 2, `the section should be at the top straight after the click, not scrolling there (it was ${Math.round(landed)} px down)`);
  await new Promise((resolve) => setTimeout(resolve, 100)); // let the scroll events arrive
  assert(linkNamed(doc, "Where it falls short").getAttribute("aria-current") === "true", "the link you clicked should be the one marked");
  assert(doc.activeElement === sectionNamed(doc, "Where it falls short").querySelector("h3"), "the cursor should be on the section's heading");
}, "./index.html#method/active-recall", LAPTOP));

test("method page, laptop window: the last section stays marked after its link is clicked, though the page cannot scroll it to the top", () => inAppFrame(async (page) => {
  const doc = page.document;
  linkNamed(doc, "Sources").click();
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert(page.scrollY > 0, "the page should have moved down");
  assert(linkNamed(doc, "Sources").getAttribute("aria-current") === "true", `marked: ${doc.querySelector(".side-link[aria-current='true']")?.textContent}`);
}, "./index.html#method/active-recall", LAPTOP));

test("method page, phone: the section chips and ‘What do d and g mean?’ jump at once too", () => inAppFrame(async (page) => {
  const doc = page.document;
  [...doc.querySelectorAll("nav.chips .chip")].find((chip) => chip.textContent === "The evidence").click();
  assert(Math.abs(box(sectionNamed(doc, "The evidence")).top - 16) <= 2, "the chip should land on its section at once");
  doc.querySelector(".explainer-pointer .link-button").click();
  const explainer = doc.querySelector(".explainer");
  assert(explainer.open && Math.abs(box(explainer).top - 16) <= 2, `the explainer should open and be at the top at once (it was ${Math.round(box(explainer).top)} px down)`);
}, "./index.html#method/active-recall"));
