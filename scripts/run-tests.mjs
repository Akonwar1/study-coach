// Runs tests.html in headless Chrome, in a light and a dark colour scheme at the same time, and reports every failure.
// Usage: npm test                    (every test, both schemes)
//        npm test -- light           (one scheme)
//        npm test -- pomodoro quiz   (only tests whose names contain one of the words)
//        npm test -- library.js      (only the tests in tests/library.js; pomodoro.js finds tests/adapt/pomodoro.js)
//        Schemes, files and words can be combined: npm test -- light quiz.js hint
// It serves the project itself (see local-browser.mjs), so no other server is needed. Exits with 1 if any test fails,
// so a script or a session can rely on it.
import { launchChrome, serveProject } from "./local-browser.mjs";
/* global document -- only inside page.waitForFunction and page.evaluate, whose callbacks run in the test page, not in Node */

const SCHEMES = ["light", "dark"];
const TIMEOUT_MS = 180_000;

const args = process.argv.slice(2);
const requested = args.filter((arg) => SCHEMES.includes(arg));
const schemes = requested.length > 0 ? requested : SCHEMES;
const files = args.filter((arg) => arg.endsWith(".js"));
const words = args.filter((arg) => !SCHEMES.includes(arg) && !arg.endsWith(".js"));
const params = [...files.map((file) => `file=${encodeURIComponent(file)}`), ...words.map((word) => `only=${encodeURIComponent(word)}`)];
const query = params.length > 0 ? `?${params.join("&")}` : "";

const { origin, close: closeServer } = await serveProject();

/**
 * Runs every chosen test in one colour scheme and returns its report. Schemes run side by side, each in its own
 * browser context, because the tests save sessions in localStorage and two tabs of one context would share it.
 */
async function runScheme(scheme) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const pageErrors = [];
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
  // Dark is the app's default whatever the computer prefers (2026-11-19), so the light run also chooses light mode the
  // way a person would, once, as the tests page opens; tests that change it put it back.
  if (scheme === "light") {
    await page.evaluateOnNewDocument(() => {
      if (globalThis === globalThis.top) globalThis.localStorage.setItem("studyCoach.theme", JSON.stringify("light")); // in the page, not Node
    });
  }
  page.on("pageerror", (error) => pageErrors.push(error.message));
  try {
    await page.goto(`${origin}/tests.html${query}`);
    await page.waitForFunction(() => document.getElementById("summary")?.textContent, { timeout: TIMEOUT_MS });
    const report = await page.evaluate(() => ({
      summary: document.getElementById("summary").textContent,
      failed: Number(document.getElementById("summary").dataset.failures ?? 1),
      failures: [...document.querySelectorAll("li.fail")].map((item) => item.textContent),
    }));
    return { scheme, ...report, pageErrors };
  } finally {
    await context.close();
  }
}

const browser = await launchChrome();
let failed = 0;
try {
  for (const { scheme, summary, failed: count, failures, pageErrors } of await Promise.all(schemes.map(runScheme))) {
    console.log(`${scheme}: ${summary}`);
    for (const failure of failures) console.log(`  ${failure}`);
    for (const message of pageErrors) console.error(`  page error: ${message}`);
    failed += count;
  }
} finally {
  await browser.close();
  closeServer();
}
process.exit(failed === 0 ? 0 : 1);
