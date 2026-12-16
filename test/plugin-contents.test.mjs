// Everything in the plugin directory is copied to every user's machine, and the
// Claude plugin directory refuses a lockfile beside a package manager's settings
// file. Only what the plugin uses at runtime belongs there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PLUGIN_DIR } from "../scripts/plugin-paths.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

const RUNTIME = [
  /^\.claude-plugin\/plugin\.json$/,
  /^\.mcp\.json$/,
  /^LICENSE$/,
  /^README\.md$/,
  /^package\.json$/,
  /^package-lock\.json$/,
  /^assets\/[^/]+\.svg$/,
  /^scripts\/start-axe-mcp-server\.sh$/,
  /^skills\/[^/]+\/SKILL\.md$/,
  /^skills\/[^/]+\/references\/[^/]+\.md$/,
];

test("the plugin directory holds only files the plugin uses at runtime", () => {
  const files = execFileSync("git", ["ls-files", "--", PLUGIN_DIR], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean)
    .map((file) => file.slice(PLUGIN_DIR.length + 1));
  assert.ok(files.includes(".claude-plugin/plugin.json"));
  assert.deepEqual(
    files.filter((file) => !RUNTIME.some((pattern) => pattern.test(file))),
    [],
  );
});

test("the plugin ships the repository's license", () => {
  assert.equal(
    readFileSync(join(root, PLUGIN_DIR, "LICENSE"), "utf8"),
    readFileSync(join(root, "LICENSE"), "utf8"),
  );
});
