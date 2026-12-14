# AI options for Study Coach (research, 2026-11-10)

Nothing here is built. The student asked for this to come before any AI code, to settle how much the AI should do and what is feasible to run.

Prices and limits below come from third-party sites found by web search, not from the providers' own pages, and several disagree. Re-check on the provider's page before choosing.

## What the app has today
- Static site on GitHub Pages: no server, so nowhere to hide an API key. All data is in the browser (`src/storage.js`).
- Plans are plain data checked by `validatePlan` (`src/plan.js`), and the rules-based plan can be the fallback.
- The app never takes the student's own material; AI practice problems fit best with some.

## Option A: small hosted model behind a tiny server (for example a Cloudflare Worker holding the key)
- Models: Claude Haiku 5.5 (reported about $0.10 in / $0.50 out per million tokens for prompts under 100K tokens), Gemini Flash-Lite, others.
- For: best quality per cost; same code works for problems, checking answers, and plans; works on any phone.
- Against: a server to write and deploy; a key and a spending limit to manage; needs internet; study text goes to a third party; anyone with the link can call it unless limited.

## Option B: free-tier hosted model (Gemini Flash-Lite free tier, Cloudflare Workers AI free pool)
- Cloudflare: 10,000 free "neurons" a day shared across models (an estimate in one blog: roughly 15 to 25 responses a day); needs a Worker.
- Gemini: free tier reported for Flash-Lite, but limits conflict between sources, and free-tier prompts may be used to improve Google products (not confirmed on Google's page).
- For: no cost while small. Against: tight or changing limits, privacy terms, quality of small free models for maths or code problems unknown, still needs a server for the key.

## Option C: model runs in the browser (WebLLM / Transformers.js, WebGPU)
- For: no key, no server, no cost, nothing leaves the device, works with the current static hosting.
- Against: a download of roughly 0.3 to 2 GB the first time; slow, hot or not at all on many phones (WebLLM itself advises against mobile); Safari WebGPU support reported only on version 26 and sources conflict; smallest models write weaker problems and answer keys.

## Option D: the student supplies their own key
- For: no server cost to the author. Against: a classmate trying the app must already have a key; the key lives in their browser; bad first-time experience.

## Option E: no live model; AI-written content prepared ahead
- Generate problems once offline and ship them as data. For: free, instant, offline, checkable by tests. Against: not tailored to the student's own material, which is the point.

## What this leaves to decide (student's call)
- How far the AI goes: only practice problems, or also checking answers, or writing plans.
- Whether a classmate must be able to try it from a link (rules out C on weak phones and D).
- Whether study text may leave the device.
- A monthly cost the student is willing to carry, including zero.
