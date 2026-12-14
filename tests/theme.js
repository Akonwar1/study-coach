// The app's shared look on every screen (colour-coded tabs, the gradient, icons), readable text in light and dark, and styles that cannot leak between screens.
import { countFrame, playEntrance } from "../src/motion.js";
import { drawMotes, moteCount } from "../src/sky.js";
import { assert, test } from "./harness.js";
import { clickText, hueOf, inAppFrame, onSharedScreen, pressNext, readable, resolvedColour, settle, startSessionFrom, withCleanSession, withDemoHistory } from "./helpers.js";

// The colour-coded index-tab design from the results screen carries across the app. These check that each screen
// has its colour, icons and gradient, and that every screen stays readable in light and dark.

test("the four sections are colour-coded index tabs under a gradient rule", () => inAppFrame(async (page) => {
  const tabs = [...page.document.querySelectorAll(".tab")];
  assert(tabs.length === 4 && new Set(tabs.map((tab) => hueOf(page, tab))).size === 4, `tab colours: ${tabs.map((tab) => hueOf(page, tab))}`);
  const current = tabs.find((tab) => tab.getAttribute("aria-current") === "page");
  assert(page.getComputedStyle(current).backgroundColor !== "rgba(0, 0, 0, 0)", "the open tab should look like a tab, not plain text");
  assert(page.getComputedStyle(page.document.querySelector(".masthead"), "::after").backgroundImage.includes("linear-gradient"), "no gradient rule under the title");
}));

test("each quiz question has its own colour and icon, the same ones its answer gets on the results", () => inAppFrame(async (page) => {
  const answers = ["Dense reading", "3 days to 2 weeks", "I can’t tell what I actually know", "Explain it in my own words", "Biology"];
  const kinds = [];
  for (const label of answers) {
    const question = page.document.querySelector(".question");
    assert(question?.dataset.kind && question.querySelector(".why-icon svg"), `“${label}”: the question has no colour or icon`);
    kinds.push(question.dataset.kind);
    const progress = page.document.querySelector(".progress-bar span");
    assert(page.getComputedStyle(progress).backgroundImage.includes("linear-gradient"), "the progress bar is a flat colour");
    const option = [...page.document.querySelectorAll(".option")].find((b) => b.textContent.includes(label));
    option.click();
    await settle();
    const picked = page.document.querySelector(".option[aria-pressed='true']");
    assert(page.getComputedStyle(picked).borderTopColor === resolvedColour(page, page.document.querySelector(".question"), "var(--hue)"), `“${label}”: the chosen answer is not in its question's colour`);
    await pressNext(page);
  }
  assert(kinds.join() === "material,horizon,struggle,task,subject", `kinds: ${kinds}`);
  const chipKinds = [...page.document.querySelectorAll(".situation .answer-chips li")].map((chip) => chip.dataset.kind);
  assert(chipKinds.join() === kinds.join(), "the results chips should use the questions' own colours");
}));

test("the library cards are tinted by how well proven each method is, and its filters carry their question's colour and icon", () => inAppFrame(async (page) => {
  await clickText(page, ".tab", "Method library");
  const cards = [...page.document.querySelectorAll(".library-card")];
  const barColours = new Set(cards.map((card) => page.getComputedStyle(card, "::before").backgroundColor));
  assert(cards.length > 10 && barColours.size >= 3, `${cards.length} cards, ${barColours.size} bar colours`);
  assert(cards.every((card) => card.dataset.rating), "a card does not say its rating");
  const fields = [...page.document.querySelectorAll(".filter-field")];
  assert(fields.length === 4 && fields.every((field) => field.dataset.kind && field.querySelector(".why-icon svg")), "each filter should have a colour and an icon");
}));

