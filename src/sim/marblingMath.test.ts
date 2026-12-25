import { describe, expect, it } from 'vitest';
import {
  computeCombEnvelope,
  computeCombOffsets,
  computeDropRadius,
  forwardDropMap,
  generateSplatterDrops,
  inverseDropMap,
  subdivideSegment,
  UndoRingBuffer,
} from './marblingMath';

describe('marblingMath analytical invariants', () => {
  it('inverseDropMap is the exact inverse of forwardDropMap outside the drop', () => {
    const cx = 0.42;
    const cy = 0.58;
    const r = 0.085;
    const samples = [
      [0.1, 0.2],
      [0.43, 0.59],
      [0.85, 0.9],
      [0.42, 0.58 + 0.001],
    ];

    for (const [px, py] of samples) {
      const q = forwardDropMap(px, py, cx, cy, r);
      const back = inverseDropMap(q.x, q.y, cx, cy, r);
      expect(back).not.toBeNull();
      expect(back!.x).toBeCloseTo(px, 10);
      expect(back!.y).toBeCloseTo(py, 10);
    }
  });

  it('inverseDropMap returns null inside or on the drop boundary', () => {
    expect(inverseDropMap(0.5, 0.5, 0.5, 0.5, 0.1)).toBeNull();
    expect(inverseDropMap(0.6, 0.5, 0.5, 0.5, 0.1)).toBeNull();
  });

  it('forwardDropMap preserves annulus area exactly (area-preserving diffeomorphism)', () => {
    const r = 0.07;
    const r1 = 0.12;
    const r2 = 0.28;
    const originalArea = Math.PI * (r2 * r2 - r1 * r1);

    const p1 = forwardDropMap(r1, 0, 0, 0, r);
    const p2 = forwardDropMap(r2, 0, 0, 0, r);
    const mappedArea = Math.PI * (p2.x * p2.x - p1.x * p1.x);

    expect(mappedArea).toBeCloseTo(originalArea, 12);
  });

  it('computeDropRadius increases monotonically with ox-gall and pressure', () => {
    const lowGall = computeDropRadius(0.05, 0.2, 0.5);
    const highGall = computeDropRadius(0.05, 0.9, 0.5);
    expect(highGall).toBeGreaterThan(lowGall);

    const lightTouch = computeDropRadius(0.05, 0.5, 0.2);
    const heavyTouch = computeDropRadius(0.05, 0.5, 0.95);
    expect(heavyTouch).toBeGreaterThan(lightTouch);
  });

  it('generateSplatterDrops produces rich horsehair mist droplets inside the tray', () => {
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const drops = generateSplatterDrops(0.5, 0.5, 0.65, 0.7, 0.15, rng, false);
    expect(drops.length).toBeGreaterThanOrEqual(12);
    for (const d of drops) {
      expect(d.x).toBeGreaterThanOrEqual(0.01);
      expect(d.x).toBeLessThanOrEqual(0.99);
      expect(d.y).toBeGreaterThanOrEqual(0.01);
      expect(d.y).toBeLessThanOrEqual(0.99);
      expect(d.radius).toBeGreaterThan(0);
    }
  });

  it('subdivideSegment splits long sweeps into smooth short steps', () => {
    const segs = subdivideSegment(0.1, 0.5, 0.5, 0.5, 0.05);
    expect(segs).toHaveLength(8);
    expect(segs[0][0]).toBeCloseTo(0.1, 6);
    expect(segs[segs.length - 1][2]).toBeCloseTo(0.5, 6);
  });

  it('computeCombOffsets spaces tines symmetrically within tray margins', () => {
    const offsets = computeCombOffsets(9);
    expect(offsets).toHaveLength(9);
    expect(offsets[0]).toBeCloseTo(0.05, 6);
    expect(offsets[8]).toBeCloseTo(0.95, 6);
    expect(offsets[4]).toBeCloseTo(0.5, 6);
  });

  it('computeCombEnvelope leaves un-swept regions untouched and activates only under swept tines', () => {
    const segLen = 0.04;
    const width = 0.011;
    const halfW = 0.6;

    // Directly under a tooth inside the active sweep
    const inside = computeCombEnvelope(0.02, segLen, 0.0, 0.1, halfW, width);
    expect(inside).toBeCloseTo(1.0, 6);

    // Far ahead of the comb sweep (must stay untouched!)
    const farAhead = computeCombEnvelope(0.35, segLen, 0.0, 0.1, halfW, width);
    expect(farAhead).toBeLessThan(1e-4);

    // Far behind the comb sweep (must stay untouched!)
    const farBehind = computeCombEnvelope(-0.3, segLen, 0.0, 0.1, halfW, width);
    expect(farBehind).toBeLessThan(1e-4);

    // Outside physical comb width
    const outsideWidth = computeCombEnvelope(0.02, segLen, 0.0, 0.65, halfW, width);
    expect(outsideWidth).toBe(0);
  });

  it('UndoRingBuffer respects capacity and evicts oldest item', () => {
    const evicted: number[] = [];
    const buf = new UndoRingBuffer<number>(3);
    buf.push(1, (v) => evicted.push(v));
    buf.push(2, (v) => evicted.push(v));
    buf.push(3, (v) => evicted.push(v));
    buf.push(4, (v) => evicted.push(v));

    expect(buf.size).toBe(3);
    expect(evicted).toEqual([1]);
    expect(buf.pop()).toBe(4);
    expect(buf.pop()).toBe(3);
    expect(buf.pop()).toBe(2);
    expect(buf.pop()).toBeUndefined();
  });
});
