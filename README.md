# Study Coach

Study Coach helps you decide how to study. You answer a few questions about what you're studying, how long you have and what's getting in your way, and it recommends a study method backed by research, then walks you through it step by step with a timer for each step. I built it for my own studying, and it works for any student who wants a plan instead of a blank page.

![The Method library in Study Coach: filters for what you are studying, what is getting in your way and the time left, above cards for Active Recall, Spaced Repetition and Dual Coding, each with a strength-of-evidence rating.](docs/screenshot.webp)

## Try it

Open <https://akonwar1.github.io/study-coach/> in any browser. Nothing to install or sign up for; everything you do is saved in your own browser.

- **Coach me:** answer the questions and get a top recommendation and a runner-up, fitted to your answers.
- **Method library:** all 13 methods, with filters, a rating of how well each is proven, and a page per method on the research behind it.
- **History:** the sessions you've finished, with a weekly goal, a streak and charts.
- **Practice:** AI-written practice questions on any topic, with feedback on your answers. The first set can take up to a minute.

## Run it from the code

You need [Node.js](https://nodejs.org). For the tests, you also need Google Chrome.

```bash
npm install
npm start
```

Then open <http://localhost:8123>. Run the tests with `npm test`.

Everything works locally except Practice, which needs its own practice server and a free Gemini API key. [docs/development.md](docs/development.md) explains how to set that up, plus the tests, deploying and how the code is laid out.

## Built with

- Plain HTML, CSS and JavaScript modules, with no framework and no build step
- Google's Gemini for the practice questions, through a small server on Cloudflare Workers that keeps the API key out of the browser
- ESLint, and browser tests run in headless Chrome with Puppeteer
- Hosted on GitHub Pages

## How it was made

I built Study Coach by directing [Claude Code](https://claude.com/claude-code): I decided what to build, tried each change in the app and said what to keep or redo, and Claude Code wrote the code and tests. `PLAN.md` records what was built and the decisions behind it.
