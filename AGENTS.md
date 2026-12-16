# AGENTS.md

This repo holds Deque's `axe-accessibility` Claude Code plugin in `plugins/axe-accessibility/`, and it doubles as the `deque` marketplace that serves it. The plugin ships skills (its `skills/`) that teach customers' coding agents to use the Axe MCP Server, plus the config that launches that server (its `.mcp.json` and `scripts/start-axe-mcp-server.sh`). There is no application code; the product is the instructions and config. Setup and conventions are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Checks

Run `pnpm install` once (Node from `.nvmrc`, pnpm via `corepack enable`). Shell state may not persist between your commands, so select the `.nvmrc` Node version (for example `nvm use`) in each one. Then:

- `pnpm check` runs everything below, as CI does. Run it before you finish.
- `pnpm fmt` fixes formatting.
- `pnpm test` runs the tests.
- `pnpm run check:<name>` runs one check, where `<name>` is `format`, `lint`, `spelling`, `shell`, `manifests`, `links`, `workflow-timeouts`, or `versions`.

Spelling failures on real words: add them to `project-words.txt`. `check:links` needs network access, and `check:shell` needs ShellCheck installed locally.

## Commits and PRs

- PR titles follow [Conventional Commits](https://www.conventionalcommits.org/), enforced by CI. Capitalize the first word after the prefix: `fix: Use the pinned Playwright version`.
- PRs target `develop`, the default branch. Only release PRs merge into `main`.
- PRs into `develop` are squash-merged using the PR title and description as the commit. Release PRs and the sync PR that merges `main` back into `develop` use merge commits instead (see [RELEASING.md](RELEASING.md)). Write the description as the commit body: what changes for users and why, not how. No headings or checklists; they land in `git log`. End with a `Closes #N` footer after a blank line.
- Branch names have no type prefix: `token-refresh`, not `feat/token-refresh`.

## Rules the code doesn't show

- **Skills are customer-facing.** Every file under the plugin's `skills/` is instructions that customers' agents follow literally. Editing a skill changes what those agents do on customers' machines. Write for that reader, and treat a wording change as a behavior change.
- **Content reaches users only through a release.** Merging to `develop` ships nothing to users. The Claude plugin directory serves `main`, which changes only when a release PR merges, and `deque` marketplace users get a change once the release that includes it is merged back into `develop` (see [RELEASING.md](RELEASING.md)). One exception, described in [Publishing](README.md#publishing): the marketplace entry's own metadata, such as its description, reaches marketplace users from `develop` directly.
- **Only release PRs change the plugin version** (`version` in the plugin's `.claude-plugin/plugin.json`) or the marketplace entry's `source`, including its `ref`. CI fails any other PR that changes either, except a PR into `develop` that brings them up to `main`'s, such as the sync PR after a release. Release PRs are opened by the "Create release PR" workflow from a `release-<version>` branch, titled `chore(release): v<version>`. Never bump the version in any other PR.
- **Customers depend on these names.** Renaming or removing any of them is a breaking change:
  - plugin `axe-accessibility` and marketplace `deque`
  - skills `mcp-audit`, `mcp-generate-instructions`, `mcp-setup`, `mcp-usage` (invoked as `/axe-accessibility:<skill>`)
  - the `api_key` option in `userConfig`
  - the MCP server key `axe-mcp-server` in `.mcp.json`
- **Only the plugin directory ships.** Everything in `plugins/axe-accessibility/` is copied to customers' machines, so it holds only what the plugin uses at runtime, and `test/plugin-contents.test.mjs` fails on anything else. Keep development tooling, docs for contributors, and package manager settings files (such as `.npmrc`) out of it: the plugin directory refuses a plugin whose lockfile has one beside it.

## Pinned versions

The plugin pins exact versions of `axe-mcp-server` (the npm package, and the Docker image tag where one is pinned), `@deque/axe-auth`, and Playwright, repeated across the launch script, manifests, README, and skills.

- **Current pins** state what the plugin runs today (`axe-mcp-server@X`, "pinned `X`", "documented against X"). They must all agree, and `pnpm run check:versions` fails when they don't. It recognizes only the phrasings listed in `PINS` in [`scripts/check-versions.mjs`](scripts/check-versions.mjs) and ignores every other version number. If you write a current pin in a new way, add a pattern for it (with a test in `scripts/check-versions.test.mjs`), or the check won't see it.
- **Historical references** say when something changed ("`igtTools` needs 1.5.0+", "since server 1.4.0", "fixed in 1.4.0", "pre-1.3.0"). They stay true after a bump. Never update them to the new pin.

When the `axe-mcp-server` pin changes:

1. Update every current pin together, including Playwright (`npm view axe-mcp-server@<version> dependencies.playwright`) and `@deque/axe-auth`. `pnpm run check:versions` lists any that disagree, but it can't see a current pin written in a phrasing it doesn't recognize, so also run `git grep -nF '<old version>' -- ':!CHANGELOG.md'` for each old version (server, `@deque/axe-auth`, and Playwright) and update every current pin it finds. `CHANGELOG.md` records past releases; never edit its entries.

   The server and `@deque/axe-auth` are also pinned in the plugin's `package.json` `dependencies` and `package-lock.json`, because the plugin directory refuses a plugin that runs `npx -y <package>` unless that exact version is in an npm lockfile beside the plugin. It refused `pnpm-lock.yaml` ([#70](https://github.com/dequelabs/axe-accessibility/issues/70)), so this is the repo's one npm lockfile. Update both by running `npm install --save-exact --package-lock-only --userconfig /dev/null axe-mcp-server@<version> @deque/axe-auth@<version>` in `plugins/axe-accessibility/`. `--userconfig /dev/null` keeps a user npm config pointing at an internal registry from leaking into the lockfile. `pnpm run check:versions` fails if either file disagrees with the other pins or the lockfile resolves anything outside public npm. Dependabot doesn't watch the plugin directory, so these move only with the docs.

2. Re-check every doc that claims to match a specific server release against the new release's actual tool descriptions and responses, and fix the guidance, not just the number. Today those are:
   - `plugins/axe-accessibility/README.md`: "documented against" and the "Why the server is pinned" section
   - `plugins/axe-accessibility/skills/mcp-usage/SKILL.md`: "those of server X"
   - `plugins/axe-accessibility/skills/mcp-usage/references/field-mapping.md`: "wire format of Axe MCP Server X"
   - `plugins/axe-accessibility/skills/mcp-setup/SKILL.md` and `plugins/axe-accessibility/skills/mcp-setup/references/client-configs.md`: "documents server X's response shapes"

   `grep -rniE 'server [0-9]+\.[0-9]+|documented against' plugins/axe-accessibility` finds new ones.

3. Don't bump the plugin version; the next release ships the new pin.
