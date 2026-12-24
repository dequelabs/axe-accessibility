---
name: mcp-audit
description: This skill should be used when the user asks to "audit accessibility", "fix all a11y issues on this page", "run the accessibility loop", "remediate accessibility until clean", "scan and fix localhost", "audit keyboard accessibility", "audit and fix my modal", or runs /axe-accessibility:mcp-audit. It drives the Axe MCP analyze -> remediate -> apply -> verify loop on a URL, applying fixes each round until violations reach zero or a round cap is hit, plus guided tests (keyboard, interactive elements, modal) when the user asks for them.
argument-hint: "<url> [max-rounds] (default url: detected localhost, default rounds: 5)"
allowed-tools: Read, Edit, Write, Glob, Grep
---

# Run the accessibility audit loop

Take a page from "has violations" to "zero violations" by iterating the Axe MCP workflow and applying real code fixes each round. This skill assumes the Axe MCP Server is already connected (`/axe-accessibility:mcp-setup`) and the `analyze` and `remediate` tools are available. (Ignore a standalone `igt` tool if the server lists one — it is deprecated; guided tests run through `analyze`.)

## Inputs

- **URL** (`$1`): the full URL to audit (scheme + host + port + path). If omitted, detect a running dev server: check `package.json` scripts and common ports (3000, 5173, 8080, 4321) and confirm the URL with the user before scanning. Never scan a partial path.
- **Max rounds** (`$2`): iteration cap, default **5**. The loop stops at zero violations or when this cap is reached, whichever comes first.
- **Guided tests**: only those the user's request names or clearly implies — "audit keyboard accessibility" means `keyboard`, "fix my modal" means `modal`, "check accessible names on the controls" means `interactive-elements`. A plain "audit this page" means **none**. Guided tests consume credits; see "Guided tests" below.

Reaching the page:

- **Behind a login or interaction:** pass `before` steps (`click` / `fill` / `waitFor`) to `analyze`. Put secrets only in a `fill` step's `value`, never in a selector.
- **Content that loads on scroll:** add a `{ action: "scroll", to: "bottom" }` step to `before`, and use the same `before` on every round so the counts stay comparable.
- **Behind environment routing or a session cookie:** pass `cookies` instead — they are set _before_ navigation, so they can influence how the first request is routed, which `before` cannot. Secrets go in a cookie's `value`, never its `name`.
- **Auditing one component rather than a whole page:** pass `selector` to scope the scan. Confirm the selector actually exists first — a non-matching selector fails the entire scan.

## The loop

Repeat until zero violations or the round cap:

1. **Analyze.** Call `analyze` with the full URL. Record the top-level `pageUrl` and the issue list from the response's **`data`** array (not `issues`). On a round that runs guided tests, `data` is `{ axe, igt }` instead — take the axe issues from `data.axe` and read guided-test issues as described below. If zero issues on round 1, stop and report "already clean", unless the response has an `axeConfigurationFilters` block with a `removedTotal`. Then the organization's settings removed issues from the results, so report "no issues returned under the organization's filters" and relay the block's `note`. Never call a filtered page clean.
2. **Triage before remediating.** Separate the list by flag:
   - `isAdvanced: true` — AI/computer-vision finding, probabilistic. **Confirm it against the actual code or UI before remediating.** A genuine false positive should be reported, not fixed.
   - `isNeedsReview: true` — needs human judgment; surface to the user rather than auto-fixing when the call is a design decision.
   - `isBestPractice: true` — not a WCAG failure. Fix when cheap; never let it block "clean".
3. **Group, then remediate in one batched call.** Put issues that need the same fix into one entry, then send **all** entries from this round in a **single** `remediate` call (max 25 entries per call; split into sequential batches if more). One call per round, never one per issue.

   - `color-contrast`: one entry per foreground color + background color + expected ratio, read from `summary`, whatever the elements are.
   - Other rules: one entry per component (one piece of source code renders every member) failing for the same reason.
   - Unsure: keep them separate. Never group different rules, or issues only because they share a rule.
   - Every issue is covered by exactly one entry. Keep a list of the issues behind each `id`, and check that the group sizes add up to the issue count.

   Read the `mcp-usage` skill's `references/grouping.md` for the full table and an example entry.

   **Check the count first.** Credits are consumed per entry, not per call. If more than ~30 entries remain after grouping, report the issue count, the entry count, and the rule breakdown to the user, and confirm before remediating. Offer to narrow the scope (critical/serious only, or one region). Do not silently work through hundreds.

   Fill each entry like this:

   - `id` = a unique string you invent per entry (e.g. `color-contrast-0`) — required, used to correlate results back
   - `pageUrl` = the analyze response's `pageUrl`
   - `rule` = issue `rule`
   - `elementHtml` = one member's `source` — **never empty**. One empty `elementHtml` fails the whole batch, and the modal test's own issues arrive with `source: ""`, so rebuild those from `selector` first.
   - `remediation` = issue `summary` + `description` + `helpText` (guided-test issues: `summary` + `help` + `aiReasoning` when non-null), plus a sentence saying how many other elements the entry covers and how they differ

   Do **not** pass the issue's own `remediation` field — it is an object of raw axe check data, not the string this parameter expects.

   If the response is `data.upgradeRequired: true` instead of a results array, the account is on the free tier: relay `data.message`, stop the loop, and report the scan's findings without fixes.

