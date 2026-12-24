# Canonical workflow text

Embed the section below into the target file. Replace `analyze` / `remediate` with the target's tool-naming convention (see `targets.md`). Keep the structure intact — especially the batching rule and the field mapping, which are the two things agents get wrong.

---

## Accessibility testing and remediation

Follow this loop whenever you create, change, or audit user-facing UI, before you call the task complete. The tools' own descriptions cover their other parameters.

1. **Scan** each page with `analyze` and its full URL, including scheme and port. Never replace the scan with your own review. Leave `advancedRules` unset on this first scan: Advanced Rules find failures axe-core can't. Read the issues from the response's **`data`** array.
2. **Group and remediate.** Send one `issues` array to `remediate` (max 25 entries), with **one entry per distinct fix**. NEVER call it once per issue.
   - `color-contrast`: one entry per foreground + background + expected ratio, read from `summary`.
   - Other rules: one entry per component (one piece of source code renders every member) failing for the same reason.
   - Unsure? Keep them separate. Every issue belongs to exactly one entry.
3. **Fix the source** for EVERY issue in each group.
4. **Verify.** Scan again until no violations remain. On these re-checks only, pass `advancedRules: "disabled"` if the schema has it, because they are then free and faster. If you fixed an `advanced/*` issue, run one last scan without it.
5. **Check what a scan can't see.** Read the components you changed or audited, including the dialogs and menus they open, and fix what you can prove from the code. Every control is a real `<button>`, `<a href>`, or form field with a name, exposed state, and visible focus. Every dialog has a name, keeps focus inside, closes on Esc, and returns focus. Page titles, headings, and field labels are right. Status messages are announced. Every theme has enough contrast. At 320 CSS pixels wide, nothing is cut off, menus can scroll, and sticky headers don't cover focus. List these fixes separately in your report.

**Each `remediate` entry:**

- `id`: a unique string you invent. Match results on it, and check each `status`.
- `pageUrl` and `rule`: copied from the scan.
- `elementHtml`: one member's `source`. NEVER empty: one empty value fails the whole batch.
- `remediation`: a string made of the issue's `summary` + `helpText`, plus a sentence naming the other elements the entry covers. NEVER pass the issue's own `remediation` field, which is raw check data.

**Before applying an answer,** check it against the real code. `remediate` saw only that snippet. Take the value or approach from `code_fix`, not its selectors, and write each member's own alt text or label. For alt text, describe only what the image shows, never repeat nearby text, and use `alt=""` for decorative images.

**Trust:** axe-core findings are reliable, so don't dispute them. `isAdvanced: true` findings are AI-based: confirm them, and report false positives instead of working around them. `isBestPractice` issues aren't WCAG failures.

**Credits:** `remediate` (per entry), guided tests, and AI-based Advanced Rules spend AI credits. If more than ~30 entries remain after grouping, ask before you remediate.

**Guided tests:** pass `igtTools` to `analyze` (`keyboard`, `interactive-elements`, `modal`) ONLY when the user asks for what they cover or approves the cost. If custom controls or dialogs need one, suggest it in your report. Issues are then in `data.axe` and `data.igt.<tool>.issues`. For those, build `remediation` from `summary` + `help` + `aiReasoning`. If `source` is empty, get the element's HTML from the code. A `status` other than `"complete"` is NOT a pass. Never call the deprecated `igt` tool.

**Reporting:** if the response has `axeConfigurationFilters.removedTotal`, relay its `note` instead of calling the page clean. If `upgradeRequired` is true, relay its `message`. Don't print whole scan responses: extract the fields you need.

---

## Project-specific note pattern (optional)

When a repo has asset conventions worth encoding, append a concrete rule, for example:

> Images sourced from `public/<dir>/*.svg` carry meaning via overlaid icons identified by `<!-- ... -->` comments in the SVG. When writing alt text for such an `<img>`, open the SVG, read the comments, and describe only those elements — do not repeat adjacent card text.
