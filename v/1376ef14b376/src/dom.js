/** Builds an element: el("p", { className, text, attrs }, [children]). Text is never parsed as HTML. */
export function el(tag, { className, text, attrs } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  for (const [name, value] of Object.entries(attrs ?? {})) node.setAttribute(name, value);
  for (const child of children) node.append(child);
  return node;
}

export function button(label, { primary = false, onClick, disabled = false } = {}) {
  const node = el("button", { className: `btn${primary ? " primary" : ""}`, text: label, attrs: { type: "button" } });
  node.disabled = disabled;
  if (onClick) node.addEventListener("click", onClick);
  return node;
}

/**
 * Jumps to `target` (a section of the page) at once, never with a smooth scroll: the student found a page scrolling
 * itself “takes control away” and is disorienting (2026-11-19, 2026-11-30). The cursor moves to `heading`, which glows
 * briefly (only when the computer allows motion) so it is clear where the page landed.
 */
export function jumpTo(target, heading = target.querySelector("h3, summary")) {
  target.scrollIntoView({ behavior: "instant", block: "start" });
  if (!heading) return;
  if (!heading.hasAttribute("tabindex") && heading.tagName !== "SUMMARY") heading.setAttribute("tabindex", "-1");
  heading.focus({ preventScroll: true });
  heading.classList.remove("just-landed");
  void heading.offsetWidth; // restarts the glow when the same link is pressed twice
  heading.classList.add("just-landed");
  heading.addEventListener("animationend", () => heading.classList.remove("just-landed"), { once: true });
}
