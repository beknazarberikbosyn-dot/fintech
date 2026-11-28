---
name: Saq
description: A second opinion before a financial "yes" — risk pecked into stone, mark by mark.
colors:
  stone-deep: "#110f0c"
  stone: "#1a1713"
  stone-raised: "#24201b"
  stone-edge: "#34302a"
  mark: "#ded4c4"
  mark-2: "#a79d8e"
  mark-3: "#7d7468"
  safe: "#93b08c"
  check: "#d9a441"
  stop: "#ce5f3f"
typography:
  display:
    fontFamily: "Literata Variable, Literata, Georgia, serif"
    fontSize: "3.875rem"
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  heading:
    fontFamily: "Literata Variable, Literata, Georgia, serif"
    fontSize: "1.625rem"
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: "-0.012em"
  verdict:
    fontFamily: "Literata Variable, Literata, Georgia, serif"
    fontSize: "2.875rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Golos Text Variable, Golos Text, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Golos Text Variable, Golos Text, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.02em"
rounded:
  sm: "9px"
  md: "14px"
  slab: "18px"
  pill: "999px"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "24px"
  s6: "32px"
  s7: "48px"
  s8: "72px"
components:
  button-primary:
    backgroundColor: "{colors.mark}"
    textColor: "{colors.stone}"
    rounded: "{rounded.md}"
    padding: "0 24px"
    height: "52px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.mark}"
    rounded: "{rounded.md}"
    padding: "0 24px"
    height: "52px"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.mark}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "40px"
  slab:
    backgroundColor: "{colors.stone-deep}"
    textColor: "{colors.mark}"
    rounded: "{rounded.slab}"
    padding: "12px"
  field-input:
    backgroundColor: "{colors.stone-deep}"
    textColor: "{colors.mark}"
    rounded: "{rounded.sm}"
    height: "46px"
---

# Design System: Saq

## Overview

Tamgaly stone at night. The ground is desert-varnished carbon rock; every datum is pecked into it as round struck dots. The risk score is a 10×10 field: struck dots fill row by row so the number is countable, and they are grouped by reason in the order the reasons are listed, so every strike belongs to a cause. Reasons are rows of dots, the 90-day forecast is a pecked trail, dividers are pecked rules, and the logo is an open eye of dots. The page is dark because the decisive moment is a phone in a dorm bed at night, and relief needs a dark surface.

Authority comes from pressure, not decoration: one recessed slab per screen carries relief, everything else is flat stone.

## Colors

### Neutral
- **Stone** `#1a1713` — body ground, with a faint SVG fractal-noise grain.
- **Stone deep** `#110f0c` — recessed surfaces: the paste slab, inputs.
- **Stone raised** `#24201b` — chat bubbles, evidence rows, matrix cells, current chat.
- **Stone edge** `#34302a` — scrollbar thumb.
- **Mark** `#ded4c4` — pecked bone: text, primary button, struck dots in neutral contexts.
- **Mark 2** `#a79d8e` — secondary text (6.6:1 on stone). **Mark 3** `#7d7468` — large/decorative only, remainder dots, baseline chart line.
- Alpha marks `rgba(222,212,196,.12/.22/.35)` — hairlines, unstruck dots, dotted borders.

### Verdict system (lichen and oxide)
- **Safe** `#93b08c` grey-green lichen.
- **Check** `#d9a441` ochre lichen; also focus ring, caret, selection, the logo's pupil.
- **Stop** `#ce5f3f` haematite (4.6:1 on stone).

### Named Rules
- **The Marks-Not-Flood Rule:** verdict colours appear on struck dots, the verdict word and the reason swatches only. No red banners, no coloured panels, no coloured body text.
- **Never colour alone:** every verdict is word + dot glyph + number.

## Typography

Literata (variable, optical size axis) for headlines, the verdict word and quotes; Golos Text (variable) for UI, labels and every number, always with tabular figures. Both cover Kazakh Cyrillic (Ә Ғ Қ Ң Ө Ұ Ү Һ І) and ₸.

### Hierarchy
- Scale (phone-derived, ~1.3): 13 / 15 / 17 / 20 / 26 / 34 / 46 / 62 px.
- Display 62 (desktop check headline), 46 page heads, 34 phone heads, 26 section heads; verdict word clamps 28–46 with `opsz` 72.
- Body 17/1.55, measure ≤ 62ch. Labels 13 semibold, +0.02em.
- Evidence quotes: Literata italic 15.

## Layout

- Wrap max 1180px, gutters 16px phone / 32px ≥720px.
- Check page: 7/5 columns ≥900px (slab left, sticky dot field right); phone stacks with the field and verdict side by side (132px + rest).
- Grid children always `min-width: 0` and tracks `minmax(0, …)` so long Kazakh words never push the page sideways.
- One spacing rhythm (4–72px), more space above a heading than below.

## Elevation & Depth

Depth is relief, not shadow. The only raised/recessed effect is the slab: inset `0 3px 6px rgba(0,0,0,.55)` plus a 1px bone highlight at the bottom edge — raking light into a pressed surface. No drop shadows, no glass, no glows. Focus on the slab adds a 2px ochre ring.

## Shapes

Rounded but solid: 9px inputs, 14px buttons, 18px slab, pills for chips and the language switch. Dotted 1.5px borders mark tappable "unstruck" choices (chips, evidence radios); a struck/selected chip turns solid.

## Components

### Buttons
- **Primary:** bone fill, carbon text, 52px tall, `scale(.97)` on press (160ms ease-out). One per view.
- **Ghost:** transparent with 1px inset bone-35% ring.

### Chips
Dotted pill; pressed = solid border + 12% bone tint.

### Slab (signature)
The recessed paste box. Auto-grows with content (no resize grip). Full-width Check above Screenshot on phones.

### Dot field (signature)
10×10 SVG, struck r 2.9, unstruck r 1.25 at 22% bone. Groups by reason with opacity 1 / .66 / .42, neutral remainder in mark-3. Strike animation: scale .45→1 + opacity, random hammer order, ≤650ms total, starts only when ≥60% visible; none under reduced motion.

### Reason row
Sans 20 semibold title, swatch + "46 точек", a 20-dot bar on the same 100-dot scale, plain-language why, italic quote of the matched words.

### Navigation
Sticky solid header: eye logo, links (nowrap), KZ/RU/EN pill switch; phone uses a menu sheet with Literata links.

## Do's and Don'ts

### Do:
- Make every number countable as marks or traceable to a reason.
- End every verdict with an action and where to report.
- Label synthetic data as synthetic.
- Keep one register: informal "ты / сен" in RU and KZ.

### Don't:
- Don't use red floods, warning triangles, or alarm caps.
- Don't use gradient gauges, balance-number heroes, card illustrations or neon on dark.
- Don't wrap sections in cards or put kickers/eyebrows above headings.
- Don't animate anything except the strike.
