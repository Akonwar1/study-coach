// Shared by the command-line scripts that drive the app in headless Chrome (run-tests.mjs, snapshots.mjs): a small
// server for the project's own files, so no other server is needed, and Chrome found in its usual place.
// Set CHROME_PATH to use another install.
import { createReadStream, existsSync, statSync } from "node:fs";
import http from "node:http";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const CHROME_PATHS = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };

/** Starts headless Chrome, or exits with a message saying how to point the script at it. */
export async function launchChrome() {
  const chrome = CHROME_PATHS.find((path) => existsSync(path));
  if (!chrome) {
    console.error("Could not find Chrome. Install it, or set CHROME_PATH to its executable.");
    process.exit(2);
  }
  return puppeteer.launch({ executablePath: chrome, headless: true });
}

/**
 * Serves the project's files on `port` (a free one if 0); resolves to the address and a function that stops the server.
 * Every file is sent with "no-store", so a browser never mixes today's files with older copies it kept; Python's
 * http.server let it, and a half-updated app once lost every question's topic and then failed to load (2026-11-15).
 */
export async function serveProject({ port = 0 } = {}) {
  const server = http.createServer((request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, "http://localhost").pathname));
    const file = join(root, path.endsWith("/") ? `${path}index.html` : path);
    if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end("Not found");
      return;
    }
    response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    createReadStream(file).pipe(response);
  });
  await new Promise((done, fail) => { server.once("error", fail); server.listen(port, "127.0.0.1", done); });
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
