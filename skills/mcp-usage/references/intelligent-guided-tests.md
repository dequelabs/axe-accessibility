# IGTs (`igtTools` on `analyze`)

Intelligent Guided Tests (IGTs) drive the page the way a tester would, with AI judging the results. They find what a static scan structurally cannot. They run **after** the axe scan, in the same browser and the same call:

```
analyze({ url, igtTools: ["keyboard"] })
```

| `igtTools` entry       | Run it when the user asks about                                           | Finds                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `keyboard`             | keyboard access, tab order, focus traps, focus visibility                 | unreachable elements, focus traps, missing/insufficient focus indicators, wrong ARIA roles, elements that submit on focus |
| `interactive-elements` | accessible names, roles, or states of buttons, links, and custom controls | missing or incorrect accessible name, role, or state                                                                      |
| `modal`                | a dialog/modal's accessibility, focus handling, or dismissal              | missing dialog semantics, focus not moved into the modal, focus escaping it, failed dismissal, focus not restored         |

**Request only what the user asked for.** Each IGT uses AI and consumes credits. Do not add one by default, do not add all three "for completeness", and do not re-run them on every verification round. "Check keyboard accessibility" means `["keyboard"]`, not all three. Each tool may appear in the array once.

**The schema shows which IGTs are enabled.** The `igtTools` enum lists only the IGTs enabled for this account, and the parameter is absent when none are. If the user asks for a test the schema does not offer, do not call the deprecated `igt` tool. Check `serverInfo.version` first: below 1.5.0, say the server needs upgrading; 1.5.0 or later, say the test is not enabled for their account. If you can't see the version, use the one pinned in the MCP config. If that doesn't tell you either, give the user both possible causes.

**Reading the result** (full shapes in [`field-mapping.md`](field-mapping.md)):

1. **Upgrade prompt first.** If `data.igt.upgradeRequired === true`, the account is on the free tier. Relay `data.igt.message` to the user and stop there for IGTs — there are no per-tool results. `data.axe` is still a normal scan; process it.
2. **Then each tool independently.** `data.igt.<tool>.status` is `"complete"` (with `issues`, `igtElements`), `"analysis_failed"`, or `"error"` (with `error`, reported as "the `<tool>` test failed: `<error>`"). `"analysis_failed"` means the AI could analyze none of the test's elements, so its AI-based checks did not run: never report that test as passing. Relay its `error`, which says what to try next, and still report any `issues` it carries. A per-tool error never fails the call or affects `data.axe`. If a `keyboard` error says the page has too many tab stops, offer to test a smaller part of the page by passing `selector`.
3. **Count issues with `issues.length`.** `igtElements` is everything processed, not a list of problems. Report elements with `analysisFailed: true` separately, as elements that could not be analyzed; a `"complete"` result counts them in `unanalyzedElementCount` when there are any.
4. **Read `terminatedReason`** if present — the run ended early and results may be partial (`keyboard-trap`, `insufficient-credits`, `modal-not-detected`, ...). It is not an error.

**Issue shape:** `help`, `summary`, `impact`, `rule`, `selector`, `source`, `manifestGuide`, `aiReasoning`. There is **no `description` or `helpText`** — map `summary` + `help` (+ `aiReasoning` where non-null) into `remediation`. `rule` values are **IGT rule IDs** (`keyboard-inaccessible`, `aria-name-missing-incorrect`, `focus-modal-none`, ...), not axe-core ones. Pass them to `remediate` as-is. IGT issues go in the **same** batched `remediate` call as `data.axe` issues.

`aiReasoning` is AI-generated and sometimes reasons about elements it cannot fully see (it will say so). Read it as a lead to confirm in the code, not as ground truth.

## Targeting the `modal` test

The modal test needs to know which dialog to test. Use **only selectors the user gave you** — ask if they did not.

- **`modalTriggerSelector`** (preferred) — the control that opens the modal. The test clicks it, so it can also assess **dismissal and focus restoration**.
- **`modalSelector`** — the modal element itself. Use it alone when there is no trigger to name (the modal is open at load, or a `before` step opens it). Without a trigger, the run checks **structure only**: it always ends with `terminatedReason: "dismissibility-unavailable"`. An empty `issues` list then does not show the modal can be dismissed or restores focus — say so.
- **Both** — pass `modalSelector` alongside the trigger when you know the modal element. It is a fallback in case the test cannot identify the opened modal on its own. When the result carries `modalIdentifiedByFallback: true`, the test assessed the `modalSelector` element without recognizing it as a modal, so an empty `issues` list from that run is weaker evidence — say so. Do not pass a trigger for a modal that is already open, because clicking the trigger usually closes it.
- Either selector can be an array to step into iframes, like `selector`. Both require `"modal"` in `igtTools`.
- **`scanOpenDialog: true`** also runs an axe scan on the dialog while the test has it open. The page scan runs before the dialog opens, so without this, `data.axe` says nothing about the dialog's own content. Pass it when the user wants the dialog itself scanned, not only its focus handling and dismissal. The result arrives as `openDialog` on the modal entry, separate from `data.axe`: either `status: "complete"` with `issues`, or `status: "not_run"` with a `reason`. **`not_run` is not a clean result.** With `reason: "covered-by-page-scan"`, a dialog that `before` opened is already in `data.axe`; with any other reason, the dialog's content was not scanned, so say so. Its issues have the same shape as `data.axe` issues, so map them to `remediate` the same way. To verify those fixes, run `analyze` without `igtTools`, with `advancedRules: "disabled"` if the schema has it, and with a `before` step that clicks the same trigger, because a scan with the dialog closed does not see them.

The modal test's own issues come back with **`source: ""`**. Rebuild `elementHtml` from the `selector` before remediating, or the whole batch fails.

## Scoping the `interactive-elements` test

- **`includeSelectors`** — an array of CSS selectors that limits which detected controls the test analyzes (e.g. `["#checkout-form button"]`). This is distinct from `selector`, which scopes the axe scan and this test to a region; `includeSelectors` then filters within that region, so a selector outside it matches nothing. It requires `"interactive-elements"` in `igtTools`.
- **Phased selection** lets the user pick elements before any credits are spent. It is available only when `igtTools` is exactly `["interactive-elements"]` and the schema lists `interactive`. Call 1, with `interactive: true`, returns `status: "needs_selection"` plus `candidates` (`vnodeId`, `role`, `name`, `selector`) and `componentGroups`. Present those to the user. Call 2 passes `sessionID` and the chosen `selectedIDs` (vnodeIds), and it returns results for just those elements, with **no `data.axe`**. A session can be resumed **once** and expires after a few idle minutes (`session_expired`). Offer this when the page has many controls and the user cares about only some of them.
