import * as THREE from 'three';

const SPLATTER_WORLD_W = 2.6;
const SPLATTER_WORLD_H = 1.85;
const SPLATTER_TEX_W = 1024;
const SPLATTER_TEX_H = 728;

/**
 * Transparent artisan paint-splatter overlay covering walnut rails, brass corners & desk.
 * Masks out the open water basin so stray droplets only stick to solid wood/brass surfaces.
 */
export class DeskSplatter {
  public readonly mesh: THREE.Mesh;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly trayWidth: number;
  private readonly trayHeight: number;

  constructor(trayWidth: number, trayHeight: number) {
    this.trayWidth = trayWidth;
    this.trayHeight = trayHeight;

    this.canvas = document.createElement('canvas');
    this.canvas.width = SPLATTER_TEX_W;
    this.canvas.height = SPLATTER_TEX_H;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(SPLATTER_WORLD_W, SPLATTER_WORLD_H),
      new THREE.MeshBasicMaterial({
        map: this.texture,
        transparent: true,
        depthWrite: false,
      })
    );
    this.mesh.position.set(0, 0, 0.044);
  }

  public addSplatter(
    trayU: number,
    trayV: number,
    hex: string,
    oxGall: number,
    forceCount = 0
  ): void {
    const worldX = (trayU - 0.5) * this.trayWidth;
    const worldY = (trayV - 0.5) * this.trayHeight;

    const edgeDist = Math.min(trayU, 1 - trayU, trayV, 1 - trayV);
    const count =
      forceCount > 0
        ? forceCount
        : edgeDist < 0.24
          ? 3 + Math.floor(Math.random() * 5)
          : Math.random() < 0.35
            ? 1 + Math.floor(Math.random() * 2)
            : 0;
    if (count === 0) return;

    const ctx = this.ctx;
    const innerHalfW = ((this.trayWidth * 0.5) / SPLATTER_WORLD_W) * SPLATTER_TEX_W;
    const innerHalfH = ((this.trayHeight * 0.5) / SPLATTER_WORLD_H) * SPLATTER_TEX_H;
    const cx = SPLATTER_TEX_W * 0.5;
    const cy = SPLATTER_TEX_H * 0.5;

    let drew = false;
    for (let i = 0; i < count; i++) {
      const spread = forceCount > 0 ? 0.28 : 0.36 + oxGall * 0.15;
      const ang = Math.random() * Math.PI * 2;
      const dist =
        (forceCount > 0 ? Math.pow(Math.random(), 0.7) : 0.25 + Math.random() * 0.75) * spread;
      const wx = worldX + Math.cos(ang) * dist;
      const wy = worldY + Math.sin(ang) * dist;

      const px = (wx / SPLATTER_WORLD_W + 0.5) * SPLATTER_TEX_W;
      const py = (0.5 - wy / SPLATTER_WORLD_H) * SPLATTER_TEX_H;

      // Skip droplets inside the open water basin
      if (Math.abs(px - cx) < innerHalfW - 2 && Math.abs(py - cy) < innerHalfH - 2) {
        continue;
      }
      if (px < 4 || px > SPLATTER_TEX_W - 4 || py < 4 || py > SPLATTER_TEX_H - 4) {
        continue;
      }

      const r = 1.6 + Math.pow(Math.random(), 2.1) * 6.5;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.random() * Math.PI * 2);
      ctx.scale(1.0 + Math.random() * 0.35, 0.85 + Math.random() * 0.3);

      ctx.globalAlpha = 0.72 + Math.random() * 0.22;
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      if (r > 2.4) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#ffe9c6';
        ctx.beginPath();
        ctx.arc(-r * 0.28, -r * 0.28, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      drew = true;
    }

    if (drew) {
      ctx.clearRect(cx - innerHalfW, cy - innerHalfH, innerHalfW * 2, innerHalfH * 2);
      this.texture.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
