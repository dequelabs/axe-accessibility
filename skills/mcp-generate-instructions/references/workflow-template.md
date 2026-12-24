# Canonical workflow text

Embed the section below into the target file. Replace `analyze` / `remediate` with the target's tool-naming convention (see `targets.md`). Keep the structure intact — especially the batching rule and the field mapping, which are the two things agents get wrong.

---

## Accessibility Testing and Remediation Workflow

### MANDATORY WORKFLOW — DO NOT DEVIATE

This workflow applies to ANY UI code generation or modification — not only when accessibility is explicitly requested. Whenever you create, modify, or refactor user-facing UI (new components, new pages, edits to existing components), follow this exact workflow before considering the task complete.

The Axe MCP Server provides two tools: `analyze` (scan a page, and optionally run guided tests) and `remediate` (batched AI fix guidance). If a standalone `igt` tool is listed, it is deprecated — do not call it.

#### 1. Analysis phase

When checking pages for accessibility issues:

- Use the Axe MCP `analyze` tool to scan the page. Do NOT manually identify accessibility issues.
- Always provide the complete URL being analyzed (scheme, host, and port — e.g. `http://localhost:3000/path`).
- Read the issues from the response's **`data`** array. The response is `{ data: [...issues], pageUrl, advancedRules }`.
- To scope a scan to one component, pass `selector` (a CSS string, or an array to step into iframes; it cannot target an element inside a shadow root). A selector that matches nothing fails the whole scan.
- For pages behind a login, pass `before` steps (`click` / `fill` / `waitFor`). For content that loads only when scrolled into view, add `{ action: "scroll", to: "bottom" }`. For environment-routing or session cookies, pass `cookies` — these are set before navigation, so unlike `before` they can affect how the first request is routed. Put secrets ONLY in a `fill` step's `value` or a cookie's `value`, never in a selector or a cookie name.
- Pass `screenshot: {}` only when the user asks to see or save the page — images cost a lot of tokens. Add `saveTo: "/absolute/path.png"` (or `save: true`) to write it to disk, plus `inline: false` to skip the image block when only the file is wanted. The capture is from just before the scan started; never claim an element "looks fine" or "wasn't flagged" based on the screenshot.
- Default scan viewport is 1000×1080. Set `viewportWidth`/`viewportHeight` to check other breakpoints; contrast and target-size results depend on it.
- When the user names an Advanced Rules confidence level — "run the scan with thorough advanced rules", "disable advanced rules" — pass it as `advancedRules`: `"precise"` | `"balanced"` | `"thorough"` | `"disabled"`. It is per scan and takes precedence over the server's `AXE_ADVANCED_RULES`. If the parameter is missing from the tool's schema, Advanced Rules are not enabled for this account (the server hides it in that case) — report that rather than retrying.
- Read the response's `advancedRules` block to see what was actually applied. A `source` of `org_policy_locked` means a fixed org policy overrode your request; `tier_locked` or `unavailable` means no `isAdvanced` findings can appear at all, so do not report their absence as a clean result.
- If the response has an `axeConfigurationFilters` block with a `removedTotal`, the organization's settings removed issues from the results. Relay its `note` instead of reporting the page as clean.

#### 2. Remediation phase

- Call `remediate` **ONCE per scan, with a single batched `issues` array that covers every issue** (max 25 entries per call). Do NOT make a separate call for each issue.
- Put issues that need the SAME FIX into one entry. Guidance is generated and charged per entry, so ten identical issues need one entry, not ten.
  - `color-contrast`: one entry per foreground color + background color + expected ratio, all read from `summary`. The elements can be different.
  - Other rules: one entry per component (one piece of source code renders every member) failing for the same reason.
  - Do NOT group issues only because they share a rule. When unsure, keep them separate.
  - Send ONE member's HTML, and add a sentence to `remediation` saying how many other elements the entry covers and how they differ.
  - EVERY issue must be covered by exactly one entry. Keep a list of the issues behind each `id`, and check that the group sizes add up to the issue count.
- Map each entry as follows:
  - `id` — a unique string you invent (e.g. `color-contrast-0`). REQUIRED; used to correlate results back to inputs.
  - `pageUrl` — the analyze response's top-level `pageUrl`.
  - `rule` — the issue's `rule`.
  - `elementHtml` — the issue's **`source`** (the element's HTML, not its selector). NEVER send an empty string: one empty `elementHtml` fails the whole batch. Modal guided-test issues come back with `source: ""` — find the element at its `selector` in the code and send its real HTML.
  - `remediation` — the issue's **`summary`** (where the actionable detail lives) plus `description` and `helpText` for context.
- Do NOT pass the issue's own `remediation` field into this parameter. On an analyze issue, `remediation` is an OBJECT of raw axe check data (`{any, all, none}`), not the string the tool expects.
- Apply each result to EVERY issue in its group, not only the element you sent. When members need different text (alt text, button names), write each one's own; never copy one member's text to the others.
- Tell the user what you grouped, e.g. `47 issues sent as 18 remediate entries`.
- Correlate results back by `id` and check each entry's `status`. A batch can partially fail; a failed entry has `error` instead of `remediation`.
- If `data.upgradeRequired === true` instead of a results array, the account is on the free tier: relay `data.message` to the user.
- Review the guidance before changing code. `code_fix` is a suggested snippet based only on the element HTML you sent — adapt it to the real component instead of pasting it.
- `remediate` and guided tests are the two things that consume AI credits; a plain `analyze` does not. `remediate` charges **per entry in the batch**, not per call. When more than ~30 entries remain after grouping, report the issue and entry counts to the user before remediating rather than spending unprompted.
- If asked to reduce cost, narrow scope (critical/serious impact only, or one region) and say what was left out. Do NOT group issues that need different fixes to save more.

