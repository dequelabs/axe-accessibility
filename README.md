# Axe Accessibility (Claude Code plugin)

Deque's accessibility toolkit for coding agents — get set up fast and teach your coding agent to ship accessible UI.

**v1 focuses on the [Axe MCP Server](https://docs.deque.com/devtools-server/4.0.0/en/axe-mcp-server)** (documented against **1.11.0**) and its `analyze` and `remediate` tools, including Intelligent Guided Tests (IGTs) run through `analyze`. They're wrapped in a smooth onboarding + usage workflow. The plugin is the umbrella for Deque's agent-facing accessibility capabilities; more will be added over time.

- **Wire up the server** for your IDE/MCP client — your choice of distribution (npm or Docker) and authentication (API key or OAuth 2.0).
- **Teach your agent** to run the mandatory **analyze → remediate → verify** loop on every UI change, with correct batching and field mapping.
- **Audit on demand** — analyze a page, batch-remediate the violations, and re-verify until automated accessibility violations hit zero.
- **Run IGTs on request** — keyboard (focus order, traps, visibility), interactive elements (accessible name, role, state), and modal (dialog semantics, focus handling, dismissal). A static scan cannot replace them. They use AI credits, so the agent runs them only when you ask.

## What's included

| Component                                      | Type            | What it does                                                                                                                                                                                                                                                                                        |
| ---------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mcp-usage`                                    | Skill (auto)    | Background knowledge so any agent calls `analyze`/`remediate` correctly (field mapping, IGTs, batching, credit awareness, the workflow). Loads automatically on accessibility tasks.                                                                                                                |
| `/axe-accessibility:mcp-setup`                 | Skill (command) | Interactive setup: pick distribution (npm or Docker) and auth (API key or OAuth), configure your client, verify the connection.                                                                                                                                                                     |
| `/axe-accessibility:mcp-generate-instructions` | Skill (command) | Generate/merge agent-instruction files (`CLAUDE.md`, `.github/copilot-instructions.md`, Cursor rules, `AGENTS.md`) that enforce the workflow.                                                                                                                                                       |
| `/axe-accessibility:mcp-audit`                 | Skill (command) | Drive the loop on a URL: analyze → batched remediate → apply → re-verify until 0 violations or a round cap, plus IGTs when you ask for them.                                                                                                                                                        |
| `.mcp.json`                                    | MCP server      | Ships an auth-agnostic Axe MCP Server entry using the **npm** distribution, started by `scripts/start-axe-mcp-server.sh` and pinned to `axe-mcp-server@1.11.0` and `@deque/axe-auth@1.11.0` — works with either API key or OAuth. Docker needs a different command shape (see `client-configs.md`). |

## Prerequisites

- An **[Axe DevTools for Web](https://www.deque.com/axe/devtools/pricing/)** subscription — the Bundle plan includes Axe MCP Server access. Without it, the tools will fail to authenticate.
- **One runtime**, depending on distribution:
  - **npm (default):** Node.js **>= 22.19.0**, plus a one-time Chromium install. The bundled config runs `npx -y axe-mcp-server@1.11.0`, which does **not** download a browser for you — skip this and every scan fails with `Chromium is not installed`.

    **Install a Chromium the server supports.** Installing Playwright without a version resolves to its latest release, which can install a revision the server doesn't support. Use the Playwright version that `axe-mcp-server@1.11.0` depends on:

    ```sh
    npx -y playwright@1.65.2 install chromium
    ```

    If a scan ever fails with `Chromium is not installed`, run the install command that error message prints, exactly as printed — it names the version the running server expects. See [Choosing a Distribution](https://docs.deque.com/devtools-server/4.0.0/en/choosing-a-distribution) for Linux system-library notes.

  - **Docker:** Docker installed and running. The server is the public image `dequesystems/axe-mcp-server:v1.11.0`, pulled automatically on first launch (no `docker login` required).
- For **OAuth** on either distribution: Node.js 22 LTS+ (the config runs `npx -y @deque/axe-auth@1.11.0`).

## Distributions

The plugin defaults to **npm**, which is the lower-friction path for local development:

|                      | npm (default)                                                        | Docker                                                                                    |
| -------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Command              | `npx -y axe-mcp-server@1.11.0`                                       | `docker run … dequesystems/axe-mcp-server:v1.11.0`                                        |
| Requires             | Node >= 22.19.0                                                      | Docker daemon running                                                                     |
| Browser              | one-time Chromium install, Playwright pinned to the server's version | bundled in the image                                                                      |
| Reaching `localhost` | direct                                                               | needs `--add-host=host.docker.internal:host-gateway`, and a dev server bound to `0.0.0.0` |
| Updates              | with each plugin release (pinned `1.11.0`)                           | edit the tag in your config after each plugin release (pinned `v1.11.0`)                  |
| `AXE_CHROME_PATH`    | supported                                                            | **fails at startup**                                                                      |
| Best for             | local development                                                    | isolation, CI images, no Node toolchain                                                   |

> The npm package is **`axe-mcp-server`** — unscoped. `@deque/axe-mcp-server` does not exist; only the auth CLI is scoped (`@deque/axe-auth`).

### Why the server is pinned to `1.11.0`

Every package the plugin launches with `npx`, and the Docker image it documents, is pinned to an exact version, so what a user installs is exactly what was reviewed for the plugin directory — a range, `@latest`, or `:latest` could pull code that was never scanned. The pin also keeps the server in step with the guidance: the skills document the server's response shapes — for example, IGT results arriving under `data.igt`, keyed by tool name — and agents follow them literally.

Where the guidance and the server ever diverge, the server wins and the agent still gets it right: the Axe MCP Server builds its tool descriptions and input schemas at startup, so the live description of `analyze` always carries the current parameters and response shape. The skills tell agents to treat that as authoritative. `serverInfo.version` in the MCP `initialize` response reports what is actually running.

**Updating for a new server release** (maintainers): users get a new server only through a plugin release. See [Pinned versions](https://github.com/dequelabs/axe-accessibility/blob/develop/AGENTS.md#pinned-versions) for the steps; users get the change with the next [release](https://github.com/dequelabs/axe-accessibility/blob/develop/RELEASING.md).

Run `/axe-accessibility:mcp-setup` to configure either one, for any supported client. Full snippets for all four distribution × auth combinations are in `skills/mcp-setup/references/client-configs.md`.

## Installation

Run locally for development:

```
claude --plugin-dir /path/to/axe-accessibility
```

Run it from another project, not from this checkout: the server starts with npx, and npm refuses to run inside this repository.

Install from the Deque-hosted marketplace (this repo doubles as one):

```
/plugin marketplace add dequelabs/axe-accessibility
/plugin install axe-accessibility
```

The plugin is also listed in the [Claude plugin directory](https://claude.com/plugins/axe-accessibility), so `/plugin` can install it without adding a marketplace first.

## Development

Setup, checks, and conventions are in [CONTRIBUTING.md](https://github.com/dequelabs/axe-accessibility/blob/develop/CONTRIBUTING.md).

## Publishing

Two distribution paths, not mutually exclusive. Each receives releases differently; [RELEASING.md](https://github.com/dequelabs/axe-accessibility/blob/develop/RELEASING.md) covers how to cut one:

1. **Self-hosted marketplace** — this repo doubles as one. `/plugin marketplace add dequelabs/axe-accessibility` reads `.claude-plugin/marketplace.json` from the default branch, `develop`, and its entry installs the plugin from the latest release's tag, never from a branch. Changes to the entry's own metadata, such as its description, still reach users from `develop` directly. A release reaches the marketplace when the sync PR that merges `main` back into `develop` merges. Existing installs move to a new release when the user runs `claude plugin update axe-accessibility@deque`, or on their own if the user turned on auto-update for the `deque` marketplace; Claude Code replaces an install only when the version changes.
2. **[Claude plugin directory](https://claude.com/plugins)** — submissions need a **public** GitHub repo and a passing validate:

   ```sh
   claude plugin validate .claude-plugin/plugin.json --strict
   claude plugin validate .claude-plugin/marketplace.json --strict
   ```

   Submissions are made from [claude.ai](https://claude.ai/admin-settings/directory/submissions/plugins/new) or [Console](https://platform.claude.com/plugins/submit). Status and feedback appear on the [Directory page](https://claude.ai/admin-settings/directory/submissions) in organization settings.

   The listing tracks the `release` branch, set in the directory's submission settings. The **Release branch** workflow adds a commit to it for each release tagged on `main`, holding only the files the plugin uses at runtime and a `package-lock.json` for the packages its launch script runs, so the directory sees only released versions and installs skip the repository's development tooling. A new commit on `release` reaches directory users once it passes the directory's checks.

   The [Connectors Directory](https://claude.com/docs/connectors/directory) is separate and lists remote MCP servers only. The Axe MCP Server runs locally, so the plugin directory is the route for this plugin. See the [review criteria](https://claude.com/docs/connectors/building/review-criteria).

## Quick start

1. `/axe-accessibility:mcp-setup` — choose API key or OAuth and connect the server. Verify with `/mcp`.
2. `/axe-accessibility:mcp-generate-instructions all` — bake the workflow into your repo's agent instructions.
3. `/axe-accessibility:mcp-audit http://localhost:3000` — analyze, remediate, and verify until clean.

## Authentication

Two mechanisms are supported; choose during `/axe-accessibility:mcp-setup`:

- **API key** — create one at the [Axe Account Portal](https://axe.deque.com) (API Keys → "Axe MCP Server" product), then enter it in the plugin's **Axe API key** option. Claude Code asks when you enable the plugin; change it later under `/plugin` (manage axe-accessibility). Sensitive options don't appear in `/config`. It is stored in your system keychain, not in `settings.json`.
- **OAuth 2.0** — `npx -y @deque/axe-auth@1.11.0 login` (browser PKCE flow; tokens stored in the OS keychain with auto-refresh).

The bundled `.mcp.json` is **auth-agnostic**: it mints an OAuth token and passes **exactly one** credential — the OAuth `AXE_ACCESS_TOKEN` if you're logged in, otherwise the key from the **Axe API key** option. Leave the option blank if you use OAuth. The bundled config does not read an `AXE_API_KEY` exported in your shell; if you relied on one before 0.3.1, enter it in the option instead. The server rejects having both set, so the config unsets the API key when a token is present. Set `AXE_SERVER_URL` for private cloud / on-prem deployments; see `client-configs.md` for the full environment-variable table (`AXE_ADVANCED_RULES`, `AXE_CHROME_PATH`, `BROWSER_TIMEOUT_MS`, `LOG_LEVEL`).

> **Note:** three things can consume AI credits from your organization's allocation: **`remediate`**, **IGTs**, and **Advanced Rules that use AI**, which are part of `analyze` when they are on. The agent turns Advanced Rules off for most re-checks, so verifying a fix is usually free. The agent runs IGTs only when you ask for what they cover, never by default. `remediate` is charged **per entry in the batch** — not per call. The plugin's guidance groups issues that need the same fix into one entry (for example, every element with the same failing color pair), so you don't pay for the same answer twice. Issues that need different fixes stay separate, even when they share a rule. The agent sends all entries from one scan in a single call (up to 25), tells you what it grouped, and asks before remediating unusually large scans.

## Findings are not all deterministic

Since server 1.4.0, `analyze` merges **Advanced Rules** findings (screenshots + computer vision + LLMs) into its results, catching things axe-core cannot — pseudo-headings, unhelpful alt text, contrast over gradients and images. Each issue carries an `isAdvanced` flag, and the plugin's guidance treats the two classes differently:

- `isAdvanced: false` — deterministic axe-core, tuned for zero false positives. Authoritative.
- `isAdvanced: true` — probabilistic. A strong signal to verify against the real UI, not a verdict.

Tune per scan with the **`advancedRules`** parameter (`precise` | `balanced` | `thorough` | `disabled`, or the `90%`/`70%`/`50%` aliases), or set a server-wide default with **`AXE_ADVANCED_RULES`**. Because the parameter is per scan, plain requests work — "run a11y analysis with thorough advanced rules", "scan with advanced rules disabled" — and the plugin's guidance tells the agent to pass it.

Every `analyze` response reports what actually applied in an `advancedRules` block. Its `source` is worth reading: `tool_arg`/`env_var`/`org_default` say which input won, while `org_policy_locked` means a fixed org policy rejected your override, and `tier_locked`/`unavailable` mean Advanced Rules aren't enabled for the account — so no advanced findings will appear regardless of what you pass. `evaluation_failed` means they were on but the evaluation failed for that scan, so it has no advanced findings either. On those accounts the server also drops `advancedRules` from the tool's published schema, so on a server version that supports the parameter, its absence means Advanced Rules aren't enabled for the account.

## Privacy Policy

Deque's privacy policy applies to this plugin and the Axe MCP Server it configures: **<https://www.deque.com/privacy-policy/>** — privacy questions to <privacyinquiry@deque.com>.

The plugin itself is configuration and instructions: the skills and `.mcp.json` in this repo collect, store, and transmit nothing on their own. Data leaves your machine only through the Axe MCP Server they configure.

- **What stays local.** The server runs on your machine and drives a local Chromium against the URL you give it. Page content is read in that local browser.
- **What is sent to Deque.** Requests to the Axe API (`AXE_SERVER_URL`, Deque's cloud by default) carry your credential plus the data needed to serve the call: authentication and entitlement/credit checks; for Advanced Rules, page context and screenshots processed with computer vision and LLMs; for IGTs, the markup and element screenshots of the elements under test, analyzed with AI; for `remediate`, the issue details you batch into the call, used to generate fix guidance. `analyze` sends no page content for AI processing when `advancedRules` is disabled _and_ no `igtTools` are requested; it still authenticates and meters against the API.
- **Credentials.** Either an API key you enter in the plugin's **Axe API key** option (Claude Code keeps it in your system keychain), or OAuth tokens that `@deque/axe-auth` stores in your OS keychain and refreshes. Either one is passed only to the local Axe MCP Server, which sends it to `AXE_SERVER_URL` (Deque's cloud by default) to authenticate. Neither is written into this repo or into the plugin's files.
- **You choose what gets scanned.** Because the URL is yours to pick, scanning an authenticated or internal page means sending that page's content to Deque under the terms above. When a page should not be processed by AI: scope the scan with `selector`, set `advancedRules: "disabled"`, and don't pass `igtTools` — IGTs are a separate opt-in from Advanced Rules, and disabling one does not disable the other.

Collection, use, storage, third-party sharing, retention, and regional processing are governed by the privacy policy linked above together with your Axe DevTools agreement.

## Ownership

This plugin is owned and maintained by Deque's MCP team (`@dequelabs/mcp-team`).

## License

MIT © Deque Systems, Inc.
