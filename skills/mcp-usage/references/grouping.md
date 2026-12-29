# Harder grouping cases

The `mcp-usage` skill has the basic rules. Read the section here that matches your case.

## One style on many backgrounds

One label style on many row colors reports a different color pair per row. If the members are the same component and the text color comes from one place, send one entry: use the member with the **lowest** contrast ratio, and list every background in the coverage sentence. Check that the color you get back passes on all of them. This is the only exception to matching `color-contrast` on colors. If the backgrounds are what needs to change, keep the pairs separate.

The colors in `summary` are the final, blended ones. If the element or an ancestor has `opacity` below 1, even black text can fail, so fix the `opacity` instead.

## Telling whether elements are the same component

Ignore whatever only identifies the instance:

- **In `selector`:** positions (`:nth-child(7)`), numbered ids (`#nav-item[3]`), and attribute values (`a[href$="about"]`). `selector` is the shortest unique path, so two members of one list can have paths of different shapes.
- **In classes:** state, such as `active`, `selected`, or `swiper-slide-next`, and variants, such as `icon--rss` and `icon--mail`, but only within one list or container. Elsewhere, `btn--primary` and `btn--danger` can be styled apart, so keep them separate unless the source shows one shared cause.
- **In `source`:** `id`, `href`, inline position, and text.

A help link and a footer link with no classes are not the same component, even when they fail the same way. Grouped, they get a fix like `a { padding: 8px }` that restyles the whole site. For `link-in-text-block` on links with no class, match the page region too, such as the main content or the footer. Links in different paragraphs of one region can share an entry.

## Same component, different content

A grid of 12 product cards with 12 images missing `alt` is one group, because the fix is the same edit to one template. `remediate` never sees the images, so 12 entries wouldn't get you 12 good alt texts. Take the approach from the answer, and write each text from the data that renders it.

## Same component, several pages

Send one entry for a shared header or footer, not one per page, with the `pageUrl` of the member you send. If you work page by page instead, scan the later pages again after fixing a shared component.

## Guided-test issues

Issues on one component can need different fixes. In a nav of eight buttons that all fail `aria-state-property-missing`, six may need `aria-haspopup="menu"` and one `aria-haspopup="listbox"`: that is two entries. Judge the meaning of `aiReasoning`, not its wording. If it is `null` for a rule about a role, name, or state, group only when the source shows that the members need the same change.

## Which member to send

The one with the highest `impact`; on a tie, the first. If the schema has `impact`, copy that member's value.

If `source` is only an opening tag and the problem depends on what's inside, send the element's HTML from the code instead, with only the children the problem depends on. Leave out tokens, form values, and personal data.

## When a grouped fix doesn't work

- **All** members still fail: the answer was wrong, not the group. Look for the shared cause in the code.
- **Some** members still fail: they didn't belong. Regroup those by what differs.
- The entry returned `status: "error"`: the whole group has no guidance. Report the group's full issue count.

Don't fall back to one entry per issue.
