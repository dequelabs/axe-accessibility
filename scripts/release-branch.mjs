import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// The Claude plugin directory reads the plugin from the root of the `release`
// branch (#76). It requires a package-lock.json there covering every package
// the launch script runs with `npx -y`, and refuses one with a package manager
// settings file beside it, so the branch holds only the files the plugin uses
// at runtime plus a package-lock.json derived from pnpm-lock.yaml.
const RUNTIME_FILES = [
  ".claude-plugin/plugin.json",
  ".mcp.json",
  "LICENSE",
  "README.md",
  "agents",
  "assets",
  "commands",
  "hooks",
  "scripts/start-axe-mcp-server.sh",
  "skills",
];
const PUBLIC_REGISTRY = "https://registry.npmjs.org/";

function git(cwd, args, env) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
  }).trim();
}

export function copyRuntimeFiles(root, out) {
  const files = git(root, ["ls-files", "-z", "--", ...RUNTIME_FILES])
    .split("\0")
    .filter(Boolean);
  for (const file of files) {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    cpSync(join(root, file), join(out, file));
  }
}

export function pluginPackage({ name, dependencies }) {
  return { name, private: true, dependencies };
}

function packageName(key) {
  return key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length);
}

function tarball(name, version) {
  return `${PUBLIC_REGISTRY}${name}/-/${name.split("/").pop()}-${version}.tgz`;
}

// npm records no registry URL or integrity for packages it reads from an
// installed node_modules, so those come from pnpm-lock.yaml. Every package must
// match pnpm-lock.yaml, so the shipped lockfile never locks a version that
// develop didn't.
export function completeLock(npmLock, pnpmLock) {
  const problems = [];
  const packages = {};
  for (const [key, entry] of Object.entries(npmLock.packages)) {
    if (key === "") {
      packages[key] = entry;
      continue;
    }
    const name = packageName(key);
    const id = `${name}@${entry.version}`;
    const integrity = pnpmLock.packages?.[id]?.resolution?.integrity;
    const resolved = tarball(name, entry.version);
    if (!integrity) {
      problems.push(`${id} is not in pnpm-lock.yaml.`);
      continue;
    }
    if (entry.integrity && entry.integrity !== integrity) {
      problems.push(
        `${id} has integrity ${entry.integrity}, but pnpm-lock.yaml has ${integrity}.`,
      );
    }
    if (entry.resolved && entry.resolved !== resolved) {
      problems.push(`${id} resolves to ${entry.resolved}, not ${resolved}.`);
    }
    packages[key] = { version: entry.version, resolved, integrity, ...entry };
  }
  if (problems.length > 0) {
    throw new Error(
      `package-lock.json doesn't match pnpm-lock.yaml:\n${problems.join("\n")}`,
    );
  }
  return { ...npmLock, packages };
}

function writeJson(file, value) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

