import * as THREE from 'three';
import { ToolId, TRAY_ASPECT } from '../types';
import {
  createBrushedBrassTextures,
  createWalnutTextures,
  disposeObject3DResources,
  PbrTextureSet,
} from './studioTextures';

/**
 * Generates organic rose-branch bark (Gül Dalı) with fine longitudinal fibers & subtle stem nodes.
 */
function createRoseBranchTextures(): PbrTextureSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colCanvas.width = bumpCanvas.width = size;
  colCanvas.height = bumpCanvas.height = size;

  const cCtx = colCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const fiber = Math.sin(u * 95.0 + Math.sin(v * 14.0) * 1.4) * 0.5 + 0.5;
      // Subtle botanical branch node bands
      const nodeBand =
        Math.exp(-Math.pow((v - 0.28) * 26.0, 2.0)) +
        Math.exp(-Math.pow((v - 0.67) * 24.0, 2.0));
      const h = Math.sin(x * 19.13 + y * 53.71) * 24511.2;
      const speck = h - Math.floor(h);

      const base = 0.34 + fiber * 0.16 - nodeBand * 0.14 + (speck - 0.5) * 0.08;
      const i = (y * size + x) * 4;
      cImg.data[i] = Math.max(0, Math.min(255, Math.round(base * 188)));
      cImg.data[i + 1] = Math.max(0, Math.min(255, Math.round(base * 126)));
      cImg.data[i + 2] = Math.max(0, Math.min(255, Math.round(base * 84)));
      cImg.data[i + 3] = 255;

      const bVal = Math.max(0, Math.min(255, Math.round((fiber * 0.55 + nodeBand * 0.45) * 255)));
      bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = bVal;
      bImg.data[i + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/**
 * Generates fine bundled horsehair bristle texture (individual glossy strands + pigment-dipped tip).
 */
function createHorsehairTextures(pigmentHex: string): {
  canvas: HTMLCanvasElement;
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colCanvas.width = bumpCanvas.width = size;
  colCanvas.height = bumpCanvas.height = size;

  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const strand = Math.sin(x * 1.45 + Math.sin(y * 0.08) * 1.2) * 0.5 + 0.5;
      const micro = Math.sin(x * 4.7) * 0.5 + 0.5;
      const val = Math.round((strand * 0.65 + micro * 0.35) * 255);
      const i = (y * size + x) * 4;
      bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = val;
      bImg.data[i + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);

  paintHorsehairColor(colCanvas, pigmentHex);

  const map = new THREE.CanvasTexture(colCanvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = bumpMap.wrapS = THREE.RepeatWrapping;
  return { canvas: colCanvas, map, bumpMap };
}

function paintHorsehairColor(canvas: HTMLCanvasElement, pigmentHex: string): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Upper dry horsehair -> lower pigment-soaked wet bristles
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#1e1915');
  grad.addColorStop(0.45, '#2b241d');
  grad.addColorStop(0.68, pigmentHex);
  grad.addColorStop(1.0, pigmentHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Draw individual glossy horsehair fiber striations
  for (let i = 0; i < 160; i++) {
    const x = (i / 160) * w;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,248,238,0.14)' : 'rgba(12,10,8,0.28)';
    ctx.lineWidth = i % 5 === 0 ? 1.6 : 0.9;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + Math.sin(i) * 3, h * 0.35, x - Math.cos(i) * 2.5, h * 0.7, x, h);
    ctx.stroke();
  }
}

/**
 * Soft radial Gaussian shadow texture so floating tools cast realistic ambient occlusion on water.
 */
