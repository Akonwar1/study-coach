#!/bin/bash
# Runs every test, pushes the source (main branch), then publishes the committed app to the gh-pages branch, which
# GitHub Pages serves. Both are in the Akonwar1/study-coach repo, so the two stay in step.
# Usage: scripts/deploy.sh   (commit your changes first; nothing is pushed or published if a test fails)
set -euo pipefail

SITE_REPO="Akonwar1/study-coach"
SITE_BRANCH="gh-pages"
SITE_URL="https://akonwar1.github.io/study-coach/"

cd "$(dirname "$0")/.."

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "You have uncommitted changes. Commit them first so the source and the site match." >&2
  exit 1
fi

echo "Running the tests (both colour schemes)..."
if ! npm test --silent; then
  echo "A test failed, so nothing was pushed or published. Fix it, commit, and run this again." >&2
  exit 1
fi

echo "Pushing the source (main branch)..."
git push

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

echo "Updating the public site..."
git clone --quiet --branch "$SITE_BRANCH" --single-branch "https://github.com/${SITE_REPO}.git" "$work"
# Each version goes in a folder of its own (v/<commit>/) so browsers never mix old and new files; see scripts/site.mjs.
node scripts/site.mjs "$work" "$(git rev-parse --short=12 HEAD)" "$SITE_URL"

cd "$work"
git add -A
if git diff --cached --quiet; then
  echo "Site already up to date."
else
  git commit --quiet -m "$(git -C "$OLDPWD" log -1 --format=%s)"
  git push --quiet
  echo "Site updated."
fi
echo "Live at ${SITE_URL} (changes can take a minute to appear)."
