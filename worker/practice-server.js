// The small server that holds the Gemini key, so the key never reaches the browser. It runs on Cloudflare Workers
// (free plan); `npm run practice-server` runs it on this computer. The app sends POST /practice with what the student
// asked for (and any older ideas on the topic to sort into categories) and gets back { set }, or POST /feedback with
// written answers to read and gets back { feedback }; each can instead be { error, message }, where `error` is one of
// the codes below. Each request is one Gemini request
// (two if the main model is busy and the backup is tried).
//
// The key is a secret: GEMINI_API_KEY in ~/.config/study-coach/practice.env on this computer (outside the project, so
// no local server can hand it out and git never sees it) and a Cloudflare secret once deployed. GEMINI_MODEL,
// GEMINI_FALLBACK_MODEL (tried when the main model is busy or down) and ALLOWED_ORIGINS are plain settings in
// worker/wrangler.toml.
//
// It uses Gemini's Interactions API, the one Google recommends for new work; its older generateContent API turned
// this key away with "no longer available to new users" (2026-11-12).
//
// Nothing the student typed is logged, and Gemini's own error text is never passed on, so a reply cannot leak the key.
import {
  buildFeedbackPrompt, buildPracticePrompt, cleanFeedbackRequest, cleanPracticeRequest, FEEDBACK_SCHEMA, PRACTICE_SCHEMA, validateFeedback, validatePracticeSet,
} from "../src/practice.js";

// What each address does: how to check the request, build the prompt, the reply's shape, and how to check the reply
// (which returns { ok, ...result }; `result` names the field sent back to the app).
const TASKS = {
  "/practice": { clean: cleanPracticeRequest, prompt: buildPracticePrompt, schema: PRACTICE_SCHEMA, check: validatePracticeSet, result: "set" },
  "/feedback": { clean: cleanFeedbackRequest, prompt: buildFeedbackPrompt, schema: FEEDBACK_SCHEMA, check: validateFeedback, result: "feedback" },};

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
// How long to wait for each model. The free tier can stall when demand is high (the main model once took two
// minutes and still failed, while the backup answered in 3 seconds), so the main model gets less time when there is
// a backup to turn to. Waiting costs nothing on Cloudflare, which only counts the server's own work.
const MAIN_TIMEOUT_MS = 40_000;
const LAST_TIMEOUT_MS = 90_000;
// Any page served from this computer may call the server, so the app works while it is being built and tested.
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const MESSAGES = {
  "server-not-set-up": "The practice server has no Gemini key yet, so it cannot make questions.",
  busy: "The free AI limit is used up for the moment. Wait a minute and try again; if it keeps happening, the daily limit is reached and it resets tomorrow.",
  "ai-unavailable": "The AI could not be reached. Check your internet connection and try again in a moment.",
  "ai-rejected": "The AI service turned the request down. The server's key or settings may need fixing.",
  "bad-ai-output": "The AI's answer could not be used. Try again, or change what you asked for a little.",
};

function corsHeaders(origin) {
  return origin
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" }
    : {};
}

const json = (body, status, origin) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...corsHeaders(origin) } });
const failure = (error, status, origin, message = MESSAGES[error]) => json({ error, message }, status, origin);

/** The page's origin if it may use the server, else null. */
function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  const listed = (env.ALLOWED_ORIGINS ?? "").split(",").map((entry) => entry.trim()).filter(Boolean);
  return listed.includes(origin) || LOCAL_ORIGIN.test(origin) ? origin : null;
}

/**
 * The JSON text of a finished Gemini reply: the text of its last "model_output" step, skipping its "thought" steps
 * (its private reasoning). "" if the reply is unfinished (cut off, failed) or has no output.
 */
function replyText(data) {
  if (data?.status !== "completed") return "";
  const outputs = (data.steps ?? []).filter((step) => step.type === "model_output");
  const content = outputs.at(-1)?.content ?? [];
  return content.filter((part) => part.type === "text" && typeof part.text === "string").map((part) => part.text).join("");
}

/** Asks one Gemini model to do `task` for `request`. Returns { value } (the checked reply) or { error }. */
async function askModel(model, timeoutMs, task, request, env, callModel) {
  const { system, user } = task.prompt(request);
  const body = {
    model,
    system_instruction: system,
    input: user,
    response_format: { type: "text", mime_type: "application/json", schema: task.schema },
    store: false, // ask Google not to keep the conversation on its side; each request stands alone
  };
  let response;
  try {
    response = await callModel(GEMINI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { error: "ai-unavailable" };
  }
  if (response.status === 429) return { error: "busy" };
  if (response.status >= 500) return { error: "ai-unavailable" };
  if (!response.ok) {
    console.log(`Gemini refused the request with status ${response.status}`); // shows in `wrangler tail`; no student text
    return { error: "ai-rejected" };
  }
  try {
    const result = task.check(JSON.parse(replyText(await response.json())), request);
    return result.ok ? { value: result[task.result] } : { error: "bad-ai-output" };
  } catch {
    return { error: "bad-ai-output" };
  }
}

/**
 * Asks the main model, then the backup if the main one was busy or down. A refused request or an unusable answer is
 * not retried: the backup would be refused too, and a retry would only double the wait (and the AI use).
 */
async function askGemini(task, request, env, callModel) {
  const models = [env.GEMINI_MODEL, env.GEMINI_FALLBACK_MODEL].filter(Boolean);
  let result;
  for (const [index, model] of models.entries()) {
    const started = Date.now();
    result = await askModel(model, index === models.length - 1 ? LAST_TIMEOUT_MS : MAIN_TIMEOUT_MS, task, request, env, callModel);
    // Shows in `wrangler tail` and the local server's output: the model and the outcome only, never the student's text.
    console.log(`${task.result} from ${model}: ${result.error ?? "ok"} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    if (result.error !== "busy" && result.error !== "ai-unavailable") return result;
  }
  return result;
}

/**
 * Handles one request to the server. `callModel` is the function that reaches Gemini: the real `fetch` when deployed,
 * and a stand-in in the tests.
 */
export async function handlePracticeRequest(request, env, callModel = fetch) {
  const { pathname } = new URL(request.url);
  const origin = allowedOrigin(request, env);
  if (request.method === "GET" && pathname === "/") {
    return new Response("The Study Coach practice server is running.", { headers: { "Content-Type": "text/plain" } });
  }
  const task = TASKS[pathname];
  if (!task) return failure("not-found", 404, origin, "There is nothing at this address.");
  if (request.headers.get("Origin") && !origin) return failure("not-allowed", 403, null, "This server only answers the Study Coach app.");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (request.method !== "POST") return failure("not-found", 405, origin, "Send requests with POST.");
  if (!env.GEMINI_API_KEY) return failure("server-not-set-up", 500, origin);

  let raw;
  try {
    raw = await request.json();
  } catch {
    return failure("bad-request", 400, origin, "The request could not be read.");
  }
  const cleaned = task.clean(raw);
  if (!cleaned.ok) return failure("bad-request", 400, origin, cleaned.error);

  const { value, error } = await askGemini(task, cleaned.request, env, callModel);
  if (error) return failure(error, { busy: 429, "ai-unavailable": 503 }[error] ?? 502, origin);
  return json({ [task.result]: value }, 200, origin);
}

export default { fetch: (request, env) => handlePracticeRequest(request, env) };
