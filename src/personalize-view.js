import { button, el, jumpTo } from "./dom.js";
import { renderIcon } from "./icons.js";
import { makePlan, personalizableQuestions, planSummary } from "./plan.js";
import { createPlanPath } from "./plan-path.js";
import { renderPlanPreview } from "./plan-view.js";
import { ALL_QUESTIONS } from "./questions.js";

/**
 * An optional offer, for a student who picked a method themselves with no quiz, to fit its session to their situation.
 * It is one line on the page: a button that opens a dialog over the page, so nothing behind it grows or moves. The
 * dialog has one question per thing the method can adjust to, each answerable or skippable, shows the resulting plan
 * as they choose, and keeps its start button in view while the questions scroll. The plan stays in view while choosing
 * (2026-12-01): on a wide window the questions scroll on their own on the left and the plan, with its own start
 * button, stays on the right; on a narrow one a line by the start button at the foot sums up the plan and jumps to it.
 * `state` is { choices, fromQuiz } and belongs to the caller so it survives the screen being redrawn;
 * `getSituation()` gives the rest of the situation (the subject); onStart(situation) begins the personalized session.
 * Returns null for a method with nothing to adjust.
 */
export function renderPersonalizer({ method, state, getSituation, onStart }) {
  const questionIds = personalizableQuestions(method);
  if (questionIds.length === 0) return null;

  const situation = () => ({ ...getSituation(), ...state.choices });
  const preview = el("div", { className: "personalize-preview" });
  const path = createPlanPath(); // the drawn path of the plan, wide windows only; made once and moved as choices change
  const pathHolder = el("div", { className: "personalize-path" }, [path.node]);
  const summaryText = el("span", { className: "personalize-summary-text" });
  const seePlan = el("button", { className: "link-btn compact", text: "See the plan", attrs: { type: "button" } });
  seePlan.addEventListener("click", () => jumpTo(preview, preview.querySelector("h4")));
  const summary = el("p", { className: "personalize-summary", attrs: { "aria-live": "polite" } }, [summaryText, seePlan]);
  const refresh = () => {
    const plan = makePlan(method, situation());
    preview.replaceChildren(renderPlanPreview(method, plan));
    path.update(plan, situation().horizon);
    const { steps, minutes, changes } = planSummary(plan);
    const changed = changes === 0 ? "standard steps" : `${changes} change${changes === 1 ? "" : "s"}`;
    summaryText.textContent = `Your plan: ${steps} steps · about ${minutes} min · ${changed}`;
  };

  const groups = questionIds.map((id) => {
    const question = ALL_QUESTIONS.find((q) => q.id === id);
    const chips = question.options.map((option) => {
      const chip = el("button", { className: "pick", text: option.label, attrs: { type: "button", "aria-pressed": String(state.choices[id] === option.id) } });
      chip.addEventListener("click", () => {
        if (state.choices[id] === option.id) delete state.choices[id];
        else state.choices[id] = option.id;
        chips.forEach((other) => other.setAttribute("aria-pressed", String(other === chip && state.choices[id] === option.id)));
        refresh();
      });
      return chip;
    });
    return el("fieldset", { className: "personalize-question", attrs: { "data-kind": id } }, [
      el("legend", {}, [renderIcon(id), question.prompt]),
      el("div", { className: "picks" }, chips),
    ]);
  });
  refresh();

  // Two start buttons, one at the foot and one with the plan; the stylesheet shows one per window width.
  const startButton = () => button("Start with my plan", { primary: true, onClick: () => { dialog.close(); onStart(situation()); } });
  const titleId = `personalize-${method.id}`;
  const close = el("button", { className: "personalize-close", text: "×", attrs: { type: "button", "aria-label": "Close without starting" } });
  const dialog = el("dialog", { className: "personalize-dialog", attrs: { "aria-labelledby": titleId } }, [
    el("header", { className: "personalize-head" }, [
      el("div", {}, [el("h3", { text: "Fit it to my situation", attrs: { id: titleId } }), el("p", { className: "personalize-method", text: method.name })]),
      close,
    ]),
    el("div", { className: "personalize-body" }, [
      el("div", { className: "personalize-questions" }, [
        el("p", { className: "personalize-lead", text: state.fromQuiz ? "Filled in from your quiz answers. Change or clear any of them." : "Answer any of these, or none. A question you skip changes nothing." }),
        ...groups,
      ]),
      el("div", { className: "personalize-side" }, [preview, startButton(), pathHolder]), // its button and path show only on a wide window
    ]),
    el("div", { className: "personalize-actions" }, [summary, startButton()]),
  ]);
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); }); // a tap on the dimmed page behind

  const open = el("button", { className: "btn personalize-open", attrs: { type: "button" } }, [renderIcon("plan"), "Fit it to my situation ", el("span", { className: "optional", text: "optional" })]);
  open.addEventListener("click", () => dialog.showModal());
  return el("div", { className: "personalize", attrs: { "data-kind": "plan" } }, [open, dialog]);
}
