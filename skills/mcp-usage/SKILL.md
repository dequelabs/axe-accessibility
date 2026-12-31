---
name: mcp-usage
description: This skill should be used whenever the Axe MCP Server tools (analyze, remediate) are available and the task involves accessibility, a11y, WCAG conformance, keyboard navigation, modal dialogs, accessible names and roles, or "fix accessibility issues" on web UI. It teaches the analyze -> remediate -> verify workflow, grouping issues to save credits, and Intelligent Guided Tests (IGTs). Trigger phrases include "check accessibility", "scan for a11y issues", "fix accessibility violations", "make this accessible", "axe scan", "test keyboard accessibility", "check tab order", "check focus traps", "test my modal", "check the dialog's focus handling", "audit accessible names and roles", "check my custom controls".
---

# Using the Axe MCP Server effectively

- **`analyze`** scans a URL with axe-core, which is free, and with Advanced Rules, which can use AI credits. Intelligent Guided Tests (IGTs, through `igtTools`) also use credits.
- **`remediate`** returns AI fix guidance for a batch of issues. It charges AI credits per entry.

The tools may have a client-specific prefix, such as `mcp__axe-mcp-server__analyze`. Their own descriptions cover every parameter, and win if they disagree with this file on parameters or response shapes, which here are those of **server 1.11.0**. When `remediate` says to pass ALL issues, it means one call that covers every issue, grouped as described below. Never call a tool titled "IGT (Deprecated)": pass `igtTools` to `analyze`.

If a parameter or test is missing from the schema, don't pass it. The server may predate it, or it isn't enabled for the account. Compare `serverInfo.version` with the minimum versions in [`references/scan-options.md`](references/scan-options.md) before you tell the user which.

## Workflow

Use this loop whenever you create, change, or audit user-facing UI.

1. **Analyze** the full URL, including scheme and port. Always scan first; never replace the scan with your own reading of the page. Leave `advancedRules` unset on this first scan: Advanced Rules find failures axe-core can't. If the user or project wants them off, pass `"disabled"` on every scan instead. For several pages, scan them all before fixing.
2. **Group** the issues that need the same fix, then send one entry per group in **one `remediate` call** (max 25 entries; split a longer list). Never call it once per issue.
3. **Fix** the source for every member of each group.
4. **Verify** by scanning again, until no violations remain. Finish a round's edits first, and scan each page once per round. On these re-checks only, pass `advancedRules: "disabled"` if the schema has it: they are then faster and smaller, and free when the response's `advancedRules.value` is `disabled`. If another value comes back with `source` `org_policy_locked`, the organization keeps Advanced Rules on, so tell the user that re-checks can still use credits. Re-checks without Advanced Rules can't see `advanced/*` issues: keep unresolved ones on your list, and if you fixed any, run one last scan without the parameter.

## What a scan can't tell you

A clean scan doesn't prove that a page works with a keyboard or a screen reader. Say so in your report. If you notice another barrier while you fix an issue, report it, but don't search the code for more: IGTs do that.

**IGTs** (`keyboard`, `interactive-elements`, `modal`, through `igtTools`) check keyboard access, control names and roles, and dialogs in the running page. They spend credits, so run them when the user asks for what they cover or approves the cost. Otherwise, if the page has custom controls, menus, or dialogs, end your report by naming the test that fits, why, and that it spends credits. Read [`references/intelligent-guided-tests.md`](references/intelligent-guided-tests.md) before running one.

## Group issues that need the same fix

**The test: would one answer fix every member?** The same `rule` is required, but not enough.

| Rule                 | One entry per                                                                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `color-contrast`     | foreground + background + expected ratio, read from `summary`. The elements can be different.                                                   |
| `link-in-text-block` | link color + surrounding text color, from `summary`. Links with no class must also share a page region, such as the main content or the footer. |
| image rules          | same image used the same way, or same component                                                                                                 |
| IGT rules            | same component + same problem in `aiReasoning`, or in the source if it is `null` (`summary` is the same for the whole rule)                     |
| everything else      | same component + same failure reason in `summary`, ignoring measured sizes. This includes every `advanced/*` rule.                              |

**Same component** means one piece of source code renders them all. Without the source, compare tags and classes, and ignore ids, positions, `href`s, text, state classes such as `active`, and variant classes within one list, such as `icon--rss` and `icon--mail`. Elements with no class match only if they sit in the same list, table, or container.