// The student's choice (2026-11-19, from mockups, after an amber card "took attention away from the rest of the
// page"): a quiet line under the tag key, the other line that explains how to read the cards, with a gauge icon
// (not the shield), a title that says what is inside, and a Show/Hide button. Nothing sits above the filters.
test("the library's ratings explainer is a quiet line beside the tag key, titled by what it holds", () => inAppFrame(async (page) => {
  await clickText(page, ".tab", "Method library");
  const library = page.document.querySelector(".library");
  const panel = library.querySelector(".evidence-panel");
  const summary = panel.querySelector("summary");
  assert(library.querySelector(".tag-key").nextElementSibling === panel, "it should sit right after the tag key");
  assert(library.querySelector(".library-filters").compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING, "nothing above the filters");
  assert(summary.querySelector(".evidence-panel-title").textContent === "How the research ratings work", `title: ${summary.textContent}`);
  assert(!summary.querySelector(".rating-pill"), "no pills on the closed line");
  const style = page.getComputedStyle(panel);
  assert(style.boxShadow === "none" && style.backgroundColor === "rgba(0, 0, 0, 0)" && style.borderTopWidth === "0px", "no card: no shadow, tint or edge while closed");
  const titleSize = parseFloat(page.getComputedStyle(summary.querySelector(".evidence-panel-title")).fontSize);
  const keySize = parseFloat(page.getComputedStyle(library.querySelector(".tag-key")).fontSize);
  assert(titleSize === keySize, `the title should be the tag key's size (${keySize}px), got ${titleSize}px`);
  assert(hueOf(page, panel) === hueOf(page, page.document.querySelector('.tab[data-kind="history"]')), "the amber evidence hue");
  assert(summary.querySelector(".why-icon svg") && !summary.innerHTML.includes("M12 3l7 3v5"), "a gauge icon, not the security-looking shield");
  assert(page.getComputedStyle(summary, "::after").content === '"Show"', "closed: the button says Show");
  panel.open = true;
  assert(page.getComputedStyle(summary, "::after").content === '"Hide"', "open: the button says Hide");
  const methodCount = library.querySelectorAll(".library-card").length;
  const body = panel.querySelector(".evidence-panel-body");
  assert(body.querySelector(".evidence-panel-sub").textContent.includes(`all ${methodCount} methods`), "inside, a line says what the panel holds");
  assert(page.getComputedStyle(body).borderLeftWidth === "3px", "opened, the explanation sits in a light box with an amber edge");
}));

test("the History tiles each have an icon and a colour, and the goal bar is a gradient", () => withDemoHistory(() => inAppFrame(async (page) => {
  await clickText(page, ".tab", "History");
  const tiles = [...page.document.querySelectorAll(".stat")];
  assert(tiles.length === 4 && tiles.every((tile) => tile.querySelector(".why-icon svg")), "every tile should have an icon");
  assert(new Set(tiles.map((tile) => hueOf(page, tile))).size === 4, `tile colours: ${tiles.map((tile) => hueOf(page, tile))}`);
  assert(page.getComputedStyle(page.document.querySelector(".goal-bar span")).backgroundImage.includes("linear-gradient"), "the goal bar is a flat colour");
})));

test("History tiles stay tidy on a phone: each total fits on one line", () => withDemoHistory(() => inAppFrame(async (page) => {
  await clickText(page, ".tab", "History");
  for (const value of page.document.querySelectorAll(".stat-value")) {
    const range = page.document.createRange();
    range.selectNodeContents(value);
    const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
    assert(lines === 1, `“${value.textContent}” wraps onto ${lines} lines`);
  }
})));

// These screens are reached through the quiz, so neighbouring checks share one run through it. Each puts the browser's
// saved session and History back as they were, so opening tests.html never leaves a stray session in the app.
const finishEarly = async (page) => {
  await clickText(page, "button", "Finish early");
  await clickText(page, "button", "Yes, finish");
};

const onSessionScreen = (check) => withCleanSession(() => withDemoHistory(() => onSharedScreen("session", startSessionFrom, check)));

const onFinishScreen = (check) => withCleanSession(() => withDemoHistory(() => onSharedScreen("finish", async (page) => {
  await startSessionFrom(page);
  await finishEarly(page);
}, check)));

const onMethodPage = (check) => onSharedScreen("method page", async () => {}, check, "./index.html#method/active-recall");

for (const [name, open] of [
  ["quiz", async () => {}],
  ["library", async (page) => clickText(page, ".tab", "Method library")],
  ["History", async (page) => clickText(page, ".tab", "History")],
]) {
  test(`the ${name} screen is readable: all text has enough contrast`, () => withDemoHistory(() => inAppFrame(async (page) => {
    await open(page);
    readable(page);
  })));
}

