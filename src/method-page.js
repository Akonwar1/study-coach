import { renderBarChart } from "./charts.js";
import { button, el, jumpTo } from "./dom.js";
import { renderEffectExplainer } from "./effect-size.js";
import { renderEvidenceBreakdown, renderEvidenceTag } from "./evidence-view.js";
import { renderGlance } from "./glance.js";
import { formatMinutes, isFinished } from "./history.js";
import { makePlan } from "./plan.js";
import { sectionLinks, sideCard, sideRow, withSide } from "./side-layout.js";
import { renderVisual } from "./visuals.js";

function section(title, children) {
  return el("section", { className: "page-section" }, [el("h3", { text: title }), ...children]);
}

function labelledParagraph({ heading, text }) {
  return el("div", { className: "page-block" }, [el("h4", { text: heading }), el("p", { text })]);
}

function renderEvidence(entry) {
  return el("div", { className: "evidence-entry" }, [
    el("h4", { text: entry.title }),
    el("p", { text: entry.text }),
    ...(entry.chart ? [renderBarChart(entry.chart)] : []),
    ...(entry.afterText ? [el("p", { text: entry.afterText })] : []),
  ]);
}

// Pages that quote effect sizes (d or g) get the "What do d and g mean?" box.
function usesEffectSizes(page) {
  return /Cohen|Hedges|\b[dg] = /.test(JSON.stringify(page)) || page.glance.some((stat) => stat.kind === "effect");
}

function explainerPointer(explainer) {
  const link = el("button", { className: "link-button", text: "What do d and g mean?", attrs: { type: "button" } });
  link.addEventListener("click", () => {
    explainer.open = true;
    jumpTo(explainer);
  });
  return el("p", { className: "explainer-pointer" }, ["Numbers written d or g below are effect sizes. ", link]);
}

function renderPractice(practice) {
  const diagram = renderVisual(practice.visual);
  if (!diagram) return [];
  return [el("div", { className: "visual-wrap" }, [diagram.node]), el("p", { className: "barchart-source", text: practice.caption })];
}

const shortDate = (time) => new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** "You and <method>": how often the student has used it, from their History. Null for a method they have not used yet. */
function renderYourRecord(method, pastSessions) {
  if (pastSessions.length === 0) return null;
  const latest = Math.max(...pastSessions.map((entry) => entry.completedAt));
  const average = pastSessions.reduce((sum, entry) => sum + entry.minutes, 0) / pastSessions.length;
  return sideCard("history", `You and ${method.name}`, [
    sideRow("Sessions", `${pastSessions.length} · last on ${shortDate(latest)}`),
    sideRow("Average length", formatMinutes(average)),
    sideRow("Finished every step", `${pastSessions.filter(isFinished).length} of ${pastSessions.length}`),
  ]);
}

/** "Try it": the session's size, Start, and Fit it to my situation, kept in view on a wide screen. */
function renderTryIt(method, onStart, personalizer) {
  const steps = makePlan(method, {}).steps.length;
  return sideCard("coach", "Try it", [
    el("p", { text: `${steps} steps · about ${method.minutes} min, with a timer for each.` }),
    button("Start guided session", { primary: true, onClick: onStart }),
    ...personalizer,
  ], "side-try");
}

/**
 * The in-depth page for one method. `page` is its entry in method-pages.js.
 * onBack() leaves the page; onStart() begins a guided session for this method;
 * personalizer (optional) is a list of nodes offering to fit the session to the student's situation, shown under the first start button.
 * wide: the window has room for a side column, which then holds Start, Fit it, the section links and `pastSessions`
 * (the student's History entries for this method); otherwise the page is one column with Start in its header.
 */
export function renderMethodPage({ method, page, onBack, onStart, personalizer = [], wide = false, pastSessions = [] }) {
  const breakdown = renderEvidenceBreakdown(method.id);
  const explainer = usesEffectSizes(page) ? renderEffectExplainer() : null;
  const sections = [
    { id: "glance", title: "At a glance", children: [renderGlance(page.glance), ...(explainer ? [explainer] : [])] },
    { id: "history", title: "Where it came from", children: [el("ol", { className: "timeline" }, page.history.map((item) =>
      el("li", {}, [el("span", { className: "timeline-when", text: item.when }), el("p", { text: item.text })])))] },
    { id: "how", title: "How it works", children: page.how.map(labelledParagraph) },
    { id: "evidence", title: "The evidence", children: [...(explainer ? [explainerPointer(explainer)] : []), ...page.evidence.map(renderEvidence)] },
    ...(breakdown ? [{ id: "strength", title: "How strong is the evidence?", children: [breakdown] }] : []),
    { id: "limits", title: "Where it falls short", children: page.limits.map(labelledParagraph) },
    { id: "practice", title: "In practice", children: [...renderPractice(page.practice), el("div", { className: "card-action" }, [button("Start guided session", { primary: true, onClick: onStart })])] },
    { id: "sources", title: "Sources", children: [el("ul", { className: "sources" }, page.sources.map((source) => el("li", { text: source })))] },
  ].map((item) => ({ ...item, node: section(item.title, item.children) }));

  const jumps = sections.map((item) => {
    const chip = el("button", { className: "chip", text: item.title, attrs: { type: "button" } });
    chip.addEventListener("click", () => jumpTo(item.node));
    return chip;
  });

  const heroTop = [
    el("p", { className: "badge", text: "Method deep dive" }),
    el("h2", { text: method.name }),
    el("p", { className: "method-tagline", text: method.tagline }),
    ...(renderEvidenceTag(method.id) ? [renderEvidenceTag(method.id)] : []),
    el("p", { className: "page-lede", text: method.def }),
  ];
  const back = button("← Back", { onClick: onBack });

  if (wide) {
    const record = renderYourRecord(method, pastSessions);
    return el("article", { className: "method-page" }, [withSide(
      [back, el("div", { className: "page-hero" }, heroTop), ...sections.map((item) => item.node)],
      {
        label: `About ${method.name}`,
        away: record ? [record] : [],
        keep: [renderTryIt(method, onStart, personalizer), sideCard("library", "On this page", [sectionLinks(sections)])],
      },
    )]);
  }

  return el("article", { className: "method-page" }, [
    back,
    el("div", { className: "page-hero" }, [
      ...heroTop,
      el("div", { className: "card-action" }, [button("Start guided session", { primary: true, onClick: onStart })]),
      ...personalizer,
    ]),
    el("nav", { className: "chips", attrs: { "aria-label": "Sections on this page" } }, jumps),
    ...sections.map((item) => item.node),
  ]);
}
