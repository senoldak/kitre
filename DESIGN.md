---
name: EBRU — Candlelit Marbling Atelier
description: Warm nocturnal Ottoman marbling workbench illuminated by beeswax candlelight, hearth embers, and a rainy winter window.
colors:
  desk-walnut: "#1c140f"
  desk-deep: "#110c09"
  surface-card: "#231912"
  ink-ivory: "#f3e8d7"
  ink-muted: "#b8a48c"
  brass-primary: "#d4a65a"
  brass-bright: "#d8a757"
  brass-deep: "#9f702d"
  indigo-mark: "#396296"
  paper-cream: "#f4ede0"
  ink-on-brass: "#19120c"
typography:
  display:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "1.55rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.14em"
  headline:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "1.65rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "normal"
  body:
    fontFamily: "Source Sans 3, system-ui, -apple-system, sans-serif"
    fontSize: "0.82rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "normal"
  label:
    fontFamily: "Source Sans 3, system-ui, -apple-system, sans-serif"
    fontSize: "0.72rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.01em"
rounded:
  sm: "8px"
  md: "14px"
  lg: "20px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.brass-primary}"
    textColor: "{colors.ink-on-brass}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "34px"
  button-primary-hover:
    backgroundColor: "{colors.brass-bright}"
  button-icon:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink-ivory}"
    rounded: "{rounded.pill}"
    padding: "0 11px"
    height: "34px"
---

# Design System: EBRU — Candlelit Marbling Atelier

## Overview

**Creative North Star: "The Candlelit Artisan Workbench"**

The interface recedes around the physical marbling bath (`tekne`), allowing warm beeswax candlelight, brushed brass hardware, oiled Anatolian walnut, and the rainy/snowy night window to command full visual attention. Every UI surface feels carved from smoked walnut glass and antique brass rather than overlaid as sterile software chrome.

**Key Characteristics:**
- Warm dark-ground nocturnal studio palette contrasting against a cool midnight rainy window.
- Glass-smoked pill controls (`backdrop-filter: blur(12px–18px)`) with hairline antique-gold borders.
- Physical craft continuity across 3D scene props (ceramic water bowl, beeswax candle, rose-branch brush, 19-tine comb) and lower porcelain pigment dishes.
- Trilingual layout resilience (`TR`, `EN`, `NO`) with full diacritic support and zero-wrap single-row framing.

## Colors

The palette draws exclusively from oil-rubbed walnut, antique brass, warm beeswax light, and unbleached marbling paper.

### Primary
- **Antique Brass** (`#d4a65a`): Active borders, selected dish rings, `Öd` slider thumb, active paper/language pills, gallery count badge, and primary focus rings.
- **Burnished Brass Gradient** (`#c99748` → `#9f702d`): Reserved exclusively for the primary **Pull Print / Kağıt Al** call to action.

### Neutral
- **Deep Walnut Ground** (`#1c140f` / `#110c09`): Ambient viewport radial backdrop framing the 3D desk.
- **Smoked Card Surface** (`#231912`): Modals (`Print Preview`, `Gallery`) and translucent tool shelf base.
- **Parchment Ivory** (`#f3e8d7`): Primary high-contrast foreground text on smoked walnut surfaces.
- **Warm Taupe** (`#b8a48c`): Secondary labels, subtitles, and metadata.
- **Cream Ebru Paper** (`#f4ede0`): Background frame inside the print drying preview modal.
- **Dark Espresso Ink** (`#19120c`): High-contrast text placed directly on solid Antique Brass pills and badges.

**The Rare Brass Rule.** Solid antique brass fills appear only on the single primary action (`Kağıt Al`) and active toggle states (`TR/EN/NO`, active paper pill, badge). All resting controls remain smoked walnut.

## Typography

**Display Font:** `Cormorant Garamond`, Georgia, serif  
**Body Font:** `Source Sans 3`, system-ui, -apple-system, sans-serif

**Character:** Classical calligraphic serif display paired with a warm humanist sans engineered for crisp small-size legibility across Turkish (`ç, ğ, ı, İ, ö, ş, ü`) and Norwegian (`æ, ø, å`) diacritics.

### Hierarchy
- **Display** (`600`, `1.55rem`, `1.0`, `0.14em` tracking): Spaced `EBRU` brand wordmark accompanied by italic subtitle (`Atölye` / `Atelier`).
- **Headline** (`600`, `1.65rem`, `1.1`): Modal titles (`Kağıt Alındı`, `Atölye Galerisi`).
- **Body** (`400`, `0.82rem`, `1.4`): Status copy, hints, empty states, and dialog descriptions.
- **Label** (`500`, `0.72rem`, `1.2`): Porcelain dish labels, tool names, paper pills, and tabular percentage readout (`font-variant-numeric: tabular-nums`).

