import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL("./check-release-pr.mjs", import.meta.url),
);

function manifests(
  version,
  ref = `v${version}`,
  url = "https://example.test/x.git",
  plugin = "plugins/axe-accessibility/.claude-plugin/plugin.json",
) {
  return {
    [plugin]: JSON.stringify({
      name: "axe-accessibility",
      version,
    }),
    ".claude-plugin/marketplace.json": JSON.stringify({
      plugins: [
        {
          name: "axe-accessibility",
          source: { source: "url", url, ref },
        },
      ],
    }),
    "CHANGELOG.md": "# Changelog\n\n## 0.3.2 (2026-11-19)\n\nBaseline.\n",
  };
}

function write(dir, files) {
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
}

function git(dir, ...args) {
  return execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
}

function check({
  changes,
  branch,
  title,
  into = "develop",
  from = "dequelabs/axe-accessibility",
  base: baseFiles = manifests("0.3.2"),
  released,
  removed = [],
  env = {},
}) {
  const dir = mkdtempSync(join(tmpdir(), "release-pr-"));
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "test@example.test");
  git(dir, "config", "user.name", "test");
  write(dir, baseFiles);
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "base");
  const base = git(dir, "rev-parse", "HEAD");
  let main = base;
  if (released) {
    write(dir, released);
    git(dir, "add", "-A");
    git(dir, "commit", "-qm", "release");
    main = git(dir, "rev-parse", "HEAD");
    git(dir, "reset", "-q", "--hard", base);
  }
  write(dir, changes);
  for (const name of removed) git(dir, "rm", "-q", name);
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "head", "--allow-empty");
  return spawnSync(process.execPath, [script, dir], {
    encoding: "utf8",
    env: {
      ...process.env,
      BASE: base,
      BASE_REF: into,
      HEAD_REF: branch,
      HEAD_REPO: from,
      MAIN: main,
      PR_TITLE: title,
      REPO: "dequelabs/axe-accessibility",
      ...env,
    },
  });
}

const release040 = {
  ...manifests("0.4.0"),
  "CHANGELOG.md":
    "# Changelog\n\n## [0.4.0](https://x.test) (2026-12-01)\n\n### Features\n\n- New\n\n## 0.3.2 (2026-11-19)\n\nBaseline.\n",
};

test("passes a PR that leaves the version and ref alone", () => {
  const result = check({
    changes: { "README.md": "docs" },
    branch: "fix-typo",
    title: "docs: Fix a typo",
  });
  assert.equal(result.status, 0, result.stderr);
});

// main keeps the plugin at the repository root until the first release after
// the plugin moved into its own directory.
const LEGACY = ".claude-plugin/plugin.json";
const legacy = (version) =>
  manifests(version, `v${version}`, "https://example.test/x.git", LEGACY);

test("passes a PR that moves the plugin into its directory", () => {
  const result = check({
    base: legacy("0.3.2"),
    changes: manifests("0.3.2"),
    removed: [LEGACY],
    branch: "plugin-subdirectory",
    title: "refactor: Move the plugin into its own directory",
  });
  assert.equal(result.status, 0, result.stderr);
});

test("passes the first release PR after the plugin moved", () => {
  const result = check({
    base: legacy("0.3.2"),
    changes: {
      ...release040,
      ".claude-plugin/marketplace.json": JSON.stringify({
        plugins: [
          {
            name: "axe-accessibility",
            source: {
              source: "git-subdir",
              url: "https://example.test/x.git",
              path: "plugins/axe-accessibility",
              ref: "v0.4.0",
            },
          },
        ],
      }),
    },
    removed: [LEGACY],
    branch: "release-0.4.0",
    title: "chore(release): v0.4.0",
    into: "main",
  });
  assert.equal(result.status, 0, result.stderr);
});

test("passes a release PR whose branch and title name the new version", () => {
  const result = check({
    changes: release040,
    branch: "release-0.4.0",
    title: "chore(release): v0.4.0",
    into: "main",
  });
  assert.equal(result.status, 0, result.stderr);
});

