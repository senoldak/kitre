import * as THREE from 'three';

function createDustSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 232, 178, 0.95)');
  grad.addColorStop(0.4, 'rgba(255, 196, 112, 0.45)');
  grad.addColorStop(1.0, 'rgba(255, 180, 90, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface AtmosphereCallbacks {
  onLightning?: () => void;
  onWindowRattle?: () => void;
}

export interface AtmosphereFrame {
  candleFlicker: number;
  candleSwayX: number;
  candleSwayY: number;
  hearthFlicker: number;
  lightningFlash: number;
  boltSeed: number;
  windLevel: number;
}

/**
 * Encapsulates aperiodic stochastic beeswax candle flicker, breathing fireplace hearth glow,
 * storm lightning flashes, wind gusts, and floating golden candlelight dust motes.
 */
export class AtmosphereFX {
  public readonly dustPoints: THREE.Points;
  private readonly dustMat: THREE.PointsMaterial;
  private readonly dustTex: THREE.CanvasTexture;
  private readonly dustSeeds: Float32Array;
  private readonly dustBase: Float32Array;
  private readonly callbacks: AtmosphereCallbacks;

  private candleLevel = 1.0;
  private candleTarget = 1.0;
  private candleSwayX = 0;
  private candleSwayY = 0;
  private candleTargetSwayX = 0;
  private candleTargetSwayY = 0;
  private nextCandleChange = 0.25;
  private nextDraftAt = 2.8;
  private draftEnergy = 0;

  private hearthLevel = 1.0;
  private hearthTarget = 1.0;
  private nextHearthChange = 0.6;

  private lightningLevel = 0;
  private boltSeed = 1.0;
  private nextLightningAt = 6.5;
  private windLevel = 0.14;
  private windTarget = 0.14;
  private nextWindGustAt = 4.2;

