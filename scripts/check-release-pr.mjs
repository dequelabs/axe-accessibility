import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readChangelogSection } from "./changelog-section.mjs";
import { MARKETPLACE, PLUGIN } from "./plugin-paths.mjs";

// Only release PRs may change what users install: plugin.json's version and
// the marketplace entry's source. Users get a new copy only when the
// version changes, and the ref picks which tag they get, so a stray change to
// either would ship work outside the release flow. The plugin directory serves
// main, so release PRs are also the only PRs that may merge into it. Release
// PRs are identified by branch name, which a fork can copy, so only branches in
// this repo count. A PR into develop may bring the version and source up to
// main's: that releases nothing new. Checking the result rather than the branch
// lets a conflicted sync PR be resolved on a branch off develop.
// Releases before the plugin moved into its own directory kept it at the root.
const LEGACY_PLUGIN = ".claude-plugin/plugin.json";

const root = process.argv[2] ?? ".";
const {
  BASE: base,
  BASE_REF: into,
  HEAD_REF: branch,
  HEAD_REPO: from,
  MAIN: main,
  PR_TITLE: title,
  REPO: repo,
} = process.env;

function fail(lines) {
  console.error(lines.join("\n"));
  process.exit(1);
}

if (!base || !into || !branch || !from || !main || !title || !repo) {
  fail([
    "BASE, BASE_REF, HEAD_REF, HEAD_REPO, MAIN, PR_TITLE, and REPO must all be set.",
  ]);
}

function readAt(revision, path) {
  const text =
    revision === null
      ? readFileSync(join(root, path), "utf8")
      : execFileSync("git", ["show", `${revision}:${path}`], {
          cwd: root,
          encoding: "utf8",
        });
  return JSON.parse(text);
}

function readPlugin(revision) {
  try {
    return readAt(revision, PLUGIN);
  } catch {
    return readAt(revision, LEGACY_PLUGIN);
  }
}

function released(revision) {
  const plugin = readPlugin(revision);
  const entry = readAt(revision, MARKETPLACE).plugins?.find(
    (p) => p.name === plugin.name,
  );
  const source = entry?.source;
  return {
    version: plugin.version,
    ref: source?.ref,
    source: JSON.stringify(
      typeof source === "object" ? { ...source, ref: undefined } : source,
    ),
  };
}

const before = released(base);
const after = released(null);
const changes = [];
if (before.version !== after.version) {
  changes.push(`${PLUGIN} version: ${before.version} -> ${after.version}`);
}
if (before.ref !== after.ref) {
  changes.push(`${MARKETPLACE} source.ref: ${before.ref} -> ${after.ref}`);
}
if (before.source !== after.source) {
  changes.push(`${MARKETPLACE} source: ${before.source} -> ${after.source}`);
}

if (into !== "main") {
  if (
    changes.length > 0 &&
    JSON.stringify(after) === JSON.stringify(released(main))
  ) {
    console.log("This PR brings main's release into develop.");
    process.exit(0);
  }
  if (changes.length === 0) {
    console.log("This PR doesn't change the released version.");
    process.exit(0);
  }
  fail([
    "This PR changes the released version:",
    ...changes.map((c) => `  ${c}`),
    "",
    'Only a release PR into main may do that. Revert the change, or cut a release with the "Create release PR" workflow.',
  ]);
}

if (changes.length === 0) {
  fail([
    "Only release PRs merge into main, and this PR doesn't change the released version.",
    "Target develop instead.",
  ]);
}

const expectedBranch = `release-${after.version}`;
const expectedTitle = `chore(release): v${after.version}`;
const problems = [];
if (from !== repo) {
  problems.push(`the branch is in ${from}, not ${repo}`);
}
if (branch !== expectedBranch) {
  problems.push(`the branch is "${branch}", not "${expectedBranch}"`);
}
if (title !== expectedTitle) {
  problems.push(`the title is "${title}", not "${expectedTitle}"`);
}
if (problems.length > 0) {
  fail([
    "This PR changes the released version:",
    ...changes.map((c) => `  ${c}`),
    "",
    "Only a release PR may do that, and",
    ...problems.map((p) => `  ${p}`),
    "",
    'Revert the change, or cut a release with the "Create release PR" workflow.',
  ]);
}

try {
  readChangelogSection(root, after.version);
} catch (error) {
  fail([error.message]);
}
console.log(`Release PR for v${after.version}.`);
