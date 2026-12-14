// Your stats, the second view of the Practice tab: every practice answer in the question bank as plain numbers. Filters
// for class, subject area, topic, category and time range narrow everything below them: four number tiles, accuracy by
// question type and by level, broader categories that open to their ideas (with "Group my ideas" for ideas from before
// categories, "Rename category" and "Move to" for the student's own names), a sortable and searchable table of ideas,
// and a table of topics. A topic's name opens a page of its own (2026-11-19, the student: clicking it should "clearly be
// changing the page"). Since step 3 of the visual refresh (2026-11-19) a topic page is a progress report in a folder:
// a trail in place of the tab's heading, a coloured header with a filling ring, its numbers, whether it is rising
// lately and a line of % right week by week; strongest and needs work; "Work on next" with Practise this topic, which
// fills in the Practise form; then the same breakdown as the main page. The student asked that it give "a full
// understanding" of what it shows, so every part says what it counts. On a window WIDE_QUERY or wider (step 4a,
// 2026-12-02) the topic page's ideas are filed under their categories as quiet cards beside Work on next, with How you
// answer as bars across the page; see wideReport.
// Numbers come from src/practice-stats.js; this file only draws them. Asked for by the student (2026-11-15): stats on
// "proficiency and ability during practice in quantifiable and real data ... easy, reliable, and intuitive".
// Sample answers (src/sample-practice.js) are a testing tool for the student only (2026-11-19): a Testing tools box at
// the top adds and removes them, shown only at ?dev on this computer (see devToolsOn), and says what each press did.
// Whenever sample answers are in, a notice at the top says so, so they are never taken for real ones.
import { button, el } from "./dom.js";
import { renderIcon } from "./icons.js";
import { isQuestionLevel, PRACTICE_LIMITS, QUESTION_LEVELS } from "./practice.js";
import { categoryKeyOf, filterOptions, IDEA_SORTS, practiceStats, progressOverTime, searchIdeas, sortIdeas, strongestAndWeakest, workOnNext } from "./practice-stats.js";
import { CATEGORY_NAME_LIMIT, moveIdea, renameBroadTopic, renameCategory, renameTopic, topicCategories, whenLabel } from "./question-bank.js";
import { playEntrance } from "./motion.js";
import { addSampleData, countSampleAnswers, removeSampleData } from "./sample-practice.js";
import { isWide, WIDE_QUERY, withSide } from "./side-layout.js";

/**
 * Whether the student's testing tools show: only with ?dev in the address, and only when the app is opened on this
 * computer (localhost or 127.0.0.1), so no one using the live site ever sees them, even by adding ?dev.
 */
export function devToolsOn(address) {
  const url = new URL(address);
  return url.searchParams.has("dev") && ["localhost", "127.0.0.1"].includes(url.hostname);
}

const TIME_RANGES = [{ days: 7, label: "Last 7 days" }, { days: 30, label: "Last 30 days" }, { days: null, label: "All time" }];
// `page` is the topic whose own page is open (its key), "" for the main page; the other filters belong to the main page.
// `level` is a question level (2c-1+++), so the numbers can be narrowed to the questions at one level.
// `ideaView` is which columns the ideas table shows: "summary", or "levels" for right out of answered at each level.
export const DEFAULT_STATS_FILTERS = { course: "", subject: "", topic: "", category: "", level: "", days: null, sort: "lowest", ideaView: "summary", layout: "cards", page: "" };
// Ideas shown before "Show all", so a long history does not make the page endless.
const IDEAS_SHOWN = 25;
const MARKS = { right: "✓", close: "~", missed: "✗" };
const OUTCOME_WORDS = { right: "right", close: "close", missed: "missed" };

/** Saved filters made safe to use: anything unexpected falls back to the default. */
export function cleanStatsFilters(saved) {
  const filters = { ...DEFAULT_STATS_FILTERS };
  if (!saved || typeof saved !== "object") return filters;
  for (const key of ["course", "subject", "topic", "category", "page"]) if (typeof saved[key] === "string") filters[key] = saved[key];
  if (isQuestionLevel(saved.level)) filters.level = saved.level;
  if (saved.ideaView === "levels") filters.ideaView = "levels";
  if (saved.layout === "table") filters.layout = "table";
  if (saved.days === 7 || saved.days === 30) filters.days = saved.days;
  if (IDEA_SORTS.some((sort) => sort.id === saved.sort)) filters.sort = saved.sort;
  return filters;
}

const percentText = (value) => (value === null ? "—" : `${value}%`);
const dateText = (time) => new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** A table cell; `label` names the column, shown beside the value when a pstats-stack table is stacked on a phone. */
const cell = (label, children, className = "") => el("td", { className, attrs: { "data-label": label } }, children);

/** Right, close and missed as one bar, so a row's mix can be seen at a glance; the numbers beside it say the same. */
function splitBar({ answered, right, close, missed }) {
  const part = (count, kind) => el("span", { className: `pstats-split-${kind}`, attrs: { style: `flex-grow: ${count}` } });
  return el("span", { className: "pstats-split", attrs: { "aria-hidden": "true" } }, answered === 0 ? [] : [part(right, "right"), part(close, "close"), part(missed, "missed")]);
}

/** An idea's latest answers, newest first, as small coloured dots each with its mark, read out in words. */
const latestMarks = (idea) => el("span", { className: "pstats-marks", attrs: { role: "img", "aria-label": `Latest answers, newest first: ${idea.last.map((outcome) => OUTCOME_WORDS[outcome]).join(", ")}` } },
  idea.last.map((outcome) => el("span", { className: `pstats-mark ${outcome}`, text: MARKS[outcome] })));

/** How a % right is going, for its colour: "good" from 70%, "middle" from 40%, "low" below, "none" with no answers. */
const bandOf = (percentRight) => (percentRight === null ? "none" : percentRight >= 70 ? "good" : percentRight >= 40 ? "middle" : "low");

/** `text` in a small badge coloured by how `percentRight` is going (the topic page's ring uses the same bands). */
const badge = (percentRight, text) => el("span", { className: "pstats-badge", text, attrs: { "data-band": bandOf(percentRight) } });

/** The table for accuracy by question type or by level. */
function accuracyTable(className, firstHeading, rows) {
  const headings = [firstHeading, "Answered", "Right", "Close", "Missed", "% right"];
  return el("div", { className: "pstats-table-wrap" }, [el("table", { className: `pstats-table ${className}` }, [
    el("thead", {}, [el("tr", {}, headings.map((text) => el("th", { text, attrs: { scope: "col" } })))]),
    el("tbody", {}, rows.map((row) => el("tr", {}, [
      el("th", { text: row.label, attrs: { scope: "row", "data-label": firstHeading } }),
      cell("Answered", [String(row.answered)]),
      cell("Right", [String(row.right)]),
      // Multiple choice and true or false are right or wrong; only written answers can be close.
      cell("Close", [row.id === "multiple-choice" || row.id === "true-false" ? "—" : String(row.close)]),
      cell("Missed", [String(row.missed)]),
      cell("% right", [el("span", { className: "pstats-percent", text: percentText(row.percentRight) }), splitBar(row)], "pstats-percent-cell"),
    ]))),
  ])]);
}

/**
 * Builds the view. `getBank()` gives the current question bank; `filters` is the saved filter object, changed in
 * place; `onChange()` is called after a filter changes, to save it; `onBankChange()` saves the bank after this view
 * changed it in place (sample data added or removed, a category or topic renamed); `onTopicPage(open)` is told whether a topic page is showing, so
 * the tab can hide its own heading behind the trail; `onPractise(about, focus)` opens the Practise form filled in with
 * { course, topic, subject } and `focus`. Returns { element, draw }.
 */