  constructor(callbacks: AtmosphereCallbacks = {}) {
    this.callbacks = callbacks;

    const dustCount = 26;
    const dustPositions = new Float32Array(dustCount * 3);
    this.dustBase = new Float32Array(dustCount * 3);
    this.dustSeeds = new Float32Array(dustCount);

    for (let i = 0; i < dustCount; i++) {
      const bx = (Math.random() - 0.32) * 2.1;
      const by = (Math.random() - 0.42) * 1.4;
      const bz = 0.08 + Math.random() * 0.42;
      this.dustBase[i * 3] = bx;
      this.dustBase[i * 3 + 1] = by;
      this.dustBase[i * 3 + 2] = bz;
      dustPositions[i * 3] = bx;
      dustPositions[i * 3 + 1] = by;
      dustPositions[i * 3 + 2] = bz;
      this.dustSeeds[i] = Math.random() * Math.PI * 2;
    }

    const dustGeom = new THREE.BufferGeometry();
    dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    this.dustTex = createDustSpriteTexture();
    this.dustMat = new THREE.PointsMaterial({
      map: this.dustTex,
      color: 0xffd796,
      size: 0.022,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(dustGeom, this.dustMat);
  }

  /** Fast pointer/brush motion across the tray nudges the candle flame with a subtle air draft. */
  public addHandDraft(dx: number, dy: number): void {
    const handSpeed = Math.hypot(dx, dy);
    if (handSpeed > 0.015) {
      this.draftEnergy = Math.min(1.0, this.draftEnergy + handSpeed * 3.5);
      this.candleTargetSwayX = THREE.MathUtils.clamp(dx * 5.0, -0.18, 0.18);
    }
  }

  public update(dt: number, t: number): AtmosphereFrame {
    // Occasional unpredictable room draft (every 2.2s - 7.5s)
    this.nextDraftAt -= dt;
    if (this.nextDraftAt <= 0) {
      this.draftEnergy = 0.45 + Math.random() * 0.55;
      this.candleTargetSwayX = (Math.random() - 0.5) * 0.26;
      this.candleTargetSwayY = (Math.random() - 0.5) * 0.18;
      this.nextDraftAt = 2.2 + Math.random() * 5.3;
    }
    this.draftEnergy = Math.max(0, this.draftEnergy - dt * (0.85 + Math.random() * 0.45));

    this.nextCandleChange -= dt;
    if (this.nextCandleChange <= 0) {
      if (this.draftEnergy > 0.08) {
        this.candleTarget = 0.72 + Math.random() * 0.44 - this.draftEnergy * 0.14;
        this.nextCandleChange = 0.045 + Math.random() * 0.095;
      } else {
        this.candleTarget = 0.94 + Math.random() * 0.12;
        this.candleTargetSwayX = (Math.random() - 0.5) * 0.05;
        this.candleTargetSwayY = (Math.random() - 0.5) * 0.04;
        this.nextCandleChange = 0.18 + Math.random() * 0.42;
      }
    }

    const candleSmooth = Math.min(1, dt * (this.draftEnergy > 0.08 ? 16 : 5.5));
    this.candleLevel = THREE.MathUtils.lerp(this.candleLevel, this.candleTarget, candleSmooth);
    this.candleSwayX = THREE.MathUtils.lerp(this.candleSwayX, this.candleTargetSwayX, Math.min(1, dt * 6));
    this.candleSwayY = THREE.MathUtils.lerp(this.candleSwayY, this.candleTargetSwayY, Math.min(1, dt * 6));

    // Independent stochastic fireplace hearth glow
    this.nextHearthChange -= dt;
    if (this.nextHearthChange <= 0) {
      const flare = Math.random() < 0.22 ? 0.26 : 0;
      this.hearthTarget = 0.78 + Math.random() * 0.34 + flare;
      this.nextHearthChange = 0.16 + Math.random() * 0.65;
    }
    this.hearthLevel = THREE.MathUtils.lerp(this.hearthLevel, this.hearthTarget, Math.min(1, dt * 4.2));

    // Distant storm lightning & occasional window-rattling wind gusts
    this.nextLightningAt -= dt;
    if (this.nextLightningAt <= 0) {
      this.lightningLevel = 1.0;
      this.boltSeed = Math.random() * 100.0;
      this.nextLightningAt = 9.0 + Math.random() * 13.0;
      this.callbacks.onLightning?.();
    }
    this.lightningLevel = Math.max(0, this.lightningLevel - dt * 3.4);
    const lightningFlash =
      this.lightningLevel > 0.72
        ? 1.0
        : this.lightningLevel > 0.56
          ? 0.22
          : this.lightningLevel > 0.4
            ? 0.85
            : Math.pow(this.lightningLevel / 0.4, 1.6) * 0.65;

    this.nextWindGustAt -= dt;
    if (this.nextWindGustAt <= 0) {
      const strong = Math.random() < 0.65;
      this.windTarget = strong ? 0.68 + Math.random() * 0.32 : 0.15 + Math.random() * 0.2;
      this.nextWindGustAt = 3.8 + Math.random() * 6.5;
      if (strong) {
        this.draftEnergy = Math.min(1.0, this.draftEnergy + 0.55);
        this.callbacks.onWindowRattle?.();
      }
    }
    this.windLevel = THREE.MathUtils.lerp(this.windLevel, this.windTarget, Math.min(1, dt * 1.8));
    this.windTarget = THREE.MathUtils.lerp(this.windTarget, 0.14, Math.min(1, dt * 0.35));

    // Gently animate floating golden dust motes
    const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.dustSeeds.length; i++) {
      const s = this.dustSeeds[i];
      posAttr.setXYZ(
        i,
        this.dustBase[i * 3] + Math.sin(t * 0.28 + s) * 0.06,
        this.dustBase[i * 3 + 1] + Math.cos(t * 0.22 + s * 1.3) * 0.05,
        this.dustBase[i * 3 + 2] + Math.sin(t * 0.35 + s * 0.7) * 0.04
      );
    }
    posAttr.needsUpdate = true;

    return {
      candleFlicker: this.candleLevel,
      candleSwayX: this.candleSwayX,
      candleSwayY: this.candleSwayY,
      hearthFlicker: this.hearthLevel,
      lightningFlash,
      boltSeed: this.boltSeed,
      windLevel: this.windLevel,
    };
  }

  public setDustOpacity(opacity: number): void {
    this.dustMat.opacity = opacity;
  }

  public dispose(): void {
    this.dustPoints.geometry.dispose();
    this.dustMat.dispose();
    this.dustTex.dispose();
  }
}