test("fails a PR into main that isn't a release PR, even with no version change", () => {
  const result = check({
    changes: { "README.md": "docs" },
    branch: "fix-typo",
    title: "docs: Fix a typo",
    into: "main",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Only release PRs merge into main/);
  assert.match(result.stderr, /develop/);
});

test("fails a release PR into develop instead of main", () => {
  const result = check({
    changes: release040,
    branch: "release-0.4.0",
    title: "chore(release): v0.4.0",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /0\.3\.2 -> 0\.4\.0/);
});

test("passes the sync PR that merges main back into develop after a release", () => {
  const result = check({
    changes: release040,
    released: release040,
    branch: "main",
    title: "chore: Merge main into develop",
  });
  assert.equal(result.status, 0, result.stderr);
});

test("passes a branch that resolves a conflicted sync PR by merging main into develop", () => {
  const result = check({
    changes: release040,
    released: release040,
    branch: "merge-main",
    title: "chore: Merge main into develop",
  });
  assert.equal(result.status, 0, result.stderr);
});

test("fails a version bump from main into develop that main hasn't released", () => {
  const result = check({
    changes: release040,
    branch: "main",
    title: "chore: Merge main into develop",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /0\.3\.2 -> 0\.4\.0/);
});

test("fails a PR into develop that matches main's version but not its marketplace source", () => {
  const result = check({
    changes: manifests("0.4.0", "v0.4.0", "https://example.test/fork.git"),
    released: release040,
    branch: "merge-main",
    title: "chore: Merge main into develop",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /fork\.git/);
});

test("fails a release PR into main from a fork", () => {
  const result = check({
    changes: release040,
    branch: "release-0.4.0",
    title: "chore(release): v0.4.0",
    into: "main",
    from: "someone/axe-accessibility",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /someone\/axe-accessibility/);
});

test("fails a version bump outside a release PR", () => {
  const result = check({
    changes: release040,
    branch: "my-feature",
    title: "feat: Something",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /0\.3\.2 -> 0\.4\.0/);
  assert.match(result.stderr, /Create release PR/);
});

test("fails a version bump into main that isn't named as a release PR", () => {
  const result = check({
    changes: release040,
    branch: "my-feature",
    title: "feat: Something",
    into: "main",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /release-0\.4\.0/);
  assert.match(result.stderr, /chore\(release\): v0\.4\.0/);
});

test("fails a change to only the marketplace ref outside a release PR", () => {
  const result = check({
    changes: {
      ".claude-plugin/marketplace.json": manifests("0.3.2", "v0.3.1")[
        ".claude-plugin/marketplace.json"
      ],
    },
    branch: "pin-older",
    title: "fix: Pin an older release",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /v0\.3\.2 -> v0\.3\.1/);
});

const unpinned = {
  ...manifests("0.3.2"),
  ".claude-plugin/marketplace.json": JSON.stringify({
    plugins: [{ name: "axe-accessibility", source: "./" }],
  }),
};

test("fails pinning an unpinned marketplace entry outside a release PR", () => {
  const result = check({
    base: unpinned,
    changes: manifests("0.3.2"),
    branch: "pin-entry",
    title: "fix: Serve only releases",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /undefined -> v0\.3\.2/);
});

test("fails a change to the marketplace source's URL outside a release PR", () => {
  const result = check({
    changes: manifests("0.3.2", "v0.3.2", "https://example.test/fork.git"),
    branch: "move-source",
    title: "fix: Install from a fork",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /fork\.git/);
});

test("fails a release branch whose title is not the release title", () => {
  const result = check({
    changes: release040,
    branch: "release-0.4.0",
    title: "chore: Release",
    into: "main",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /title/);
});

test("fails a release title whose branch is not the release branch", () => {
  const result = check({
    changes: release040,
    branch: "my-release",
    title: "chore(release): v0.4.0",
    into: "main",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /branch/);
});

test("fails when the branch names a different version than plugin.json", () => {
  const result = check({
    changes: release040,
    branch: "release-0.4.1",
    title: "chore(release): v0.4.1",
    into: "main",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /release-0\.4\.0/);
});

test("fails a release PR with no CHANGELOG.md entry for the version", () => {
  const result = check({
    changes: manifests("0.4.0"),
    branch: "release-0.4.0",
    title: "chore(release): v0.4.0",
    into: "main",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /CHANGELOG\.md has no entry for 0\.4\.0/);
});

for (const name of [
  "BASE",
  "BASE_REF",
  "HEAD_REF",
  "HEAD_REPO",
  "MAIN",
  "PR_TITLE",
  "REPO",
]) {
  test(`fails without ${name}`, () => {
    const result = check({
      changes: { "README.md": "docs" },
      branch: "fix-typo",
      title: "docs: Fix a typo",
      env: { [name]: "" },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /must all be set/);
  });
}
