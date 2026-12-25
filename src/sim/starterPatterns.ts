import { StudioScene } from '../scene/StudioScene';
import { PIGMENTS } from '../types';

/**
 * Lays an authentic multi-layer traditional Ottoman Battal ground (~238 mineral drops)
 * covering the full tray: Indigo & Pine base wash, Ochre & Oxide Crimson stone cells,
 * and a delicate Neft (Somaki) lace mist.
 */
export function layTraditionalBattal(studio: StudioScene, seedStart: number): void {
  let seed = seedStart;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const [civit, gulbahar, sari, cam, isSiyahi, neft] = PIGMENTS;

  // Layer 1: Broad Battal ground wash (Çivit + Çam) covering the entire kitre surface
  for (let i = 0; i < 85; i++) {
    const p = i % 3 === 0 ? cam : civit;
    const u = 0.04 + rng() * 0.92;
    const v = 0.04 + rng() * 0.92;
    const r = 0.048 + Math.pow(rng(), 1.5) * 0.068;
    studio.marbling.addDrop(u, v, r, p.rgb, p.density, false);
  }

  // Layer 2: Warm earth stone cells (Sarı Aşı + Gülbahar) pushing indigo/pine into stone veins
  for (let i = 0; i < 75; i++) {
    const p = i % 2 === 0 ? sari : gulbahar;
    const u = 0.04 + rng() * 0.92;
    const v = 0.04 + rng() * 0.92;
    const r = 0.024 + Math.pow(rng(), 1.8) * 0.048;
    studio.marbling.addDrop(u, v, r, p.rgb, p.density, false);
  }

  // Layer 3: Deep accents (İs Siyahı + Çivit) & fine Neft (Somaki) lacy mist
  for (let i = 0; i < 36; i++) {
    const p = i % 3 === 0 ? isSiyahi : civit;
    const u = 0.05 + rng() * 0.9;
    const v = 0.05 + rng() * 0.9;
    const r = 0.014 + Math.pow(rng(), 2.0) * 0.028;
    studio.marbling.addDrop(u, v, r, p.rgb, p.density, false);
  }

  for (let i = 0; i < 42; i++) {
    const u = 0.05 + rng() * 0.9;
    const v = 0.05 + rng() * 0.9;
    const r = 0.008 + Math.pow(rng(), 2.2) * 0.022;
    studio.marbling.addDrop(u, v, r, neft.rgb, neft.density, true);
  }

  studio.wave.disturb(0.5, 0.5, 0.12, 0.26);
}

export function seedStarterEbru(studio: StudioScene): void {
  layTraditionalBattal(studio, 1337);
}
