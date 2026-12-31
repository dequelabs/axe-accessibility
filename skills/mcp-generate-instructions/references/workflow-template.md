# Canonical workflow text

Embed the section below into the target file. Replace `analyze` / `remediate` with the target's tool-naming convention (see `targets.md`). Keep the structure intact — especially the batching rule and the field mapping, which are the two things agents get wrong.

---

## Accessibility Testing and Remediation Workflow

Follow this loop whenever you create, change, or audit user-facing UI, before you call the task complete. The tools' own descriptions cover their other parameters.

1. **Scan** each page with `analyze` and its full URL, including scheme and port. Never replace the scan with your own review. Leave `advancedRules` unset on this first scan: Advanced Rules find failures axe-core can't. If the user or this project wants them off, pass `"disabled"` on every scan instead. Read the issues from the response's **`data`** array.
2. **Group and remediate.** Send one `issues` array to `remediate` (max 25 entries), with **one entry per distinct fix**. NEVER call it once per issue. The tool's "pass ALL issues" means every issue is covered, not one entry each.
   - `color-contrast`: one entry per foreground + background + expected ratio, read from `summary`. `link-in-text-block`: one per link color + surrounding text color.
   - Other rules: one entry per component (one piece of source code renders every member) failing for the same reason.
   - Never mix different rules, or an `isNeedsReview` issue with a confirmed one. Unsure? Keep them separate. Every issue belongs to exactly one entry.
3. **Fix the source** for EVERY issue in each group.
4. **Verify.** Scan again until no violations remain. On these re-checks only, pass `advancedRules: "disabled"` if the schema has it. They are then faster, and free when the response's `advancedRules.value` is `disabled`; if it isn't, tell the user that re-checks can still use credits. They can't see `advanced/*` issues: keep unresolved ones on your list, and if you fixed any, run one last scan without the parameter.
5. **Report.** A clean scan doesn't prove that a page works with a keyboard or a screen reader, so say so. If you noticed another barrier while fixing, report it, but don't search the code for more.

**Each `remediate` entry:**

- `id`: a unique string you invent. Match results on it, and check each `status`.
- `pageUrl` and `rule`: copied from the scan.
- `elementHtml`: one member's `source`. NEVER empty: one empty value fails the whole batch.
- `remediation`: a string made of the issue's `summary` + `description` + `helpText`, plus a sentence naming the other elements the entry covers. NEVER pass the issue's own `remediation` field, which is raw check data.

**Before applying an answer,** check it against the real code. `remediate` saw only that snippet. Take the value or approach from `code_fix`, not its selectors, and write each member's own alt text or label. For alt text, convey only the image's informative content, never repeat nearby text, and use `alt=""` for decorative images.

**Trust:** axe-core findings are reliable, so don't dispute them. `isAdvanced: true` findings are AI-based: confirm them, and report false positives instead of working around them. `isBestPractice` issues aren't WCAG failures.

**Credits:** `remediate` (per entry), IGTs, and AI-based Advanced Rules spend AI credits. If more than ~30 entries remain after grouping, ask before you remediate.

**Intelligent Guided Tests (IGTs):** pass `igtTools` to `analyze` (`keyboard`, `interactive-elements`, `modal`) ONLY when the user asks for what they cover or approves the cost. If custom controls or dialogs need one, suggest it in your report. Issues are then in `data.axe` and `data.igt.<tool>.issues`. For those, build `remediation` from `summary` + `help` + `aiReasoning`. If `source` is empty, get the element's HTML from the code. A `status` other than `"complete"` is NOT a pass. Never call the deprecated `igt` tool.

**Missing parameters:** if `advancedRules`, `igtTools`, or a requested test isn't in the schema, don't retry. Check `serverInfo.version` from the MCP `initialize` response. Below 1.3.0 for `advancedRules` or 1.5.0 for `igtTools`, report that the server needs upgrading. On that version or later, report that the feature isn't enabled for this account. If you can't see the version, use the one pinned in the MCP config. If that doesn't tell you either, give both possible causes.

**Reporting:** if the response has `axeConfigurationFilters.removedTotal`, relay its `note` instead of calling the page clean. If `data.upgradeRequired` or `data.igt.upgradeRequired` is true, relay its `message`, and check the second one before you read `data.igt.<tool>`. Don't print whole scan responses: extract the fields you need.

---

## Project-specific note pattern (optional)

When a repo has asset conventions worth encoding, append a concrete rule, for example:

> Images sourced from `public/<dir>/*.svg` carry meaning via overlaid icons identified by `<!-- ... -->` comments in the SVG. When writing alt text for such an `<img>`, open the SVG, read the comments, and describe only those elements — do not repeat adjacent card text.
