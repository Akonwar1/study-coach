// Builds the published copy of the app into a checkout of the gh-pages branch, for scripts/deploy.sh:
//   node scripts/site.mjs <site checkout> <version> <site url>
// Each version's files go in a folder of their own, v/<version>/ (the version is the commit id), and index.html at the
// top points at that folder. GitHub Pages lets browsers keep files for 10 minutes, so with one fixed address per file a
// browser could mix kept old files with new ones after a deploy and break the app (PLAN.md, Problems, 2026-11-15). Now
// a page a browser kept still loads its own version's files, which stay until KEEP_VERSIONS newer deploys replace them.
// Checked by scripts/check-site.mjs.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const KEEP_VERSIONS = 3;
const LIST = "versions.txt"; // in v/: the versions kept, oldest first

/** Copies the app from the project folder `from` into the site checkout `to` as version `version`. */
export function buildSite({ from, to, version, siteUrl }) {
  if (!/^[0-9a-f]{7,40}$/.test(version)) throw new Error(`Not a commit id: ${version}`);
  // Everything at the top but the site repo's own git folder and the kept versions is rebuilt.
  for (const name of readdirSync(to)) if (name !== ".git" && name !== "v") rmSync(join(to, name), { recursive: true, force: true });

  const folder = join(to, "v", version);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  cpSync(join(from, "styles.css"), join(folder, "styles.css"));
  cpSync(join(from, "src"), join(folder, "src"), { recursive: true });

  const page = readFileSync(join(from, "index.html"), "utf8");
  const pointed = page.replace('href="styles.css"', `href="v/${version}/styles.css"`).replace('src="src/app.js"', `src="v/${version}/src/app.js"`);
  if (!pointed.includes(`v/${version}/styles.css`) || !pointed.includes(`v/${version}/src/app.js`)) {
    throw new Error("index.html no longer loads styles.css and src/app.js the way this script expects; update scripts/site.mjs.");
  }
  writeFileSync(join(to, "index.html"), pointed);
  writeFileSync(join(to, "README.md"), `# Study Coach

Answer a few quick questions and get the study method that fits, then be walked through it step by step with timers.

Try it: ${siteUrl}

This gh-pages branch is only the published copy of the app. The source, tests and planning notes are on the main branch. Each published version is in \`v/\`, named by its commit.
`);

  // Keep this version and the newest before it; older ones go.
  const listFile = join(to, "v", LIST);
  const listed = existsSync(listFile) ? readFileSync(listFile, "utf8").split("\n").filter(Boolean) : [];
  const kept = [...listed.filter((name) => name !== version), version].slice(-KEEP_VERSIONS);
  for (const name of readdirSync(join(to, "v"))) if (name !== LIST && !kept.includes(name)) rmSync(join(to, "v", name), { recursive: true, force: true });
  writeFileSync(listFile, `${kept.join("\n")}\n`);
  return { kept };
}

// Run from the command line by scripts/deploy.sh.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [to, version, siteUrl] = process.argv.slice(2);
  const { kept } = buildSite({ from: join(dirname(fileURLToPath(import.meta.url)), ".."), to, version, siteUrl });
  console.log(`Built version ${version}; versions kept: ${kept.join(", ")}`);
}
