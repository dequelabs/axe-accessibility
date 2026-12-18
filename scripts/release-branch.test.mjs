import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  commitRelease,
  completeLock,
  copyRuntimeFiles,
  pluginPackage,
  verifyBuild,
} from "./release-branch.mjs";

function git(dir, ...args) {
  return execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
}

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "release-branch-"));
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "test@example.test");
  git(dir, "config", "user.name", "test");
  return dir;
}

function write(dir, files) {
  for (const [file, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), contents);
  }
}

function listFiles(dir) {
  return execFileSync("find", [".", "-type", "f"], {
    cwd: dir,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean)
    .map((file) => file.slice(2))
    .sort();
}

test("copies only the plugin's runtime files", () => {
  const root = repo();
  write(root, {
    ".claude-plugin/plugin.json": "{}",
    ".claude-plugin/marketplace.json": "{}",
    ".mcp.json": "{}",
    ".npmrc": "engine-strict=true\n",
    "AGENTS.md": "",
    LICENSE: "MIT",
    "README.md": "# Plugin",
    "assets/icon.svg": "<svg/>",
    "package.json": "{}",
    "pnpm-lock.yaml": "",
    "scripts/check-versions.mjs": "",
    "scripts/start-axe-mcp-server.sh": "#!/bin/sh\n",
    "skills/mcp-usage/SKILL.md": "",
    "skills/mcp-usage/references/field-mapping.md": "",
    "test/contract.test.mjs": "",
  });
  chmodSync(join(root, "scripts/start-axe-mcp-server.sh"), 0o755);
  git(root, "add", "-A");
  write(root, { "skills/untracked/SKILL.md": "" });
  const out = mkdtempSync(join(tmpdir(), "release-out-"));

  copyRuntimeFiles(root, out);

  assert.deepEqual(listFiles(out), [
    ".claude-plugin/plugin.json",
    ".mcp.json",
    "LICENSE",
    "README.md",
    "assets/icon.svg",
    "scripts/start-axe-mcp-server.sh",
    "skills/mcp-usage/SKILL.md",
    "skills/mcp-usage/references/field-mapping.md",
  ]);
  assert.equal(
    statSync(join(out, "scripts/start-axe-mcp-server.sh")).mode & 0o111,
    0o111,
  );
});

test("the plugin's package.json holds only its runtime dependencies", () => {
  assert.deepEqual(
    pluginPackage({
      name: "axe-accessibility",
      private: true,
      packageManager: "pnpm@10.33.0",
      devEngines: { packageManager: { name: "pnpm", onFail: "error" } },
      scripts: { prepare: "husky" },
      devDependencies: { eslint: "^10.0.0" },
      dependencies: { "@deque/axe-auth": "1.10.0", "axe-mcp-server": "1.10.0" },
    }),
    {
      name: "axe-accessibility",
      private: true,
      dependencies: { "@deque/axe-auth": "1.10.0", "axe-mcp-server": "1.10.0" },
    },
  );
});

const PNPM_LOCK = {
  packages: {
    "axe-mcp-server@1.10.0": { resolution: { integrity: "sha512-server" } },
    "@deque/axe-auth@1.10.0": { resolution: { integrity: "sha512-auth" } },
    "which@2.0.2": { resolution: { integrity: "sha512-which" } },
  },
};

function npmLock(packages) {
  return {
    name: "axe-accessibility",
    lockfileVersion: 3,
    requires: true,
    packages: { "": { name: "axe-accessibility" }, ...packages },
  };
}

test("fills each package's registry URL and integrity from pnpm-lock.yaml", () => {
  const lock = completeLock(
    npmLock({
      "node_modules/axe-mcp-server": { version: "1.10.0" },
      "node_modules/@deque/axe-auth": {
        version: "1.10.0",
        resolved:
          "https://registry.npmjs.org/@deque/axe-auth/-/axe-auth-1.10.0.tgz",
        integrity: "sha512-auth",
      },
      "node_modules/axe-mcp-server/node_modules/which": { version: "2.0.2" },
    }),
    PNPM_LOCK,
  );

  assert.deepEqual(lock.packages["node_modules/axe-mcp-server"], {
    version: "1.10.0",
    resolved:
      "https://registry.npmjs.org/axe-mcp-server/-/axe-mcp-server-1.10.0.tgz",
    integrity: "sha512-server",
  });
  assert.deepEqual(lock.packages["node_modules/@deque/axe-auth"], {
    version: "1.10.0",
    resolved:
      "https://registry.npmjs.org/@deque/axe-auth/-/axe-auth-1.10.0.tgz",
    integrity: "sha512-auth",
  });
  assert.equal(
    lock.packages["node_modules/axe-mcp-server/node_modules/which"].integrity,
    "sha512-which",
  );
});

test("refuses a package whose version pnpm-lock.yaml doesn't lock", () => {
  assert.throws(
    () =>
      completeLock(
        npmLock({ "node_modules/which": { version: "2.0.3" } }),
        PNPM_LOCK,
      ),
    /which@2\.0\.3 is not in pnpm-lock\.yaml/,
  );
});

test("refuses a package whose integrity differs from pnpm-lock.yaml", () => {
  assert.throws(
    () =>
      completeLock(
        npmLock({
          "node_modules/which": { version: "2.0.2", integrity: "sha512-other" },
        }),
        PNPM_LOCK,
      ),
    /which@2\.0\.2 has integrity sha512-other, but pnpm-lock\.yaml has sha512-which/,
  );
});

test("refuses a package resolved outside the public npm registry", () => {
  assert.throws(
    () =>
      completeLock(
        npmLock({
          "node_modules/which": {
            version: "2.0.2",
            resolved: "https://npm.example.test/which/-/which-2.0.2.tgz",
            integrity: "sha512-which",
          },
        }),
        PNPM_LOCK,
      ),
    /which@2\.0\.2 resolves to https:\/\/npm\.example\.test\/which\/-\/which-2\.0\.2\.tgz/,
  );
});

test("lists every problem at once", () => {
  assert.throws(
    () =>
      completeLock(
        npmLock({
          "node_modules/which": { version: "2.0.3" },
          "node_modules/isexe": { version: "2.0.0" },
        }),
        PNPM_LOCK,
      ),
    (error) =>
      /which@2\.0\.3/.test(error.message) &&
      /isexe@2\.0\.0/.test(error.message),
  );
});

function releaseRemote() {
  const base = mkdtempSync(join(tmpdir(), "release-remote-"));
  const work = join(base, "work");
  git(base, "init", "-q", "--bare", "-b", "main", join(base, "origin.git"));
  git(base, "clone", "-q", join(base, "origin.git"), work);
  git(work, "config", "user.email", "test@example.test");
  git(work, "config", "user.name", "test");
  return work;
}

function plugin(files, version = "0.5.0") {
  const dir = mkdtempSync(join(tmpdir(), "release-plugin-"));
  write(dir, {
    ".claude-plugin/plugin.json": JSON.stringify({ version }),
    ...files,
  });
  return dir;
}

const SOURCE = "0123456789abcdef0123456789abcdef01234567";

test("commits the built plugin as the root of a new branch", () => {
  const work = releaseRemote();
  const built = plugin({ ".mcp.json": "{}", "skills/a/SKILL.md": "a" });
  chmodSync(join(built, ".mcp.json"), 0o755);

  const commit = commitRelease(work, built, {
    parent: null,
    version: "0.5.0",
    source: SOURCE,
  });

  assert.deepEqual(
    git(work, "ls-tree", "-r", "--name-only", commit).split("\n"),
    [".claude-plugin/plugin.json", ".mcp.json", "skills/a/SKILL.md"],
  );
  assert.match(git(work, "ls-tree", commit, ".mcp.json"), /^100755 /);
  assert.equal(git(work, "rev-list", "--count", commit), "1");
  const message = git(work, "log", "-1", "--format=%B", commit);
  assert.match(message, /^axe-accessibility v0\.5\.0$/m);
  assert.match(message, new RegExp(SOURCE));
});

test("adds each release on top of the previous one", () => {
  const work = releaseRemote();
  const first = commitRelease(work, plugin({ "a.md": "1" }), {
    parent: null,
    version: "0.5.0",
    source: SOURCE,
  });

  const second = commitRelease(work, plugin({ "b.md": "2" }, "0.6.0"), {
    parent: first,
    version: "0.6.0",
    source: SOURCE,
  });

  assert.equal(git(work, "rev-parse", `${second}^`), first);
  assert.deepEqual(
    git(work, "ls-tree", "-r", "--name-only", second).split("\n"),
    [".claude-plugin/plugin.json", "b.md"],
  );
});

test("makes no commit when the build matches the previous release", () => {
  const work = releaseRemote();
  const first = commitRelease(work, plugin({ "a.md": "1" }), {
    parent: null,
    version: "0.5.0",
    source: SOURCE,
  });

  assert.equal(
    commitRelease(
      work,
      plugin({
        "a.md": "1",
        ".claude-plugin/plugin.json": '{"version":"0.5.0"}',
      }),
      {
        parent: first,
        version: "0.5.0",
        source: SOURCE,
      },
    ),
    null,
  );
});

test("commits files that git would otherwise ignore", () => {
  const work = releaseRemote();
  write(work, { ".git/info/exclude": "*.json\n" });

  const commit = commitRelease(
    work,
    plugin({ "package.json": "{}", ".gitignore": "*.md\n", "README.md": "" }),
    { parent: null, version: "0.5.0", source: SOURCE },
  );

  assert.deepEqual(git(work, "ls-tree", "--name-only", commit).split("\n"), [
    ".claude-plugin",
    ".gitignore",
    "README.md",
    "package.json",
  ]);
});

test("leaves the repository's index and working tree alone", () => {
  const work = releaseRemote();
  write(work, { "staged.md": "staged" });
  git(work, "add", "staged.md");

  commitRelease(work, plugin({ "package.json": "{}" }), {
    parent: null,
    version: "0.5.0",
    source: SOURCE,
  });

  assert.equal(git(work, "status", "--porcelain"), "A  staged.md");
});

// A tagged release and the plugin built from it, as the build job packs it.
function taggedBuild() {
  const root = repo();
  write(root, {
    ".claude-plugin/plugin.json": '{"version":"0.5.0"}',
    "skills/a/SKILL.md": "a",
    "scripts/start-axe-mcp-server.sh": "#!/bin/sh\n",
    "AGENTS.md": "",
    "package.json": JSON.stringify({
      name: "p",
      dependencies: { a: "1.0.0" },
      devDependencies: { b: "1.0.0" },
    }),
    "pnpm-lock.yaml":
      "packages:\n\n  a@1.0.0:\n    resolution: {integrity: sha512-a}\n",
  });
  chmodSync(join(root, "scripts/start-axe-mcp-server.sh"), 0o755);
  git(root, "add", ".");
  git(root, "commit", "-qm", "v0.5.0");
  const built = mkdtempSync(join(tmpdir(), "release-built-"));
  copyRuntimeFiles(root, built);
  write(built, {
    "package.json": `${JSON.stringify(
      pluginPackage({ name: "p", dependencies: { a: "1.0.0" } }),
      null,
      2,
    )}\n`,
    "package-lock.json": lock({
      version: "1.0.0",
      resolved: "https://registry.npmjs.org/a/-/a-1.0.0.tgz",
      integrity: "sha512-a",
    }),
  });
  return { root, built, source: git(root, "rev-parse", "HEAD") };
}

function lock(a) {
  return JSON.stringify({
    packages: { "": { name: "p" }, "node_modules/a": a },
  });
}

test("accepts a build that matches its tag", () => {
  const { root, built, source } = taggedBuild();

  assert.doesNotThrow(() => verifyBuild(root, built, source));
});

test("refuses a built file that differs from the tag's", () => {
  const { root, built, source } = taggedBuild();
  write(built, { "skills/a/SKILL.md": "changed" });

  assert.throws(
    () => verifyBuild(root, built, source),
    /skills\/a\/SKILL\.md differs from/,
  );
});

test("refuses a launch script that lost its executable bit", () => {
  const { root, built, source } = taggedBuild();
  chmodSync(join(built, "scripts/start-axe-mcp-server.sh"), 0o644);

  assert.throws(
    () => verifyBuild(root, built, source),
    /scripts\/start-axe-mcp-server\.sh differs from/,
  );
});

test("refuses a built file the tag's runtime files don't include", () => {
  const { root, built, source } = taggedBuild();
  write(built, { "AGENTS.md": "", "skills/b/SKILL.md": "b" });

  assert.throws(
    () => verifyBuild(root, built, source),
    (error) =>
      /AGENTS\.md isn't one of/.test(error.message) &&
      /skills\/b\/SKILL\.md isn't one of/.test(error.message),
  );
});

test("refuses a build missing one of the tag's runtime files", () => {
  const { root, built, source } = taggedBuild();
  rmSync(join(built, "skills/a/SKILL.md"));

  assert.throws(
    () => verifyBuild(root, built, source),
    /skills\/a\/SKILL\.md is missing/,
  );
});

test("refuses a symbolic link in the build", () => {
  const { root, built, source } = taggedBuild();
  symlinkSync("SKILL.md", join(built, "skills/a/link.md"));

  assert.throws(
    () => verifyBuild(root, built, source),
    /skills\/a\/link\.md is a symbolic link/,
  );
});

test("refuses a package.json other than the one the tag's gives", () => {
  const { root, built, source } = taggedBuild();
  write(built, {
    "package.json": JSON.stringify(
      pluginPackage({ name: "p", dependencies: { a: "1.0.0", c: "1.0.0" } }),
    ),
  });

  assert.throws(
    () => verifyBuild(root, built, source),
    /package\.json isn't the one/,
  );
});

test("refuses a package-lock.json integrity the tag's pnpm-lock.yaml lacks", () => {
  const { root, built, source } = taggedBuild();
  write(built, {
    "package-lock.json": lock({
      version: "1.0.0",
      resolved: "https://registry.npmjs.org/a/-/a-1.0.0.tgz",
      integrity: "sha512-other",
    }),
  });

  assert.throws(
    () => verifyBuild(root, built, source),
    /a@1\.0\.0 has integrity sha512-other/,
  );
});

test("refuses a package-lock.json that resolves outside the public npm registry", () => {
  const { root, built, source } = taggedBuild();
  write(built, {
    "package-lock.json": lock({
      version: "1.0.0",
      resolved: "https://example.test/a-1.0.0.tgz",
      integrity: "sha512-a",
    }),
  });

  assert.throws(
    () => verifyBuild(root, built, source),
    /a@1\.0\.0 resolves to https:\/\/example\.test\/a-1\.0\.0\.tgz/,
  );
});

function runCommit(cwd, ...args) {
  const scripts = mkdtempSync(join(tmpdir(), "release-script-"));
  cpSync(
    fileURLToPath(new URL("./release-branch.mjs", import.meta.url)),
    join(scripts, "release-branch.mjs"),
  );
  return execFileSync(
    process.execPath,
    [join(scripts, "release-branch.mjs"), "commit", ...args],
    { cwd, encoding: "utf8", stdio: "pipe" },
  ).trim();
}

// The workflow commits and pushes in a job that installs no dependencies, so
// third-party code never runs alongside the deploy key.
test("commits without any installed dependencies", () => {
  const { root, built, source } = taggedBuild();

  const commit = runCommit(root, built, "0.5.0", source);

  assert.deepEqual(git(root, "ls-tree", "--name-only", commit).split("\n"), [
    ".claude-plugin",
    "package-lock.json",
    "package.json",
    "scripts",
    "skills",
  ]);
});

test("commits nothing when the build doesn't match its tag", () => {
  const { root, built, source } = taggedBuild();
  write(built, { "skills/a/SKILL.md": "changed" });

  assert.throws(
    () => runCommit(root, built, "0.5.0", source),
    (error) => /SKILL\.md differs from/.test(error.stderr),
  );
});

test("refuses to put an older release on top of a newer one", () => {
  const work = releaseRemote();
  const newer = commitRelease(
    work,
    plugin({ ".claude-plugin/plugin.json": '{"version":"0.10.0"}' }),
    { parent: null, version: "0.10.0", source: SOURCE },
  );

  assert.throws(
    () =>
      commitRelease(
        work,
        plugin({ ".claude-plugin/plugin.json": '{"version":"0.9.0"}' }),
        { parent: newer, version: "0.9.0", source: SOURCE },
      ),
    /v0\.9\.0 is older than v0\.10\.0/,
  );
});

test("refuses a build whose plugin version isn't the tag's", () => {
  const work = releaseRemote();

  assert.throws(
    () =>
      commitRelease(
        work,
        plugin({ ".claude-plugin/plugin.json": '{"version":"0.4.0"}' }),
        { parent: null, version: "9.9.9", source: SOURCE },
      ),
    /plugin\.json says 0\.4\.0, not 9\.9\.9/,
  );
});
