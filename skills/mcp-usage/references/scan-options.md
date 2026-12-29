# `analyze` options and scan settings

Read this when a scan needs login steps, cookies, a scoped region, a custom viewport, a screenshot, or an Advanced Rules preset, or when you need to know what a scan's settings left out.

## Scoping and setup parameters on `analyze`

- **`selector`** — scope the scan to a region instead of the whole page. It also scopes the `keyboard` and `interactive-elements` guided tests to that region. A single CSS string for a top-frame element (`"#main"`), or an **array to step into iframes** (`["iframe#checkout", "#form"]`): every string but the last selects an iframe, and the last selects the element inside the innermost one. It cannot target an element inside a shadow root. Use it when working on one component. Note it **fails the scan** if nothing matches (`Selector did not match any element on the page`), so only use selectors you have confirmed exist.
- **`cookies`** — injected into the browser context **before** navigation, so they ride the very first request. Use for environment-routing cookies (staging/feature-branch selectors an edge layer reads) or a pre-authenticated session cookie. Each needs `name`, `value`, `domain` (leading dot to share across subdomains); optional `path`, `sameSite`, `secure`, `httpOnly`, `expires`.
- **`before`** — `click` / `fill` / `waitFor` / `scroll` steps that run **after** navigation, to log in, reach a view, or load lazy content. Guided tests run on the page state `before` leaves behind. If a guided test fails and another remains in the same call, the browser restarts and the `before` steps run again, so a step that submits or writes data can repeat. When the server advertises it, a `{ action: "wait", ms }` step pauses for a fixed time. Use it only when nothing observable marks readiness — prefer `waitFor` on a real selector. Each step is capped at 5000ms and the total across steps at 10000ms. Going over either rejects the request.
  - **Scrolling:** add `{ action: "scroll", to: "bottom" }` when content loads or changes only once it is scrolled into view (lazy-loaded sections, infinite lists, sticky headers). `to` is `"top"`, `"bottom"`, an element (`{ action: "scroll", to: { selector: "#reviews" } }`), or coordinates (`{ action: "scroll", to: { x: 0, y: 1200 } }`). Follow a scroll to the bottom with one to `"top"` if the scan should see the page as first loaded. Skip it for pages that render everything up front: the scan covers the whole DOM, not only the viewport. If a note in `messages` says a scroll step timed out, the scan may have missed content that was still loading, so retry or tell the user.
- **`viewportWidth` / `viewportHeight`** — default is **1000×1080**. Set both explicitly to test responsive breakpoints (e.g. 375×812 for mobile); contrast and target-size results genuinely differ by viewport.
- **`screenshot`** — an **object**, not a boolean: `{}` for a PNG, or `{ format: "jpeg" }`. It returns the viewport as an MCP image content block alongside the report. Request it **only when the user asks to see or save the page** — images are expensive in tokens. Capture is best-effort and never fails a scan; if it times out, the results still return with a note. It covers the visible viewport only, so pass a tall `viewportHeight` (e.g. `4096`) to capture more of the page.
  - **`save: true`** writes the image to disk under a server-chosen name (`AXE_SCREENSHOT_DIR`, default OS temp). **`saveTo: "/abs/path.png"`** writes to an **absolute** path (relative paths are rejected; a directory gets a generated filename). The written path comes back in the response's `messages`.
  - **`inline: false`** (only together with a save) drops the image block from the response. It returns just the path and saves the image tokens on the next turn, which is the right choice when the client doesn't render images or the user only wants the file. If the save fails, the image is returned inline anyway so the capture isn't lost.
  - Under Docker, a saved file lands inside the container and needs a mounted volume to reach the host.
- **`advancedRules`** — per-scan confidence preset: `"precise"` (90%, fewest findings), `"balanced"` (70%), `"thorough"` (50%, most findings), or `"disabled"` for a purely deterministic axe-core scan. The percentage strings `"90%"` / `"70%"` / `"50%"` are accepted as aliases, and input is trimmed and lowercased. An unrecognized value is a validation error, not a silent fallback. Takes precedence over the server's `AXE_ADVANCED_RULES`.
- **`chromePath`** — npm distribution only; overrides `AXE_CHROME_PATH`. Rejected under Docker.
- **`igtTools`, `includeSelectors`, `modalTriggerSelector`, `modalSelector`, `scanOpenDialog`, `interactive`/`sessionID`/`selectedIDs`** — guided-test parameters; see [`guided-tests.md`](guided-tests.md).

