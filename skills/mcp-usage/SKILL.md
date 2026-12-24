---
name: mcp-usage
description: This skill should be used whenever the Axe MCP Server tools (analyze, remediate) are available and the task involves accessibility, a11y, WCAG conformance, keyboard navigation, modal dialogs, accessible names and roles, or "fix accessibility issues" on web UI. It teaches the analyze -> remediate -> verify workflow, grouping issues to save credits, and guided tests. Trigger phrases include "check accessibility", "scan for a11y issues", "fix accessibility violations", "make this accessible", "axe scan", "test keyboard accessibility", "check tab order", "check focus traps", "test my modal", "check the dialog's focus handling", "audit accessible names and roles", "check my custom controls".
---

# Using the Axe MCP Server effectively

- **`analyze`** scans a URL with axe-core, which is free, and with Advanced Rules, which can use AI credits. Guided tests (`igtTools`) also use credits.
- **`remediate`** returns AI fix guidance for a batch of issues. It charges AI credits per entry.

The tools may have a client-specific prefix, such as `mcp__axe-mcp-server__analyze`. Their own descriptions cover every parameter, and win if they disagree with this file, whose response shapes are those of **server 1.11.0**. Never call a tool titled "IGT (Deprecated)": pass `igtTools` to `analyze`.

## Workflow

Use this loop whenever you create, change, or audit user-facing UI.

1. **Analyze** the full URL, including scheme and port. Always scan first; never replace the scan with your own reading of the page. Leave `advancedRules` unset on this first scan: Advanced Rules find failures axe-core can't. For several pages, scan them all before fixing.
2. **Group** the issues that need the same fix, then send one entry per group in **one `remediate` call** (max 25 entries; split a longer list). Never call it once per issue.
3. **Fix** the source for every member of each group, plus the barriers a scan can't see (below).
4. **Verify** by scanning again, until no violations remain. Finish a round's edits first, and scan each page once per round. On these re-checks only, pass `advancedRules: "disabled"` if the schema has it: they are then free, faster, and smaller. If you fixed an `advanced/*` issue, run one last scan without it.

## A clean scan is not a finished page

A scan can't tell whether a page works with a keyboard or a screen reader. When you audit a page or fix its accessibility, also read the components it renders, including the dialogs and menus they open, and fix what you can prove from the code:

- **Controls:** a `div` or `span` with a click handler must be a real `<button>` or `<a href>`. State, such as expanded or selected, must be exposed. Focus must be visible: look for `outline: none` or `outline: 0` with nothing in its place.
- **Dialogs:** a name, focus moves in, stays in, and returns to the trigger, and Esc closes it. Use the project's own dialog component if it has one, but check what it renders: libraries can leave out the name.
- **Structure:** a real, unique page title, an `h1` and headings in order, landmarks and a skip link, and table headers. Remove roles that don't match what the element does.
- **Forms:** a label on every field, a `fieldset` and `legend` around related options, `required` on required fields, and `autocomplete` on personal data.
- **Seeing and pressing:** the viewport allows zoom, controls are at least 24 by 24 CSS pixels, and color is never the only cue.
- **Zoom and small screens:** at 320 CSS pixels wide, which is also 400% zoom, nothing is cut off or scrolls sideways, open menus can scroll, and sticky headers don't fill the screen or cover the focused control.
- **Changes on screen:** loading, results, errors, and status messages are announced. Use `role="alert"` only for errors that need attention now, not for every card that fails to load.
- **Every state:** a scan sees one theme and closed menus. Check the colors of each theme, and the contents of whatever opens.

Keep these fixes small and keep the design. Before you change a shared style or a tag it targets, check what else uses it. Don't label a control that does nothing: report it. List these fixes separately in your report. When the task is one component, check only that component.

**Guided tests** (`keyboard`, `interactive-elements`, `modal`, through `igtTools`) find and prove these problems in the running page. They spend credits, so run them when the user asks for what they cover or approves the cost. Otherwise, end your report by naming the test that fits the page and why. Read [`references/guided-tests.md`](references/guided-tests.md) before running one.

## Group issues that need the same fix

**The test: would one answer fix every member?** The same `rule` is required, but not enough.

| Rule                    | One entry per                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `color-contrast`        | foreground + background + expected ratio, read from `summary`. The elements can be different.                      |
| `link-in-text-block`    | link color + surrounding text color, from `summary`                                                                |
| image rules             | same image used the same way, or same component                                                                    |
| guided-test (IGT) rules | same component + same problem in `aiReasoning` (`summary` is identical for every issue of a rule)                  |
| everything else         | same component + same failure reason in `summary`, ignoring measured sizes. This includes every `advanced/*` rule. |

