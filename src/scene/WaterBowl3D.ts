import * as THREE from 'three';
import { ToolId } from '../types';
import {
  createBrushedBrassTextures,
  createWalnutTextures,
  disposeObject3DResources,
} from './studioTextures';

interface BowlRipple {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

interface BowlCloud {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
}

const WATER_TEX_SIZE = 256;
const WATER_CENTER = WATER_TEX_SIZE / 2;
const WATER_MAX_R = WATER_TEX_SIZE * 0.48;

/**
 * Handcrafted 3D glazed ceramic water rinse bowl (Su Kabı) resting on the
 * walnut workbench beside the Ebru tray.
 * - Realistic thick-walled ceramic bowl turned via LatheGeometry
 * - Live dynamic rinse-water surface with diffusing pigment clouds & ripples
 * - Visually holds the parked 3D tool (brush / biz / vortex) leaning on its rim
 */
export class WaterBowl3D {
  public readonly root = new THREE.Group();
  public readonly hitMesh: THREE.Mesh;

  private readonly waterCanvas: HTMLCanvasElement;
  private readonly waterCtx: CanvasRenderingContext2D;
  private readonly waterTex: THREE.CanvasTexture;

  private readonly parkedGroup = new THREE.Group();
  private readonly parkedBrush = new THREE.Group();
  private readonly parkedBiz = new THREE.Group();
  private readonly parkedVortex = new THREE.Group();
  private readonly parkedBristleMat: THREE.MeshStandardMaterial;

  private readonly ripples: BowlRipple[] = [];
  private readonly clouds: BowlCloud[] = [];
  private waterTintR = 216;
  private waterTintG = 224;
  private waterTintB = 226;
  private targetTintR = 216;
  private targetTintG = 224;
  private targetTintB = 226;
  private dirty = false;
  private parkedTool: ToolId | null = null;
  private readonly texturesToDispose: THREE.Texture[] = [];

  constructor() {
    const brass = createBrushedBrassTextures();
    const walnut = createWalnutTextures(1, 2);
    this.texturesToDispose.push(
      brass.map,
      brass.bumpMap,
      walnut.map,
      walnut.bumpMap,
      ...(walnut.roughnessMap ? [walnut.roughnessMap] : [])
    );

    // Glazed cream/bone stoneware ceramic bowl profile
    const ceramicProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.115, 0.0),
      new THREE.Vector2(0.13, 0.012),
      new THREE.Vector2(0.158, 0.068),
      new THREE.Vector2(0.172, 0.128),
      new THREE.Vector2(0.168, 0.146),
      new THREE.Vector2(0.152, 0.146),
      new THREE.Vector2(0.144, 0.124),
      new THREE.Vector2(0.12, 0.048),
      new THREE.Vector2(0.088, 0.016),
      new THREE.Vector2(0.0, 0.014),
    ];

    const bowlGeom = new THREE.LatheGeometry(ceramicProfile, 40);
    bowlGeom.rotateX(Math.PI / 2);

    const ceramicMat = new THREE.MeshPhysicalMaterial({
      color: 0xe7dfd1,
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.045,
      ior: 1.5,
      reflectivity: 0.85,
    });

    const bowlMesh = new THREE.Mesh(bowlGeom, ceramicMat);
    bowlMesh.castShadow = true;
    bowlMesh.receiveShadow = true;
    this.root.add(bowlMesh);

