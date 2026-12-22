import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

test("npm refuses to install the repository's dependencies", () => {
  const dir = mkdtempSync(join(tmpdir(), "package-manager-"));
  copyFileSync(
    fileURLToPath(new URL("../package.json", import.meta.url)),
    join(dir, "package.json"),
  );
  writeFileSync(join(dir, "user.npmrc"), "");

  const result = spawnSync(
    "npm",
    ["install", "--dry-run", "--ignore-scripts", "--userconfig", "user.npmrc"],
    { cwd: dir, encoding: "utf8", shell: process.platform === "win32" },
  );

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /EBADDEVENGINES/);
  assert.match(result.stderr, /pnpm/);
});
