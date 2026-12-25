/**
 * Pure analytical marbling mathematics & bounded state structures.
 * Kept framework-free so every invariant can be verified with Vitest.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface SplatterDrop {
  x: number;
  y: number;
  radius: number;
}

/**
 * Computes effective drop radius in aspect-corrected UV units from base size,
 * ox-gall (öd) concentration [0.15..1.0], and pointer pressure [0..1].
 */
export function computeDropRadius(
  baseRadius: number,
  oxGall: number,
  pressure: number
): number {
  const clampedGall = Math.max(0.15, Math.min(1.0, oxGall));
  const clampedPressure = Math.max(0.1, Math.min(1.0, pressure));
  const gallFactor = 0.45 + clampedGall * 1.15;
  const pressureFactor = 0.74 + clampedPressure * 0.52;
  return baseRadius * gallFactor * pressureFactor;
}

/**
 * Exact inverse of Aubrey Jaffer's area-preserving circular drop diffeomorphism.
 * Forward: P' = C + (P - C) * sqrt(1 + r^2 / |P - C|^2)
 * Inverse: P  = C + (Q - C) * sqrt(1 - r^2 / |Q - C|^2)  for |Q - C| > r
 *
 * Returns null when Q lies inside the new pigment drop (|Q - C| <= r).
 */
export function inverseDropMap(
  qx: number,
  qy: number,
  cx: number,
  cy: number,
  r: number
): Vec2 | null {
  const dx = qx - cx;
  const dy = qy - cy;
  const distSq = dx * dx + dy * dy;
  const rSq = r * r;
  if (distSq <= rSq) {
    return null;
  }
  const scale = Math.sqrt(1.0 - rSq / distSq);
  return {
    x: cx + dx * scale,
    y: cy + dy * scale,
  };
}

/**
 * Forward area-preserving drop transform (used to verify inverse round-trip & area conservation).
 */
export function forwardDropMap(
  px: number,
  py: number,
  cx: number,
  cy: number,
  r: number
): Vec2 {
  const dx = px - cx;
  const dy = py - cy;
  const distSq = dx * dx + dy * dy;
  if (distSq < 1e-12) {
    return { x: cx + r, y: cy };
  }
  const scale = Math.sqrt(1.0 + (r * r) / distSq);
  return {
    x: cx + dx * scale,
    y: cy + dy * scale,
  };
}

/**
 * Generates an authentic horsehair brush (at kılı fırça) splatter rain around (cx, cy):
 * log-normal size distribution of primary, medium, and fine mist droplets,
 * just like tapping a rose-branch brush against the index finger.
 */
export function generateSplatterDrops(
  cx: number,
  cy: number,
  oxGall: number,
  pressure: number,
  velocity: number,
  rng: () => number = Math.random,
  isNeft = false
): SplatterDrop[] {
  const drops: SplatterDrop[] = [];
  const baseScale = isNeft ? 0.022 : 0.044;
  const mainRadius = computeDropRadius(baseScale, oxGall, pressure);

  // 1-2 medium-large primary droplets near the tap zone
  const primaryCount = isNeft ? 3 : 2;
  for (let i = 0; i < primaryCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * (isNeft ? 0.09 : 0.045);
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    if (x < 0.015 || x > 0.985 || y < 0.015 || y > 0.985) continue;
    drops.push({
      x,
      y,
      radius: mainRadius * (0.68 + rng() * 0.48),
    });
  }

  // Natural horsehair mist spray: 12-22 smaller & micro droplets across a broad organic cloud
  const speedBoost = Math.min(6, Math.floor(velocity * 14));
  const mistCount = (isNeft ? 16 : 12) + Math.floor(rng() * 6) + speedBoost;
  const spread = (isNeft ? 0.24 : 0.18) + oxGall * 0.06 + Math.min(0.1, velocity * 0.35);

  for (let i = 0; i < mistCount; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = Math.pow(rng(), 0.62) * spread;
    const x = cx + Math.cos(angle) * dist;
    const y = cy + Math.sin(angle) * dist;
    if (x < 0.012 || x > 0.988 || y < 0.012 || y > 0.988) continue;

    // Log-normal-like power distribution: many tiny mineral speckles, fewer medium drops
    const sizeWeight = Math.pow(rng(), 2.2);
    const subRadius = mainRadius * (0.14 + sizeWeight * 0.58);
    drops.push({ x, y, radius: subRadius });
  }

  return drops;
}

/**
 * Subdivides a pointer segment into short smooth steps so fast mouse/pencil drags
 * curve organically through viscous kitre instead of forming straight polygon kinks.
 */
export function subdivideSegment(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  maxStep = 0.016
): Array<[number, number, number, number]> {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return [];

  const steps = Math.max(1, Math.ceil(dist / maxStep));
  const result: Array<[number, number, number, number]> = [];
  let px = x0;
  let py = y0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const nx = x0 + dx * t;
    const ny = y0 + dy * t;
    result.push([px, py, nx, ny]);
    px = nx;
    py = ny;
  }
  return result;
}

/**
 * Returns evenly spaced comb tooth coordinates in [0, 1] with margins.
 */
export function computeCombOffsets(tineCount: number): number[] {
  const count = Math.max(2, Math.floor(tineCount));
  const margin = 0.05;
  const span = 1 - margin * 2;
  const offsets: number[] = [];
  for (let i = 0; i < count; i++) {
    offsets.push(margin + (span * i) / (count - 1));
  }
  return offsets;
}

/**
 * Pure reference of the localized comb displacement envelope:
 * Ensures comb teeth ONLY deform pigment along the actual swept segment [0, segLen]
 * and within the physical comb half-width, leaving un-swept regions untouched.
 */
export function computeCombEnvelope(
  along: number,
  segLen: number,
  perpToNearestTooth: number,
  absProjFromCombCenter: number,
  combHalfWidth: number,
  width: number
): number {
  if (segLen <= 1e-6 || absProjFromCombCenter > combHalfWidth) {
    return 0;
  }
  const clampedAlong = Math.max(0, Math.min(segLen, along));
  const endDist = Math.abs(along - clampedAlong);
  const longFalloff = Math.exp(-endDist / Math.max(0.012, width * 2.2));
  const toothFalloff = Math.pow(2, -perpToNearestTooth / Math.max(0.003, width));
  return longFalloff * toothFalloff;
}

/**
 * Fixed-capacity ring buffer for bounded Undo snapshots.
 */
export class UndoRingBuffer<T> {
  private readonly capacity: number;
  private items: T[] = [];

  constructor(capacity: number) {
    if (capacity < 1) {
      throw new Error('UndoRingBuffer capacity must be >= 1');
    }
    this.capacity = capacity;
  }

  push(item: T, onEvict?: (evicted: T) => void): void {
    if (this.items.length >= this.capacity) {
      const evicted = this.items.shift();
      if (evicted !== undefined && onEvict) {
        onEvict(evicted);
      }
    }
    this.items.push(item);
  }

  pop(): T | undefined {
    return this.items.pop();
  }

  clear(onEvict?: (item: T) => void): void {
    if (onEvict) {
      for (const item of this.items) {
        onEvict(item);
      }
    }
    this.items = [];
  }

  get size(): number {
    return this.items.length;
  }
}
