// plans.html, the page for reviewing the tailoring rules: before and after, the verdict buttons and the summary to paste back.
import { assert, test } from "./harness.js";
import { faintText, inAppFrame, recall, settle } from "./helpers.js";

test("the rules review page shows each rule's before and after, and what is not covered yet", () => inAppFrame(async (page) => {
  const cards = [...page.document.querySelectorAll(".rule-card")];
  assert(cards.length === recall.adapt.length, `${cards.length} rule cards for ${recall.adapt.length} rules`);
  const text = page.document.body.textContent;
  assert(text.includes("Schedule your next review") && text.includes("Plan tonight’s and tomorrow’s re-tests"), "the before and after of the deadline rule are not both shown");
  assert(page.document.querySelector(".coverage")?.textContent.includes("I learn it, then it slips away"), "the page does not say which answers have no rule");
}, "./plans.html"));

// Reading the rules page is slow when every comment has to be typed into a message, so each rule has buttons for a verdict and a note,
// remembered in the browser, and a summary written out to paste back.
const reviewKey = "studyCoach.rulesReview.active-recall";

const withReviewCleared = async (check) => {
  const saved = localStorage.getItem(reviewKey);
  localStorage.removeItem(reviewKey);
  try { await check(); } finally { saved === null ? localStorage.removeItem(reviewKey) : localStorage.setItem(reviewKey, saved); }
};

const verdictButton = (card, label) => [...card.querySelectorAll(".verdicts button")].find((b) => b.textContent === label);

test("each rule on the review page has Keep, Rewrite and Cut buttons and a note, and a summary to paste back", () => withReviewCleared(() => inAppFrame(async (page) => {
  const cards = [...page.document.querySelectorAll(".rule-card")];
  for (const card of cards) {
    assert(["Keep", "Rewrite", "Cut"].every((label) => verdictButton(card, label)?.getAttribute("aria-pressed") === "false"), "each rule needs three unpressed verdict buttons");
    assert(card.querySelector("input.verdict-note"), "each rule needs a note");
  }
  verdictButton(cards[0], "Rewrite").click();
  cards[0].querySelector("input.verdict-note").value = "tonight is too early";
  cards[0].querySelector("input.verdict-note").dispatchEvent(new page.Event("input"));
  verdictButton(cards[1], "Keep").click();
  const summary = page.document.querySelector("#review-summary").value;
  assert(summary.includes("Rewrite: 1") && summary.includes("Keep: 1") && summary.includes("tonight is too early"), `summary: ${summary}`);
  assert(cards[0].getAttribute("data-verdict") === "rewrite" && cards[1].getAttribute("data-verdict") === "keep", "the cards should show their verdict");
  verdictButton(cards[0], "Rewrite").click();
  assert(verdictButton(cards[0], "Rewrite").getAttribute("aria-pressed") === "false" && !cards[0].hasAttribute("data-verdict"), "pressing a chosen verdict again should clear it");
}, "./plans.html")));

test("what you chose on the review page is remembered, can be cleared, and is readable", () => withReviewCleared(() => inAppFrame(async (page) => {
  verdictButton(page.document.querySelector(".rule-card"), "Cut").click();
  const reloaded = new Promise((resolve) => page.frameElement.addEventListener("load", resolve, { once: true }));
  page.location.reload();
  await reloaded;
  await settle();
  const card = page.document.querySelector(".rule-card");
  assert(verdictButton(card, "Cut").getAttribute("aria-pressed") === "true", "the verdict was forgotten on reload");
  const failures = faintText(page, page.document.querySelector("main"));
  assert(failures.length === 0, failures.slice(0, 4).join("; "));
  [...page.document.querySelectorAll("button")].find((b) => b.textContent === "Clear my review").click();
  assert(!page.document.querySelector(".rule-card[data-verdict]") && page.document.querySelector("#review-summary").value.includes(`Not looked at yet: ${recall.adapt.length}`), "clearing should forget every verdict");
}, "./plans.html")));