#### 3. Verification phase

After applying fixes:

- Re-run `analyze` on the same URL to confirm the issues are resolved.
- Confirm zero violations before considering the task complete. If issues remain, repeat the loop. If members of a group still fail, send each remaining one as its own entry.

#### 4. Guided tests (ONLY when the user asks)

`analyze` alone cannot detect focus order, focus traps, focus visibility, wrong accessible names/roles/states, or modal focus handling. Guided tests can. They run through `analyze`'s `igtTools` parameter, in the same call as the scan:

```
analyze({ url, igtTools: ["keyboard"] })                      // keyboard access, tab order, focus traps, focus visibility
analyze({ url, igtTools: ["interactive-elements"] })          // accessible name / role / state of controls
analyze({ url, igtTools: ["modal"], modalTriggerSelector })   // dialog semantics, focus in/out, dismissal
```

- Guided tests use AI and consume credits. Run one ONLY when the user asks for what it covers, request only that test, and NEVER add `igtTools` by default or to verification scans.
- With `igtTools`, `data` is `{ axe: [...], igt: { "<tool>": {...} } }`. FIRST check `data.igt.upgradeRequired === true`. If it is set, the account is on the free tier: relay `data.igt.message` and treat `data.axe` as a normal scan.
- Otherwise check each `data.igt.<tool>.status`. `"complete"` carries `issues` (count with `issues.length`; `igtElements` is NOT a list of issues). `"analysis_failed"` means the AI analyzed none of the test's elements: NEVER report that test as passing; relay its `error` and still use any `issues`. `"error"` carries `error`; report "the <tool> test failed: <error>". A `terminatedReason` means results may be partial.
- For `modal`, pass `modalTriggerSelector` (or `modalSelector`) using ONLY selectors the user named. Without a trigger, dismissal and focus restoration are not tested. Add `scanOpenDialog: true` when the user wants the dialog's content scanned too: the page scan runs before the dialog opens. Its issues arrive in the modal entry's `openDialog.issues`, shaped like `data.axe` issues. An `openDialog` with `status: "not_run"` is NOT a clean dialog: with `reason: "covered-by-page-scan"` its issues are already in `data.axe`; otherwise report the dialog as not scanned. To verify dialog fixes, run a plain `analyze` with a `before` step that clicks the same trigger, so the dialog is open during the scan.
- Guided-test issues have a DIFFERENT shape from analyze issues — `help`, `summary`, `impact`, `rule`, `selector`, `source`, `manifestGuide`, `aiReasoning`, with no `description`/`helpText`. Map `remediation` from `summary` + `help` + `aiReasoning`. Their `rule` values are IGT IDs (`keyboard-inaccessible`, `aria-name-missing-incorrect`, `focus-modal-none`, ...), not axe-core rules — pass them through unchanged. They go into the same batched `remediate` call.

### Workflow example

```
1. analyze          -> read issues from response.data
2. ONE remediate    -> one entry per distinct fix, covering every issue; correlate results by id
3. apply fixes to source, to every issue in each group
4. analyze          -> verify
5. repeat until zero violations
6. guided tests (analyze + igtTools) — only when the user asks
```

### Enforcement

- NEVER skip the `remediate` tool when fixing accessibility issues.
- NEVER call `remediate` once per issue — it is a batched tool.
- ALWAYS use `analyze` and `remediate` as specified.
- NEVER run guided tests (`igtTools`) unless the user asked for them. NEVER call the deprecated `igt` tool.

### Trusting findings: deterministic vs. AI-derived

Not all findings carry the same weight — check the flags on each issue:

- **`isAdvanced: false`** — deterministic axe-core. The engine is tuned for zero false positives; treat these as authoritative and never hand-author or contradict them.
- **`isAdvanced: true`** — from Advanced Rules, which use screenshots, computer vision, and LLMs to catch what axe-core cannot (pseudo-headings, unhelpful alt text, some contrast issues). These are strong signals but probabilistic. Verify against the actual UI or code before changing anything; a finding you have genuinely assessed as a false positive should be reported, not worked around.
- **`isNeedsReview: true`** — needs human judgment; `impact` may be null with the estimate in `potentialImpact`.
- **`isBestPractice: true`** — not a WCAG failure. Fix when cheap; never block on it.

`aiReasoning` on guided-test issues is likewise AI-generated — a lead to confirm in code, not ground truth.

### Image alt text

When remediating an image without alt text, describe ONLY the informative content of the image itself — not its surrounding context, and never repeat text already rendered adjacent to the image. For images composed of meaningful sub-elements (e.g. icons inside an SVG), inspect the asset and describe those specific elements. Use `alt=""` for purely decorative images.

---

## Project-specific note pattern (optional)

When a repo has asset conventions worth encoding, append a concrete rule, for example:

> Images sourced from `public/<dir>/*.svg` carry meaning via overlaid icons identified by `<!-- ... -->` comments in the SVG. When writing alt text for such an `<img>`, open the SVG, read the comments, and describe only those elements — do not repeat adjacent card text.