**Pass `advancedRules` when the user asks for it.** A request like "run a11y analysis with thorough advanced rules" or "scan with advanced rules disabled" maps directly onto this parameter.

**It is conditionally advertised.** The server removes `advancedRules` from `analyze`'s published schema when Advanced Rules are not enabled for the caller — so on an unentitled or free-tier account the parameter is absent from the tool definition and passing it is silently ignored (no validation error, because the field is not in the schema). `igtTools` works the same way: its enum lists only the guided tests the account is entitled to, and the whole parameter disappears when none are. **Rule out a stale server before concluding it is entitlement.** Absence has two causes: the account is not entitled, or the server predates the feature (`igtTools` needs 1.5.0+). The bundled npm config is pinned to 1.11.0, so there it is almost always entitlement. On any other config, including every Docker config (copied by hand, possibly from an older plugin release or still on `:latest`), check `serverInfo.version` from the MCP `initialize` response against the feature's minimum version first; only on a current server does absence mean the account lacks the entitlement.

**Reading a screenshot honestly:** the image is the page as it looked _the moment before_ `axe.run()` started. On SPAs, re-renders, `useEffect` work, animations, and in-flight requests mean the DOM axe actually scanned can differ from the picture. Do not describe an element as visible-but-not-flagged based on the screenshot — that skew, not a missed violation, is the usual explanation.

`cookies` vs. `before`: cookies influence **how the initial request is routed**; `before` cannot, because it runs after the page has already loaded.

**Secrets rule (both `before` and `cookies`):** selectors and cookie **names** appear in server logs and error messages. Only a `fill` step's `value` and a cookie's `value` are treated as sensitive and never logged. Put passwords, tokens, and session values there — never in a selector or a cookie name.

## Which settings were applied

Every response carries an `advancedRules` block reporting what was actually applied and why — `{ value, source }`. **Read `source` before concluding anything about advanced findings**, because several values mean "none will ever appear":

| `source`            | meaning                                                                                |
| ------------------- | -------------------------------------------------------------------------------------- |
| `tool_arg`          | your `advancedRules` parameter won                                                     |
| `env_var`           | the server's `AXE_ADVANCED_RULES` won                                                  |
| `org_default`       | the organization's configured policy applied                                           |
| `org_policy_locked` | org policy is fixed; your override was **rejected** — the policy value applied instead |
| `tier_locked`       | free tier; Advanced Rules cannot be enabled by any means                               |
| `unavailable`       | not enabled for this caller, or the entitlement lookup failed                          |
| `evaluation_failed` | Advanced Rules were on but their evaluation failed; `value` reports `disabled`         |

Precedence is: `advancedRules` parameter > `AXE_ADVANCED_RULES` > org policy — except that a **fixed** org policy beats any override, and the free-tier gate beats everything.

So `{ "value": "disabled", "source": "unavailable" }` or `"tier_locked"` means the scan ran axe-core only and contains **no `isAdvanced` findings at all**. That absence is a licensing state, not a clean bill of health. `"evaluation_failed"` likewise means no advanced findings this time, because the evaluation failed; a later scan may succeed. And `"org_policy_locked"` means your requested preset did not take effect — worth surfacing rather than assuming it did. If AI-Powered Features is off, for the organization or in the user's own Axe DevTools Extension settings, Advanced Rules that use AI are skipped and `messages` says so; the findings those rules would make are missing.

When the organization's Axe Configuration settings were applied to the scan, the response also carries an **`axeConfigurationFilters`** block: the needs-review, best-practices, and accessibility-standard settings in effect, and how many issues each one removed. **Check it before calling a page clean.** If `removedTotal` is present, issues were found and filtered out: relay the block's `note`, which gives the counts and says an organization admin controls these settings. No `analyze` parameter overrides them.