## Layout

- **3-row full-viewport shell (`#app`):** `grid-template-rows: auto minmax(0, 1fr) auto; height: 100dvh; max-width: 100vw; overflow: hidden;` with `env(safe-area-inset-*)` padding.
- **Top bar (`.topbar`):** Single-row flex (`nowrap`) with left brand + `TR/EN/NO` switch and right action pills (`Undo`, `Battal`, `Skim`, `Rain`, `Sound`, `Gallery`, `Pull Print`).
- **Center stage (`.stage`):** Hosts the full-bleed Three.js WebGL2 canvas (`33°` artisan tilt, walnut/brass tray + 3D candle + 3D ceramic water bowl + rainy/snowy night window).
- **Lower shelf (`.desk-shelf`):** Centered `fit-content` dock (`max-width: 100%`) containing 6 glazed porcelain pigment dishes, `Öd` slider + paper selector, and 4 tool buttons.
- **Breakpoints:** `1180px` (compact desktop/laptop), `960px` (icon-only top actions, tighter dishes), `640px` (mobile), plus `@media (pointer: coarse)` enforcing `44px` minimum touch targets and `@media (prefers-reduced-motion: reduce)`.

## Elevation & Depth

Depth combines physical WebGL2 lighting (`PCFSoftShadowMap` shadows from the candle/hearth, `PMREM` reflections, `EffectComposer` selective `UnrealBloomPass`, analog film grain, and warm vignette) with soft smoked-glass UI elevation.

- **Shelf dock:** `0 16px 40px rgba(8, 5, 3, 0.55), 0 1px 0 rgba(255, 224, 176, 0.12) inset`
- **Primary button:** `0 6px 20px rgba(212, 166, 90, 0.24)`
- **Modals:** `0 24px 64px rgba(24, 18, 12, 0.28)` over a blurred dark veil (`rgba(28, 22, 16, 0.48)`)

## Shapes

- **Pill controls (`999px`):** All top-bar buttons, language switcher, paper pills, hint pill, and badges.
- **Rounded docks & cards (`20px–24px`):** Lower workbench shelf (`24px`) and modal cards (`20px`).
- **Tool buttons (`14px`):** Softly rounded individual resting pads inside the tool rack.
- **Porcelain dishes (`50%`):** Circular glazed mini-canvases with active antique-brass halo ring.

## Components

### Buttons
- **Primary (`Kağıt Al` / `Pull Print`):** Burnished brass gradient pill with `#19120c` semibold text and `15px` inline SVG icon.
- **Secondary / Icon (`.icon-btn`):** Smoked walnut translucent pill (`rgba(34, 24, 17, 0.72)`) with hairline gold border; brightens gently on hover.
- **Focus state:** Crisp `2px solid #d4a65a` (`offset: 2px`) across all buttons and inputs (`:focus-visible`).

### Porcelain Pigment Dishes
- **Interactive circular canvases:** Show radial liquid glaze depth, concentric dip ripples, and persistent bristle wipe marks on the glazed white rim.

### Modals (`Print Preview` & `Gallery`)
- Accessible `role="dialog"` + `aria-modal="true"`, keyboard focus trapping (`Tab`/`Shift+Tab`), `Escape` dismissal, and focus restoration back to the triggering control.
- `Print Preview` features an animated wet-to-matte sheen overlay fading smoothly as the marbled sheet dries.

## Do's and Don'ts

### Do:
- **Do** keep the single-viewport workbench free of horizontal or vertical page scroll.
- **Do** pair every interactive control with visible `:focus-visible` brass rings and localized `TR`/`EN`/`NO` labels (`aria-label`, `title`).
- **Do** keep SVG icons consistent (`stroke-width: 1.5–1.7`, explicit `width`/`height` attributes to prevent FOUC).
- **Do** theme native browser surfaces (`::selection`, `scrollbar-color`, `theme-color: #1c140f`).

### Don't:
- **Don't** introduce light-mode white backgrounds or flat primary RGB colors into the nocturnal atelier chrome.
- **Don't** let secondary controls compete with the single burnished-brass primary action (`Kağıt Al`).
- **Don't** use `innerHTML` with dynamic data or bypass the CSP in `public/_headers`.
