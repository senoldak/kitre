import * as THREE from 'three';
import { PAPERS, PaperType } from '../types';

export type PaperPhase = 'idle' | 'descending' | 'absorbing' | 'peeling';

const PAPER_VERTEX = /* glsl */ `
  uniform float uLayProgress;   // 0 = hovering angled, 1 = flat on water
  uniform float uPeelProgress;  // 0 = flat on water, 1 = peeled off
  varying vec2 vUv;
  varying float vBendShade;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vBendShade = 1.0;

    // Phase 1: Gentle left-to-right laydown to avoid trapping air bubbles
    if (uLayProgress < 1.0) {
      float t = clamp((uLayProgress * 1.45 - uv.x * 0.45), 0.0, 1.0);
      float ease = t * t * (3.0 - 2.0 * t);
      float lift = (1.0 - ease);
      pos.z += lift * (0.28 + uv.x * 0.22);
      // Slight gentle bow while descending
      pos.z += sin(uv.x * 3.14159) * lift * 0.05;
      vBendShade = mix(0.94, 1.0, ease);
    }

    // Phase 3: Cylindrical peel off the right rim of the tekne
    if (uPeelProgress > 0.0) {
      // Peel line travels from right (1.0) to left (0.0)
      float peelLine = 1.08 - uPeelProgress * 1.38;
      float distPast = uv.x - peelLine;

      if (distPast > 0.0) {
        float radius = 0.22;
        float theta = distPast / radius;
        float clampedTheta = min(theta, 1.95);
        float extra = max(0.0, theta - clampedTheta) * radius;

        // Curl smoothly upward and slightly back
        float newOffset = sin(clampedTheta) * radius - cos(clampedTheta) * extra * 0.2;
        float liftZ = (1.0 - cos(clampedTheta)) * radius + sin(clampedTheta) * extra;

        // Subtle organic sag across Y edges
        float edgeSag = (uv.y - 0.5) * (uv.y - 0.5) * 0.08 * min(1.0, distPast * 2.5);

        pos.x -= (distPast - newOffset) * 1.15;
        pos.z += liftZ * 1.25 - edgeSag;
        vBendShade = mix(1.0, 0.86, sin(min(clampedTheta, 1.57)));
      }

      // Final gentle rise once mostly peeled
      float overallRise = smoothstep(0.65, 1.0, uPeelProgress);
      pos.z += overallRise * 0.35;
    }

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const PAPER_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uMarbling;
  uniform vec3 uPaperColor;
  uniform vec3 uAbsorbTint;
  uniform float uGrainStrength;
  uniform float uAbsorbProgress; // 0 = dry blank paper, 1 = soaked pigment
  uniform float uWetSheen;       // 1 = wet right off tray, 0 = dry matte
  uniform float uOpacity;

  varying vec2 vUv;
  varying float vBendShade;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.12);
    return fract(p.x * p.y);
  }

  float paperGrain(vec2 uv) {
    float g1 = hash21(floor(uv * 420.0));
    float g2 = hash21(floor(uv * 160.0));
    float fibers = sin(uv.x * 260.0 + g2 * 4.0) * 0.5 + 0.5;
    return (g1 * 0.55 + g2 * 0.3 + fibers * 0.15) - 0.5;
  }

  void main() {
    vec4 marblingTex = texture2D(uMarbling, vUv);
    float grain = paperGrain(vUv);

    // Organic absorption front spreading from center outward with fiber noise
    float distFromCenter = length((vUv - 0.5) * vec2(1.2, 1.0));
    float absorbMask = smoothstep(
      distFromCenter - 0.22 + grain * 0.14,
      distFromCenter + 0.18 + grain * 0.14,
      uAbsorbProgress * 1.15
    );

    // Convert sRGB marbling texture into linear space for OutputPass color accuracy
    vec3 linearMarbling = pow(clamp(marblingTex.rgb, 0.0, 1.0), vec3(2.15));
    vec3 linearPaper = pow(clamp(uPaperColor, 0.0, 1.0), vec3(2.15));
    float pigmentAlpha = clamp(marblingTex.a * 1.15, 0.0, 1.0);
    vec3 dryPaper = linearPaper + grain * (uGrainStrength * 0.9);
    vec3 printed = mix(dryPaper, linearMarbling * uAbsorbTint + grain * (uGrainStrength * 0.8), pigmentAlpha);

    vec3 col = mix(dryPaper, printed, absorbMask * 0.98);

    // Soft wet specular highlight along the curled sheet
    float sheenBand = smoothstep(0.25, 0.75, vUv.x * 0.7 + vUv.y * 0.3);
    col += vec3(0.06, 0.058, 0.052) * uWetSheen * sheenBand * (1.0 - vBendShade + 0.35);

    col *= vBendShade;

    // Delicate deckled/soft paper border shadow
    vec2 edge = min(vUv, 1.0 - vUv);
    float border = smoothstep(0.0, 0.012, min(edge.x, edge.y));
    col *= mix(0.92, 1.0, border);

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), uOpacity);
  }
`;

