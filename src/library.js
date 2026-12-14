// The method library: filtering and describing methods without any screen code, so it can be tested.

import { QUESTIONS } from "./questions.js";

const FILTER_QUESTION_IDS = ["material", "struggle", "horizon"];

/** The filter groups shown in the library, taken from the coach's own questions. */
export const FILTER_GROUPS = FILTER_QUESTION_IDS.map((id) => {
  const question = QUESTIONS.find((q) => q.id === id);
  return { id, prompt: question.prompt, options: question.options.filter((option) => !option.neutral) };
});

// `tag` is a card tag the student pressed (2026-12-01): only methods carrying it, as a helps or how tag, are shown.
export const NO_FILTERS = { material: "", struggle: "", horizon: "", tag: "" };

const hasTag = (method, tag) => method.tags.helps.includes(tag) || method.tags.how.includes(tag);

/**
 * Methods that match every chosen filter ("" means any). A method with an empty list for a
 * filter (for example Pomodoro and material) is not tied to it, so it always matches. A chosen tag always narrows.
 */
export function filterMethods(methods, filters) {
  return methods.filter((method) =>
    FILTER_QUESTION_IDS.every((id) => {
      const chosen = filters[id];
      const fits = method.fit[id];
      return !chosen || fits.length === 0 || fits.includes(chosen);
    }) && (!filters.tag || hasTag(method, filters.tag)),
  );
}

export function hasActiveFilters(filters) {
  return FILTER_QUESTION_IDS.some((id) => filters[id]) || Boolean(filters.tag);
}

function labels(questionId, ids) {
  const question = QUESTIONS.find((q) => q.id === questionId);
  return ids.map((id) => question.options.find((o) => o.id === id).label);
}

/** One-line plain-English summary of what a method suits and helps with. */
export function describeFit(method) {
  const material = method.fit.material.length ? labels("material", method.fit.material).join(", ").toLowerCase() : "any material";
  const struggle = labels("struggle", method.fit.struggle).map((label) => `“${label}”`).join(", ");
  return { material, struggle };
}
