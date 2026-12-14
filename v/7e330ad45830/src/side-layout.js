// The side column on wide screens (visual refresh 4a, 2026-11-30). A screen that uses it has a main column about as wide
// as the app's usual one, plus a column on the right. Parts in the column either scroll away with the page (summaries
// you read once) or stay in view (things you would use partway down, such as Start or the section links): option E in
// docs/mockups/long-pages.html, which the student chose. Below WIDE_QUERY every screen keeps its one-column layout.
import { el, jumpTo } from "./dom.js";

export const WIDE_QUERY = "(min-width: 1000px)";

/** True when the window is wide enough for a side column. */
export const isWide = (win = window) => win.matchMedia(WIDE_QUERY).matches;

/**
 * The two-column layout. `away` parts sit at the top of the side column and scroll away; `keep` parts come after them
 * and stay in view once they reach the top of the window. `label` names the side column for screen readers.
 */
export function withSide(main, { away = [], keep = [], label }) {
  return el("div", { className: "side-layout" }, [
    el("div", { className: "side-main" }, main),
    el("aside", { className: "side-column", attrs: { "aria-label": label } }, [...away, el("div", { className: "side-keep" }, keep)]),
  ]);
}

/** One part of the side column, in the colour of `kind` (see the data-kind rules in styles.css). */
export const sideCard = (kind, title, children, className = "") =>
  el("section", { className: `side-card ${className}`.trim(), attrs: { "data-kind": kind } }, [el("h3", { text: title }), ...children]);

/** A label on the left and its value on the right, one per line. */
export const sideRow = (label, value) => el("div", { className: "side-row" }, [el("span", { text: label }), el("span", { text: value })]);

/**
 * Jump links to the page's sections (`sections`: { title, node }), with the section being read marked as the current
 * one while the page scrolls. A link jumps at once (see jumpTo), and the section it jumped to stays marked until the
 * student scrolls, even when it is too short or too near the end to reach the top. The scroll listener removes itself
 * once the links have left the page.
 */
export function sectionLinks(sections) {
  let chosen = null; // { index, scrollY } of the link last clicked, until the page is scrolled away from there
  const links = sections.map((section, index) => {
    const link = el("button", { className: "side-link", text: section.title, attrs: { type: "button" } });
    link.addEventListener("click", () => {
      jumpTo(section.node);
      chosen = { index, scrollY: link.ownerDocument.defaultView.scrollY };
      mark();
    });
    return link;
  });
  function mark() {
    const win = links[0]?.ownerDocument.defaultView;
    if (!win) return;
    if (!links[0].isConnected) { win.removeEventListener("scroll", mark); return; }
    if (chosen && Math.abs(win.scrollY - chosen.scrollY) > 4) chosen = null;
    // Otherwise the current section is the last one whose heading has reached the top third of the window.
    let current = 0;
    sections.forEach((section, i) => { if (section.node.getBoundingClientRect().top <= win.innerHeight / 3) current = i; });
    if (chosen) current = chosen.index;
    links.forEach((link, i) => link.setAttribute("aria-current", String(i === current)));
  }
  // Starts listening once the links are on the page (the screen is drawn first and shown a moment later).
  queueMicrotask(() => {
    const win = links[0]?.ownerDocument.defaultView;
    if (!win) return;
    win.addEventListener("scroll", mark, { passive: true });
    mark();
  });
  return el("nav", { className: "side-toc", attrs: { "aria-label": "Sections on this page" } }, links);
}
