# Grouping issues into `remediate` entries

`remediate` generates guidance once per entry in its `issues` array, and charges credits and takes time per entry. Ten issues that need the same fix sent as ten entries return the same answer ten times. Send one entry that covers all ten.

**The test for a group: would one answer fix every member?** Same `rule` is required but never enough. Three `color-contrast` issues on three different color pairs are three entries.

## What must match

Compare the issues' own data, using this table. Every condition in the row must hold.

| Rule                                                                      | One entry per                                                                                                                                                                  |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `color-contrast`                                                          | foreground color + background color + expected ratio, all three read from `summary`. Ignore the element: a link and a badge with the same three values are one entry.          |
| `link-in-text-block`                                                      | link color + surrounding text color, from `summary`. If `summary` has no colors, use the same component.                                                                       |
| `image-alt`, `input-image-alt`, `area-alt`, `role-img-alt`, `svg-img-alt` | same image, used the same way (inside a link or button, or not). Or same component: see "Same component, different content".                                                   |
| `button-name`, `link-name`, `label`, `select-name`, `frame-title`         | same component                                                                                                                                                                 |
| Every other axe rule, including `target-size` and `aria-*`                | same component + same failure reason in `summary` (ignore measured numbers, such as a target's width)                                                                          |
| Guided-test (IGT) rules                                                   | same component + same problem in `aiReasoning`. `summary` is identical for every issue of the rule, so it never proves a match. Judge the meaning, not the wording: see below. |
| `advanced/*`                                                              | same component + same failure reason. Never group by color: the reported colors can be estimates.                                                                              |

**Same component** means one piece of source code renders every member, so one edit fixes them all. When you have the source, check there. When you don't, compare tag, classes, and `selector`, ignoring whatever only identifies the instance:

- **In `selector`:** positions (`:nth-child(7)`), numbered ids (`#nav-item[3]`, `#nav-item[4]`), and attribute values (`span[title="6144"]`, `a[href$="about"]`). `selector` is the shortest unique path, so two members of one list can have paths of different shapes.
- **In classes:** state, such as `active`, `selected`, `visible`, or `swiper-slide-next`.
- **In `source`:** `id`, `href`, inline position, and text.

**Elements with no class need more proof.** Two bare `<a>` or `<img>` elements are the same component only if they sit in the same list, table, or container. A help link and a footer link are not, even when they fail the same way: grouped, they get a fix like `a { padding: 8px }` that restyles the whole site.

**When unsure, keep issues separate.** An extra entry costs a little. A wrong group leaves issues unfixed.

**Guided-test issues** on one component can need different fixes. In a nav of eight buttons that all fail `aria-state-property-missing`, six may need `aria-haspopup="menu"` and one `aria-haspopup="listbox"`: that is two entries. Grouped, the odd one gets the wrong attribute. Fold `aiReasoning` into the entry's `remediation`. If it is `null` for a rule that is about a role, name, or state, group only when the source code shows that the members need the same change.

Never put these in one entry:

- issues with different `rule` values, even on the same element
- an `isNeedsReview` issue with a confirmed one

## Same component, different backgrounds

One label style on many row colors reports a different color pair per row. If the members are the same component and the text color comes from one place, send one entry: use the member with the **lowest** contrast ratio, and list every background in the coverage sentence. Before applying the color you get back, check that it passes on all of them.

The colors in `summary` are the final, blended ones. If the element or an ancestor has `opacity` below 1, a new text color is washed out too, and even black can fail. Look for `opacity` in the code, and fix that instead when it is the shared cause.

This is the only exception to matching `color-contrast` on colors. If the backgrounds are the part that needs to change, keep the pairs separate.

## Same component, different content

A grid of 12 product cards with 12 different images missing `alt` is one group: the fix is the same edit to one template. The _text_ is not the same. `remediate` sees only the HTML you send, never the image or your data, so 12 entries would not get you 12 good alt strings either.

Take the _approach_ from the guidance (where the name goes, which attribute) and write each instance's text yourself, from the data that renders it. Never copy the example's alt text or label onto the other members.

## Same component, several pages

A shared header or footer repeats its issues on every page. When one task covers several pages, scan them all first, then group across pages: one entry for the footer link, not one per page. Use the `pageUrl` of the member you send. If you work page by page instead, re-scan the later pages after fixing a shared component, because some of their issues are already gone.

## Building the entry

- **`elementHtml`**: one member's `source`. Pick the member with the highest `impact`; on a tie, the first. Send one element, not several joined together.
- **`impact`**, if the schema has it: that member's `impact`.
- **`remediation`**: that member's text as usual, then one sentence saying what else the entry covers and how the members differ. Name members by their real tags and classes (`span.score`, `a.author`), never by a description ("bylines", "footer links"): `remediate` turns descriptions into CSS classes that don't exist.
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

1. **Check the answer against one member's real code before you use it on the rest.** A wrong answer for a group is wrong for every member. `remediate` saw one snippet, often only an opening tag, so it cannot see children, styles, or ancestors. Example: six links had no accessible name because their visible text sat inside `aria-hidden="true"`. The answer was to add `aria-label`; the fix was to remove `aria-hidden`.
2. Go through the group's member list, not just the element you sent. For each member, find the code that styles or renders it. Take the value or the approach from `code_fix`, not its selectors: it saw one element, so its selector may miss members or match things outside the group.
3. Fix the shared cause once: the color token, the CSS rule, the component. If members with the same colors get them from different places in the code, make the same change in each place.
4. Before changing a shared token, check what else uses it. A color that fails on white may be correct on a dark background.
5. Re-run `analyze`. If **all** members still fail, the answer was wrong, not the group: look for the shared cause in the code. If only **some** fail, they didn't belong: regroup those by what differs. Don't fall back to one entry per issue.

When several entries touch the same element (a logo link with both `image-alt` and `link-name`, or a tab list failing four ARIA rules), their answers were written separately and can conflict. Read them together and make one change that satisfies all of them.

An entry that returns `status: "error"` leaves its whole group without guidance. Report the group's full issue count, not one issue.

## Reporting

Say what you grouped: `47 issues sent as 18 remediate entries`. When reporting what was fixed, count issues, not entries.
