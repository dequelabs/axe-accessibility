# Economizing on remediation credits

Three things spend AI credits: **`remediate`**, **guided tests** (`analyze` with `igtTools`), and **Advanced Rules that use AI**, which run in a plain `analyze` when they are on. A scan whose response reports `advancedRules.value` as `disabled` is free, so pass `advancedRules: "disabled"` to verify. If another value comes back with `source` `org_policy_locked`, the organization overrode it, and the scan can still use credits: tell the user. (Organizations with an Advanced Rules subscription aren't charged for those rules.)

`remediate` charges **per entry in the batch**. Always group issues that need the same fix into one entry first: see [`grouping.md`](grouping.md). That is the normal workflow, not an economy measure, because it loses no guidance. This file covers what to do when the user wants to spend less than that, or when a lot of entries remain after grouping.

## Guided tests are a separate spend

Every `analyze` call that includes `igtTools` consumes credits for each guided test it runs, on top of whatever `remediate` later costs for the issues they find.

- **Run only the tests the user asked for.** "Check keyboard access" is `["keyboard"]`. Adding `interactive-elements` and `modal` "while you're there" triples the guided-test spend for answers nobody requested.
- **Don't put guided tests in verification rounds by default.** Verify fixes with a plain `analyze` and `advancedRules: "disabled"`. Re-run a guided test only when the user wants that test re-checked, and say it costs credits again.
- **Narrow `interactive-elements` before it spends.** `includeSelectors` limits it to the controls the user cares about. On a control-heavy page, **phased selection** (`interactive: true`, then `sessionID` + `selectedIDs`) lets the user pick elements _before_ any AI analysis runs. That is the server's own credit-saving path for this test.
- **`terminatedReason: "insufficient-credits"`** means the allocation ran out mid-run. Results are partial. Report it; do not retry.

## When to economize

- **The user asks.** Explicitly, or by signalling budget concern ("just the important ones", "don't burn credits").
- **Many entries remain.** More than ~30 after grouping: report the issue count, the entry count, and a rule breakdown, then let the user choose. Do not decide for them, and do not silently work through hundreds.

**Narrow the scope** to spend less: remediate `critical`/`serious` impact only, or one page region, or the component the user is working on. Say what you left out.

**Do not loosen the grouping to save more.** A group whose members need different fixes saves an entry now and leaves issues unfixed, which costs another round.

**Set expectations about the saving.** Grouping saves the most where one component or one color pair repeats: product grids, data tables, navigation, a brand color that fails contrast. A page of varied one-off issues saves almost nothing.
