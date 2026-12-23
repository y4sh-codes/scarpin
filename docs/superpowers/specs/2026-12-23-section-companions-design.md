# Section Companions — Design

Date: 2026-12-23
Status: draft for approval

## Intent

Make the InnoFusion 4.0 landing feel like a guided walk through the castle:
each chapter has a resident Harry Potter character who greets the visitor,
explains what that section is for, and points at what to do. The characters
are companions attached to sections, not one mascot that follows the page.

The reference (innofusion.tech) does this with Clash of Clans troops: cut-out
characters in the hero, a mentor wall where each mentor card carries a troop,
timeline waypoints that pair a building with a character, and prize cards with
a character each. We borrow the *companion-per-section* idea, not its cartoony
style; our site is painterly, dark, parchment-and-gold.

## Goals

- A companion appears once per major section, animated in on scroll, idle-
  animated, with one short and genuinely useful line.
- It reads as part of the existing Harry Potter theme, not a sticker.
- It never blocks content, links, or the existing sticky-scroll choreography.
- Reusable component plus per-section data, so adding or removing a companion
  is a one-line change.
- Ship a pilot on three sections first; expand only if it looks good.

## Non-goals

- No persistent follower companion (the fallback if the pilot disappoints).
- No voice acting, dialogue trees, or interactive tutorial.
- No 3D character rigs or video assets.
- No new animation dependency; Motion and GSAP already drive the site.

## Anti-goals

The feature fails if it: hides content or intercepts clicks, causes layout
shift, ships heavy assets, ignores `prefers-reduced-motion`, only works on
desktop, or makes hints hover-only.

## Approaches considered

1. **Per-section companions (chosen).** A character anchored in each section,
   entering with that section, one hint each. Matches the reference, cheap to
   tune per section, easy to remove one or all.
2. **One persistent companion.** A single character fixed to the viewport
   that follows the scroll and changes pose/line per section. More continuous
   guidance, but it competes with the existing sticky stages and the dialog,
   and one wrong line follows the visitor everywhere.
3. **First-visit walkthrough.** A character steps the visitor through the site
   once, then disappears. Best for onboarding, worst for ambience, and the
   most interaction logic to maintain.

The user picked option 1 first, with option 2 kept as the fallback if the
pilot doesn't feel right.

## Design

### Look

Portrait medallions: an arched, gold-filigree frame with a parchment backing,
the character painted inside, in the site's dark-fantasy palette. A framed
portrait is a Harry Potter motif (the moving portraits) and it removes the
need to key character art out of its background. Small warm glow behind the
frame, matching `.timeline-tip` and `.sorting-hat` treatments.

### Component

`src/components/public/companion.tsx`:

```tsx
<Companion id="hermione" side="left" />
```

- Reads its character data from a `companions` map in `landing-content.ts`
  (name, portrait file, line, side). It is mounted explicitly inside each
  section's stage in `landing.tsx`; there is no central anchor registry, so
  "one-line change" means one JSX line.
- Client component using Motion's `whileInView` for the entrance (once),
  CSS keyframes for the idle bob, and a pop-in speech bubble.
- The bubble shows the character's name and the line. Its dismiss button
  hides only the bubble; the portrait stays and is itself a button that
  toggles the bubble back, with an accessible name like "Toggle tip from
  Hermione". Focus never leaves the portrait button on dismiss.
- Art is `alt=""` and `aria-hidden`; the line is real text in the DOM from
  mount, animated visually only. No `aria-live`, so it never interrupts a
  screen reader, but it stays readable in browse order.
- Respects `prefers-reduced-motion` through the existing helpers in
  `src/lib/motionTokens.ts`: static frame and bubble, no bob, no entrance.

### Placement

Absolutely positioned in the section corner opposite its main content, at a
z-index above section backgrounds but below the header, dialogs, and music
toggle. `pointer-events: none` on the art, `pointer-events: auto` only on the
dismiss button.

- Desktop: 120–160px medallion, bubble beside it.
- Tablet (≤1100px): ~104px.
- Phone (≤760px): ~72–84px, absolutely positioned in the section's bottom
  corner (never viewport-fixed), bubble above it, safe-area padding
  respected. Hidden in the hero and any stage where it would cover primary
  actions.

In sticky stages (Timeline, Grounds, Hall) the companion is mounted inside
the stage and stays for the section's pinned duration, like the existing hat
on the timeline trail; the bubble can be dismissed at any time. It is not
re-mounted per viewport.

Existing section art is kept: Hermione sits opposite the Sorting Hat in
Disciplines, Ron opposite the hat-tipped trail in Timeline, and Hedwig away
from the eagle-delivery animation in Rewards.

### Roster

| Section | Character | Line |
|---|---|---|
| Hero | Harry | Pick your path, then register for the adventure. |
| Disciplines | Hermione | Choose a discipline to unroll its scroll. |
| Timeline | Ron | Keep scrolling; the path lights as you go. |
| FAQ | Luna | Tap a question and the answer appears. |
| Sponsors | Dumbledore | Ready to join? The gates are open. |
| Unmounted | Snape | Read the fine print before you register. |

The portraits all come from one supplied sheet, so the cast is fixed to
these six characters. Snape has no section yet. Existing hat, eagle and
wand art stays where it is.

### Art

The six portraits (Harry, Hermione, Ron, Dumbledore, Luna, Snape) are
cropped from a character sheet supplied by the project owner: each panel is
cut to 162×288 and encoded to WebP (≤12 KB each) under
`public/innofusion/companions/`. `CREDITS.txt` there records the provenance
and that the underlying fan illustration belongs to its original artist.
No AI generation is involved.

### Mounts

Harry (hero, fades with the first chapter), Hermione (Disciplines), Ron
(Timeline), Luna (FAQ) and Dumbledore (Sponsors) are mounted. Snape is in
the roster but unmounted until a section suits him. On phones the dense
stages (Timeline) drop the companion, while Disciplines and Sponsors put it
back in normal flow so it never covers a heading or a button.

### Files

- `src/components/public/companion.tsx` (new)
- `src/components/public/landing-content.ts` (roster data)
- `src/components/public/landing.tsx` (mount one per section)
- `src/app/globals.css` (frame, bubble, responsive, reduced motion)
- `public/innofusion/companions/*.webp` + `CREDITS.txt` (new)

### Pilot and roll-out

1. Build the component and the three pilot companions.
2. Run `just dev-ui`, capture 1440 / 1024 / 390 px screenshots of each pilot
   section with Playwright.
3. The user reviews: keep, adjust, or drop in favour of the persistent
   companion.
4. If kept, roll out to the remaining sections using the same component.

### Verification

`just lint`, `just typecheck`, `just knip`, `just build`, plus the three-width
visual pass. No new unit tests for pure decoration; the roster type is checked
by TypeScript.

## What's left to the builder

Exact frame ornament, whether portraits blink or track the pointer, final
roster and copy, exact per-section offsets, and whether the bubble dismiss is
remembered across visits.
