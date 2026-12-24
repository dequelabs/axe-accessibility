# Grouping issues into `remediate` entries

`remediate` generates guidance once per entry in its `issues` array, and charges credits and takes time per entry. Ten issues that need the same fix sent as ten entries return the same answer ten times. Send one entry that covers all ten.

**The test for a group: would one answer fix every member?** Same `rule` is required but never enough. Three `color-contrast` issues on three different color pairs are three entries.

## What must match

Compare the issues' own data, using this table. Every condition in the row must hold.

| Rule                                                                       | One entry per                                                                                                                                                         |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `color-contrast`                                                           | foreground color + background color + expected ratio, all three read from `summary`. Ignore the element: a link and a badge with the same three values are one entry. |
| `link-in-text-block`                                                       | link color + surrounding text color, from `summary`. If `summary` has no colors, use the same component.                                                              |
| `image-alt`, `input-image-alt`, `area-alt`, `role-img-alt`, `svg-img-alt`  | same image, used the same way (inside a link or button, or not). Or same component: see "Same component, different content".                                          |
| `button-name`, `link-name`, `label`, `select-name`, `frame-title`          | same component                                                                                                                                                        |
| Every other rule, including `target-size`, `aria-*`, and guided-test rules | same component + same failure reason in `summary` (ignore measured numbers, such as a target's width)                                                                 |
| `advanced/*`                                                               | same component + same failure reason. Never group by color: the reported colors can be estimates.                                                                     |

**Same component** means one piece of source code renders every member, so one edit fixes them all. When you have the source, check there. When you don't, treat elements as the same component if they have the same tag and classes, and their `selector` paths are equal once you strip positions (`:nth-child(7)` -> `:nth-child(n)`).

Do not group on the raw `selector`, which is unique per element, or the raw `source`, which differs by `id`, `href`, and text.

**When unsure, keep issues separate.** An extra entry costs a little. A wrong group leaves issues unfixed.

Never put these in one entry:

- issues with different `rule` values, even on the same element
- an `isNeedsReview` issue with a confirmed one

## Same component, different content

A grid of 12 product cards with 12 different images missing `alt` is one group: the fix is the same edit to one template. The _text_ is not the same. `remediate` sees only the HTML you send, never the image or your data, so 12 entries would not get you 12 good alt strings either.

Take the _approach_ from the guidance (where the name goes, which attribute) and write each instance's text yourself, from the data that renders it. Never copy the example's alt text or label onto the other members.

## Building the entry

- **`elementHtml`**: one member's `source`. Pick the member with the highest `impact`; on a tie, the first. Send one element, not several joined together.
- **`impact`**, if the schema has it: that member's `impact`.
- **`remediation`**: that member's text as usual, then one sentence saying what else the entry covers and how the members differ.
- **`id`**: as usual. Keep a list of which issues each `id` covers. You need it to apply the fix and to report.

```json
{
  "id": "color-contrast-0",
  "pageUrl": "http://localhost:3000/",
  "rule": "color-contrast",
  "elementHtml": "<a class=\"nav-link\" href=\"/pricing\">Pricing</a>",
  "remediation": "Fix any of the following: Element has insufficient color contrast of 2.84 (foreground color: #999999, background color: #ffffff, font size: 12.0pt (16px), font weight: normal). Expected contrast ratio of 4.5:1. Elements must meet minimum color contrast ratio thresholds. This entry covers 14 elements with the same colors: 9 a.nav-link, 4 span.badge, 1 p.footnote. Give a fix that works for all of them."
}
```

**Every issue must be covered by exactly one entry.** Before calling, check that the group sizes add up to the issue count. If they don't, an issue was dropped.

`remediate`'s own description says to pass all issues together. Grouping does that: it is still one call per scan, and every issue is covered.

## Applying a grouped result

1. Go through the group's member list, not just the element you sent. For each member, find the code that styles or renders it.
2. Fix the shared cause once: the color token, the CSS rule, the component. If members with the same colors get them from different places in the code, make the same change in each place.
3. Before changing a shared token, check what else uses it. A color that fails on white may be correct on a dark background.
4. Re-run `analyze`. If members of a group still fail, the group was wrong: send each remaining member as its own entry next round.

An entry that returns `status: "error"` leaves its whole group without guidance. Report the group's full issue count, not one issue.

## Reporting

Say what you grouped: `47 issues sent as 18 remediate entries`. When reporting what was fixed, count issues, not entries.
