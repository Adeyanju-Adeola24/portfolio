# Portfolio — Adeyanju Adeola

A portfolio site that **assembles itself**. Twelve agents fly in, place the
headline, wire the cards, count the numbers and sign it off — live, in the
browser.

Original implementation. No frameworks, no build step, no dependencies.

## Highlights

- **Agent build** — every section is placed by a cursor agent working to a
  16-layer schedule. The page starts as a blueprint and fills in.
- **Typed headline** — the hero title is typed character by character.
- **Count-up stats** — numbers animate when the stats section scrolls into view.
- **Spotlight cards** — bento tiles track the cursor with a radial glow.
- **Magnetic buttons** — primary actions lean toward the pointer.
- **Slow glide** — press `A` and the whole build slows to 0.45×.

## Controls

| Key | Action |
|---|---|
| `Space` | start the build / skip to the finished page |
| `R` | replay the build from the top |
| `A` | toggle slow glide |
| `Esc` | skip |

## Structure

```
index.html   markup + layer schedule (data-layer / data-build)
style.css    design system, blueprint → built states
script.js    agent engine, counters, interactions
```

## Accessibility

- `prefers-reduced-motion` skips the animation entirely
- Without JavaScript the page renders normally
- Keyboard accessible once the build completes
