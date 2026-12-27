# Generic design tells ("AI slop")

The test: could an unrelated product ship this screen unchanged? If yes, it reads as generated or templated, and users notice. When building, avoid these by default; when verifying, flag them. `ui-scan.mjs` catches the ones marked *(scan)*.

## Scaffolds

- A grid of same-size cards, each icon + heading + two lines, as the page's whole structure.
- The hero-metric block: big number, small label, a row of supporting stats, with no real data behind it.
- A small uppercase eyebrow or kicker above every heading.
- Section numbers (01, 02, 03) when the order carries no meaning.
- A modal for something that needs neither interruption nor focus protection.
- Cards inside cards *(scan: nested `<Card>`)*.

## Surface habits

- Gradient text for emphasis *(scan)*: weight or size should carry it.
- Glass, blur and glow as decoration rather than a deliberate effect *(scan)*.
- A thick colored border on one side of cards, list items or alerts *(scan)*.
- Hard offset block shadows on an interface that is not otherwise neo-brutalist.
- Emoji or unicode symbols standing in for an icon set *(scan)*; icons of mixed stroke and weight.
- Monospace as a "technical" costume instead of for code or data.
- Sparklines, progress rings and soft rounded rectangles standing in for real content.

## Copy

"Unlock the power of", "Seamlessly", "Elevate your workflow", "Revolutionize", "In today's fast-paced world", "Supercharge", "Cutting-edge" *(scan)*: copy that says nothing specific about this product. Feature lists of three with parallel, empty phrasing. Lorem ipsum or placeholder names left in *(scan)*.

## Making it specific

Replace each tell with something only this product has: its real content and data, its vocabulary, its imagery, its actual numbers. Severity p2 on Persuade surfaces, where character is the product; p3 elsewhere. A pattern the product clearly chose on purpose and executes well (documented in `DESIGN.md`) is a brand decision, not a tell.
