# Study Coach

## The App

- **Vision:** Study Coach asks a few questions about what the user is studying and what is getting in their way, then recommends a study method with steps and walks them through it. It grew out of an earlier "Study Index" prototype. The owner built it for their own use.
- **Platform and stack:** Web app, plain HTML/CSS/JS modules, no build step. AI practice questions come from a small Cloudflare Workers server in `worker/` that holds the Gemini key.
- **Hosting:** the public repo `Akonwar1/study-coach`: the source is on `main`, and GitHub Pages serves the app from the `gh-pages` branch (<https://akonwar1.github.io/study-coach/>).
- **Current work:** see **Next** in `PLAN.md`.

## Running and testing

- `npm install` once, then `npm start` serves the app at <http://localhost:8123>.
- `npm run practice-server` runs the practice server on port 8787 (key in `~/.config/study-coach/practice.env`, outside the project).
- `npm test` runs the code checker, then every test in headless Chrome in light and dark. `npm test -- <word or file>` runs a subset; run everything before committing.
- `npm run snapshots` saves screenshots of every main screen to `review-snapshots/now/`.
- `scripts/deploy.sh` runs the tests, pushes `main` and publishes the app to `gh-pages`.
- `docs/development.md` has the details.

## Keeping PLAN.md

`PLAN.md` is the project's running plan and history, and you keep it, not the owner. Read it at the start of every session. Update it whenever something below changes, and always before committing at the end of a session, so a reader who never saw the conversation can follow the project from it. (Older entries call the owner "the student".)

- **The app:** what it does, who it is for, and why the owner wants it.
- **Done:** features that work, newest last, one line each.
- **Next:** what the owner wants to build next, in order.
- **Decisions:** each significant choice (platform, framework, data storage, a design change, a feature dropped) with the reason and the alternatives considered. Record the owner's reasoning in their terms, not only yours.
- **Problems:** bugs or obstacles that took real effort, what caused them, and how they were resolved.

Keep entries short and dated. Do not invent progress or reasons the owner did not give; if a reason is unclear, ask.

## Owner Preferences

- **Collaboration style:** Conversational: you do most of the coding, the owner guides direction and reviews results.
- **Who reads the code:** The code is for Claude only; the owner judges the app by using it, not by reading code. Report work by what the owner will see or what changed in how the app behaves, and name files only when the owner needs one (a page to open). Keep the code clear, small and commented for later Claude sessions, and keep the tests, code checker and snapshots strong, since they are the code's only review. Still explain key decisions now and then in plain terms (how data is stored, what an AI can see), never as code to read. (2026-11-12)
- **Viewing local changes:** Whenever you change the app locally, make sure the local server is running and end your reply with the link to open (http://localhost:8123 unless another port is in use), plus the page or tab to click and what to look for. If the server is not running, start it yourself. Also keep the local practice server running (`npm run practice-server`, port 8787, in the background), because the app on localhost asks it, not the live one, for practice questions; without it Practice says “Couldn't reach the practice server” (2026-12-02).
- **Design tools:** When designing or restyling any part of the app, look through the design plugins, skills and resources the owner has installed (for example the impeccable, frontend-design and ui-ux-pro-max skills) and use the ones that help (2026-12-02).

## Standing corrections

- Every time the app is published, also push the source (`main`) to GitHub so the two stay in step; `scripts/deploy.sh` does both.
- For every new feature, write a test first that fails, then build until it passes. For every problem the owner reports, add a test for it, and change those tests as your understanding of their goals changes. Build one planned step at a time and let the owner review it before starting the next.
- Never say a study method has little or no research evidence without searching for it first, including the method's own field's name for it (for example “shadowing” for Immersion Mimicry). The owner's study methods are not limited to the original research-backed set, and a guess presented as a finding was already caught once. Read primary sources before using a figure, and say plainly which parts were checked and which were not.
- Every new screen, panel or element must fit the app's overall theme (the colour-coded index-tab look: one hue and icon per part of the user's situation, the purple-to-amber gradient, the shared type and spacing in `styles.css`). It should not be a copy of an existing element, but it must clearly belong with them. Check it in light and dark.
- Tailoring rules for a method (`src/adapt/<method-id>.js`) follow the workflow and policy in `src/adapt/index.js`: show the owner a one-line-per-rule outline first and write the wording only after they approve it; write each rule's case in `tests/adapt/<method-id>.js` first and watch it fail; let the owner read the finished rules in `plans.html`; run `npm test` (both colour schemes) before saying it is done. The policy is Claude's draft that the owner agreed to by asking for all the speed-ups, not wording they have read, so change it when they say so. From batch two on (2026-11-01) the owner said: every rule must be meaningful and have a reason, and a rule line that meets that and fits the app's goals needs no approval, so Claude may add such lines to an approved outline and go ahead; the outline is still shown, and the owner still reads every finished rule in `plans.html`. Rules that fail the test (nothing real changes, no reason the owner could be given, a new research claim) are dropped or flagged, not written.
- Changes the owner cannot see in the app (tests, tooling, scripts, `PLAN.md`, the README) may be committed and pushed without asking, once `npm test` passes; say afterwards what was committed. Anything that changes what the app shows or does still waits for the owner to try it before it is committed, and deploying (`scripts/deploy.sh`) still waits for their go-ahead. (2026-11-12)

## Working conventions

- **Finishing a feature:** Check what you can yourself, then name one specific thing for the owner to try in the running app and ask what happened. A feature is not done, in `PLAN.md` or in a commit message, until they have tried it, unless they say to skip it.
- **When something is wrong:** If the owner reports a cause, first ask what they saw: what they did, what they expected, and what happened instead.
- **Choices they did not ask for:** say so in a sentence so they can overrule it.
- **Git:** Commit when something works and push right away. At the end of a session, update `PLAN.md`, commit and push, even if something is unfinished, and say what is unfinished. Never force-push, rewrite history or delete branches, and never commit secrets (`.env` files, keys, tokens) or build output.
- **Code quality:** Standard formatting, no linter warnings (fix the cause, do not suppress), descriptive names, no dead code or `TODO`s, small commits whose messages say why.
- **Testing:** Run `npm test` before committing. Test what users see, add a regression test for every bug, and never fake coverage.
- **Usability:** Handle loading, empty, populated and error states; give visible feedback for every action; keep text readable and controls easy to hit at phone and desktop widths.
- **Security:** No secrets in source code, validate input, HTTPS only, no sensitive data in logs.
