# Visual craft and overload

## Surface mode

The surface mode sets the bar:
- **Operate** (app UI, dashboards, settings, tools): familiarity is a feature; over-decorated buttons, display fonts on labels and invented affordances are defects.
- **Persuade** (landing, marketing, pricing): a point of view and one clear action; blandness is a defect.
- **Read** (docs, articles): comprehension first, measure and rhythm.
- **Experience** (portfolios, galleries): the work leads, chrome recedes.

## Hierarchy

One primary element per view, two or three secondary, everything else quiet. When everything has the same weight, nothing stands out: say which element should lead. One primary button per view; the rest secondary or ghost.

## Spacing

Tight inside groups, generous between groups, more space above a heading than below it. Use the spacing scale (`DESIGN.md` tokens or the framework's steps); a one-off gap (`mt-[13px]`, `gap: 22px`) means there is no scale. Left edges align; gutters are even.

## Typography

A clear scale with obvious steps (product UI: about 1.125 to 1.2 between steps), taken from `DESIGN.md`. Body text 16px or close; prose lines around 65 to 75 characters (`max-w-prose`). More than one or two families, or more than three or four weights, is noise. Monospace is for code and data, not a "technical" costume.

## Color

One or two accents plus neutrals, as tokens, not raw palette classes or hex values scattered through components. Secondary text on a colored surface is tinted from that surface, not a flat gray. Color never carries meaning alone: pair it with text or an icon.

## Depth and surfaces

Shadows have an offset and a soft blur; zero-offset glows and hard block shadows are costume unless the whole design chose them. Cards inside cards are always wrong. Basic layout doesn't need cards: spacing and alignment group content.

## States

Hover, focus-visible, active, disabled, loading, error and empty exist for every interactive element and data region, and look designed (a skeleton shaped like the content, an empty state with a next step). A component with only its happy state is unfinished.

## Overload: what to remove

Ask what this screen is for, then remove what doesn't serve it: text repeating a heading, secondary actions competing with the primary one, decorative borders and backgrounds with no grouping job, too many colors or sizes (`ui-scan.mjs` counts them), widgets nobody needs for this task. Prefer "remove X" or "merge X into Y" over "restyle X".

## Finding shape

What the eye does now versus what it should do, and the specific change (the token, the weight, which element to remove). Mostly p2 and p3; overload that buries the primary action is p1.