test("the guided session has a short gradient rule under the step title, and no second one across the top", () => onSessionScreen(async (page) => {
  assert(page.getComputedStyle(page.document.querySelector(".session h2"), "::after").backgroundImage.includes("linear-gradient"), "the step title has no gradient rule");
  assert(page.getComputedStyle(page.document.querySelector(".session"), "::before").backgroundImage === "none", "the session repeats the gradient rule already under the title");
}));

test("the guided session screen is readable: all text has enough contrast", () => onSessionScreen(async (page) => readable(page)));

test("the finish screen has a gradient bar, and a check icon lined up with its badge", () => onFinishScreen(async (page) => {
  const done = page.document.querySelector(".done");
  assert(page.getComputedStyle(done, "::before").backgroundImage.includes("linear-gradient"), "the finish screen has no gradient bar");
  assert(done.querySelector(".done-icon svg"), "the finish screen has no icon");
  const middle = (selector) => { const box = done.querySelector(selector).getBoundingClientRect(); return box.top + box.height / 2; };
  assert(Math.abs(middle(".done-icon") - middle(".badge")) <= 4, "the finish icon and badge are not lined up");
}));

test("the finish screen is readable: all text has enough contrast", () => onFinishScreen(async (page) => readable(page)));

test("the method page has a gradient header", () => onMethodPage(async (page) => {
  const hero = page.document.querySelector(".method-page .page-hero");
  assert(hero && page.getComputedStyle(hero).backgroundImage.includes("linear-gradient"), "the method page has no gradient header");
}));

test("the method page is readable: all text has enough contrast", () => onMethodPage(async (page) => readable(page)));

