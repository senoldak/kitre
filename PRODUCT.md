# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Anyone curious about traditional Turkish Ebru (paper marbling) — art enthusiasts, hobbyists, and calm-craft explorers on desktop or tablet/touch devices — looking for a tactile, unhurried studio experience rather than a complex drawing suite.

## Product Purpose
Bring the physical presence and calming ritual of a traditional Turkish Ebru desk into the browser: dipping a horsehair brush into glazed earth-pigment dishes, flicking Battal grounds onto thickened kitre water, shaping patterns with biz, comb, and vortex tools, rinsing tools in a 3D ceramic bowl, and pulling a 3D sheet of marbled paper to dry and keep.

## Positioning
Combines sharp, non-muddy analytical area-preserving marbling diffeomorphisms (with Kubelka-Munk-inspired pigment optics and Catmull-Rom sampling) inside a real-time candlelit, rain-and-snow window 3D atelier with 100% procedural royalty-free Web Audio foley — running completely client-side on static hosting with zero backend.

## Operating Context
- Desktop mouse, tablet stylus (Apple Pencil / Pointer API pressure), and touch screens.
- Quiet atmospheric sessions with optional procedural rain, distant thunder, wind-rattled window pane, water drop plinks, and paper peel audio.
- Trilingual audience: Turkish (`TR`), English (`EN`), and Norwegian Bokmål (`NO`).

## Capabilities and Constraints
- **Zero backend / zero accounts:** 100% client-side static build (`dist/`) targeting Cloudflare Pages (`*.pages.dev`).
- **4 core tools:** Horsehair Brush (`Fırça`), Stylus (`Biz`), 19-tine Comb (`Tarak`), and Thick Swirl Stylus (`Girdap`).
- **6 traditional earth pigments + Neft:** *Çivit*, *Gülbahar*, *Sarı Aşı*, *Çam*, *İs Siyahı*, and *Neft* (turpentine Somaki opener) with Ox-Gall (`Öd`) control.
- **3D desk props:** Interactive walnut/brass tray (`Tekne`), glazed ceramic rinse-water bowl (parks 3D tool and tints with diffused pigment), and clickable beeswax candle (blow out / relight).
- **Local persistence & export:** IndexedDB studio gallery, 2K PNG print export, 12-step GPU Undo.
- **Intentionally excluded in v1:** User accounts, cloud gallery/social feed, guided tutorial lessons, 30+ color pickers, layered editor UI, and video encoding.

## Brand Commitments
- **Name:** `EBRU` (localized subtitle: *Atölye* / *Atelier*).
- **Languages:** Turkish (`tr`), English (`en`), Norwegian Bokmål (`no`), persisted in `localStorage`.
- **Atmosphere:** Warm candlelit & fireplace-hearth nocturnal atelier beside a rainy/snowy window pane.

## Evidence on Hand
- Working WebGL2 + Three.js application in `src/` with procedural textures, shaders, and audio (`dist/` ~170 KB gzip total, split into `index` and `vendor-three`).
- Unit tests in [marblingMath.test.ts](file:///c:/DEPO/KOD%20DEPOSU/eBRu/src/sim/marblingMath.test.ts) (9/9 passing).
- No external testimonials, analytics, or production domain live yet (`ebru-atelier.pages.dev` and `kitre.pages.dev` verified free via DNS; deploy pending).

## Product Principles
1. **Tactile truth over digital chrome:** Every interaction echoes physical craft (porcelain rim wipes, viscous kitre, tool parked in water, paper curl & drying sheen).
2. **Crisp marbling forever:** Patterns deform analytically without blurring into digital mud.
3. **Calm minimal surface:** Keep the workbench uncluttered; only essential controls live on the frame.
4. **Zero-dependency privacy:** All prints, audio, and textures stay local in the browser.

## Accessibility & Inclusion
- Keyboard shortcuts (`1–4` tools, `Ctrl+Z` undo, `Escape` modals) and visible focus states required across controls.
- Respect `prefers-reduced-motion` while preserving clear state transitions.
- Full diacritic support for Turkish (`ç, ğ, ı, İ, ö, ş, ü`) and Norwegian (`æ, ø, å`).
