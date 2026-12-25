# EBRU — Tactile Turkish Paper Marbling Studio (v1 Design Spec)

**Date:** 2026-12-25  
**Target:** Static Web Application deployed to Cloudflare Pages (`*.pages.dev`)  
**Inspiration:** Hanmo (`hanmo.oooo.so`) — tactile desk presence, porcelain pigment dishes, wet specular sheen, calm minimalist craft UI.

---

## 1. Purpose & User Need

Provide a tactile, physically convincing digital studio for traditional Turkish Ebru (paper marbling) that feels like standing at a real marbling desk: dipping horsehair brushes and styluses into porcelain earth-pigment dishes, wiping on the rim, flicking droplets onto thickened kitre water, shaping patterns with biz (stylus) and tarak (comb), and lifting a 3D paper sheet off the tray edge to dry.

## 2. Core Constraints (Minimalism Without Loss)

- **Zero backend / zero accounts:** 100% client-side, static build for Cloudflare Pages (`dist/`).
- **Sharp, non-muddy marbling:** Analytical area-preserving diffeomorphisms on GPU with Catmull-Rom bicubic sampling so 50+ layers stay crisp instead of diffusing into mud.
- **Focused toolset (4 tools):** Horsehair Brush (`fırça`), Stylus (`biz`), Comb (`tarak`), Skimmer (`sıyırıcı`).
- **Authentic 6-dish palette:** *Çivit Mavisi* (Indigo), *Oksit Kırmızı* (Gülbahar), *Sarı Aşı* (Ochre), *Çam Yeşili* (Pine Green), *İs Siyahı* (Soot Black), and *Kitre / Öd Beyazı* (Clear/White ox-gall spreader) + tactile Ox-Gall (`Öd`) control.
- **Intentionally left out of v1:** User accounts, cloud gallery, social feeds, guided tutorial mode, 30+ color pickers, Photoshop-style layers, and 4K video encoding.

## 3. Architecture & Module Boundaries

| Module | Responsibility |
| --- | --- |
| `src/sim/marblingMath.ts` | Pure TypeScript analytical marbling math utilities (ox-gall radius scaling, drop area preservation, comb tine positions, undo ring-buffer logic) — unit-tested with Vitest. |
| `src/sim/MarblingEngine.ts` | WebGL2 ping-pong FBO pipeline (2048×1448) with Catmull-Rom bicubic resampling and analytical shaders: `drop`, `tine`, `comb`, `vortex`, `clear`. Manages 12-step GPU Undo ring buffer. |
| `src/sim/WaveField.ts` | 256×180 GPU damped 2D wave heightfield producing real-time surface normals for wet specular reflection on drops and stylus drags. |
| `src/scene/StudioScene.ts` | Three.js PBR studio scene: wooden/brass-trimmed tray (`tekne`), wet kitre water surface combining marbling texture + wave normals + subtle pigment granulation, and unified Pointer API raycasting. |
| `src/scene/PaperLift.ts` | 3D subdivided paper mesh animation: descend onto tray → absorb pigment mask → curl and peel off tray rim → settle into drying preview (wet gloss decaying to matte cotton paper). |
| `src/ui/PigmentTray.ts` | Interactive lower desk shelf with 6 porcelain pigment dishes (mini-canvas liquid surface, dip ripples, rim-wiping brush streaks), ox-gall dropper control, paper stock selector, and 4-tool rack. |
| `src/audio/FoleyAudio.ts` | Procedural Web Audio synthesizer (water drop plink, brush flick burst, liquid drag, paper peel rustle) with mute toggle. |
| `src/storage/GalleryStore.ts` | Local `IndexedDB` saved artworks + high-resolution PNG export composited with subtle paper fiber texture. |
| `src/main.ts` | Application bootstrap, state wiring, WebGL2 capability/context-loss handling, and top minimal toolbar. |

## 4. Interaction & Device Support

- Unified `PointerEvent` pipeline (`pointerdown`, `pointermove`, `pointerup`, `pressure`, `pointerType`) with `touch-action: none` on the tray and pigment dishes for seamless desktop mouse, touch, and Apple Pencil usage.
- Dipping into a pigment dish loads the active brush/stylus (visual liquid ripple + rim wipe mark) and updates the loaded color & charge.

## 5. Verification & Deployment

- **Unit tests:** `vitest` covering `marblingMath.ts` invariants (area preservation, ox-gall scaling, comb geometry, undo ring buffer).
- **Build & Typecheck:** `tsc --noEmit` and `vite build`.
- **Visual verification:** Live browser inspection of tray rendering, dish dipping/wiping, brush splatter, stylus/comb drags, and 3D paper peel.
- **Cloudflare Pages:** Static output in `dist/` with `wrangler.jsonc` / `public/_headers` ready for `npx wrangler pages deploy dist`.
