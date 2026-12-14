// The code checker's settings. `npm run lint` checks every JavaScript file without running it, and `npm test` runs it
// before the browser tests, so a name used but never defined, an unused import or unreachable code is caught at once.
import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["**/.wrangler/", "node_modules/", "papers/", "review-snapshots/", ".claude/", ".claude-sessions/"] },
  js.configs.recommended,
  {
    // `const { adjustedFor, ...content } = step` is the usual way to copy something without one field, so the field left
    // out is not an unused variable.
    rules: { "no-unused-vars": ["error", { ignoreRestSiblings: true }] },
  },
  {
    files: ["src/**/*.js", "tests/**/*.js", "worker/**/*.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: globals.browser },
  },
  {
    files: ["scripts/**/*.mjs", "eslint.config.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: globals.node },
  },
];