    // Fine aged-brass rim ring wrapping the lip of the stoneware bowl
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.0052, 10, 44),
      new THREE.MeshStandardMaterial({
        map: brass.map,
        bumpMap: brass.bumpMap,
        bumpScale: 0.002,
        roughness: 0.3,
        metalness: 0.85,
      })
    );
    rimRing.position.z = 0.145;
    rimRing.castShadow = true;
    this.root.add(rimRing);

    // Dynamic rinse-water surface inside the bowl
    this.waterCanvas = document.createElement('canvas');
    this.waterCanvas.width = WATER_TEX_SIZE;
    this.waterCanvas.height = WATER_TEX_SIZE;
    this.waterCtx = this.waterCanvas.getContext('2d')!;
    this.waterTex = new THREE.CanvasTexture(this.waterCanvas);
    this.waterTex.colorSpace = THREE.SRGBColorSpace;
    this.texturesToDispose.push(this.waterTex);

    const waterDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.147, 40),
      new THREE.MeshStandardMaterial({
        map: this.waterTex,
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.94,
      })
    );
    waterDisc.position.z = 0.118;
    waterDisc.receiveShadow = true;
    this.root.add(waterDisc);

    // Invisible forgiving hit target covering the full bowl top
    this.hitMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.185, 24),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitMesh.position.z = 0.148;
    this.root.add(this.hitMesh);

    // Build parked 3D tool models resting diagonally inside the bowl
    this.parkedBristleMat = new THREE.MeshStandardMaterial({
      color: 0x26201a,
      roughness: 0.35,
      metalness: 0.08,
    });
    const walnutMat = new THREE.MeshStandardMaterial({
      map: walnut.map,
      bumpMap: walnut.bumpMap,
      bumpScale: 0.004,
      roughnessMap: walnut.roughnessMap,
      roughness: 0.62,
      metalness: 0.05,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      map: brass.map,
      bumpMap: brass.bumpMap,
      bumpScale: 0.002,
      roughness: 0.28,
      metalness: 0.86,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xe2e6eb,
      roughness: 0.18,
      metalness: 0.94,
    });

    this.buildParkedBrush(walnutMat, brassMat, this.parkedBristleMat);
    this.buildParkedBiz(walnutMat, brassMat, steelMat);
    this.buildParkedVortex(walnutMat, brassMat);

    // Tilt diagonally so tip sits submerged in the rinse water & handle rests on the brass rim
    this.parkedGroup.position.set(0.015, -0.01, 0.068);
    this.parkedGroup.rotation.set(0.76, 0.42, -0.45);
    this.parkedGroup.add(this.parkedBrush, this.parkedBiz, this.parkedVortex);
    this.parkedGroup.visible = false;
    this.root.add(this.parkedGroup);

    // Rest directly on the workbench surface (desk z = -0.042)
    this.root.position.set(0.955, -0.26, -0.041);
    this.redrawWater();
  }

  private buildParkedBrush(
    woodMat: THREE.Material,
    brassMat: THREE.Material,
    tipMat: THREE.Material
  ): void {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.068, 18), tipMat);
    tuft.rotation.x = -Math.PI / 2;
    tuft.position.z = 0.025;

    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.036, 18), brassMat);
    ferrule.rotation.x = Math.PI / 2;
    ferrule.position.z = 0.075;

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.0115, 0.34, 14), woodMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.z = 0.26;

    for (const m of [tuft, ferrule, handle]) {
      m.castShadow = true;
    }
    this.parkedBrush.add(tuft, ferrule, handle);
  }

  private buildParkedBiz(
    woodMat: THREE.Material,
    brassMat: THREE.Material,
    steelMat: THREE.Material
  ): void {
    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.08, 12), steelMat);
    needle.rotation.x = -Math.PI / 2;
    needle.position.z = 0.032;

    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.0055, 0.035, 16), brassMat);
    ferrule.rotation.x = Math.PI / 2;
    ferrule.position.z = 0.088;

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.01, 0.31, 14), woodMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.z = 0.26;

    for (const m of [needle, ferrule, handle]) {
      m.castShadow = true;
    }
    this.parkedBiz.add(needle, ferrule, handle);
  }

  private buildParkedVortex(woodMat: THREE.Material, brassMat: THREE.Material): void {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 16), brassMat);
    ball.position.z = 0.012;

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.075, 14), brassMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.056;

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.0125, 0.29, 12), woodMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.z = 0.235;

    for (const m of [ball, shaft, handle]) {
      m.castShadow = true;
    }
    this.parkedVortex.add(ball, shaft, handle);
  }

  public getParkedTool(): ToolId | null {
    return this.parkedTool;
  }

  public parkTool(tool: ToolId, pigmentHex: string, isNeft = false): void {
    this.parkedTool = tool === 'comb' ? 'brush' : tool;
    this.parkedBrush.visible = this.parkedTool === 'brush';
    this.parkedBiz.visible = this.parkedTool === 'biz';
    this.parkedVortex.visible = this.parkedTool === 'vortex';
    this.parkedGroup.visible = true;

    this.parkedBristleMat.color.set(pigmentHex);
    this.addRinseCloud(pigmentHex, isNeft);
  }

  public clearParkedTool(): void {
    if (this.parkedTool === null) return;
    this.parkedTool = null;
    this.parkedGroup.visible = false;
    this.ripples.push({ x: WATER_CENTER, y: WATER_CENTER, radius: 10, alpha: 0.65 });
    this.dirty = true;
  }

  public addRinseCloud(pigmentHex: string, isNeft = false): void {
    const [pr, pg, pb] = hexToRgb(pigmentHex);
    if (isNeft) {
      // Turpentine (Neft) subtly clears/brightens the rinse water
      this.targetTintR = Math.round(this.targetTintR * 0.65 + 236 * 0.35);
      this.targetTintG = Math.round(this.targetTintG * 0.65 + 232 * 0.35);
      this.targetTintB = Math.round(this.targetTintB * 0.65 + 220 * 0.35);
    } else {
      // Strong, unmistakable pigment diffusion tint blending into the water bowl
      const mix = 0.62;
      this.targetTintR = Math.round(this.targetTintR * (1 - mix) + pr * mix);
      this.targetTintG = Math.round(this.targetTintG * (1 - mix) + pg * mix);
      this.targetTintB = Math.round(this.targetTintB * (1 - mix) + pb * mix);
    }

    // Concentric ripples + lush diffusing ink plume originating from the submerged bristle tip
    this.ripples.push({ x: WATER_CENTER - 10, y: WATER_CENTER + 6, radius: 6, alpha: 0.85 });
    this.ripples.push({ x: WATER_CENTER - 10, y: WATER_CENTER + 6, radius: 18, alpha: 0.55 });
    this.clouds.push({
      x: WATER_CENTER - 10,
      y: WATER_CENTER + 6,
      radius: 10,
      maxRadius: WATER_MAX_R * 1.35,
      color: pigmentHex,
      alpha: isNeft ? 0.25 : 0.86,
    });
    this.clouds.push({
      x: WATER_CENTER - 2,
      y: WATER_CENTER - 4,
      radius: 6,
      maxRadius: WATER_MAX_R * 1.1,
      color: pigmentHex,
      alpha: isNeft ? 0.16 : 0.62,
    });
    this.dirty = true;
  }

  public update(dt: number): void {
    // Smoothly tint the entire rinse water volume toward the target diffused pigment color
    const tintDelta =
      Math.abs(this.targetTintR - this.waterTintR) +
      Math.abs(this.targetTintG - this.waterTintG) +
      Math.abs(this.targetTintB - this.waterTintB);
    if (tintDelta > 0.4) {
      const rate = Math.min(1, dt * 3.4);
      this.waterTintR += (this.targetTintR - this.waterTintR) * rate;
      this.waterTintG += (this.targetTintG - this.waterTintG) * rate;
      this.waterTintB += (this.targetTintB - this.waterTintB) * rate;
      this.dirty = true;
    }

    if (this.ripples.length > 0) {
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.radius += dt * 95;
        r.alpha *= Math.pow(0.08, dt);
        if (r.alpha < 0.02 || r.radius > WATER_MAX_R * 1.15) {
          this.ripples.splice(i, 1);
        }
      }
      this.dirty = true;
    }

    if (this.clouds.length > 0) {
      for (let i = this.clouds.length - 1; i >= 0; i--) {
        const c = this.clouds[i];
        c.radius += dt * 56;
        c.alpha *= Math.pow(0.24, dt);
        if (c.alpha < 0.015 || c.radius > c.maxRadius) {
          this.clouds.splice(i, 1);
        }
      }
      this.dirty = true;
    }

    if (this.dirty) {
      this.redrawWater();
      this.dirty = false;
    }
  }

  private redrawWater(): void {
    const ctx = this.waterCtx;
    ctx.clearRect(0, 0, WATER_TEX_SIZE, WATER_TEX_SIZE);

    const r = Math.round(this.waterTintR);
    const g = Math.round(this.waterTintG);
    const b = Math.round(this.waterTintB);
    const grad = ctx.createRadialGradient(
      WATER_CENTER - 18,
      WATER_CENTER - 18,
      10,
      WATER_CENTER,
      WATER_CENTER,
      WATER_MAX_R
    );
    grad.addColorStop(0, `rgb(${Math.min(255, r + 24)}, ${Math.min(255, g + 22)}, ${Math.min(255, b + 18)})`);
    grad.addColorStop(0.68, `rgb(${r}, ${g}, ${b})`);
    grad.addColorStop(1, `rgb(${Math.max(0, r - 48)}, ${Math.max(0, g - 45)}, ${Math.max(0, b - 42)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WATER_TEX_SIZE, WATER_TEX_SIZE);

    for (const c of this.clouds) {
      const cg = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, c.radius);
      cg.addColorStop(0, hexWithAlpha(c.color, c.alpha));
      cg.addColorStop(0.55, hexWithAlpha(c.color, c.alpha * 0.45));
      cg.addColorStop(1, hexWithAlpha(c.color, 0));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const rp of this.ripples) {
      ctx.strokeStyle = `rgba(255, 246, 226, ${rp.alpha * 0.7})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Warm candlelight crescent sheen inside the water bowl
    const sheen = ctx.createRadialGradient(
      WATER_CENTER - 28,
      WATER_CENTER - 30,
      4,
      WATER_CENTER - 22,
      WATER_CENTER - 24,
      54
    );
    sheen.addColorStop(0, 'rgba(255, 236, 200, 0.58)');
    sheen.addColorStop(0.5, 'rgba(255, 220, 170, 0.14)');
    sheen.addColorStop(1, 'rgba(255, 220, 170, 0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(WATER_CENTER - 22, WATER_CENTER - 24, 54, 0, Math.PI * 2);
    ctx.fill();

    this.waterTex.needsUpdate = true;
  }

  public dispose(): void {
    for (const t of this.texturesToDispose) {
      t.dispose();
    }
    disposeObject3DResources(this.root);
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function hexWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}