export function createStatsView({ getBank, filters, onChange, onBankChange, onTopicPage = () => {}, onPractise = () => {} }) {
  const element = el("section", { className: "pstats", attrs: { "aria-label": "Your stats" } });
  let search = "";
  let showAllIdeas = false;
  const ideasBody = el("div", { className: "pstats-ideas-body" });

  const change = (update) => {
    Object.assign(filters, update);
    showAllIdeas = false;
    onChange();
    draw();
  };
  const clearButton = () => button("Clear filters", { onClick: () => change({ course: "", subject: "", topic: "", category: "", level: "", days: null }) });
  const filtered = () => Boolean(filters.course || filters.subject || filters.topic || filters.category || filters.level || filters.days);
  // Changing categories (step B, no AI request): the rows left open (by key, kept across redraws), the row being renamed
  // and its error, the idea getting a new category ({ key, idea }) and its error, what the last change did, and a field
  // to focus once drawn.
  const openCategories = new Set();
  let renaming = null;
  let renameError = "";
  let movingNew = null;
  let moveError = "";
  let categoryMessage = "";
  let focusAfterDraw = null;
  // On a wide topic page, the idea cards left open ("category key|idea"), kept across redraws.
  const openCards = new Set();
  // A topic page redraws in place when the window crosses the width where its side column appears.
  window.matchMedia(WIDE_QUERY).addEventListener("change", () => { if (filters.page && element.isConnected) draw(); });
  // Renaming the topic on its page (no AI request): whether the box is open, its error, and what the last rename did.
  let renamingTopic = false;
  let topicRenameError = "";
  let topicMessage = "";

  /** A labelled menu for one filter, in the hue of that part of the student's situation, as in the Practice form. */
  function menu(id, kind, label, options, value, onPick) {
    const node = el("select", { attrs: { id } }, options.map((option) => el("option", { text: option.label, attrs: { value: option.value } })));
    node.value = options.some((option) => option.value === value) ? value : "";
    node.addEventListener("change", () => onPick(node.value));
    return el("div", { className: "filter-field pstats-filter", attrs: { "data-kind": kind } }, [el("label", { attrs: { for: id } }, [renderIcon(kind), label]), node]);
  }

  // The testing tools' last message (what the last press did), kept across redraws until the next press.
  const devTools = devToolsOn(window.location.href);
  let devMessage = "";
  const answeredIn = (bank) => practiceStats(bank, DEFAULT_STATS_FILTERS).totals.answered;
  const ownAnswersLeft = (count) => (count === 0 ? "You have no answers of your own yet." : `Your own answers are untouched (${count} ${count === 1 ? "answer" : "answers"}).`);

  /** Adds or removes the sample answers in place, saves, redraws, and says what changed beside the buttons. */
  function changeSample(adding) {
    const bank = getBank();
    try {
      const before = countSampleAnswers(bank);
      if (adding && before > 0) devMessage = `Sample data is already in (${before} sample answers). Remove it first to add it fresh.`;
      else if (!adding && before === 0) devMessage = "There was no sample data to remove.";
      else {
        (adding ? addSampleData : removeSampleData)(bank);
        onBankChange();
        // The sample is in classes of its own, so a class or topic filter would hide all of it (the student's Chrome,
        // 2026-11-19): adding clears the filters, so the sample is in view, and says so.
        const hidden = adding && filtered();
        if (hidden) {
          Object.assign(filters, { course: "", subject: "", topic: "", category: "", level: "", days: null });
          onChange();
        }
        devMessage = adding
          ? `Added ${countSampleAnswers(bank)} sample answers.${hidden ? " Your filters were cleared so you can see them." : ""}`
          : `Removed ${before} sample answers. ${ownAnswersLeft(answeredIn(bank))}`;
      }
    } catch (error) {
      devMessage = `That did not work: ${error.message}`;
    }
    draw();
  }
  // Whenever sample answers are in: a notice at the top, so they are never taken for real ones.
  const sampleNotice = (count) => el("div", { className: "pstats-sample", attrs: { "data-kind": "horizon", role: "note" } }, [
    renderIcon("notes"),
    el("p", {}, [el("strong", { text: "Sample answers are included." }), ` ${count} made-up answers in four classes are mixed in with yours, added for testing.`]),
    ...(devTools ? [] : [button("Remove sample data", { onClick: () => changeSample(false) })]),
  ]);
  // The student's testing tools (?dev on this computer only), at the top so what a press did is always in view.
  const devBox = () => el("div", { className: "pstats-dev", attrs: { "data-kind": "proven" } }, [
    el("p", { className: "pstats-dev-title" }, [renderIcon("task"), "Testing tools", el("span", { text: "only at ?dev on this computer" })]),
    el("div", { className: "pstats-dev-actions" }, [
      button("Add sample data", { onClick: () => changeSample(true) }),
      button("Remove sample data", { onClick: () => changeSample(false) }),
    ]),
    el("p", { className: "pstats-dev-status", text: devMessage, attrs: { role: "status" } }),
  ]);

  function drawFilters(bank) {
    const options = filterOptions(bank, filters);
    const topicLabel = (topic) => (filters.course || !topic.course ? topic.label : `${topic.label} (${topic.course})`);
    return el("div", { className: "pstats-filters" }, [
      el("div", { className: "pstats-menus" }, [
        menu("pstats-course", "course", "Class", [{ value: "", label: "All classes" }, ...options.courses.map((course) => ({ value: course, label: course }))], filters.course, (course) => change({ course, topic: "", category: "" })),
        menu("pstats-subject", "subject", "Subject area", [{ value: "", label: "All subject areas" }, ...options.subjects.map((subject) => ({ value: subject.id, label: subject.label }))], filters.subject, (subject) => change({ subject, topic: "", category: "" })),
        menu("pstats-topic", "material", "Topic", [{ value: "", label: "All topics" }, ...options.topics.map((topic) => ({ value: topic.key, label: topicLabel(topic) }))], filters.topic, (topic) => change({ topic, category: "" })),
        menu("pstats-category", "task", "Category", [{ value: "", label: "All categories" }, ...options.categories.map((category) => ({ value: category.key, label: filters.topic ? category.label : `${category.label} (${category.topic})` }))], filters.category, (category) => change({ category })),
        menu("pstats-level", "level", "Level", [{ value: "", label: "All levels" }, ...options.levels.map((level) => ({ value: level.id, label: level.label }))], filters.level, (level) => change({ level })),
      ]),
      timeRow(filtered() ? [clearButton()] : []),
    ]);
  }

  /** The time range buttons (shared by the main page and a topic page), then `extra`. */
  function timeRow(extra = []) {
    return el("div", { className: "pstats-time-row", attrs: { "data-kind": "horizon" } }, [
      el("span", { className: "pstats-time-label", text: "Time", attrs: { "aria-hidden": "true" } }),
      el("div", { className: "pstats-time", attrs: { role: "group", "aria-label": "Time range" } }, TIME_RANGES.map((range) => {
        const node = button(range.label, { onClick: () => change({ days: range.days }) });
        node.setAttribute("aria-pressed", String(filters.days === range.days));
        return node;
      })),
      ...extra,
    ]);
  }

  /** "Showing: BIOL 201 · last 7 days", so it is always clear what the numbers are about. */
  function showing(bank) {
    const topic = filterOptions(bank, filters).topics.find((option) => option.key === filters.topic);
    const subject = filterOptions(bank, filters).subjects.find((option) => option.id === filters.subject);
    const category = filterOptions(bank, filters).categories.find((option) => option.key === filters.category);
    const level = filterOptions(bank, filters).levels.find((option) => option.id === filters.level);
    const parts = [filters.course, subject?.label, topic?.label, category?.label, level?.label].filter(Boolean);
    const time = TIME_RANGES.find((range) => range.days === filters.days).label.toLowerCase();
    return el("p", { className: "pstats-showing" }, [el("strong", { text: "Showing: " }), `${parts.length ? parts.join(" · ") : "every class and topic"}, ${time}`]);
  }

  function tile(kind, icon, label, value, note) {
    return el("div", { className: "pstats-tile", attrs: { "data-kind": kind } }, [
      renderIcon(icon),
      el("div", {}, [
        el("p", { className: "pstats-tile-value", text: value }),
        el("p", { className: "pstats-tile-label", text: label }),
        el("p", { className: "pstats-tile-note", text: note }),
      ]),
    ]);
  }

  function drawTiles(totals) {
    const range = filters.days ? `in the last ${filters.days} days` : `since ${dateText(totals.firstAt)}`;
    return el("div", { className: "pstats-tiles" }, [
      tile("sessions", "sessions", "Answered", String(totals.answered), `${totals.questions} different ${totals.questions === 1 ? "question" : "questions"}`),
      tile("done", "done", "Right", percentText(totals.percentRight), `${totals.right} of ${totals.answered}${totals.close ? ` · ${totals.close} close` : ""}`),
      tile("horizon", "horizon", "Waiting for review", String(totals.toReview), "last answer was close or missed"),
      tile("library", "week", "Days practised", String(totals.days), range),
    ]);
  }

  // The ideas table's columns in each view. The student found the table "almost like a dull wall of text" (2026-11-29),
  // so the category, topic and class sit on one quiet line under the idea's name, and % right is a coloured badge with
  // "4 of 6" under it in place of a separate Answered column. By level swaps latest and last practised for a column
  // per level, so the table keeps its width (three more columns did not fit).
  const IDEA_COLUMNS = {
    summary: ["Right", "Latest", "Last practised"],
    levels: ["Right", ...QUESTION_LEVELS.map((level) => level.short)],
  };
  const ideaView = () => (filters.ideaView === "levels" ? "levels" : "summary");

  function ideaRow(idea) {
    const where = [idea.category, idea.topic || "No topic given", idea.course].filter(Boolean).join(" · ");
    const cells = {
      Right: () => cell("Right", [badge(idea.percentRight, percentText(idea.percentRight)), el("span", { className: "pstats-of", text: `${idea.right} of ${idea.answered}` })], "pstats-right-cell"),
      Latest: () => cell("Latest", [latestMarks(idea)]),
      "Last practised": () => cell("Last practised", [whenLabel(idea.lastAt)], "pstats-when-cell"),
      ...Object.fromEntries(QUESTION_LEVELS.map((level) => [level.short, () => levelCell(idea, level)])),
    };
    return el("tr", {}, [
      el("th", { className: "pstats-idea-name", attrs: { scope: "row", "data-label": "Idea" } }, [
        el("span", { className: "pstats-idea-concept", text: idea.concept }),
        el("span", { className: "pstats-idea-where", text: where }),
      ]),
      ...IDEA_COLUMNS[ideaView()].map((column) => cells[column]()),
    ]);
  }

  /**
   * An idea's answers at one level: "1/2" is 1 right of 2 answered, in a small badge coloured like % right; "—" none.
   * The student found tags under each idea "a large clump of bright words" (2026-11-29), so these line up in columns.
   */
  function levelCell(idea, level) {
    const counts = idea.levels.find((row) => row.id === level.id);
    const words = counts ? `${level.label}: ${counts.right} of ${counts.answered} right` : `No answers at ${level.label}`;
    const shown = counts ? badge(counts.percentRight, `${counts.right}/${counts.answered}`) : el("span", { text: "—" });
    shown.setAttribute("aria-label", words);
    shown.setAttribute("title", words);
    return cell(level.short, [shown], counts ? "pstats-level-cell" : "pstats-level-cell is-empty");
  }

  /** The ideas table on its own, so typing in the search box redraws only this and keeps the cursor. */
  function drawIdeas(ideas) {
    const found = sortIdeas(searchIdeas(ideas, search), filters.sort);
    const shown = showAllIdeas ? found : found.slice(0, IDEAS_SHOWN);
    const headings = ["Idea", ...IDEA_COLUMNS[ideaView()]];
    ideasBody.replaceChildren(
      el("p", { className: "pstats-count", attrs: { "aria-live": "polite" }, text: search ? `${found.length} of ${ideas.length} ideas match “${search.trim()}”` : `${ideas.length} ${ideas.length === 1 ? "idea" : "ideas"}` }),
      ...(found.length === 0 ? [el("p", { className: "pstats-empty", text: "No idea, topic or class matches that search." })] : [
        el("div", { className: "pstats-table-wrap" }, [el("table", { className: "pstats-table pstats-stack pstats-ideas" }, [
          // A level's heading is centred over its scores, so each score clearly belongs to its level (the student, 2026-11-29).
          el("thead", {}, [el("tr", {}, headings.map((text) => el("th", { text, className: QUESTION_LEVELS.some((level) => level.short === text) ? "pstats-level-head" : "", attrs: { scope: "col" } })))]),
          el("tbody", {}, shown.map(ideaRow)),
        ])]),
      ]),
      ...(found.length > shown.length ? [button(`Show all ${found.length} ideas`, { onClick: () => { showAllIdeas = true; drawIdeas(ideas); } })] : []),
    );
  }

  /** The class and topic of the category `category` belongs to, as the question bank names them. */
  const aboutOf = (category) => {
    const entry = getBank().topics[category.topicKey];
    return { course: entry.course, topic: entry.topic };
  };

  /** Saves a category change, says what it did, and redraws with `opened` open. */
  function afterCategoryChange(message, opened) {
    onBankChange();
    categoryMessage = message;
    openCategories.add(opened);
    draw();
  }

  /** Saves the name typed for `category`: renames it, or merges it into a category the topic already has. */
  function saveRename(category, typed) {
    const result = renameCategory(getBank(), aboutOf(category), category.name, typed);
    if (result.error) {
      renameError = result.error;
      draw();
      return;
    }
    const key = categoryKeyOf(category.topicKey, result.name);
    renaming = null;
    renameError = "";
    openCategories.delete(category.key);
    if (filters.category === category.key) {
      filters.category = key;
      onChange();
    }
    afterCategoryChange(result.merged
      ? `“${result.from}” joined “${result.name}”, which this topic already had. Its ideas are all there now.`
      : `Renamed “${result.from}” to “${result.name}”.`, key);
  }

  /** Files `idea` of `category` under the category named `to` (existing or new). */
  function saveMove(category, idea, to) {
    const result = moveIdea(getBank(), aboutOf(category), idea, to);
    if (result.error) {
      moveError = result.error;
      draw();
      return;
    }
    movingNew = null;
    moveError = "";
    afterCategoryChange(`Moved “${idea}” to “${result.name}”${result.created ? ", a new category" : ""}.`, categoryKeyOf(category.topicKey, result.name));
  }

  /** A text box for a category name with Save-style and Cancel buttons; Enter saves and Escape cancels. */
  function nameForm(className, id, label, value, error, saveLabel, onSave, onCancel) {
    const field = el("input", { attrs: { id, type: "text", maxlength: String(CATEGORY_NAME_LIMIT), autocomplete: "off" } });
    field.value = value;
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") onSave(field.value);
      if (event.key === "Escape") onCancel();
    });
    focusAfterDraw = field;
    return el("div", { className: `pstats-name-form ${className}` }, [
      el("label", { text: label, attrs: { for: id } }),
      el("div", { className: "pstats-name-row" }, [field, button(saveLabel, { primary: true, onClick: () => onSave(field.value) }), button("Cancel", { onClick: onCancel })]),
      ...(error ? [el("p", { className: "error", text: error, attrs: { role: "alert" } })] : []),
    ]);
  }

  // The Move to menu's "New category…" value. Category names are always trimmed, so one starting with a space can never
  // be a category's name (a category called "new" once clashed with a plain "new").
  const NEW_CATEGORY = " new category";

  /** An idea's Move to menu: the topic's other categories, then a new one. */
  function moveMenu(category, idea, others, index) {
    const menuNode = el("select", { className: "pstats-move", attrs: { "aria-label": `Move ${idea.concept} to another category`, id: `pstats-move-${index}` } }, [
      el("option", { text: "Move to…", attrs: { value: "" } }),
      ...others.map((name) => el("option", { text: name, attrs: { value: name } })),
      el("option", { text: "New category…", attrs: { value: NEW_CATEGORY } }),
    ]);
    menuNode.addEventListener("change", () => {
      if (menuNode.value === NEW_CATEGORY) {
        movingNew = { key: category.key, idea: idea.concept };
        moveError = "";
        draw();
      } else if (menuNode.value) saveMove(category, idea.concept, menuNode.value);
    });
    return menuNode;
  }

  /** One category as a row that opens to its ideas, with Rename and Move to; "Not grouped yet" says when its ideas will be sorted. */
  function categoryRow(category, topics, index) {
    const topic = topics.find((entry) => entry.key === category.topicKey);
    const others = topicCategories(getBank(), aboutOf(category)).filter((name) => !category.grouped || name.toLowerCase() !== category.name.toLowerCase());
    const ideaHeadings = ["Idea", "Answered", "% right", "Latest", "Move to"];
    const moving = movingNew?.key === category.key ? movingNew.idea : null;
    const row = el("details", { className: `pstats-category${category.grouped ? "" : " ungrouped"}` }, [
      el("summary", {}, [
        el("span", { className: "pstats-category-title" }, [
          el("span", { className: "pstats-category-name", text: category.name }),
          el("span", { className: "pstats-course", text: [category.topic || "No topic given", category.course].filter(Boolean).join(" · ") }),
        ]),
        el("span", { className: "pstats-category-figure", attrs: { "data-label": "Answered" } }, [el("span", { className: "pstats-category-answered", text: String(category.answered) })]),
        el("span", { className: "pstats-category-figure", attrs: { "data-label": "% right" } }, [el("span", { className: "pstats-percent", text: percentText(category.percentRight) }), splitBar(category)]),
        el("span", { className: "pstats-category-figure", attrs: { "data-label": "To review" } }, [String(category.toReview)]),
        el("span", { className: "pstats-category-figure", attrs: { "data-label": "Ideas" } }, [String(category.ideas.length)]),
      ]),
      el("table", { className: "pstats-table pstats-stack pstats-category-ideas" }, [
        el("thead", {}, [el("tr", {}, ideaHeadings.map((text) => el("th", { text, attrs: { scope: "col" } })))]),
        el("tbody", {}, category.ideas.map((idea, ideaIndex) => el("tr", {}, [
          el("th", { text: idea.concept, attrs: { scope: "row" } }),
          cell("Answered", [String(idea.answered)]),
          cell("% right", [el("span", { className: "pstats-percent", text: percentText(idea.percentRight) })]),
          cell("Latest", [latestMarks(idea)]),
          cell("Move to", [moveMenu(category, idea, others, `${index}-${ideaIndex}`)], "pstats-move-cell"),
        ]))),
      ]),
      ...(moving ? [nameForm("pstats-move-new", `pstats-new-${index}`, `New category for “${moving}”`, "", moveError, "Move",
        (typed) => saveMove(category, moving, typed), () => { movingNew = null; moveError = ""; draw(); })] : []),
      ...(!category.grouped ? [] : renaming === category.key
        ? [nameForm("pstats-rename", `pstats-rename-${index}`, "New name for this category", category.name, renameError, "Save",
          (typed) => saveRename(category, typed), () => { renaming = null; renameError = ""; draw(); })]
        : [el("div", { className: "pstats-category-tools" }, [button("Rename category", { onClick: () => { renaming = category.key; renameError = ""; draw(); } })])]),
    ]);
    row.open = openCategories.has(category.key);
    row.addEventListener("toggle", () => (row.open ? openCategories.add(category.key) : openCategories.delete(category.key)));
    if (category.grouped || !topic) return el("li", {}, [row]);
    // Older ideas are sorted inside the next question request on their topic, at no extra cost (2026-11-20).
    return el("li", {}, [row, el("p", { className: "pstats-group-note", text: `These ideas on ${category.topic || "this topic"} came before categories. They get one the next time you practise this topic, sorted inside the same AI request as the questions.` })]);
  }

  function categoriesSection(categories, topics) {
    return el("section", { className: "pstats-section", attrs: { "data-kind": "task" } }, [
      el("h4", { text: "Categories" }),
      el("p", { className: "pstats-section-note", text: "Broader areas that several ideas fall under, weakest first. Open one to see its ideas, rename it, or move an idea to another category." }),
      el("p", { className: "pstats-category-status", text: categoryMessage, attrs: { role: "status" } }),
      el("div", { className: "pstats-category-head", attrs: { "aria-hidden": "true" } }, ["Category", "Answered", "% right", "To review", "Ideas"].map((text) => el("span", { text }))),
      el("ul", { className: "pstats-categories" }, categories.map((category, index) => categoryRow(category, topics, index))),
    ]);
  }

  function ideasSection(ideas) {
    const searchBox = el("input", { attrs: { id: "pstats-search", type: "search", placeholder: "e.g. stack, Krebs, HIST 277", autocomplete: "off" } });
    searchBox.value = search;
    searchBox.addEventListener("input", () => { search = searchBox.value; showAllIdeas = false; drawIdeas(ideas); });
    const sort = el("select", { attrs: { id: "pstats-sort" } }, IDEA_SORTS.map((option) => el("option", { text: option.label, attrs: { value: option.id } })));
    sort.value = filters.sort;
    sort.addEventListener("change", () => { filters.sort = sort.value; onChange(); drawIdeas(ideas); });
    // Summary or By level, chosen like the time range; the choice is kept with the sort.
    const viewButtons = [["summary", "Summary"], ["levels", "By level"]].map(([id, label]) => {
      const node = button(label, { onClick: () => { filters.ideaView = id; onChange(); viewButtons.forEach(([other, b]) => b.setAttribute("aria-pressed", String(other === id))); drawIdeas(ideas); } });
      node.setAttribute("aria-pressed", String(ideaView() === id));
      return [id, node];
    });
    drawIdeas(ideas);
    return el("section", { className: "pstats-section", attrs: { "data-kind": "practice" } }, [
      el("h4", { text: "Ideas" }),
      el("p", { className: "pstats-section-note", text: "The specific idea each question tested, within its topic and category. Latest shows the last five answers, newest first: ✓ right, ~ close, ✗ missed." }),
      el("div", { className: "pstats-idea-tools" }, [
        el("div", { className: "pstats-tool" }, [el("label", { text: "Find an idea", attrs: { for: "pstats-search" } }), searchBox]),
        el("div", { className: "pstats-tool" }, [el("label", { text: "Sort by", attrs: { for: "pstats-sort" } }), sort]),
        el("div", { className: "pstats-tool" }, [
          el("span", { className: "pstats-tool-label", text: "Show", attrs: { id: "pstats-idea-view-label" } }),
          el("div", { className: "pstats-idea-view", attrs: { role: "group", "aria-labelledby": "pstats-idea-view-label" } }, viewButtons.map(([, node]) => node)),
        ]),
      ]),
      ideasBody,
    ]);
  }

  function topicsSection(topics) {
    const headings = ["Topic", "Class", "Answered", "% right", "Waiting for review", "Last practised"];
    return el("section", { className: "pstats-section", attrs: { "data-kind": "material" } }, [
      el("h4", { text: "Topics" }),
      el("p", { className: "pstats-section-note", text: "Open a topic for a page of its own numbers." }),
      el("div", { className: "pstats-table-wrap" }, [el("table", { className: "pstats-table pstats-stack pstats-topics" }, [
        el("thead", {}, [el("tr", {}, headings.map((text) => el("th", { text, attrs: { scope: "col" } })))]),
        el("tbody", {}, topics.map((topic) => {
          const open = button(topic.topic, { onClick: () => openTopic(topic.key) });
          open.classList.add("pstats-topic-link");
          open.dataset.topic = topic.key;
          open.setAttribute("aria-label", `Open the page for ${topic.topic}`);
          // The short label is the header; underneath, a broad topic names its subtopics, and a lone topic the wording
          // typed in the form, so it can still be recognised.
          const detail = topic.subtopics.length > 0
            ? [el("span", { className: "pstats-typed pstats-subtopic-names", text: `Subtopics: ${topic.subtopics.map((sub) => sub.topic).join(" · ")}` })]
            : topic.typed && topic.typed.toLowerCase() !== topic.topic.toLowerCase() ? [el("span", { className: "pstats-typed", text: topic.typed })] : [];
          return el("tr", {}, [
            el("th", { attrs: { scope: "row", "data-label": "Topic" } }, [open, ...detail]),
            cell("Class", [topic.course || "—"]),
            cell("Answered", [String(topic.answered)]),
            cell("% right", [el("span", { className: "pstats-percent", text: percentText(topic.percentRight) }), splitBar(topic)], "pstats-percent-cell"),
            cell("Waiting for review", [String(topic.toReview)]),
            cell("Last practised", [whenLabel(topic.lastAt)]),
          ]);
        })),
      ])]),
    ]);
  }

  // The topic page's heading, to focus once it is drawn.
  let topicHeading = null;

  // A topic page is a step in the browser's history, as method pages are, so the browser's Back and Forward close and
  // reopen it. The step holds { statsTopic: key }; the main page's step remembers where it was scrolled to (statsScroll).
  const historyTopic = () => window.history.state?.statsTopic ?? "";

  /** Closes the Rename topic box and forgets its message, when a page opens or closes. */
  function resetTopicRename() {
    renamingTopic = false;
    topicRenameError = "";
    topicMessage = "";
  }

  /**
   * Saves the name typed for `topic` as the student's own, which no later AI name replaces, and says what changed. On
   * a broad topic's page it renames the broad topic, for every subtopic in it.
   */
  function saveTopicName(topic, typed) {
    const broad = topic.key.startsWith("group:");
    const entry = getBank().topics[topic.key];
    const result = broad ? renameBroadTopic(getBank(), topic.key, typed) : renameTopic(getBank(), { course: entry.course, topic: entry.topic }, typed);
    if (result.error) {
      topicRenameError = result.error;
      draw();
      return;
    }
    renamingTopic = false;
    topicRenameError = "";
    topicMessage = result.joined && broad
      ? `“${result.from}” joined “${result.joined}”, which this class already had. Their subtopics are all here now, under “${result.name}”.`
      : result.joined
      ? `“${result.from}” joined “${result.joined}”, which this class already had. Their answers are all here now, under “${result.name}”.`
      : result.from === result.name ? `Kept the name “${result.name}”.` : `Renamed “${result.from}” to “${result.name}”.`;
    if (result.key !== topic.key) {
      // The topic joined one made earlier, which keeps its own key, or a broad topic's key changed with its name: this
      // page now shows it under the new key.
      filters.page = result.key;
      if (historyTopic() === topic.key) window.history.replaceState({ ...window.history.state, statsTopic: result.key }, "");
      onChange();
    }
    onBankChange();
    draw();
    topicHeading?.focus({ preventScroll: true });
  }

  /** Under the topic's name: Rename topic, or the box for the new name, and what the last rename did. */
  function topicNameTools(topic) {
    const tools = renamingTopic
      ? nameForm("pstats-topic-rename", "pstats-topic-rename", "New name for this topic", topic.topic, topicRenameError, "Save",
        (typed) => saveTopicName(topic, typed), () => { renamingTopic = false; topicRenameError = ""; draw(); })
      : button("Rename topic", { onClick: () => { renamingTopic = true; topicMessage = ""; draw(); } });
    if (!renamingTopic) tools.classList.add("pstats-topic-rename-button");
    return el("div", { className: "pstats-topic-name-tools" }, [tools, el("p", { className: "pstats-topic-status", text: topicMessage, attrs: { role: "status" } })]);
  }

  /** Shows the topic page for `key` at once, at the top of the screen, as the app's other screens are; the cursor goes to its heading. */
  function showTopic(key) {
    resetTopicRename();
    filters.page = key;
    onChange();
    draw();
    window.scrollTo({ top: 0 });
    topicHeading?.focus({ preventScroll: true });
    playEntrance(element);
  }

  /** Shows the main page again, scrolled to `scroll` (or, if unknown, to the topic just left), with the cursor on that topic. */
  function showMain(scroll) {
    resetTopicRename();
    const leaving = filters.page;
    filters.page = "";
    onChange();
    draw();
    const link = [...element.querySelectorAll(".pstats-topic-link")].find((node) => node.dataset.topic === leaving);
    if (typeof scroll === "number") window.scrollTo({ top: scroll });
    else link?.scrollIntoView({ block: "center" });
    link?.focus({ preventScroll: true });
    playEntrance(element);
  }

  /**
   * Opens the topic page for `key` from a topic's name: with no smooth scroll (the student found that "irritating",
   * 2026-11-19), and as a new step in the browser's history.
   */
  function openTopic(key) {
    window.history.replaceState({ ...window.history.state, statsScroll: window.scrollY }, "");
    window.history.pushState({ statsTopic: key }, "");
    showTopic(key);
  }

  // The broad topic whose page a subtopic's page was opened from, so stepping out goes back through history.
  let openedFrom = "";

  /** Opens a subtopic's page from its broad topic's page, as one more step in the browser's history. */
  function openSubtopic(key) {
    openedFrom = filters.page;
    openTopic(key);
  }

  /** Back to the broad topic `parent` from one of its subtopics: a step back in history if it was opened from there. */
  function openParent(parent) {
    if (openedFrom === parent.key && historyTopic() === filters.page) window.history.back();
    else {
      window.history.replaceState({ ...window.history.state, statsTopic: parent.key }, "");
      showTopic(parent.key);
    }
  }

  /** The page's own back button: a step back in the browser's history if the page is one, so the two never disagree. */
  function closeTopic() {
    const steps = openedFrom && historyTopic() === filters.page && filters.page !== openedFrom ? 2 : 1; // past the broad topic's page too
    openedFrom = "";
    if (historyTopic() === filters.page) window.history.go(-steps); // the popstate listener below shows the main page
    else showMain(null); // opened in an earlier visit and kept through a reload, with no step of its own
  }

  window.addEventListener("popstate", (event) => {
    if (window.location.hash !== "#practice") return; // only while the Practice tab is on screen
    const wanted = event.state?.statsTopic ?? "";
    if (wanted === filters.page) return;
    if (wanted) showTopic(wanted);
    else showMain(event.state?.statsScroll);
  });

  /** Accuracy by type and level, categories and ideas for `numbers`: the breakdown both pages share. */
  function breakdown(numbers) {
    return [
      el("div", { className: "pstats-pair" }, [
        el("section", { className: "pstats-section", attrs: { "data-kind": "struggle" } }, [
          el("h4", { text: "By question type" }),
          el("p", { className: "pstats-section-note", text: "% right on each kind of question. Only written answers can be close." }),
          accuracyTable("pstats-kinds", "Question type", numbers.byKind),
        ]),
        el("section", { className: "pstats-section", attrs: { "data-kind": "level" } }, [
          el("h4", { text: "By level" }),
          el("p", { className: "pstats-section-note", text: "% right at each question's own level." }),
          accuracyTable("pstats-levels", "Level", numbers.byLevel),
        ]),
      ]),
      categoriesSection(numbers.categories, numbers.topics),
      ideasSection(numbers.ideas),
    ];
  }

  const backButton = () => {
    const node = button("← All your stats", { onClick: closeTopic });
    node.classList.add("pstats-back");
    return node;
  };

  /** The topic page's ring: % right as a filling circle, coloured by how it is going, read out in words. */
  function ring({ percentRight, right, answered }) {
    const svg = (tag, attrs) => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
      return node;
    };
    const band = bandOf(percentRight);
    const node = svg("svg", {
      class: `pstats-ring ${band}`, viewBox: "0 0 42 42", role: "img",
      "aria-label": percentRight === null ? "No answers in this time range" : `${percentRight}% right: ${right} of ${answered} answers`,
    });
    node.append(svg("circle", { class: "pstats-ring-track", cx: "21", cy: "21", r: "16" }));
    if (percentRight !== null) node.append(svg("circle", { class: "pstats-ring-value", cx: "21", cy: "21", r: "16", pathLength: "100", "stroke-dasharray": `${percentRight} 100` }));
    const label = svg("text", { x: "21", y: "21" });
    label.textContent = percentText(percentRight);
    node.append(label);
    return node;
  }

  /** "this week", "last week" or "3 weeks ago" for the week `back` weeks before this one. */
  const weekName = (back) => (back === 0 ? "this week" : back === 1 ? "last week" : `${back} weeks ago`);

  /**
   * % right week by week as a line (over every answer on the topic, whatever the time range), with each week's % above
   * its dot and the whole of it read out for screen readers; until two weeks have answers, a line saying so instead.
   */
  function weeksChart(weeks) {
    const answeredWeeks = weeks.filter((week) => week.answered > 0);
    const title = el("p", { className: "pstats-weeks-title", text: "Your % right, week by week" });
    if (answeredWeeks.length < 2) {
      const only = answeredWeeks[0];
      return el("div", { className: "pstats-weeks" }, [title, el("p", { className: "pstats-weeks-empty", text: `The line starts once you’ve answered in two different weeks.${only ? ` So far: ${only.percentRight}% right ${weekName(weeks.length - 1 - weeks.indexOf(only))}.` : ""}` })]);
    }
    const [width, height, top, side, bottom] = [360, 108, 18, 16, 24];
    const x = (i) => side + (i * (width - 2 * side)) / (weeks.length - 1);
    const y = (percent) => top + ((100 - percent) / 100) * (height - top - bottom);
    // A week with no answers breaks the line, so nothing is drawn where nothing happened.
    let line = "";
    weeks.forEach((week, i) => {
      if (week.percentRight === null) return;
      line += `${line && weeks[i - 1]?.percentRight !== null ? "L" : "M"}${x(i).toFixed(1)} ${y(week.percentRight).toFixed(1)} `;
    });
    const spoken = weeks.map((week, i) => `${weekName(weeks.length - 1 - i)} ${week.percentRight === null ? "no answers" : `${week.percentRight}% (${week.answered} ${week.answered === 1 ? "answer" : "answers"})`}`);
    const chart = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
    chart.setAttribute("role", "img");
    chart.setAttribute("aria-label", `Your % right by week: ${spoken.join(", ")}.`);
    const grid = [0, 50, 100].map((percent) => `<line class="pstats-weeks-grid" x1="${side}" x2="${width - side}" y1="${y(percent)}" y2="${y(percent)}"/>`).join("");
    const dots = weeks.map((week, i) => (week.percentRight === null ? "" : `<circle class="pstats-weeks-dot" cx="${x(i)}" cy="${y(week.percentRight)}" r="3"/><text class="pstats-weeks-value" x="${x(i)}" y="${y(week.percentRight) - 6}">${week.percentRight}%</text>`)).join("");
    // Each week's number of answers along the bottom, so a 100% from one answer is not taken for a strong week.
    const counts = weeks.map((week, i) => `<text class="pstats-weeks-count" x="${x(i)}" y="${height - 5}">${week.answered}</text>`).join("");
    chart.innerHTML = `${grid}<path class="pstats-weeks-line" pathLength="1" d="${line.trim()}"/>${dots}${counts}`; // only numbers go in, never typed text
    return el("div", { className: "pstats-weeks" }, [
      title,
      el("p", { className: "pstats-weeks-key", text: "Each dot is a week’s % right; the small number under it is how many answers that week had." }),
      chart,
      el("div", { className: "pstats-weeks-ends", attrs: { "aria-hidden": "true" } }, [el("span", { text: weekName(weeks.length - 1) }), el("span", { text: "This week" })]),
    ]);
  }

  /** Whether the topic is rising lately, from the last 7 days against the 7 before, as a chip in the header. */
  function trendChip({ direction, recent, before }) {
    const words = {
      up: ["↗", "Rising lately", `${recent.percentRight}% right in the last 7 days, up from ${before.percentRight}% the 7 before`],
      down: ["↘", "Falling lately", `${recent.percentRight}% right in the last 7 days, down from ${before.percentRight}% the 7 before`],
      steady: ["→", "Steady lately", `${recent.percentRight}% right in the last 7 days, ${before.percentRight}% the 7 before`],
      few: ["·", "Not enough answers yet to compare weeks", "it needs 3 answers in the last 7 days and 3 in the 7 before"],
    }[direction];
    return el("p", { className: `pstats-trend ${direction}` }, [
      el("span", { className: "pstats-trend-head" }, [el("span", { className: "pstats-trend-arrow", text: words[0], attrs: { "aria-hidden": "true" } }), el("strong", { text: words[1] })]),
      el("span", { className: "pstats-trend-detail", text: ` ${words[2]}` }),
    ]);
  }

  /** The topic page's coloured header, like a folder with its tab: name, ring, numbers, trend and the weekly line. */
  function hero(topic, numbers, progress, parent) {
    const { totals } = numbers;
    const subtopics = topic.subtopics?.length ?? 0;
    // Each wording typed for the topic in its own quotes (a joined topic has several), unless the only one is its name.
    const typed = topic.typed && topic.typed.toLowerCase() !== topic.topic.toLowerCase()
      ? new Intl.ListFormat("en", { type: "conjunction" }).format(topic.wordings.map((wording) => `“${wording}”`)) : "";
    topicHeading = el("h3", { text: topic.topic, attrs: { tabindex: "-1" } });
    const number = (value, label) => el("div", { className: "pstats-hero-num" }, [el("p", { className: "pstats-hero-value", text: String(value) }), el("p", { className: "pstats-hero-label", text: label })]);
    const range = filters.days ? `Last ${filters.days} days` : `All time${totals.firstAt ? `, since ${dateText(totals.firstAt)}` : ""}`;
    return el("header", { className: "pstats-hero pstats-topic-head", attrs: { "data-kind": "material" } }, [
      el("span", { className: "pstats-hero-tab", text: parent ? "Subtopic" : "Topic" }),
      el("span", { className: "pstats-hero-cards", attrs: { "aria-hidden": "true" } }, [el("span", { className: "pstats-hero-card one" }), el("span", { className: "pstats-hero-card two" })]),
      topicHeading,
      el("p", { className: "pstats-hero-sub", text: [topic.course || "No class given", parent && `Subtopic of ${parent.topic}`,
        subtopics > 1 && `${subtopics} subtopics`, typed && `you typed ${typed}`].filter(Boolean).join(" · ") }),
      topicNameTools(topic),
      el("div", { className: "pstats-hero-row" }, [
        ring(totals),
        el("div", { className: "pstats-hero-figures" }, [
          el("p", { className: "pstats-hero-range" }, [el("strong", { text: range }), totals.answered ? ` · ${totals.right} right, ${totals.close} close, ${totals.missed} missed` : " · nothing answered"]),
          el("div", { className: "pstats-hero-nums" }, [
            number(totals.answered, "Answered"),
            number(totals.questions, "Questions"),
            number(totals.toReview, "Waiting for review"),
            number(totals.days, "Days practised"),
          ]),
        ]),
      ]),
      trendChip(progress.trend),
      weeksChart(progress.weeks),
    ]);
  }

  /** Strongest and needs work side by side, or what it takes to show them. */
  function areasSection(numbers) {
    const pick = strongestAndWeakest(numbers);
    const what = pick?.kind === "category" ? "categories" : "ideas";
    const badge = (icon) => {
      const node = renderIcon(icon);
      node.classList.add("pstats-area-icon");
      return node;
    };
    const card = (className, icon, title, area) => el("div", { className }, [
      badge(icon),
      el("div", {}, [
        el("p", { className: "pstats-area-title", text: title }),
        el("p", { className: "pstats-area-name", text: area.name }),
        el("p", { className: "pstats-area-figure", text: `${area.percentRight}% · ${area.right} of ${area.answered} right` }),
      ]),
    ]);
    return el("section", { className: "pstats-section pstats-areas", attrs: { "data-kind": "done" } }, [
      el("h4", { text: "Strongest and needs work" }),
      el("p", { className: "pstats-section-note", text: pick
        ? `Your best and weakest ${what} on this topic by % right, counting only ${what} answered at least twice so one lucky answer is not a strength.`
        : "Your best and weakest areas on this topic, by % right." }),
      ...(!pick ? [el("p", { className: "pstats-areas-empty", text: "These show once at least two ideas on this topic have each been answered twice." })]
        : pick.even ? [el("p", { className: "pstats-areas-empty", text: `Your ${what} are even here: each is at ${pick.best.percentRight}% right.` })]
          : [el("div", { className: "pstats-duo" }, [card("pstats-best", "done", "Strongest", pick.best), card("pstats-worst", "horizon", "Needs work", pick.worst)])]),
    ]);
  }

  /** Work on next: the weakest ideas, what waits for review, and Practise this topic. */
  function nextSection(topic, numbers) {
    const ideas = workOnNext(numbers.ideas);
    const { toReview } = numbers.totals;
    const practise = button("Practise this topic", { primary: true, onClick: () => startPractice(topic, ideas) });
    return el("section", { className: "pstats-section pstats-next", attrs: { "data-kind": "horizon" } }, [
      el("h4", { text: "Work on next" }),
      el("p", { className: "pstats-section-note", text: "The ideas that most need practice: your latest answer was close or missed, or you get under 70% right. Latest answers run newest first: ✓ right, ~ close, ✗ missed." }),
      ideas.length === 0
        ? el("p", { className: "pstats-next-empty", text: "Nothing needs work right now: your latest answer on every idea was right, and each is at 70% or more." })
        : el("ul", { className: "pstats-next-list" }, ideas.map((idea) => el("li", {}, [
          el("span", { className: "pstats-next-name" }, [idea.concept, el("span", { className: "pstats-course", text: ` · ${idea.category}` })]),
          el("span", { className: "pstats-next-figure", text: `${idea.right} of ${idea.answered} right` }),
          latestMarks(idea),
        ]))),
      el("p", { className: "pstats-next-review", text: toReview === 0 ? "No questions on this topic are waiting for review." : `${toReview} ${toReview === 1 ? "question is" : "questions are"} waiting for review: your last answer was close or missed.` }),
      el("div", { className: "pstats-next-actions" }, [
        practise,
        el("p", { text: `Opens the Practise form filled in for this topic${ideas.length ? ", focused on these ideas" : ""}; notes pasted for another topic are cleared. Nothing is sent to the AI until you ask for the questions there.` }),
      ]),
    ]);
  }

  /** Leaves the topic page for the Practise form, filled in for `topic` and focused on `ideas`; no AI request. */
  function startPractice(topic, ideas) {
    // A broad topic is practised as a whole, under its own name; the AI files the new set under it.
    const entry = getBank().topics[topic.key] ?? { course: topic.course, topic: topic.topic, subject: topic.subject };
    const names = ideas.map((idea) => idea.concept);
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    const focus = list ? `Focus on the ideas I find hardest: ${list}.`.slice(0, PRACTICE_LIMITS.focus) : "";
    // The form goes in front, so the topic page's step in the browser's history no longer stands for a page; Back then
    // goes to whatever came before rather than reopening the topic behind the form.
    window.history.replaceState({ ...window.history.state, statsTopic: "" }, "");
    filters.page = "";
    onChange();
    draw(); // the main page waits behind the form, for when Your stats is opened again
    onPractise({ course: entry.course, topic: entry.topic, subject: entry.subject }, focus);
  }

  /** A broad topic's subtopics, each opening a page of its own, with its numbers in the time range chosen. */
  function subtopicsSection(group, numbers) {
    const headings = ["Subtopic", "Answered", "% right", "Waiting for review", "Last practised"];
    const inRange = new Map(numbers.topics.map((topic) => [topic.key, topic]));
    return el("section", { className: "pstats-section pstats-subtopics-section", attrs: { "data-kind": "material" } }, [
      el("h4", { text: "Subtopics" }),
      el("p", { className: "pstats-section-note", text: `The parts of ${group.topic} you have practised, each under its own name. Open one for a page of its own numbers.` }),
      el("div", { className: "pstats-table-wrap" }, [el("table", { className: "pstats-table pstats-stack pstats-subtopics" }, [
        el("thead", {}, [el("tr", {}, headings.map((text) => el("th", { text, attrs: { scope: "col" } })))]),
        el("tbody", {}, group.subtopics.map((sub) => {
          const shown = inRange.get(sub.key) ?? { ...sub, answered: 0, right: 0, close: 0, missed: 0, percentRight: null };
          const open = button(sub.topic, { onClick: () => openSubtopic(sub.key) });
          open.classList.add("pstats-topic-link", "pstats-subtopic-link");
          open.setAttribute("aria-label", `Open the page for ${sub.topic}`);
          return el("tr", {}, [
            el("th", { attrs: { scope: "row", "data-label": "Subtopic" } }, [open, el("span", { className: "pstats-typed", text: sub.typed })]),
            cell("Answered", [String(shown.answered)]),
            cell("% right", [el("span", { className: "pstats-percent", text: percentText(shown.percentRight) }), splitBar(shown)], "pstats-percent-cell"),
            cell("Waiting for review", [String(sub.toReview)]),
            cell("Last practised", [whenLabel(sub.lastAt)]),
          ]);
        })),
      ])]),
    ]);
  }

  // ---------- the topic page on a wide window (visual refresh 4a, step 1, 2026-12-02) ----------
  // Round three's "quiet cards" in docs/mockups/practice-topic-3.html, which the student chose: the ideas filed under
  // their categories as small cards (name, % and a bar) beside Work on next, which stays in view; then How you answer
  // across the full width as bars. Below WIDE_QUERY the page keeps its one-column layout.

  // Each category's colour, taken in turn. Green, amber and coral are left out: they already mean how well it is going.
  const CATEGORY_KINDS = ["material", "subject", "struggle", "proven"];

  /** Whether `area` (from strongestAndWeakest, whose name may add " · subtopic") names `name` on `topic`. */
  const sameArea = (area, name, topic) => Boolean(area) && (area.name === name || area.name === `${name} · ${topic}`);

  /** A Strongest or Needs work flag for `name`, or nothing. */
  function areaFlag(pick, kind, name, topic) {
    if (!pick || pick.even || pick.kind !== kind) return [];
    if (sameArea(pick.best, name, topic)) return [el("span", { className: "pstats-flag", text: "Strongest", attrs: { "data-band": "good" } })];
    if (sameArea(pick.worst, name, topic)) return [el("span", { className: "pstats-flag", text: "Needs work", attrs: { "data-band": "low" } })];
    return [];
  }

  /** The mean of the ideas' own % right: the student asked for "the average % of all ideas in that category". */
  function ideasAverage(ideas) {
    const scored = ideas.filter((idea) => idea.percentRight !== null);
    return scored.length === 0 ? null : Math.round(scored.reduce((sum, idea) => sum + idea.percentRight, 0) / scored.length);
  }

  /** A category's line from 0 to 100% with one dot at its ideas' average, and a mark at 70% (Work on next's line). */
  function categoryLine(category) {
    const average = ideasAverage(category.ideas);
    if (average === null) return [];
    const at = (percent) => `left: ${percent}%`;
    const ideas = category.ideas.length;
    return [el("div", {
      className: "pstats-cat-line",
      attrs: { role: "img", "aria-label": `Average of its ${ideas} ${ideas === 1 ? "idea" : "ideas"}: ${average}% right, on a line from 0 to 100%` },
    }, [
      el("div", { className: "pstats-cat-track" }, [
        el("span", { className: "pstats-cat-mark", attrs: { style: at(70) } }),
        el("span", { className: "pstats-cat-dot", attrs: { style: at(average), "data-band": bandOf(average) } }),
        // Near either end the label leans inward, so it never runs off the line.
        el("span", { className: "pstats-cat-dot-label", text: `${average}% average`, attrs: { style: at(average), "data-edge": average < 12 ? "start" : average > 88 ? "end" : "" } }),
      ]),
      el("div", { className: "pstats-cat-ticks", attrs: { "aria-hidden": "true" } }, [
        el("span", { text: "0%" }), el("span", { text: "70%", attrs: { style: at(70) } }), el("span", { text: "100%" }),
      ]),
    ])];
  }

  /** One idea as a quiet card: its name, % and a bar; pressed, it opens to its answers, Move to and Close. */
  function quietCard(category, idea, others, index, pick) {
    const key = `${category.key}|${idea.concept}`;
    const close = button("Close", { onClick: () => { card.open = false; } });
    const card = el("details", { className: "pstats-qcard", attrs: { "data-band": bandOf(idea.percentRight) } }, [
      el("summary", {}, [
        el("span", { className: "pstats-qcard-top" }, [
          el("span", { className: "pstats-qcard-name", text: idea.concept }),
          ...areaFlag(pick, "idea", idea.concept, category.topic),
          el("span", { className: "pstats-qcard-percent", text: percentText(idea.percentRight) }),
        ]),
        el("span", { className: "pstats-qcard-bar" }, [el("i", { attrs: { style: `width: ${idea.percentRight ?? 0}%` } })]),
      ]),
      el("dl", { className: "pstats-qcard-more" }, [
        el("dt", { text: "Right" }), el("dd", { text: `${idea.right} of ${idea.answered}` }),
        el("dt", { text: "Latest" }), el("dd", {}, [latestMarks(idea)]),
        el("dt", { text: "Last practised" }), el("dd", { text: whenLabel(idea.lastAt) }),
      ]),
      el("div", { className: "pstats-qcard-tools" }, [moveMenu(category, idea, others, index), close]),
    ]);
    card.open = openCards.has(key);
    card.addEventListener("toggle", () => (card.open ? openCards.add(key) : openCards.delete(key)));
    return el("li", {}, [card]);
  }

  /** One category: a heading on a coloured rule with its facts, its line, then its ideas as cards, weakest first. */
  function categoryBlock(category, index, pick) {
    const others = topicCategories(getBank(), aboutOf(category)).filter((name) => !category.grouped || name.toLowerCase() !== category.name.toLowerCase());
    const ideas = [...category.ideas].sort((a, b) => (a.percentRight ?? -1) - (b.percentRight ?? -1) || b.answered - a.answered || a.concept.localeCompare(b.concept));
    const moving = movingNew?.key === category.key ? movingNew.idea : null;
    const count = (n, word) => `${n} ${n === 1 ? word : `${word}s`}`;
    return el("section", { className: `pstats-cat${category.grouped ? "" : " ungrouped"}`, attrs: { "data-kind": CATEGORY_KINDS[index % CATEGORY_KINDS.length] } }, [
      el("div", { className: "pstats-cat-head" }, [
        el("h4", { text: category.name }),
        el("span", { className: "pstats-cat-facts", text: `${count(category.ideas.length, "idea")} · ${count(category.answered, "answer")} · ${category.toReview} to review` }),
        ...areaFlag(pick, "category", category.name, category.topic),
        ...(category.grouped && renaming !== category.key ? [button("Rename", { onClick: () => { renaming = category.key; renameError = ""; draw(); } })] : []),
      ]),
      ...(category.grouped && renaming === category.key
        ? [nameForm("pstats-rename", `pstats-rename-wide-${index}`, "New name for this category", category.name, renameError, "Save",
          (typed) => saveRename(category, typed), () => { renaming = null; renameError = ""; draw(); })]
        : []),
      ...categoryLine(category),
      el("ul", { className: "pstats-qgrid" }, ideas.map((idea, ideaIndex) => quietCard(category, idea, others, `w${index}-${ideaIndex}`, pick))),
      ...(moving ? [nameForm("pstats-move-new", `pstats-new-wide-${index}`, `New category for “${moving}”`, "", moveError, "Move",
        (typed) => saveMove(category, moving, typed), () => { movingNew = null; moveError = ""; draw(); })] : []),
      ...(category.grouped ? [] : [el("p", { className: "pstats-group-note", text: `These ideas on ${category.topic || "this topic"} came before categories. They get one the next time you practise this topic, sorted inside the same AI request as the questions.` })]),
    ]);
  }

  /** A heading for one of the wide page's bands, with what it shows and anything that sits on its right. */
  const bandHead = (title, note, extra = []) => el("div", { className: "pstats-band-head" }, [
    el("div", {}, [el("h3", { text: title }), el("p", { className: "pstats-section-note", text: note })]),
    ...extra,
  ]);

  /** Your ideas, filed by category: as cards, or as today's category list and ideas table (the Cards / Table switch). */
  function filedSection(numbers) {
    const pick = strongestAndWeakest(numbers);
    const what = pick?.kind === "category" ? "categories" : "ideas";
    const layoutButtons = [["cards", "Cards"], ["table", "Table"]].map(([id, label]) => {
      const node = button(label, { onClick: () => {
        filters.layout = id;
        onChange();
        draw();
        element.querySelector(".pstats-filed-layout [aria-pressed='true']")?.focus();
      } });
      node.setAttribute("aria-pressed", String(filters.layout === id));
      return node;
    });
    const asTable = filters.layout === "table";
    const flags = pick && !pick.even ? ` Strongest and Needs work mark your best and weakest ${what} by % right, counting only ${what} answered at least twice.` : "";
    return el("section", { className: "pstats-filed" }, [
      bandHead("Your ideas, by category", asTable
        ? "The same ideas as a list of categories and a table you can search and sort."
        : `Weakest category first, weakest idea first. The dot on each line is the average % right of that category's ideas. Press an idea for its answers or to move it.${flags}`,
      [el("div", { className: "pstats-filed-layout", attrs: { role: "group", "aria-label": "Show ideas as" } }, layoutButtons)]),
      ...(asTable ? [categoriesSection(numbers.categories, numbers.topics), ideasSection(numbers.ideas)] : [
        el("p", { className: "pstats-category-status", text: categoryMessage, attrs: { role: "status" } }),
        el("div", { className: "pstats-cats" }, numbers.categories.map((category, index) => categoryBlock(category, index, pick))),
      ]),
    ]);
  }

  /** How you answer: right, close and missed by question type and by level, as bars across the full width. */
  function answersBand(numbers) {
    const part = (className, kind, title, rows) => el("section", { className: `pstats-answers-part ${className}`, attrs: { "data-kind": kind } }, [
      el("h4", { text: title }),
      ...rows.map((row) => el("div", { className: "pstats-answer-row" }, [
        el("span", { className: "pstats-answer-label", text: row.label }),
        splitBar(row),
        el("span", { className: "pstats-answer-figure" }, [el("b", { text: percentText(row.percentRight) }), ` · ${row.right} of ${row.answered}`]),
      ])),
    ]);
    const swatch = (kind, text) => el("span", {}, [el("i", { className: `pstats-split-${kind}` }), text]);
    return el("section", { className: "pstats-answers" }, [
      bandHead("How you answer", "Right, close and missed on each kind of question and at each question's level. Only written answers can be close."),
      el("div", { className: "pstats-answers-grid" }, [
        part("pstats-answers-kinds", "struggle", "By question type", numbers.byKind),
        part("pstats-answers-levels", "level", "By level", numbers.byLevel),
      ]),
      el("p", { className: "pstats-answers-key" }, [swatch("right", "Right"), swatch("close", "Close"), swatch("missed", "Missed")]),
    ]);
  }

  /** The wide topic page below its header: the ideas beside Work on next, then How you answer across the page. */
  function wideReport(topic, numbers) {
    return [
      withSide([filedSection(numbers)], { keep: [nextSection(topic, numbers)], label: "Work on next" }),
      answersBand(numbers),
    ];
  }

  /**
   * The page of one topic (`topic` from the all-time numbers): a trail, the time range, the header and its own numbers.
   * A broad topic's page also lists its subtopics; a subtopic's page (`parent`: its broad topic) names it in the trail.
   */
  function topicPage(bank, topic, top, parent) {
    const numbers = practiceStats(bank, { ...DEFAULT_STATS_FILTERS, course: topic.course, topic: topic.key, days: filters.days });
    const progress = progressOverTime(bank, { course: topic.course, topic: topic.key });
    const sep = () => el("span", { className: "pstats-trail-sep", text: "›", attrs: { "aria-hidden": "true" } });
    const parentLink = parent && button(parent.topic, { onClick: () => openParent(parent) });
    parentLink?.classList.add("pstats-trail-parent");
    return el("div", { className: "pstats-topic-page" }, [
      // The trail stands in for the Practice tab's heading and switch, so the page reads as Your stats › this topic
      // (› this subtopic).
      el("nav", { className: "pstats-trail", attrs: { "aria-label": "Where you are" } }, [
        backButton(),
        sep(),
        ...(parent ? [parentLink, sep()] : []),
        el("span", { className: "pstats-trail-here", text: topic.topic, attrs: { "aria-current": "page" } }),
      ]),
      ...top,
      timeRow(),
      hero(topic, numbers, progress, parent),
      ...(topic.subtopics?.length > 0 ? [subtopicsSection(topic, numbers)] : []),
      ...(numbers.totals.answered === 0
        ? [el("div", { className: "pstats-none" }, [el("p", { text: "Nothing answered on this topic in this time range." }), button("All time", { onClick: () => change({ days: null }) })])]
        : isWide() ? wideReport(topic, numbers)
          : [el("div", { className: "pstats-pair pstats-report" }, [areasSection(numbers), nextSection(topic, numbers)]), ...breakdown(numbers)]),
    ]);
  }

  function draw() {
    focusAfterDraw = null;
    topicHeading = null;
    const bank = getBank();
    const all = practiceStats(bank, DEFAULT_STATS_FILTERS);
    const heading = [
      el("h3", { text: "Your stats" }),
      el("p", { className: "pstats-intro", text: "Every practice answer you’ve given in this browser, counted as it happened. Use the filters to look at one class, subject area, topic or stretch of time." }),
    ];
    if (all.totals.answered === 0) {
      onTopicPage(false);
      element.replaceChildren(...heading, el("p", { className: "pstats-empty", text: "No answers yet. Answer practice questions under Practise, and every answer is counted here: by class, topic, question type, level and idea." }), ...(devTools ? [devBox()] : []));
      return;
    }
    const samples = countSampleAnswers(bank);
    const top = [...(devTools ? [devBox()] : []), ...(samples ? [sampleNotice(samples)] : [])];
    // A topic page whose topic is gone (its answers removed) gives way to the main page.
    const pageTopic = filters.page && (all.groups.find((topic) => topic.key === filters.page) ?? all.topics.find((topic) => topic.key === filters.page));
    const parent = pageTopic && all.groups.find((group) => group.subtopics.some((sub) => sub.key === pageTopic.key));
    if (filters.page && !pageTopic) {
      filters.page = "";
      onChange();
    }
    onTopicPage(Boolean(pageTopic));
    if (pageTopic) {
      element.replaceChildren(topicPage(bank, pageTopic, top, parent));
      focusAfterDraw?.focus();
      focusAfterDraw = null;
      return;
    }
    // A topic that no longer fits the class or subject area chosen is let go, so the menu and the numbers agree.
    if (filters.topic && !filterOptions(bank, filters).topics.some((topic) => topic.key === filters.topic)) filters.topic = "";
    if (filters.category && !filterOptions(bank, filters).categories.some((category) => category.key === filters.category)) filters.category = "";
    if (filters.level && !filterOptions(bank, filters).levels.some((level) => level.id === filters.level)) filters.level = "";
    const numbers = practiceStats(bank, filters);
    const body = numbers.totals.answered === 0
      ? [el("div", { className: "pstats-none" }, [el("p", { text: "No answers match these filters." }), clearButton()])]
      : [drawTiles(numbers.totals), ...breakdown(numbers), topicsSection(numbers.groups)];
    element.replaceChildren(...heading, ...top, drawFilters(bank), showing(bank), ...body);
    focusAfterDraw?.focus();
    focusAfterDraw = null;
  }

  return { element, draw };
}
