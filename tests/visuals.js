// The pictures for guided steps and the step progress strip.
import { METHODS } from "../src/methods.js";
import { SUBJECT_QUESTION } from "../src/questions.js";
import { resolveSteps } from "../src/tailor.js";
import { renderStepStrip, renderVisual } from "../src/visuals.js";
import { assert, test } from "./harness.js";
import { recall } from "./helpers.js";

test("Pomodoro steps show a labelled diagram and unknown visuals are ignored", () => {
  const pomodoro = METHODS.find((m) => m.id === "pomodoro");
  for (const step of pomodoro.session) {
    const drawn = renderVisual(step.visual);
    const picture = drawn?.node.querySelector("svg[role=img]");
    assert(picture && picture.getAttribute("aria-label"), `${step.title} has no accessible diagram`);
  }
  assert(renderVisual({ name: "no-such-visual" }) === null, "unknown visual should give null");
});

test("every step of every method has its own picture, drawn with real numbers for every subject", () => {
  for (const method of METHODS) {
    const names = method.session.map((step) => step.visual?.name);
    assert(names.every(Boolean) && new Set(names).size === names.length, `${method.id} pictures per step: ${names.join(", ")}`);
    for (const subject of SUBJECT_QUESTION.options.map((o) => o.id)) {
      for (const step of resolveSteps(method, subject)) {
        const drawn = renderVisual(step.visual, { subject });
        assert(drawn, `${method.id}/${subject}: ${step.title} names a picture that does not exist`);
        assert(drawn.node.textContent.trim().length > 0, `${method.id}/${subject}: ${step.title} drew nothing`);
        const geometry = [...drawn.node.querySelectorAll("path, polygon")].map((shape) => shape.getAttribute("d") ?? shape.getAttribute("points")).join(" ");
        assert(!/NaN|undefined/.test(geometry), `${method.id}/${subject}: ${step.title} has a broken shape`);
      }
    }
  }
});

test("every step of every method says how to think, in its own words", () => {
  for (const method of METHODS) {
    const notes = method.session.map((step) => (typeof step.mindset === "object" ? step.mindset.default : step.mindset));
    assert(notes.every((note) => note && note.length > 100), `${method.id} has a step without a real mindset note`);
    assert(new Set(notes).size === notes.length, `${method.id} repeats a mindset note`);
  }
});

test("the Pomodoro focus and break rings fill as their timers run", () => {
  for (const title of ["Focus", "Break"]) {
    const step = METHODS.find((m) => m.id === "pomodoro").session.find((st) => st.title === title);
    const drawn = renderVisual(step.visual);
    const arc = drawn.node.querySelector(".donut-arc");
    assert(arc.getAttribute("stroke-dasharray") === "0 1", `${title} should start empty`);
    drawn.update(0.5);
    assert(arc.getAttribute("stroke-dasharray") === "0.5 1", `${title} should be half full`);
    drawn.update(7);
    assert(arc.getAttribute("stroke-dasharray") === "1 1", `${title} fraction should be capped at 1`);
  }
});

test("the step strip marks finished steps full and fills the current step with its timer", () => {
  const steps = recall.session;
  const strip = renderStepStrip(steps, 1);
  const fills = [...strip.node.querySelectorAll(".strip-fill")].map((f) => f.style.width);
  assert(fills[0] === "100%" && fills[1] === "0%" && fills[2] === "0%", `got ${fills}`);
  strip.update(0.25);
  assert(strip.node.querySelectorAll(".strip-fill")[1].style.width === "25%", "current step should be 25%");
  assert(strip.node.getAttribute("aria-label").startsWith(`Step 2 of ${steps.length}`), "strip is not labelled");
});

test("strip segments can be tapped to jump, and show done, skipped and partly timed steps", () => {
  const steps = recall.session;
  const picked = [];
  const statuses = ["done", "todo", "skipped", "todo", "todo", "todo"].slice(0, steps.length);
  const fractions = steps.map((s, i) => (i === 3 ? 0.4 : 0));
  const strip = renderStepStrip(steps, 1, { statuses, fractions, onPick: (i) => picked.push(i) });
  const segments = [...strip.node.querySelectorAll(".strip-seg")];
  segments[3].click();
  segments[0].click();
  assert(picked.join() === "3,0", `picked ${picked}`);
  assert(segments[2].classList.contains("skipped") && !segments[1].classList.contains("skipped"), "skipped step not marked");
  assert(segments[0].querySelector(".strip-fill").style.width === "100%", "done step should be full");
  assert(segments[3].querySelector(".strip-fill").style.width === "40%", "a step with time run should show it");
  assert(segments[1].getAttribute("aria-current") === "step", "current step not marked for screen readers");
});
