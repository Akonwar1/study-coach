// Checks scripts/site.mjs, the step of scripts/deploy.sh that builds the published copy of the app, without publishing
// anything: it builds into a throwaway folder that stands in for the site repo's checkout. Run by `npm test`.
// Why (2026-11-19): GitHub Pages lets browsers keep files for 10 minutes, so after a deploy a browser could mix kept old
// files with new ones and break the app (PLAN.md, Problems, 2026-11-15). Each version now lives in a folder of its own.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSite, KEEP_VERSIONS } from "./site.mjs";

const project = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = mkdtempSync(join(tmpdir(), "study-coach-site-"));
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

try {
  // The site repo as it was before versioned folders: the app's files at the top level, plus its git folder.
  mkdirSync(join(site, ".git"));
  writeFileSync(join(site, ".git", "HEAD"), "ref: refs/heads/main\n");
  mkdirSync(join(site, "src"));
  writeFileSync(join(site, "src", "app.js"), "old");
  writeFileSync(join(site, "styles.css"), "old");

  buildSite({ from: project, to: site, version: "aaaaaaa1", siteUrl: "https://example.test/" });
  const page = readFileSync(join(site, "index.html"), "utf8");
  check(page.includes('href="v/aaaaaaa1/styles.css"') && page.includes('src="v/aaaaaaa1/src/app.js"'), "the page points at this version's folder");
  const references = [...page.matchAll(/(?:href|src)="([^"#:]+)"/g)].map(([, path]) => path);
  check(references.length >= 2 && references.every((path) => existsSync(join(site, path))), `every file the page names exists: ${references}`);
  check(existsSync(join(site, "v", "aaaaaaa1", "src", "practice-view.js")), "every app file is in the version's folder");
  check(!existsSync(join(site, "src")) && !existsSync(join(site, "styles.css")), "the old top-level copies are gone");
  check(existsSync(join(site, ".git", "HEAD")), "the site repo's git folder is left alone");
  const readme = readFileSync(join(site, "README.md"), "utf8");
  check(readme.includes("https://example.test/"), "the README links to the site");
  check(readme.includes("main branch") && !readme.includes("private"), "the README sends readers to the source on the main branch");

  for (const version of ["bbbbbbb2", "ccccccc3", "ddddddd4"]) buildSite({ from: project, to: site, version, siteUrl: "https://example.test/" });
  const kept = readdirSync(join(site, "v")).filter((name) => !name.includes("."));
  check(kept.sort().join() === "bbbbbbb2,ccccccc3,ddddddd4" && kept.length === KEEP_VERSIONS, `the newest ${KEEP_VERSIONS} versions are kept, for pages a browser kept: ${kept}`);
  check(readFileSync(join(site, "index.html"), "utf8").includes("v/ddddddd4/"), "the page points at the newest");

  buildSite({ from: project, to: site, version: "ccccccc3", siteUrl: "https://example.test/" });
  check(readFileSync(join(site, "index.html"), "utf8").includes("v/ccccccc3/") && readdirSync(join(site, "v")).includes("ddddddd4"), "publishing a version again points back at it and drops nothing newer");

  let refused = false;
  try { buildSite({ from: project, to: site, version: "../oops", siteUrl: "https://example.test/" }); } catch { refused = true; }
  check(refused, "a version that is not a commit id is refused");
} finally {
  rmSync(site, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`site build: ${failures.length} check(s) failed\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log("site build: all checks passed");
