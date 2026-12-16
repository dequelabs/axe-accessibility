import { readFileSync } from "node:fs";
import { PLUGIN, PLUGIN_DIR } from "./plugin-paths.mjs";

// commit-and-tag-version updater for .claude-plugin/marketplace.json. The
// plugin's entry installs the plugin directory from the release tag, so a
// version bump moves that ref. The release workflow runs Prettier afterwards.
const { name } = JSON.parse(
  readFileSync(new URL(`../${PLUGIN}`, import.meta.url), "utf8"),
);

function entryOf(marketplace) {
  const entry = marketplace.plugins?.find((p) => p.name === name);
  const ref = entry?.source?.ref;
  if (!/^v\d/.test(ref ?? "")) {
    throw new Error(
      `marketplace.json: plugins[name=${name}].source.ref must be a v<version> tag, got ${JSON.stringify(ref ?? null)}`,
    );
  }
  return entry;
}

export function readVersion(contents) {
  return entryOf(JSON.parse(contents)).source.ref.slice(1);
}

export function writeVersion(contents, version) {
  const marketplace = JSON.parse(contents);
  const entry = entryOf(marketplace);
  entry.source = {
    source: "git-subdir",
    url: entry.source.url,
    path: PLUGIN_DIR,
    ref: `v${version}`,
  };
  return `${JSON.stringify(marketplace, null, 2)}\n`;
}