export class PaperLift {
  public readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private phase: PaperPhase = 'idle';
  private elapsed = 0;
  private onPeelStart?: () => void;
  private onComplete?: () => void;
  private peelNotified = false;

  constructor(width: number, height: number, marblingTex: THREE.Texture) {
    const geom = new THREE.PlaneGeometry(width * 0.992, height * 0.992, 72, 50);
    const paper = PAPERS.cream;

    this.material = new THREE.ShaderMaterial({
      vertexShader: PAPER_VERTEX,
      fragmentShader: PAPER_FRAGMENT,
      uniforms: {
        uMarbling: { value: marblingTex },
        uPaperColor: { value: new THREE.Vector3(...paper.rgb) },
        uAbsorbTint: { value: new THREE.Vector3(...paper.absorbTint) },
        uGrainStrength: { value: paper.grainStrength },
        uLayProgress: { value: 0 },
        uAbsorbProgress: { value: 0 },
        uPeelProgress: { value: 0 },
        uWetSheen: { value: 0.9 },
        uOpacity: { value: 0 },
      },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: true,
    });

    this.mesh = new THREE.Mesh(geom, this.material);
    this.mesh.position.set(0, 0, 0.008);
    this.mesh.visible = false;
  }

  public get isActive(): boolean {
    return this.phase !== 'idle';
  }

  public setPaperType(paperType: PaperType): void {
    const paper = PAPERS[paperType];
    this.material.uniforms.uPaperColor.value.set(...paper.rgb);
    this.material.uniforms.uAbsorbTint.value.set(...paper.absorbTint);
    this.material.uniforms.uGrainStrength.value = paper.grainStrength;
  }

  public start(
    marblingTex: THREE.Texture,
    callbacks: { onPeelStart?: () => void; onComplete?: () => void }
  ): void {
    this.material.uniforms.uMarbling.value = marblingTex;
    this.material.uniforms.uLayProgress.value = 0;
    this.material.uniforms.uAbsorbProgress.value = 0;
    this.material.uniforms.uPeelProgress.value = 0;
    this.material.uniforms.uWetSheen.value = 0.95;
    this.material.uniforms.uOpacity.value = 0.98;

    this.phase = 'descending';
    this.elapsed = 0;
    this.peelNotified = false;
    this.onPeelStart = callbacks.onPeelStart;
    this.onComplete = callbacks.onComplete;
    this.mesh.visible = true;
  }

  public update(dt: number): void {
    if (this.phase === 'idle') return;
    this.elapsed += dt;

    if (this.phase === 'descending') {
      const p = Math.min(1, this.elapsed / 0.85);
      this.material.uniforms.uLayProgress.value = p;
      this.material.uniforms.uOpacity.value = Math.min(1, p * 2.4);
      if (p >= 1) {
        this.phase = 'absorbing';
        this.elapsed = 0;
      }
    } else if (this.phase === 'absorbing') {
      const p = Math.min(1, this.elapsed / 1.1);
      this.material.uniforms.uAbsorbProgress.value = p;
      if (p >= 1) {
        this.phase = 'peeling';
        this.elapsed = 0;
        if (!this.peelNotified) {
          this.peelNotified = true;
          this.onPeelStart?.();
        }
      }
    } else if (this.phase === 'peeling') {
      const p = Math.min(1, this.elapsed / 1.45);
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      this.material.uniforms.uPeelProgress.value = eased;
      this.material.uniforms.uOpacity.value = p > 0.8 ? 1 - (p - 0.8) / 0.2 : 1;
      if (p >= 1) {
        this.phase = 'idle';
        this.mesh.visible = false;
        this.onComplete?.();
      }
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
