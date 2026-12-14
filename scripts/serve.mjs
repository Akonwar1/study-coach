// Runs the app on this computer for trying it out: npm start, then open http://localhost:8123 (or PORT=9000 npm start).
// Uses the same server as the tests, which tells the browser not to keep old copies of the files, so a reload always
// shows the latest version. Only this computer can reach it.
import { serveProject } from "./local-browser.mjs";

const port = Number(process.env.PORT ?? 8123);
try {
  await serveProject({ port });
  console.log(`Study Coach is running at http://localhost:${port} (Ctrl+C to stop).`);
} catch (error) {
  console.error(error.code === "EADDRINUSE" ? `Port ${port} is already in use. Stop whatever is using it, or run PORT=9000 npm start.` : error.message);
  process.exit(1);
}
