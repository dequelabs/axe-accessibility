# axe-accessibility

This repository holds Deque's **Axe Accessibility** plugin for Claude Code and the `deque` marketplace that serves it. The plugin teaches coding agents to build, test, and remediate accessible UI with the [Axe MCP Server](https://docs.deque.com/devtools-server/4.0.0/en/axe-mcp-server).

**Using the plugin?** Start with its [README](plugins/axe-accessibility/README.md): what it includes, prerequisites, installation, authentication, and privacy.

```
/plugin marketplace add dequelabs/axe-accessibility
/plugin install axe-accessibility
```

## Layout

- [`plugins/axe-accessibility/`](plugins/axe-accessibility/README.md) is the plugin. Everything in it is copied to users' machines, so it holds only what the plugin uses at runtime.
- [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json) is the `deque` marketplace.
- Everything else is development tooling, tests, and contributor docs, which users never download.

## Development

Setup, checks, and conventions are in [CONTRIBUTING.md](CONTRIBUTING.md). To run the plugin from a checkout:

```
claude --plugin-dir ./plugins/axe-accessibility
```

## Publishing

Two distribution paths, not mutually exclusive. Each receives releases differently; [RELEASING.md](RELEASING.md) covers how to cut one:

1. **Self-hosted marketplace** — this repo doubles as one. `/plugin marketplace add dequelabs/axe-accessibility` reads `.claude-plugin/marketplace.json` from the default branch, `develop`, and its entry installs the plugin directory from the latest release's tag, never from a branch. Changes to the entry's own metadata, such as its description, still reach users from `develop` directly. A release reaches the marketplace when the sync PR that merges `main` back into `develop` merges. Existing installs move to a new release when the user runs `claude plugin update axe-accessibility@deque`, or on their own if the user turned on auto-update for the `deque` marketplace; Claude Code replaces an install only when the version changes.
2. **[Claude plugin directory](https://claude.com/plugins)** — submissions need a **public** GitHub repo and a passing validate:

   ```sh
   claude plugin validate plugins/axe-accessibility/.claude-plugin/plugin.json --strict
   claude plugin validate .claude-plugin/marketplace.json --strict
   ```

   Submissions are made from [claude.ai](https://claude.ai/admin-settings/directory/submissions/plugins/new) or [Console](https://platform.claude.com/plugins/submit). Status and feedback appear on the [Directory page](https://claude.ai/admin-settings/directory/submissions) in organization settings.

   The listing tracks the `plugins/axe-accessibility` directory on `main`, which changes only when a release PR merges, so the directory sees only released versions. The tracked branch and directory are set in the directory's submission settings, not in this repo. A new commit on `main` reaches directory users once it passes the directory's checks.

   The [Connectors Directory](https://claude.com/docs/connectors/directory) is separate and lists remote MCP servers only. The Axe MCP Server runs locally, so the plugin directory is the route for this plugin. See the [review criteria](https://claude.com/docs/connectors/building/review-criteria).

## License

MIT © Deque Systems, Inc.