// Installs the runtime dependencies exactly as pnpm-lock.yaml locks them, in
// npm's node_modules layout, then has npm describe that tree. Resolving afresh
// with npm would pick up newer versions pnpm-lock.yaml never locked.
async function buildLock(root, pkg) {
  // Imported here so `commit` runs without installed dependencies.
  const { parse } = await import("yaml");
  const work = mkdtempSync(join(tmpdir(), "release-lock-"));
  try {
    for (const file of [
      "package.json",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
    ]) {
      copyFileSync(join(root, file), join(work, file));
    }
    // A user npm config can point scopes at a private registry.
    const userconfig = join(work, ".npmrc-user");
    writeFileSync(userconfig, "");
    const env = { ...process.env, NPM_CONFIG_USERCONFIG: userconfig };
    const run = (command, args) =>
      execFileSync(command, args, { cwd: work, env, stdio: "inherit" });
    run("pnpm", [
      "install",
      "--prod",
      "--frozen-lockfile",
      "--ignore-scripts",
      "--config.node-linker=hoisted",
    ]);
    writeJson(join(work, "package.json"), pkg);
    run("npm", [
      "install",
      "--package-lock-only",
      "--ignore-scripts",
      `--registry=${PUBLIC_REGISTRY}`,
    ]);
    return completeLock(
      JSON.parse(readFileSync(join(work, "package-lock.json"), "utf8")),
      parse(readFileSync(join(root, "pnpm-lock.yaml"), "utf8")),
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

export async function build(root, out) {
  const pkg = pluginPackage(
    JSON.parse(readFileSync(join(root, "package.json"), "utf8")),
  );
  const lock = await buildLock(root, pkg);
  copyRuntimeFiles(root, out);
  writeJson(join(out, "package.json"), pkg);
  writeJson(join(out, "package-lock.json"), lock);
}

// The build job runs development dependencies, which could tamper with what it
// packs, so the job that pushes checks the build against the tagged commit:
// the runtime files byte for byte, and the lockfile against pnpm-lock.yaml.
export function verifyBuild(repo, dir, source) {
  const problems = [];
  const expected = new Map(
    git(repo, ["ls-tree", "-r", "-z", source, "--", ...RUNTIME_FILES])
      .split("\0")
      .filter(Boolean)
      .map((line) => {
        const [meta, file] = line.split("\t");
        const [mode, , blob] = meta.split(" ");
        return [file, `${mode} ${blob}`];
      }),
  );
  const built = readdirSync(dir, { recursive: true })
    .map((file) => file.split("\\").join("/"))
    .filter((file) => !lstatSync(join(dir, file)).isDirectory())
    .sort();
  for (const file of built) {
    if (file === "package.json" || file === "package-lock.json") continue;
    const stat = lstatSync(join(dir, file));
    if (stat.isSymbolicLink()) {
      problems.push(`${file} is a symbolic link.`);
    } else if (!expected.has(file)) {
      problems.push(`${file} isn't one of ${source}'s runtime files.`);
    } else {
      const mode = stat.mode & 0o111 ? "100755" : "100644";
      const blob = git(repo, ["hash-object", "--no-filters", join(dir, file)]);
      if (expected.get(file) !== `${mode} ${blob}`) {
        problems.push(`${file} differs from ${source}.`);
      }
    }
  }
  for (const file of expected.keys()) {
    if (!built.includes(file)) problems.push(`${file} is missing.`);
  }
  const read = (file) => {
    try {
      return readFileSync(join(dir, file), "utf8");
    } catch {
      problems.push(`${file} is missing.`);
      return null;
    }
  };
  const pkg = read("package.json");
  const tagged = `${JSON.stringify(
    pluginPackage(JSON.parse(git(repo, ["show", `${source}:package.json`]))),
    null,
    2,
  )}\n`;
  if (pkg !== null && pkg !== tagged) {
    problems.push(`package.json isn't the one ${source}'s package.json gives.`);
  }
  const npmLock = read("package-lock.json");
  if (npmLock !== null) {
    const integrities = new Set(
      Array.from(
        git(repo, ["show", `${source}:pnpm-lock.yaml`]).matchAll(
          /integrity: ([^\s,}]+)/g,
        ),
        ([, integrity]) => integrity,
      ),
    );
    for (const [key, entry] of Object.entries(JSON.parse(npmLock).packages)) {
      if (key === "") continue;
      const name = packageName(key);
      const id = `${name}@${entry.version}`;
      if (!integrities.has(entry.integrity)) {
        problems.push(
          `${id} has integrity ${entry.integrity}, which ${source}'s pnpm-lock.yaml doesn't lock.`,
        );
      }
      const resolved = tarball(name, entry.version);
      if (entry.resolved !== resolved) {
        problems.push(`${id} resolves to ${entry.resolved}, not ${resolved}.`);
      }
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `The build doesn't match ${source}:\n${problems.join("\n")}`,
    );
  }
}

function isOlder(version, than) {
  const [a, b] = [version, than].map((v) => v.split(".").map(Number));
  const i = a.findIndex((part, index) => part !== b[index]);
  return i !== -1 && a[i] < b[i];
}

// Commits `dir` as the whole tree on top of `parent`, without touching the
// repository's own index or working tree. Returns null when nothing changed.
export function commitRelease(repo, dir, { parent, version, source }) {
  const built = JSON.parse(
    readFileSync(join(dir, ".claude-plugin/plugin.json"), "utf8"),
  ).version;
  if (built !== version) {
    throw new Error(`plugin.json says ${built}, not ${version}.`);
  }
  if (parent) {
    const { version: current } = JSON.parse(
      git(repo, ["show", `${parent}:.claude-plugin/plugin.json`]),
    );
    // Rebuilding an older tag would move directory users back to it.
    if (isOlder(version, current)) {
      throw new Error(
        `v${version} is older than v${current}, which the release branch already holds.`,
      );
    }
  }
  const gitDir = git(repo, ["rev-parse", "--absolute-git-dir"]);
  const scratch = mkdtempSync(join(tmpdir(), "release-index-"));
  try {
    const env = {
      GIT_DIR: gitDir,
      GIT_WORK_TREE: dir,
      GIT_INDEX_FILE: join(scratch, "index"),
    };
    git(dir, ["add", "--all", "--force", "--", "."], env);
    const tree = git(dir, ["write-tree"], env);
    if (parent && git(repo, ["rev-parse", `${parent}^{tree}`]) === tree) {
      return null;
    }
    return git(
      repo,
      [
        "commit-tree",
        tree,
        ...(parent ? ["-p", parent] : []),
        "-m",
        `axe-accessibility v${version}`,
        "-m",
        `Built from ${source} (v${version}).`,
      ],
      {},
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [command, ...args] = process.argv.slice(2);
  if (command === "build") {
    await build(".", resolve(args[0]));
  } else if (command === "check") {
    const out = mkdtempSync(join(tmpdir(), "release-check-"));
    try {
      await build(".", out);
      execFileSync(
        "claude",
        [
          "plugin",
          "validate",
          "--strict",
          join(out, ".claude-plugin/plugin.json"),
        ],
        { stdio: "inherit" },
      );
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  } else if (command === "commit") {
    const [dir, version, source, parent] = args;
    verifyBuild(".", resolve(dir), source);
    const commit = commitRelease(".", resolve(dir), {
      parent: parent || null,
      version,
      source,
    });
    if (commit) console.log(commit);
  } else {
    console.error(
      "Usage: release-branch.mjs build <out> | check | commit <dir> <version> <source-commit> [parent]",
    );
    process.exit(1);
  }
}