**Unsure? Keep them separate.** Never mix different rules, or an `isNeedsReview` issue with a confirmed one.

One color pair per row of a table, elements you can't match, or a group whose fix didn't work: see [`references/grouping.md`](references/grouping.md).

## Build each `remediate` entry

```
remediate({ issues: [{ id, pageUrl, rule, elementHtml, remediation }, ...] })
```

| Field         | Value                                                                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | a string you invent, unique in the call. Match results on it.                                                                                        |
| `pageUrl`     | the response's `pageUrl`                                                                                                                             |
| `rule`        | the issue's `rule`, unchanged                                                                                                                        |
| `elementHtml` | **one** member's `source`. Never empty: one empty value fails the whole batch.                                                                       |
| `remediation` | a string: `summary` + `description` + `helpText`, or `summary` + `help` + `aiReasoning` for an IGT. Then one sentence on what else the entry covers. |

Example of that last sentence: `This entry covers 14 elements with the same colors: 9 a.nav-link, 4 span.badge, 1 p.footnote. Give a fix that works for all of them.` Name members by their real tags and classes, because `remediate` turns descriptions into classes that don't exist.

An issue's own `remediation` field is raw check data, **not** this string. Never pass it.

Note which issues each `id` covers, and check that the group sizes add up to the issue count. If more than ~30 entries remain after grouping, give the user the counts before you spend the credits.

## Apply the answers

- Results are `{ id, status, remediation | error }`. Check every `status`. If all entries fail with `insufficient_tokens` or `ai_disabled`, relay the response's `messages` once and don't retry. Report `unsupported_rule`; don't resend under another rule. If `data.upgradeRequired` is true, relay its `message`.
- **Check each answer against the real code before rolling it out.** `remediate` saw one snippet, not the children, styles, or ancestors. For low contrast, look for `opacity` before you pick a new color. For a missing name, look for `aria-hidden` on the visible text.
- Take the value or approach from `code_fix`, not its selectors. Fix the shared cause once (a token, a class, a component), and check what else uses it.
- Write each member's own alt text or label yourself. Never copy the example's.
- When several entries touch one element, make one change that satisfies them all.
- `isAdvanced` findings and many IGT findings are AI-based. Confirm them in the UI or code, and report a false positive instead of bending the code to fit it. Other axe findings are reliable: don't dispute them.

For wording alt text, labels, and similar judgment calls, see [`references/rule-tips.md`](references/rule-tips.md).

## Keep scan output out of your context

Scan responses are large, and most of each one is data you don't need.

- If the client saved a response to a file, never print or read the whole file. Extract only the fields an entry needs, plus `selector`, `impact`, and the `is*` flags, and print **one line per distinct issue with a count**. Cut long values short when you print them, never in an entry.
- After a verification scan, look at the count and rules first. Read details only for what remains.
- Working on one component? Pass its `selector` to `analyze`.
- Open a reference file only when you hit the case it covers.

## Before you call a page clean

- `advancedRules.source` of `tier_locked`, `unavailable`, or `evaluation_failed` means no Advanced Rules ran. Say so.
- If `axeConfigurationFilters.removedTotal` is present, an organization setting hid issues. Relay the block's `note`.
- `isBestPractice` issues aren't WCAG failures. Fix them when it's cheap.

Then report issues, not entries (`47 issues fixed, sent as 18 remediate entries`), any other barrier you noticed, and what nobody has tested yet.

## References

- [`references/scan-options.md`](references/scan-options.md): login steps, cookies, viewport, screenshots, Advanced Rules presets. **Passwords and tokens go only in a `fill` step's or cookie's `value`**, because selectors and cookie names are logged.
- [`references/intelligent-guided-tests.md`](references/intelligent-guided-tests.md): running and reading IGTs
- [`references/grouping.md`](references/grouping.md): harder grouping cases
- [`references/rule-tips.md`](references/rule-tips.md): fixes that need judgment, by rule
- [`references/cost-control.md`](references/cost-control.md): spending fewer credits
- [`references/field-mapping.md`](references/field-mapping.md): every response field, if one is unclear

Companion skills: `/axe-accessibility:mcp-setup`, `/axe-accessibility:mcp-generate-instructions`, and `/axe-accessibility:mcp-audit`.
