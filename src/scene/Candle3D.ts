import * as THREE from 'three';
import { createBrushedBrassTextures, disposeObject3DResources } from './studioTextures';

const FLAME_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uSwayX;
  uniform float uSwayY;
  uniform float uFlicker;
  varying vec2 vUv;
  varying float vHeight;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Normalized height [0..1] along the flame teardrop
    float h = clamp(uv.y, 0.0, 1.0);
    vHeight = h;

    // Taper base and tip organically; sway increases quadratically toward the tip
    float swayBend = h * h;
    float flutter = sin(uTime * 13.0 + h * 4.0) * 0.004 * h +
                    sin(uTime * 23.0 - h * 6.0) * 0.002 * h;
    pos.x += (uSwayX * 0.14 + flutter) * swayBend;
    pos.y += (uSwayY * 0.10) * swayBend;

    // Stretch/compress flame height subtly with live intensity
    pos.z *= mix(0.82, 1.22, clamp(uFlicker - 0.35, 0.0, 1.0));

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FLAME_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uFlicker;
  uniform float uLit;
  varying vec2 vUv;
  varying float vHeight;

  void main() {
    // Classic real candle flame color gradient: faint blue base -> amber body -> bright cream core
    vec3 baseBlue = vec3(0.28, 0.48, 0.96);
    vec3 innerCore = vec3(1.0, 0.97, 0.84);
    vec3 midGold = vec3(1.0, 0.68, 0.22);
    vec3 tipAmber = vec3(0.95, 0.34, 0.06);

    float radial = abs(vUv.x - 0.5) * 2.0;
    vec3 col = mix(baseBlue, midGold, smoothstep(0.02, 0.28, vHeight));
    col = mix(col, innerCore, smoothstep(0.12, 0.48, vHeight) * (1.0 - smoothstep(0.55, 0.92, vHeight)) * (1.0 - radial * 0.55));
    col = mix(col, tipAmber, smoothstep(0.72, 1.0, vHeight));

    // Soft glowing alpha falloff at edges & tip
    float alpha = (1.0 - smoothstep(0.68, 1.0, vHeight)) * 0.95 + (1.0 - radial) * 0.22;
    alpha *= smoothstep(0.0, 0.08, vHeight) * uLit;
    col *= (1.15 + uFlicker * 0.55);

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

function createHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 224, 150, 0.88)');
  grad.addColorStop(0.22, 'rgba(255, 168, 68, 0.45)');
  grad.addColorStop(0.55, 'rgba(255, 118, 32, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 92, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Handcrafted 3D beeswax candle in an aged-brass saucer resting on the workbench
 * above the 3D ceramic water bowl.
 * - Live swaying GLSL flame responding to stochastic drafts & pointer breeze
 * - Warm breathing subsurface wax glow + soft additive halo
 * - Clickable to blow out / relight
 */
export class Candle3D {
  public readonly root = new THREE.Group();
  public readonly hitMesh: THREE.Mesh;

  private readonly flameMat: THREE.ShaderMaterial;
  private readonly flameMesh: THREE.Mesh;
  private readonly haloMesh: THREE.Mesh;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly waxMat: THREE.MeshPhysicalMaterial;
  private readonly poolMat: THREE.MeshPhysicalMaterial;
  private readonly texturesToDispose: THREE.Texture[] = [];

  private lit = true;
  private litFade = 1.0;

  constructor() {
    const brass = createBrushedBrassTextures();
    const haloTex = createHaloTexture();
    this.texturesToDispose.push(brass.map, brass.bumpMap, haloTex);

    const brassMat = new THREE.MeshStandardMaterial({
      map: brass.map,
      bumpMap: brass.bumpMap,
      bumpScale: 0.002,
      roughness: 0.28,
      metalness: 0.86,
    });

    // Aged-brass chamberstick saucer resting on the walnut desk
    const saucerProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.115, 0.0),
      new THREE.Vector2(0.142, 0.012),
      new THREE.Vector2(0.15, 0.028),
      new THREE.Vector2(0.142, 0.03),
      new THREE.Vector2(0.125, 0.014),
      new THREE.Vector2(0.088, 0.01),
      new THREE.Vector2(0.0, 0.01),
    ];
    const saucerGeom = new THREE.LatheGeometry(saucerProfile, 36);
    saucerGeom.rotateX(Math.PI / 2);
    const saucer = new THREE.Mesh(saucerGeom, brassMat);
    saucer.castShadow = true;
    saucer.receiveShadow = true;
    this.root.add(saucer);

    // Thick hand-poured beeswax pillar body with slightly cupped top
    const waxProfile = [
      new THREE.Vector2(0.0, 0.01),
      new THREE.Vector2(0.082, 0.01),
      new THREE.Vector2(0.084, 0.06),
      new THREE.Vector2(0.08, 0.13),
      new THREE.Vector2(0.078, 0.172),
      new THREE.Vector2(0.064, 0.165),
      new THREE.Vector2(0.022, 0.156),
      new THREE.Vector2(0.0, 0.156),
    ];
    const waxGeom = new THREE.LatheGeometry(waxProfile, 32);
    waxGeom.rotateX(Math.PI / 2);

    this.waxMat = new THREE.MeshPhysicalMaterial({
      color: 0xe8d4ac,
      emissive: new THREE.Color(0xff9630),
      emissiveIntensity: 0.38,
      roughness: 0.42,
      metalness: 0.02,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
      ior: 1.43,
      sheen: 0.35,
      sheenColor: new THREE.Color(0xffd08c),
      sheenRoughness: 0.6,
    });
    const waxMesh = new THREE.Mesh(waxGeom, this.waxMat);
    waxMesh.castShadow = true;
    waxMesh.receiveShadow = true;
    this.root.add(waxMesh);

    // 3 organic melted beeswax drips down the side of the pillar
    const dripData: Array<[number, number, number]> = [
      [0.45, 0.068, 0.011],
      [2.1, 0.048, 0.009],
      [-1.35, 0.082, 0.01],
    ];
    for (const [angle, len, rad] of dripData) {
      const drip = new THREE.Mesh(
        new THREE.CapsuleGeometry(rad, len, 6, 10),
        this.waxMat
      );
      drip.rotation.x = Math.PI / 2;
      drip.position.set(Math.cos(angle) * 0.079, Math.sin(angle) * 0.079, 0.164 - len * 0.52);
      this.root.add(drip);
    }

    // Translucent warm melted wax pool inside the top cup
    this.poolMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4cf84,
      emissive: new THREE.Color(0xffa030),
      emissiveIntensity: 0.65,
      roughness: 0.08,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.43,
      transparent: true,
      opacity: 0.94,
    });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.062, 24), this.poolMat);
    pool.position.z = 0.162;
    this.root.add(pool);

    // Dark curved braided cotton wick
    const wick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.003, 0.004, 0.036, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.95 })
    );
    wick.rotation.x = Math.PI / 2 + 0.12;
    wick.position.set(0, 0.002, 0.176);
    this.root.add(wick);

    // Teardrop 3D candle flame using LatheGeometry + custom swaying GLSL shader
    const flameProfile = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.014, 0.014),
      new THREE.Vector2(0.022, 0.032),
      new THREE.Vector2(0.016, 0.064),
      new THREE.Vector2(0.007, 0.095),
      new THREE.Vector2(0.0005, 0.118),
    ];
    const flameGeom = new THREE.LatheGeometry(flameProfile, 16);
    flameGeom.rotateX(Math.PI / 2);

    this.flameMat = new THREE.ShaderMaterial({
      vertexShader: FLAME_VERTEX,
      fragmentShader: FLAME_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uSwayX: { value: 0 },
        uSwayY: { value: 0 },
        uFlicker: { value: 1.0 },
        uLit: { value: 1.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.flameMesh = new THREE.Mesh(flameGeom, this.flameMat);
    this.flameMesh.position.set(0, 0.004, 0.184);
    this.root.add(this.flameMesh);

    // Soft additive ambient flame halo floating over the candle
    this.haloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), this.haloMat);
    this.haloMesh.position.set(0, 0.004, 0.22);
    this.root.add(this.haloMesh);

    // Invisible forgiving click target to blow out / relight the candle
    this.hitMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.16, 20),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitMesh.position.z = 0.2;
    this.root.add(this.hitMesh);
  }

  public get isLit(): boolean {
    return this.lit;
  }

  public toggle(): boolean {
    this.lit = !this.lit;
    return this.lit;
  }

  public getFlameWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    target.set(0, 0, 0.26);
    return this.root.localToWorld(target);
  }

  public update(
    dt: number,
    time: number,
    flicker: number,
    swayX: number,
    swayY: number
  ): number {
    const targetLit = this.lit ? 1.0 : 0.0;
    this.litFade = THREE.MathUtils.lerp(this.litFade, targetLit, Math.min(1, dt * 8.5));

    const effective = flicker * this.litFade;
    this.flameMat.uniforms.uTime.value = time;
    this.flameMat.uniforms.uFlicker.value = flicker;
    this.flameMat.uniforms.uSwayX.value = swayX;
    this.flameMat.uniforms.uSwayY.value = swayY;
    this.flameMat.uniforms.uLit.value = this.litFade;
    this.flameMesh.visible = this.litFade > 0.02;

    this.haloMat.opacity = Math.min(0.88, 0.66 * effective);
    const haloScale = 0.88 + effective * 0.22;
    this.haloMesh.scale.setScalar(haloScale);
    this.haloMesh.visible = this.litFade > 0.02;

    this.waxMat.emissiveIntensity = 0.34 * effective;
    this.poolMat.emissiveIntensity = 0.58 * effective;
    return this.litFade;
  }

  public dispose(): void {
    for (const t of this.texturesToDispose) {
      t.dispose();
    }
    disposeObject3DResources(this.root);
  }
}
