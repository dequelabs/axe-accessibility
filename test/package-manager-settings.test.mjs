// The repository root is the plugin root, and the Claude plugin directory won't
// check a plugin's package-lock.json while a package manager settings file is
// beside it (see #70).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

test("no package manager settings file sits beside the lockfile", () => {
  assert.deepEqual(
    [
      ".npmrc",
      ".yarnrc",
      ".yarnrc.yml",
      "pnpm-workspace.yaml",
      "bunfig.toml",
    ].filter((name) => existsSync(join(root, name))),
    [],
  );
});