function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(24, 18, 12, 0.34)');
  grad.addColorStop(0.45, 'rgba(24, 18, 12, 0.14)');
  grad.addColorStop(1, 'rgba(24, 18, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Handcrafted 3D traditional Turkish Ebru tools hovering over the marbling tray:
 * - brush:  Organic curved rose-branch handle + spiral brass wire binding + fibrous horsehair tuft
 * - biz:    Turned walnut lathe handle + ringed brass ferrule + tapered steel needle with wet drop
 * - comb:   Beveled walnut wood spine + brass inlay + 19 socketed brass/steel tines
 * - vortex: Turned walnut & brass ball-tip swirl stylus
 */
export class ToolModel {
  public readonly root = new THREE.Group();

  private readonly brushGroup = new THREE.Group();
  private readonly bizGroup = new THREE.Group();
  private readonly combGroup = new THREE.Group();
  private readonly vortexGroup = new THREE.Group();

  private readonly hairTexData: {
    canvas: HTMLCanvasElement;
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
  };
  private readonly wispTipMat: THREE.MeshStandardMaterial;
  private readonly bizTipPigmentMat: THREE.MeshStandardMaterial;
  private readonly shadowDisc: THREE.Mesh;
  private readonly texturesToDispose: THREE.Texture[] = [];

  private activeTool: ToolId = 'brush';
  private visibleTarget = false;
  private isDown = false;

  private readonly targetPos = new THREE.Vector3(0, 0, 0.12);
  private readonly currentPos = new THREE.Vector3(0, 0, 0.12);
  private targetCombAngle = 0;
  private currentCombAngle = 0;
  private tiltX = 0;
  private tiltY = 0;
  private flickImpulse = 0;
  private swirlSpin = 0;

  constructor() {
    const walnut = createWalnutTextures();
    const roseBark = createRoseBranchTextures();
    const brass = createBrushedBrassTextures();
    const shadowTex = createSoftShadowTexture();
    this.hairTexData = createHorsehairTextures('#1b385c');

    this.texturesToDispose.push(
      walnut.map,
      walnut.bumpMap,
      ...(walnut.roughnessMap ? [walnut.roughnessMap] : []),
      roseBark.map,
      roseBark.bumpMap,
      brass.map,
      brass.bumpMap,
      shadowTex,
      this.hairTexData.map,
      this.hairTexData.bumpMap
    );

    const walnutMat = new THREE.MeshStandardMaterial({
      map: walnut.map,
      bumpMap: walnut.bumpMap,
      bumpScale: 0.004,
      roughnessMap: walnut.roughnessMap,
      roughness: 0.62,
      metalness: 0.04,
    });

    const rosewoodMat = new THREE.MeshStandardMaterial({
      map: roseBark.map,
      bumpMap: roseBark.bumpMap,
      bumpScale: 0.005,
      roughness: 0.68,
      metalness: 0.03,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      map: brass.map,
      bumpMap: brass.bumpMap,
      bumpScale: 0.0025,
      roughness: 0.3,
      metalness: 0.86,
    });

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xe2e6eb,
      roughness: 0.18,
      metalness: 0.94,
    });

    const horsehairMat = new THREE.MeshStandardMaterial({
      map: this.hairTexData.map,
      bumpMap: this.hairTexData.bumpMap,
      bumpScale: 0.006,
      roughness: 0.42,
      metalness: 0.06,
    });

    this.wispTipMat = new THREE.MeshStandardMaterial({
      color: 0x1b385c,
      bumpMap: this.hairTexData.bumpMap,
      bumpScale: 0.005,
      roughness: 0.22,
      metalness: 0.08,
    });

    this.bizTipPigmentMat = new THREE.MeshStandardMaterial({
      color: 0x1b385c,
      roughness: 0.14,
      metalness: 0.18,
    });

    // Soft Gaussian ambient shadow projected onto the water surface
    this.shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.14),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    this.shadowDisc.position.set(0.015, -0.015, 0.002);
    this.root.add(this.shadowDisc);

    this.buildBrush(rosewoodMat, brassMat, horsehairMat, this.wispTipMat);
    this.buildBiz(walnutMat, brassMat, steelMat, this.bizTipPigmentMat);
    this.buildComb(walnutMat, brassMat, steelMat);
    this.buildVortex(walnutMat, brassMat);

    this.root.add(this.brushGroup, this.bizGroup, this.combGroup, this.vortexGroup);
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj !== this.shadowDisc) {
        obj.castShadow = true;
      }
    });
    this.root.visible = false;
    this.setTool('brush');
  }

  private buildBrush(
    rosewoodMat: THREE.Material,
    brassMat: THREE.Material,
    horsehairMat: THREE.Material,
    wispTipMat: THREE.Material
  ): void {
    const holder = new THREE.Group();
    holder.rotation.set(0.54, 0.34, -0.24);

    // Sculpted bell-shaped horsehair bristle bundle (LatheGeometry)
    const tuftProfile = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.008, 0.012),
      new THREE.Vector2(0.0155, 0.032),
      new THREE.Vector2(0.017, 0.056),
      new THREE.Vector2(0.0135, 0.088),
      new THREE.Vector2(0.0125, 0.098),
    ];
    const tuftGeom = new THREE.LatheGeometry(tuftProfile, 24);
    tuftGeom.rotateX(Math.PI / 2);
    const tuft = new THREE.Mesh(tuftGeom, horsehairMat);
    holder.add(tuft);

    // 10 delicate outer fanned horsehair bristle wisps around the wet tip for organic silhouette
    const wispGeom = new THREE.ConeGeometry(0.0038, 0.042, 7);
    wispGeom.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const wisp = new THREE.Mesh(wispGeom, wispTipMat);
      wisp.position.set(Math.cos(ang) * 0.0085, Math.sin(ang) * 0.0085, 0.025 + (i % 2) * 0.004);
      wisp.rotation.z = ang;
      wisp.rotation.y = 0.16;
      holder.add(wisp);
    }

    // Hand-wound spiral brass wire binding (7 stacked coils)
    for (let i = 0; i < 7; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.0132, 0.0021, 8, 22), brassMat);
      coil.position.z = 0.096 + i * 0.0038;
      holder.add(coil);
    }

    // Subtly curved organic rose-branch handle (Gül Dalı)
    const branchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.115),
      new THREE.Vector3(0.003, 0.002, 0.22),
      new THREE.Vector3(-0.004, 0.005, 0.36),
      new THREE.Vector3(0.002, 0.001, 0.52),
    ]);
    const handleGeom = new THREE.TubeGeometry(branchCurve, 24, 0.0095, 12, false);
    const handle = new THREE.Mesh(handleGeom, rosewoodMat);
    holder.add(handle);

    this.brushGroup.add(holder);
  }

  private buildBiz(
    walnutMat: THREE.Material,
    brassMat: THREE.Material,
    steelMat: THREE.Material,
    tipPigmentMat: THREE.Material
  ): void {
    const holder = new THREE.Group();
    holder.rotation.set(0.42, 0.28, -0.18);

    // Glossy wet pigment droplet bead at needle point
    const dropBead = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 12, 12), tipPigmentMat);
    dropBead.position.z = 0.0035;

    // Fine tapered steel needle pin
    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.0036, 0.072, 16), steelMat);
    needle.rotation.x = -Math.PI / 2;
    needle.position.z = 0.036;

    // Sculpted brass ferrule with decorative collar rings
    const ferruleProfile = [
      new THREE.Vector2(0.0042, 0.07),
      new THREE.Vector2(0.0068, 0.082),
      new THREE.Vector2(0.0086, 0.098),
      new THREE.Vector2(0.0092, 0.104),
      new THREE.Vector2(0.0084, 0.112),
    ];
    const ferruleGeom = new THREE.LatheGeometry(ferruleProfile, 20);
    ferruleGeom.rotateX(Math.PI / 2);
    const ferrule = new THREE.Mesh(ferruleGeom, brassMat);

    // Ergonomic hand-turned walnut handle (LatheGeometry swell)
    const handleProfile = [
      new THREE.Vector2(0.0084, 0.112),
      new THREE.Vector2(0.0112, 0.165),
      new THREE.Vector2(0.0102, 0.24),
      new THREE.Vector2(0.0072, 0.36),
      new THREE.Vector2(0.0055, 0.45),
      new THREE.Vector2(0.001, 0.46),
    ];
    const handleGeom = new THREE.LatheGeometry(handleProfile, 20);
    handleGeom.rotateX(Math.PI / 2);
    const handle = new THREE.Mesh(handleGeom, walnutMat);

    holder.add(dropBead, needle, ferrule, handle);
    this.bizGroup.add(holder);
  }

  private buildComb(
    walnutMat: THREE.Material,
    brassMat: THREE.Material,
    steelMat: THREE.Material
  ): void {
    const combWidth = TRAY_ASPECT * 0.88;
    const tineCount = 19;

    // Beveled walnut spine bar (ExtrudeGeometry for handcrafted rounded wood profile)
    const profile = new THREE.Shape();
    const hw = 0.012;
    const hh = 0.018;
    profile.moveTo(-hw + 0.003, -hh);
    profile.lineTo(hw - 0.003, -hh);
    profile.quadraticCurveTo(hw, -hh, hw, -hh + 0.003);
    profile.lineTo(hw, hh - 0.005);
    profile.quadraticCurveTo(hw, hh, hw - 0.005, hh);
    profile.lineTo(-hw + 0.005, hh);
    profile.quadraticCurveTo(-hw, hh, -hw, hh - 0.005);
    profile.lineTo(-hw, -hh + 0.003);
    profile.quadraticCurveTo(-hw, -hh, -hw + 0.003, -hh);

    const barGeom = new THREE.ExtrudeGeometry(profile, {
      depth: combWidth,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 3,
    });
    barGeom.center();
    barGeom.rotateY(Math.PI / 2);

    const bar = new THREE.Mesh(barGeom, walnutMat);
    bar.position.z = 0.082;
    this.combGroup.add(bar);

    // Fine inlaid brass strip & end-cap rivets along the walnut spine
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(combWidth - 0.03, 0.005, 0.003), brassMat);
    inlay.position.z = 0.102;
    this.combGroup.add(inlay);

    const rivetGeom = new THREE.CylinderGeometry(0.005, 0.005, 0.004, 12);
    rivetGeom.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const rivet = new THREE.Mesh(rivetGeom, brassMat);
      rivet.position.set(side * (combWidth * 0.46), 0, 0.102);
      this.combGroup.add(rivet);
    }

    // 19 fine steel needles with brass collar sockets anchored into the walnut spine
    const socketGeom = new THREE.CylinderGeometry(0.0034, 0.0034, 0.012, 10);
    socketGeom.rotateX(Math.PI / 2);
    const tineGeom = new THREE.CylinderGeometry(0.0018, 0.0008, 0.068, 8);
    tineGeom.rotateX(Math.PI / 2);

    const span = combWidth * 0.94;
    for (let i = 0; i < tineCount; i++) {
      const x = -span / 2 + (span * i) / (tineCount - 1);
      const socket = new THREE.Mesh(socketGeom, brassMat);
      socket.position.set(x, 0, 0.063);
      const tine = new THREE.Mesh(tineGeom, steelMat);
      tine.position.set(x, 0, 0.033);
      this.combGroup.add(socket, tine);
    }

    this.combGroup.rotation.x = 0.52;
  }

  private buildVortex(walnutMat: THREE.Material, brassMat: THREE.Material): void {
    const holder = new THREE.Group();
    holder.rotation.set(0.32, 0.2, -0.1);

    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 18, 18), brassMat);
    ball.position.z = 0.0105;

    const neckProfile = [
      new THREE.Vector2(0.0055, 0.016),
      new THREE.Vector2(0.0075, 0.058),
      new THREE.Vector2(0.011, 0.088),
      new THREE.Vector2(0.0102, 0.102),
    ];
    const neckGeom = new THREE.LatheGeometry(neckProfile, 20);
    neckGeom.rotateX(Math.PI / 2);
    const neck = new THREE.Mesh(neckGeom, brassMat);

    const handleProfile = [
      new THREE.Vector2(0.0102, 0.102),
      new THREE.Vector2(0.0135, 0.175),
      new THREE.Vector2(0.0115, 0.28),
      new THREE.Vector2(0.0085, 0.39),
      new THREE.Vector2(0.002, 0.405),
    ];
    const handleGeom = new THREE.LatheGeometry(handleProfile, 16);
    handleGeom.rotateX(Math.PI / 2);
    const handle = new THREE.Mesh(handleGeom, walnutMat);

    holder.add(ball, neck, handle);
    this.vortexGroup.add(holder);
  }

  public setTool(tool: ToolId): void {
    this.activeTool = tool;
    this.brushGroup.visible = tool === 'brush';
    this.bizGroup.visible = tool === 'biz';
    this.combGroup.visible = tool === 'comb';
    this.vortexGroup.visible = tool === 'vortex';
    this.shadowDisc.visible = tool !== 'comb';
  }

  public setPigmentColor(hex: string): void {
    paintHorsehairColor(this.hairTexData.canvas, hex);
    this.hairTexData.map.needsUpdate = true;
    this.wispTipMat.color.set(hex);
    this.bizTipPigmentMat.color.set(hex);
  }

  public setVisible(visible: boolean): void {
    this.visibleTarget = visible;
    if (!visible) {
      this.root.visible = false;
    }
  }

  public setPose(
    worldX: number,
    worldY: number,
    isDown: boolean,
    dx = 0,
    dy = 0
  ): void {
    this.isDown = isDown;
    const hoverZ = this.activeTool === 'brush' ? 0.095 : 0.045;
    const dipZ = this.activeTool === 'brush' ? 0.065 : -0.008;
    this.targetPos.set(worldX, worldY, isDown ? dipZ : hoverZ);

    if (!this.root.visible && this.visibleTarget) {
      this.currentPos.copy(this.targetPos);
      this.root.visible = true;
    }

    const speed = Math.hypot(dx, dy);
    if (this.activeTool === 'comb' && isDown && speed > 0.0025) {
      this.targetCombAngle = Math.abs(dx) > Math.abs(dy) ? Math.PI / 2 : 0;
    }

    if (this.activeTool === 'comb') {
      if (this.targetCombAngle < 0.5) {
        this.targetPos.x = 0;
      } else {
        this.targetPos.y = 0;
      }
    }

    this.tiltX = THREE.MathUtils.clamp(-dy * 4.5, -0.22, 0.22);
    this.tiltY = THREE.MathUtils.clamp(dx * 4.5, -0.22, 0.22);
  }

  public triggerFlick(): void {
    this.flickImpulse = 1.0;
  }

  public update(dt: number): void {
    if (!this.root.visible) return;

    const lerpRate = Math.min(1, dt * 26);
    this.currentPos.lerp(this.targetPos, lerpRate);
    this.root.position.copy(this.currentPos);

    this.shadowDisc.position.set(
      0.014 + this.currentPos.z * 0.24,
      -0.014 - this.currentPos.z * 0.24,
      -this.currentPos.z + 0.002
    );
    const shadowScale = 0.85 + this.currentPos.z * 2.4;
    this.shadowDisc.scale.setScalar(shadowScale);

    if (this.flickImpulse > 0.001) {
      this.flickImpulse = Math.max(0, this.flickImpulse - dt * 6.5);
      const kick = Math.sin(this.flickImpulse * Math.PI) * 0.24;
      this.brushGroup.rotation.x = kick;
      this.brushGroup.position.z = -kick * 0.08;
    } else {
      this.brushGroup.rotation.x = THREE.MathUtils.lerp(this.brushGroup.rotation.x, this.tiltX, lerpRate);
      this.brushGroup.position.z = THREE.MathUtils.lerp(this.brushGroup.position.z, 0, lerpRate);
    }

    this.bizGroup.rotation.x = THREE.MathUtils.lerp(this.bizGroup.rotation.x, this.tiltX, lerpRate);
    this.bizGroup.rotation.y = THREE.MathUtils.lerp(this.bizGroup.rotation.y, this.tiltY, lerpRate);

    this.currentCombAngle = THREE.MathUtils.lerp(this.currentCombAngle, this.targetCombAngle, Math.min(1, dt * 12));
    this.combGroup.rotation.z = this.currentCombAngle;

    if (this.activeTool === 'vortex' && this.isDown) {
      this.swirlSpin += dt * 7.5;
      this.vortexGroup.rotation.z = this.swirlSpin;
    }
  }

  public dispose(): void {
    for (const tex of this.texturesToDispose) {
      tex.dispose();
    }
    disposeObject3DResources(this.root);
  }
}
