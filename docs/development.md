# Developing Study Coach

The details for working on the code: running it, the tests, screenshots, the practice server, deploying, and where everything lives. For what the app is, see the [README](../README.md).

## Run it

The app is plain HTML, CSS and JavaScript modules, which browsers only load over HTTP, not by double-clicking the file. With Node installed (and `npm install` run once):

```bash
npm start
```

Then open <http://localhost:8123>. This server tells the browser not to keep old copies of the files, so a reload always shows the latest version; `python3 -m http.server` also works but lets the browser mix old and new files after a change, which can break the app until a hard reload.

## Test it

From the command line (needs Node and Google Chrome; run `npm install` once first):

```bash
npm test
```

It first runs the code checker (ESLint, settings in `eslint.config.js`), which reads every JavaScript file without running it and stops at names used but never defined, unused imports and unreachable code. Then it runs every test in headless Chrome, in a light and a dark colour scheme at the same time (about 3 seconds in all), prints any failures and exits with an error if there are any. While working on one part, name it to run only the tests whose names contain that word, then run everything before committing:

```bash
npm test -- pomodoro
```

To run one test file, name it: `npm test -- library.js` runs only `tests/library.js`, and `npm test -- pomodoro.js` finds `tests/adapt/pomodoro.js`. `npm test -- light` runs one scheme. Schemes, files and words can be combined (`npm test -- light quiz.js hint`). `npm run lint` runs only the code checker.

Or, with the server running, open <http://localhost:8123/tests.html>. It should say all tests passed.

## Screenshots

```bash
npm run snapshots
```

Saves every main screen (quiz, results, guided session, finish, library, the personalize dialog, History, a method page, the Practice tab empty and part-answered) in light and dark, at phone and desktop width, into `review-snapshots/now/`, with motion switched off. Open `review-snapshots/now/index.html` (or <http://localhost:8123/review-snapshots/now/index.html> with the server running) to look through them. To compare a change, run `npm run snapshots -- before` first, make the change, then `npm run snapshots`: the page shows each picture next to its before. Delete `review-snapshots/before/` when you are done comparing. The pictures are not committed.

To read the tailoring rules for a method (what each changes, before and after) open <http://localhost:8123/plans.html>. It is a reading aid for the rules and is not published with the app.

## Practice server (AI questions)

AI practice questions come from Google's Gemini (free tier) through a small server in `worker/`, which holds the Gemini key so it never reaches the browser. It runs on Cloudflare Workers once deployed; to run it on this computer:

1. Make a key at <https://aistudio.google.com/apikey> (no billing account, so it stays free).
2. Put it in `~/.config/study-coach/practice.env`, outside the project so no local server can hand it out and git never sees it, as one line: `GEMINI_API_KEY=your-key`.
3. Start the server (it listens on <http://127.0.0.1:8787>; the Practice tab on a local copy of the app uses it):

```bash
npm run practice-server
```

The model and the sites allowed to use the server are set in `worker/wrangler.toml`. Never paste the key into a Claude session: anything typed there is kept in the session’s history.

The live site uses the copy deployed on Cloudflare Workers (free plan) at <https://study-coach-practice.akonw.workers.dev>, set in `src/practice-client.js`. It was set up once with a free Cloudflare account, `npx wrangler login`, and the key stored as a Cloudflare secret straight from the file, so it never shows on screen (run this in your own terminal, not a Claude session):

```bash
grep '^GEMINI_API_KEY=' ~/.config/study-coach/practice.env | cut -d= -f2- | npx wrangler secret put GEMINI_API_KEY --config worker/wrangler.toml
```

After changing anything in `worker/` (or `src/practice.js`, which the server shares), put the new version online with:

```bash
npm run practice-deploy
```

## Deploy

The source lives on the `main` branch of <https://github.com/Akonwar1/study-coach>. The app is published with GitHub Pages from the same repo's `gh-pages` branch, which holds only the app's files, at <https://akonwar1.github.io/study-coach/>. After committing, run:

```bash
scripts/deploy.sh
```

It runs every test first and stops if one fails; otherwise it pushes `main` and updates `gh-pages` in one step. Each version is published in a folder of its own, `v/<commit>/`, with the top-level `index.html` pointing at it and the newest three kept (`scripts/site.mjs`), so a browser that kept an older page never mixes its files with new ones. `npm test` checks that build step without publishing anything.

## Layout

- `index.html`, `styles.css`: the page
- `src/app.js`: the question-by-question screens and results
- `src/questions.js`: the questions and their answer options
- `src/methods.js`: the study methods, which situations each fits, and the guided steps for the ones that have them
- `src/recommend.js`: scoring that turns answers into recommendations
- `src/history.js`: logging rules and stats for the History tab
- `src/history-view.js`: the History tab screen
- `src/library.js`: filtering for the method library tab
- `src/tailor.js`: adjusts a method’s guided steps to the chosen subject
- `src/visuals.js`: the step progress strip and the older diagrams still used on the method pages
- `src/scene-kit.js`, `src/scenes/`: the picture for every guided step (the shared shapes, then one file of scenes per method)
- `src/session.js`: guided-session logic (steps, timers, resume checks)
- `src/session-view.js`: the guided-session screen
- `src/storage.js`: saves the session in progress and finished sessions in the browser
- `src/method-pages.js`, `src/pages/`: the in-depth page content (history, evidence, sourced numbers), one file per method
- `src/evidence-strength.js`, `src/evidence-view.js`: the strength-of-evidence rubric, each method's scores and reasons, and the library panel and page section that show them
- `src/method-page.js`, `src/charts.js`, `src/glance.js`, `src/effect-size.js`: draw a method page, its bar charts, its "At a glance" cards and the "What do d and g mean?" box
- `src/plan.js`, `src/plan-view.js`, `src/personalize-view.js`: the plan a session follows (a method's steps adjusted to the student's answers), the “Your plan” preview and step notes, and the optional “Fit it to my situation” dialog
- `src/adapt/`, `src/adapt-kit.js`: each method's tailoring rules, one file per method, and the shared pieces they are written with
- `src/plan-review.js`, `plans.html`: reading aid for the rules (before and after, Keep / Rewrite / Cut); not published with the app
- `src/dom.js`: small helpers for building page elements
- `tests.html`: the test page; it only loads the test files and shows the results
- `tests/`: the tests, one file per part of the app (`quiz.js`, `results.js`, `session.js`, `library.js`, `history.js`, `method-pages.js`, `evidence.js`, …), the helpers they share in `tests/helpers.js`, and one file of rule cases per method in `tests/adapt/`. A new test file must be added to `TEST_FILES` in `tests.html`
- `scripts/run-tests.mjs`, `package.json`: the command-line test runner
- `eslint.config.js`: the code checker's settings
- `scripts/snapshots.mjs`: the screenshot script; `scripts/local-browser.mjs`: the local server and Chrome setup it shares with the test runner
- `docs/plan-archive.md`: older entries moved out of `PLAN.md`
- `scripts/deploy.sh`: pushes `main` and publishes the app to the `gh-pages` branch
- `src/practice.js`: AI practice questions: what a request may ask for, the prompt, and the check every AI reply must pass
- `src/practice-client.js`, `src/practice-view.js`: asking the practice server, and the Practice tab (form, questions, checking, saved in the browser)
- `worker/practice-server.js`, `worker/wrangler.toml`: the practice server that holds the Gemini key (not published with the app)