4. **Apply fixes to source.** Correlate each result back by `id` and check its `status` — a batch can partially fail, and a failed entry carries `error` instead of `remediation`. For each success, locate the responsible code (use Grep/Glob to find the component rendering the element) and apply the guidance. `code_fix` is a suggested snippet derived only from the element HTML sent — adapt it to the real component rather than pasting it. Apply each result to **every** issue in its group, not only the element you sent: fix the shared component, CSS rule, or color token once where there is one, and each place separately where there isn't. When members need different text (alt text, button names), write each one's own. Apply image-alt and other judgment-heavy rules per the conventions in the `mcp-usage` skill's `references/rule-tips.md`.
5. **Re-analyze (verify).** Re-run `analyze` on the same URL. If zero, stop and report success. Otherwise continue to the next round with the remaining issues. If members of a group still fail, the group was wrong: send each remaining member as its own entry.

Track issue counts per round so progress is visible (e.g. `round 1: 7 -> round 2: 2 -> round 3: 0`).

## Guided tests (only when requested)

`analyze` alone cannot see focus order, focus traps, focus visibility, whether a control's name/role/state is right, or how a modal handles focus. Guided tests can, but they use AI and **consume credits**. So run them **only** when the user's request asks for what they cover (see Inputs). Never add them because the page "looks interactive". If the page clearly warrants one the user didn't ask for, mention it in the final report as a suggestion, with its cost.

Run the requested tests on **round 1**, in the same call as the axe scan, so their issues join that round's batch:

```
analyze({ url, igtTools: ["keyboard"] })
analyze({ url, igtTools: ["modal"], modalTriggerSelector: "<selector the user gave>" })
```

For `modal`, use a trigger or modal selector the user named — ask if they did not. Without a trigger, dismissal and focus restoration go untested (`terminatedReason: "dismissibility-unavailable"`).

The page scan runs before the dialog opens, so it misses the dialog's content. When the user wants the dialog itself audited, add `scanOpenDialog: true`. Its issues arrive in `data.igt.modal.openDialog.issues`, shaped like `data.axe` issues; batch them with the rest. If `openDialog.status` is `"not_run"`, check the `reason`. `"covered-by-page-scan"` means a dialog that `before` opened is already in `data.axe`, so use those issues. For any other reason, report the dialog's content as not scanned.

Read the results in this order:

1. **`data.igt.upgradeRequired === true`** — free tier. Relay `data.igt.message`, continue the loop on `data.axe` alone, and say guided tests were not run.
2. **Each `data.igt.<tool>.status`** — `"error"` means report "the `<tool>` test failed: `<error>`" and carry on. `"complete"` means use its `issues` (count with `issues.length`, not `igtElements`). `"analysis_failed"` means the AI analyzed none of the test's elements: do not report the test as passing, relay its `error`, and still use any `issues` it carries.
3. **`terminatedReason`** — results may be partial. After a `keyboard-trap`, elements past the trap were never tested. After `insufficient-credits`, stop running guided tests.

Guided-test issues have a **different shape** — `help`, `summary`, `impact`, `rule`, `selector`, `source`, `manifestGuide`, `aiReasoning`, with no `description`/`helpText` — so map `remediation` from `summary` + `help` + `aiReasoning`. Their `rule` values are IGT IDs (`keyboard-inaccessible`, `aria-name-missing-incorrect`, `focus-modal-none`, ...); pass them through as-is. Batch them into the **same** `remediate` call as the axe issues.

**Verification rounds use a plain `analyze`**, with no `igtTools`. If you fixed issues from `openDialog`, that scan does not see the dialog while it is closed. Run a second plain `analyze` with a `before` step that clicks the same trigger, so the dialog is open when the page is scanned, and count its issues too. This costs no credits. Re-running the guided tests costs credits again, so do it once at the end, and only if the user wants the guided findings re-checked — ask before doing it. Report guided-test results by tool in the final summary, including any that errored, terminated early, or were tier-locked.

## Stopping and reporting

- **Clean:** report zero violations and the number of rounds taken. If the last scan's `axeConfigurationFilters` has a `removedTotal`, say "no issues returned under the organization's filters" instead of "clean", and relay its `note`.
- **Cap hit:** stop, list the remaining violations with their rules and elements, and explain that the cap was reached. Do not loop indefinitely.
- **Stuck (no progress):** if a round resolves nothing (same count as the prior round), stop early and surface the unresolved violations — they likely need design decisions or manual judgment rather than another pass.

## Guardrails

- Apply only accessibility fixes guided by `remediate`. Do not refactor unrelated code or change behavior beyond what the violation requires.
- Re-running a plain `analyze` is free. Re-running `remediate` for an already-fixed element, or re-running guided tests, spends credits — only remediate issues present in the latest scan, and only re-run guided tests when asked.
- Do not request `screenshot` on the loop's scans. It costs significant tokens per round and adds nothing to remediation; use it only if the user explicitly wants to see the page (and use `save`/`saveTo` with `inline: false` if they only want the file).
- After the loop, briefly summarize the code changes made so the user can review them before committing.

For the full issue shapes, field mapping, and rule-specific remediation nuances, the `mcp-usage` skill's references apply directly.