test("no class is styled by two separate rules, which is how one screen's styles silently break another's", async () => {
  const css = await (await fetch("./styles.css")).text();
  const counts = new Map();
  for (const [, selector] of css.matchAll(/^(\.[\w-]+(?:\.[\w-]+)*)\s*\{/gm)) counts.set(selector, (counts.get(selector) ?? 0) + 1);
  const repeated = [...counts].filter(([, count]) => count > 1).map(([selector]) => selector);
  assert(repeated.length === 0, `defined more than once: ${repeated}`);
});

// The styles named Fraunces, Work Sans and IBM Plex Mono from the start, but the page never loaded them, so every
// screen showed the computer's fallback fonts (found 2026-11-15, when the student said the fonts hurt readability).
test("theme: every font the styles name first is loaded by the page", async () => {
  const css = await (await fetch("./styles.css")).text();
  const page = await (await fetch("./index.html")).text();
  const links = [...page.matchAll(/<link[^>]+href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"/g)].map((match) => match[1].replaceAll("&amp;", "&"));
  assert(links.length === 1, `one font stylesheet link expected, got ${links.length}`);
  for (const token of ["--font-display", "--font-body", "--font-mono"]) {
    const family = css.match(new RegExp(`${token}:\\s*"([^"]+)"`))?.[1];
    assert(family, `${token} should start with a quoted font name`);
    assert(links[0].includes(`family=${family.replaceAll(" ", "+")}`), `${family} (${token}) is named in the styles but not loaded by index.html`);
  }
  assert(links[0].includes("display=swap"), "text should show in a fallback font while the fonts load");
});

// ---------- the illustrated look (2026-11-19) ----------
// The student found light mode "empty and dull" and chose the illustrated mockup (option C): drawn scenes that move and
// soft colour behind the content, in light and dark, "a balance between the speed and actual movement so that it
// isn't too distracting or irritating to have on screen or in the periphery".

/** Seconds in a computed animation-duration such as "48s" or "800ms". */
const seconds = (duration) => (duration.endsWith("ms") ? parseFloat(duration) / 1000 : parseFloat(duration));

test("slow colour clouds fill the empty space behind every screen, without catching clicks or covering anything", () => inAppFrame(async (page) => {
  const sky = page.document.querySelector(".sky");
  assert(sky && sky.getAttribute("aria-hidden") === "true", "a sky layer that screen readers skip");
  const style = page.getComputedStyle(sky);
  assert(style.position === "fixed" && style.pointerEvents === "none", "it stays put behind the page and never catches a click");
  const clouds = [...sky.querySelectorAll(".sky-cloud")];
  assert(clouds.length >= 3, `several clouds: ${clouds.length}`);
  assert(new Set(clouds.map((cloud) => page.getComputedStyle(cloud).backgroundColor)).size >= 3, "in the app's different colours");
  assert(Number(style.zIndex) < Number(page.getComputedStyle(page.document.querySelector(".app")).zIndex), "behind the app's content");
  const option = page.document.querySelector(".option");
  const box = option.getBoundingClientRect();
  assert(option.contains(page.document.elementFromPoint(box.left + 10, box.top + 10)), "a card is still what you click");
  // The student (2026-11-19): the clouds were "a little too bright and distracting" (twice), hardly seemed to move, and
  // "could do with some very gradual movement or shifts": dimmer, a long slow wander, and a slow shift of colour.
  for (const cloud of clouds) assert(Number(page.getComputedStyle(cloud).opacity) <= 0.15, `a cloud stays soft: opacity ${page.getComputedStyle(cloud).opacity}`);
  const rules = [...page.document.styleSheets].flatMap((sheet) => { try { return [...sheet.cssRules]; } catch { return []; } });
  for (const cloud of clouds) {
    const style = page.getComputedStyle(cloud);
    const [wander, tint] = style.animationName.split(",").map((name) => name.trim());
    const [wanderTime, tintTime] = style.animationDuration.split(",").map((time) => seconds(time.trim()));
    assert(wanderTime >= 60 && rules.find((rule) => rule.name === wander)?.cssRules.length >= 3, `a cloud wanders a long, slow loop of several points: ${wander} ${wanderTime}s`);
    const tintFrames = rules.find((rule) => rule.name === tint);
    assert(tintFrames && /background-color/.test(tintFrames.cssText) && tintTime >= 60, `and slowly shifts colour: ${tint} ${tintTime}s`);
  }
  // The motes, from the student's feedback (2026-11-19): slower ("a little too fast", twice), not all one speed, but
  // never going down, never leaving gaps, and "continuous and smooth in their movements" with "some consistency to
  // general aspects of the movement". So each rises steadily (one linear rise) while swaying on a smooth curve.
  const motes = [...sky.querySelectorAll(".sky-mote")];
  assert(motes.length >= 12, `enough motes that the sky is never empty: ${motes.length}`);
  const first = (value) => value.split(",")[0].trim();
  const rule = (name) => [...page.document.styleSheets].flatMap((sheet) => { try { return [...sheet.cssRules]; } catch { return []; } }).find((found) => found.name === name);
  const timings = motes.map((mote) => {
    const style = page.getComputedStyle(mote);
    const names = style.animationName.split(",").map((name) => name.trim());
    return { names, duration: seconds(first(style.animationDuration)), delay: seconds(first(style.animationDelay)), style };
  });
  for (const { names, duration, style } of timings) {
    assert(names[0] === "sky-rise" && names[1] === "sky-sway", `every mote rises and sways the same way: ${names}`);
    assert(duration >= 90, `a mote rises slowly: ${duration}s`);
    assert(first(style.animationTimingFunction) === "linear" && !first(style.animationDirection).includes("reverse"), "its rise is steady and always upward");
    assert(style.animationTimingFunction.split(",")[1].trim() === "ease-in-out" && style.animationDirection.split(",")[1].trim() === "alternate", "its sway eases smoothly back and forth");
  }
  const end = [...rule("sky-rise").cssRules].find((frame) => frame.keyText === "100%");
  assert(/-\d+vh/.test(end.style.translate), `the rise ends above the screen: ${end.style.translate}`);
  const durations = timings.map((timing) => timing.duration);
  assert(Math.max(...durations) >= 2 * Math.min(...durations), `near and far motes rise at clearly different speeds: ${durations.join(", ")}s`);
  // Visible means past the fade-in and before the fade-out (8% to 92% of a rise). Sampled over the longest rise.
  let fewest = Infinity;
  for (let t = 0; t < Math.max(...durations); t += 1) {
    const showing = timings.filter(({ duration, delay }) => { const phase = (((t - delay) % duration) + duration) % duration / duration; return phase > 0.08 && phase < 0.92; }).length;
    fewest = Math.min(fewest, showing);
  }
  assert(fewest >= 8, `the sky is never empty: at least ${fewest} motes are always showing`);
}));

// ---------- dark by default (2026-11-19) ----------
// The student: "dark mode should be the default and we should leave light mode as a less important and sidelined
// choice". The app opens dark whatever the computer prefers; light is a small switch at the foot, remembered.
const THEME_KEY = "studyCoach.theme";
const DARK_PAPER = "rgb(23, 21, 31)";
const LIGHT_PAPER = "rgb(244, 243, 247)";
/** Runs `check` with the saved look set to `value` ("light", "dark" or null for none chosen), then puts it back. */
async function withTheme(value, check) {
  const saved = localStorage.getItem(THEME_KEY);
  if (value === null) localStorage.removeItem(THEME_KEY);
  else localStorage.setItem(THEME_KEY, JSON.stringify(value));
  try { await check(); } finally { saved === null ? localStorage.removeItem(THEME_KEY) : localStorage.setItem(THEME_KEY, saved); }
}
const paper = (page) => page.getComputedStyle(page.document.body).backgroundColor;

test("the app opens in dark mode for everyone, whatever the computer prefers", () => withTheme(null, () => inAppFrame(async (page) => {
  assert(paper(page) === DARK_PAPER, `dark page with no choice made, even when the computer prefers light: ${paper(page)}`);
  assert(page.getComputedStyle(page.document.documentElement).colorScheme === "dark", "form controls and scrollbars are dark too");
})));

test("the light test run really shows light mode, so every check covers both looks", () => inAppFrame(async (page) => {
  // scripts/run-tests.mjs chooses light mode for its light run; without it, both runs would quietly test dark only.
  const lightRun = page.matchMedia("(prefers-color-scheme: light)").matches;
  assert(paper(page) === (lightRun ? LIGHT_PAPER : DARK_PAPER), `${lightRun ? "light" : "dark"} run shows ${paper(page)}`);
}));

test("light mode is a small switch at the foot of every page, and the choice is remembered", () => withTheme(null, async () => {
  await inAppFrame(async (page) => {
    const toggle = page.document.querySelector("footer .theme-switch");
    assert(toggle && /light mode/i.test(toggle.textContent), `a switch at the foot offers light mode: ${toggle?.textContent}`);
    toggle.click();
    await settle();
    assert(paper(page) === LIGHT_PAPER && page.document.documentElement.dataset.theme === "light", `light mode is on: ${paper(page)}`);
    assert(/dark mode/i.test(toggle.textContent), `the switch now offers dark mode: ${toggle.textContent}`);
    assert(JSON.parse(localStorage.getItem(THEME_KEY)) === "light", "the choice is saved");
  });
  await inAppFrame(async (page) => {
    assert(paper(page) === LIGHT_PAPER, "light mode is remembered on the next visit");
    page.document.querySelector("footer .theme-switch").click();
    await settle();
    assert(paper(page) === DARK_PAPER && JSON.parse(localStorage.getItem(THEME_KEY)) === "dark", "and switching back is remembered too");
  });
}));

test("a wide window gets as many motes per width as a narrow one, spread so no strip of the sky is empty", () => {
  // The student (2026-11-19): in a larger browser window "the motes feel slightly too sparse ... leaving the background
  // empty in some places".
  assert(moteCount(375) >= 12 && moteCount(1600) >= 2 * moteCount(500) - 4, `more motes on wider windows: ${moteCount(375)}, ${moteCount(500)}, ${moteCount(1600)}`);
  assert(moteCount(5000) <= 40, "with a ceiling, so a huge screen is not crowded");
  const sky = document.createElement("div");
  drawMotes(sky, 1600);
  const places = [...sky.children].map((mote) => parseFloat(mote.style.getPropertyValue("--x")));
  assert(places.length === moteCount(1600), `drawn: ${places.length}`);
  for (let strip = 0; strip < 10; strip += 1) assert(places.some((x) => x >= strip * 10 && x < (strip + 1) * 10), `a mote rises in every tenth of the width: none in ${strip * 10}% to ${strip * 10 + 10}%`);
  const firstMote = sky.firstElementChild;
  drawMotes(sky, 1610);
  assert(sky.firstElementChild === firstMote, "a small resize keeps the motes moving rather than starting them again");
});

test("the clouds are spread over the whole page, so no part of it is always without colour", () => inAppFrame(async (page) => {
  // The student (2026-11-19): "some spaces on the page are always devoid of the clouds". Checked at a phone's size and a
  // wide window's, at six moments along the clouds' loops: every ninth of the screen has a cloud over it.
  const frame = page.frameElement;
  const size = [frame.style.width, frame.style.height];
  try {
    for (const [width, height] of [[390, 420], [1600, 900]]) {
      frame.style.width = `${width}px`;
      frame.style.height = `${height}px`;
      await settle();
      const clouds = [...page.document.querySelectorAll(".sky-cloud")];
      assert(clouds.length >= 6, `enough clouds to cover the page: ${clouds.length}`);
      const animations = clouds.flatMap((cloud) => cloud.getAnimations());
      animations.forEach((animation) => animation.pause());
      for (const seconds of [0, 15, 30, 45, 60, 75]) {
        animations.forEach((animation) => { animation.currentTime = seconds * 1000; });
        const circles = clouds.map((cloud) => { const box = cloud.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2, r: Math.min(box.width, box.height) / 2 }; });
        for (let col = 0; col < 3; col += 1) for (let row = 0; row < 3; row += 1) {
          const [x, y] = [((col + 0.5) * width) / 3, ((row + 0.5) * height) / 3];
          assert(circles.some((c) => Math.hypot(c.x - x, c.y - y) < c.r), `${width}×${height}, ${seconds}s in: no cloud over the ${["top", "middle", "bottom"][row]} ${["left", "centre", "right"][col]}`);
        }
      }
      animations.forEach((animation) => animation.play());
    }
  } finally {
    [frame.style.width, frame.style.height] = size;
  }
}));

test("motes are scattered at random, with no slanted line, pattern or clump", () => {
  // The student (2026-11-19, with a screenshot): "The motes seem to be appearing in a uniform sort of diagonal line ...
  // I want the motes to appear with good random spread so that they don't end up in clumps or patterns." Their places
  // had followed the same order as their start times, which lines them up.
  for (const width of [375, 900, 1600, 2400]) {
    const sky = document.createElement("div");
    drawMotes(sky, width);
    const motes = [...sky.children].map((mote) => {
      const rise = parseFloat(mote.style.getPropertyValue("--rise"));
      const start = parseFloat(mote.style.getPropertyValue("--start"));
      return { x: parseFloat(mote.style.getPropertyValue("--x")) / 100, phase: (((-start / rise) % 1) + 1) % 1, rise };
    });
    const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const mx = mean(motes.map((m) => m.x));
    const mp = mean(motes.map((m) => m.phase));
    const cov = mean(motes.map((m) => (m.x - mx) * (m.phase - mp)));
    const spread = (values, m) => Math.sqrt(mean(values.map((value) => (value - m) ** 2)));
    const correlation = cov / (spread(motes.map((m) => m.x), mx) * spread(motes.map((m) => m.phase), mp));
    assert(Math.abs(correlation) < 0.3, `at ${width}px, how high a mote is has nothing to do with where across: correlation ${correlation.toFixed(2)}`);
    // Motes of one depth move at one speed, so two close together would travel as a clump the whole way.
    for (const a of motes) for (const b of motes) {
      if (a !== b && a.rise === b.rise) assert(Math.abs(a.x - b.x) > 0.03 || Math.abs(a.phase - b.phase) > 0.06, `at ${width}px, two motes travel together as a clump`);
    }
  }
});

test("the header has a drawn scene for the open tab, which changes with the tab", () => inAppFrame(async (page) => {
  const scene = () => page.document.querySelector(".masthead .masthead-scene");
  assert(scene()?.getAttribute("aria-hidden") === "true" && scene().querySelector("svg"), "a picture beside the title that screen readers skip");
  const seen = {};
  for (const [tab, id] of [["Coach me", "coach"], ["Method library", "library"], ["History", "history"], ["Practice", "practice"]]) {
    await clickText(page, ".tab", tab);
    assert(scene()?.dataset.scene === id, `${tab} shows its own scene: ${scene()?.dataset.scene}`);
    seen[id] = scene().innerHTML;
  }
  assert(new Set(Object.values(seen)).size === 4, "the four scenes are different pictures");
  const moving = [...scene().querySelectorAll("*")].filter((node) => page.getComputedStyle(node).animationName !== "none");
  assert(moving.length > 0, "something in the scene moves");
  for (const node of moving) assert(seconds(page.getComputedStyle(node).animationDuration) >= 6, `scene motion repeats slowly, with rests: ${page.getComputedStyle(node).animationDuration}`);
}));

test("every moving part of the illustrations moves only when the computer allows motion", () => inAppFrame(async (page) => {
  const outside = [];
  const walk = (rules, allowed) => {
    for (const rule of rules) {
      if (rule.cssRules && rule.conditionText !== undefined) walk(rule.cssRules, allowed || /prefers-reduced-motion:\s*no-preference/.test(rule.conditionText));
      else if (rule.selectorText && /\.sky|\.masthead-scene|\.ms-|\.animate-in|\.pstats-hero|\.pstats-ring|\.pstats-weeks|\.pstats-worst/.test(rule.selectorText) && rule.style.animationName && rule.style.animationName !== "none" && !allowed) outside.push(rule.selectorText);
    }
  };
  for (const sheet of page.document.styleSheets) {
    try { walk(sheet.cssRules, false); } catch { /* a font sheet from another site cannot be read, and holds no animations */ }
  }
  assert(outside.length === 0, `animations that would run even when motion is reduced: ${outside.join(", ")}`);
}));

// ---------- small motion when a screen opens (2026-11-19, step 2 of the visual refresh) ----------
// Numbers count up and bars grow in once, as a screen opens, never on later redraws (a filter change, a rename), and
// never when the computer asks for reduced motion. Counted numbers must end exactly on the real value.

test("a counting number passes through smaller values and ends exactly on the real one", () => {
  assert(countFrame("3h 20m", 0) === "0h 0m" && countFrame("3h 20m", 0.5) === "2h 10m" && countFrame("3h 20m", 1) === "3h 20m", `durations: ${countFrame("3h 20m", 0.5)}`);
  assert(countFrame("54%", 0.5) === "27%" && countFrame("54%", 1) === "54%", "percentages");
  assert(countFrame("—", 0.5) === "—", "text with no number is left alone");
});

test("History's totals count up to their real values once, as the tab opens, with the real value there for screen readers", () => withDemoHistory(() => inAppFrame(async (page) => {
  await clickText(page, ".tab", "History");
  const values = () => [...page.document.querySelectorAll(".stat-value")];
  assert(page.document.querySelector("main").classList.contains("animate-in"), "the screen plays its entrance");
  const counting = values().find((node) => node.classList.contains("counting"));
  assert(counting && /\d/.test(counting.dataset.count), "a number is counting up");
  const finals = values().map((node) => node.textContent);
  assert(finals.every((text) => !text.startsWith("0") || text === "0"), `while counting, each keeps its real value as its text, for screen readers: ${finals}`);
  await new Promise((resolve) => setTimeout(resolve, 1900));
  assert(values().every((node) => !node.classList.contains("counting") && !node.dataset.count), "each count lands and stops");
  assert(values().map((node) => node.textContent).join() === finals.join(), `on its real value: ${values().map((node) => node.textContent)}`);
  assert(!page.document.querySelector("main").classList.contains("animate-in"), "and the entrance is over");
})));

test("nothing counts or grows when the computer asks for reduced motion", () => {
  const box = document.createElement("div");
  box.innerHTML = '<p class="stat-value">3h 20m</p>';
  playEntrance(box, { reduced: true });
  assert(!box.classList.contains("animate-in") && box.querySelector(".stat-value").textContent === "3h 20m", "the screen shows as it is");
});