**Same component** means one piece of source code renders them all. Without the source, compare tags and classes, and ignore ids, positions, `href`s, text, and state classes such as `active`. Elements with no class match only if they sit in the same list, table, or container.

**Unsure? Keep them separate.** Never mix different rules, or an `isNeedsReview` issue with a confirmed one.

One color pair per row of a table, elements you can't match, or a group whose fix didn't work: see [`references/grouping.md`](references/grouping.md).

## Build each `remediate` entry

| Field         | Value                                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | a string you invent, unique in the call. Match results on it.                                                                               |
| `pageUrl`     | the response's `pageUrl`                                                                                                                    |
| `rule`        | the issue's `rule`, unchanged                                                                                                               |
| `elementHtml` | **one** member's `source`. Never empty: one empty value fails the whole batch.                                                              |
| `remediation` | a string: `summary` + `helpText`, or `summary` + `help` + `aiReasoning` for a guided test. Then one sentence on what else the entry covers. |

Example of that last sentence: `This entry covers 14 elements with the same colors: 9 a.nav-link, 4 span.badge, 1 p.footnote. Give a fix that works for all of them.` Name members by their real tags and classes, because `remediate` turns descriptions into classes that don't exist.

An issue's own `remediation` field is raw check data, **not** this string. Never pass it.

Note which issues each `id` covers, and check that the group sizes add up to the issue count. If more than ~30 entries remain after grouping, give the user the counts before you spend the credits.

## Apply the answers

- Results are `{ id, status, remediation | error }`. Check every `status`. If all entries fail with `insufficient_tokens` or `ai_disabled`, relay the response's `messages` once and don't retry. Report `unsupported_rule`; don't resend under another rule. If `data.upgradeRequired` is true, relay its `message`.
- **Check each answer against the real code before rolling it out.** `remediate` saw one snippet, not the children, styles, or ancestors. For low contrast, look for `opacity` before you pick a new color. For a missing name, look for `aria-hidden` on the visible text.
- Take the value or approach from `code_fix`, not its selectors. Fix the shared cause once (a token, a class, a component), and check what else uses it.
- Write each member's own alt text or label yourself. Never copy the example's.
- When several entries touch one element, make one change that satisfies them all.
- `isAdvanced` and guided-test findings are AI-based. Confirm them in the UI or code, and report a false positive instead of bending the code to fit it. Other axe findings are reliable: don't dispute them.

For wording alt text, labels, and similar judgment calls, see [`references/rule-tips.md`](references/rule-tips.md).

## Keep scan output out of your context

Scan responses are large, and most of each one is data you don't need.

- If the client saved a response to a file, never print or read the whole file. Extract only `rule`, `source`, `summary`, `selector`, `impact`, and the `is*` flags, and print **one line per distinct issue with a count**. Cut long values short.
- After a verification scan, look at the count and rules first. Read details only for what remains.
- Working on one component? Pass its `selector` to `analyze`.
- Open a reference file only when you hit the case it covers.

## Before you call a page clean

- `advancedRules.source` of `tier_locked`, `unavailable`, or `evaluation_failed` means no Advanced Rules ran. Say so.
- If `axeConfigurationFilters.removedTotal` is present, an organization setting hid issues. Relay the block's `note`.
- `isBestPractice` issues aren't WCAG failures. Fix them when it's cheap.

Then report issues, not entries (`47 issues fixed, sent as 18 remediate entries`), what you fixed beyond the scan, and what nobody has tested yet.

## References

- [`references/scan-options.md`](references/scan-options.md): login steps, cookies, viewport, screenshots, Advanced Rules presets. **Passwords and tokens go only in a `fill` step's or cookie's `value`**, because selectors and cookie names are logged.
- [`references/guided-tests.md`](references/guided-tests.md): running and reading guided tests
- [`references/grouping.md`](references/grouping.md): harder grouping cases
- [`references/rule-tips.md`](references/rule-tips.md): fixes that need judgment, by rule
- [`references/cost-control.md`](references/cost-control.md): spending fewer credits
- [`references/field-mapping.md`](references/field-mapping.md): every response field, if one is unclear

Companion skills: `/axe-accessibility:mcp-setup`, `/axe-accessibility:mcp-generate-instructions`, and `/axe-accessibility:mcp-audit`.
