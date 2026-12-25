import * as THREE from 'three';
import { SIM_HEIGHT, SIM_WIDTH, TRAY_ASPECT } from '../types';
import { UndoRingBuffer } from './marblingMath';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * Shared Catmull-Rom bicubic sampler with anti-ringing clamp + multi-octave fBm noise
 * so mineral pigment films stay crisp without digital blurring or plastic uniformity.
 */
const COMMON_GLSL = /* glsl */ `
  vec4 cubicWeights(float v) {
    vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
    vec4 s = n * n * n;
    float x = s.x;
    float y = s.y - 4.0 * s.x;
    float z = s.z - 4.0 * s.y + 6.0 * s.x;
    float w = 6.0 - x - y - z;
    return vec4(x, y, z, w) * (1.0 / 6.0);
  }

  vec4 sampleSharp(sampler2D tex, vec2 uv, vec2 texSize) {
    vec2 clampedUv = clamp(uv, vec2(0.001), vec2(0.999));
    vec2 texCoords = clampedUv * texSize - 0.5;
    vec2 fxy = fract(texCoords);
    texCoords -= fxy;

    vec4 xcubic = cubicWeights(fxy.x);
    vec4 ycubic = cubicWeights(fxy.y);

    vec4 c = texCoords.xxyy + vec2(-0.5, 1.5).xyxy;
    vec4 s = vec4(xcubic.xz + xcubic.yw, ycubic.xz + ycubic.yw);
    vec4 offset = c + vec4(xcubic.yw, ycubic.yw) / s;
    offset *= (1.0 / texSize).xxyy;

    vec4 s0 = texture2D(tex, clamp(offset.xz, 0.0, 1.0));
    vec4 s1 = texture2D(tex, clamp(offset.yz, 0.0, 1.0));
    vec4 s2 = texture2D(tex, clamp(offset.xw, 0.0, 1.0));
    vec4 s3 = texture2D(tex, clamp(offset.yw, 0.0, 1.0));

    float sx = s.x / (s.x + s.y);
    float sy = s.z / (s.z + s.w);

    vec4 res = mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
    vec4 minC = min(min(s0, s1), min(s2, s3));
    vec4 maxC = max(max(s0, s1), max(s2, s3));
    return clamp(res, minC, maxC);
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise2D(p);
      p = rot * p * 2.04 + vec2(11.3, 7.7);
      a *= 0.5;
    }
    return v;
  }

  vec2 curlOffset(vec2 p, float scale) {
    float eps = 0.015;
    float n1 = fbm((p + vec2(0.0, eps)) * scale);
    float n2 = fbm((p - vec2(0.0, eps)) * scale);
    float n3 = fbm((p + vec2(eps, 0.0)) * scale);
    float n4 = fbm((p - vec2(eps, 0.0)) * scale);
    return vec2((n1 - n2), -(n3 - n4));
  }
`;

const CLEAR_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec3 uBaseColor;
  void main() {
    // Alpha = 0.0 means pure clear kitre water with no pigment film yet
    gl_FragColor = vec4(uBaseColor, 0.0);
  }
`;

const COPY_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uSource;
  void main() {
    gl_FragColor = texture2D(uSource, vUv);
  }
`;

/**
 * Mineral Earth Pigment & Neft (Somaki) Drop Shader:
 * - Exact area-preserving inverse diffeomorphism outside the drop
 * - Organic fluid rim distortion (never sterile CAD circles)
 * - Real mineral pigment optics: thinner translucent center, delicate outer pigment rim (hare),
 *   multi-scale earth granulation, and subtle Battal compression veining around pushed neighbors.
 * - Neft mode opens lacy, translucent Somaki pores in existing pigments.
 */
const DROP_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uSource;
  uniform vec2 uTexSize;
  uniform float uAspect;
  uniform vec2 uCenter;
  uniform float uRadius;
  uniform vec3 uColor;
  uniform float uDensity;
  uniform float uIsNeft;
  uniform float uSeed;

  ${COMMON_GLSL}

  void main() {
    vec2 p = vec2(vUv.x * uAspect, vUv.y);
    vec2 c = vec2(uCenter.x * uAspect, uCenter.y);
    vec2 d = p - c;
    float dist = length(d);

    // Organic fluid rim wobble driven by angular harmonics + fBm
    float angle = atan(d.y, d.x);
    float nRim = fbm(vec2(cos(angle), sin(angle)) * 2.1 + vec2(uSeed * 3.7, uSeed * 7.1));
    float wobble =
      sin(angle * 3.0 + uSeed * 6.2831) * 0.045 +
      sin(angle * 5.0 - uSeed * 9.1) * 0.026 +
      (nRim - 0.5) * 0.14;
    float effR = max(0.0018, uRadius * (1.0 + wobble));

    float aa = 1.6 / uTexSize.y;

    // Inside or right at the boundary of the new drop
    if (dist < effR + aa) {
      float rNorm = clamp(dist / effR, 0.0, 1.0);

      // Multi-scale mineral earth pigment granulation
      float fineGrain = noise2D(p * 340.0 + uSeed * 19.3) - 0.5;
      float cloudGrain = fbm(p * 26.0 + vec2(uSeed * 5.1, -uSeed * 3.9)) - 0.5;

      // Sample slightly compressed background right underneath for translucent Beer-Lambert depth
      vec4 under = sampleSharp(uSource, vUv, uTexSize);

      vec4 dropPixel;
      if (uIsNeft > 0.5) {
        // Neft (Somaki): opens a translucent lacy pore with a delicate pale mineral rim
        float rimRing = smoothstep(0.68, 0.97, rNorm);
        vec3 baseKitre = vec3(0.955, 0.932, 0.885);
        vec3 poreCol = mix(baseKitre, mix(baseKitre, under.rgb, 0.35), rimRing * 0.6);
        poreCol += fineGrain * 0.025;
        float poreAlpha = mix(0.06, under.a * 0.45, rimRing);
        dropPixel = vec4(clamp(poreCol, 0.0, 1.0), clamp(poreAlpha, 0.0, 1.0));
      } else {
        // Real Turkish earth pigment optics:
        // Kubelka-Munk inspired pigment-space blending (avoids muddy gray RGB mixing)
        float rimConcentrate = smoothstep(0.52, 0.96, rNorm);
        float filmThickness = clamp(
          uDensity * (0.72 + rimConcentrate * 0.34 + cloudGrain * 0.24 + fineGrain * 0.08),
          0.18,
          0.98
        );

        vec3 basePaper = vec3(0.956, 0.932, 0.884);
        // Pigment reflectance -> optical absorption (Kubelka-Munk K/S approximation)
        float tCol = clamp(0.64 + rimConcentrate * 0.36 + cloudGrain * 0.18, 0.2, 1.0);
        vec3 safeBase = clamp(basePaper, 0.02, 0.999);
        vec3 safePig = clamp(uColor, 0.02, 0.999);
        vec3 mineralCol = exp(mix(log(safeBase), log(safePig), tCol));

        // Subtle mineral darkening at the concentrated outer rim (hare)
        mineralCol *= mix(1.04, 0.83, pow(rNorm, 3.0) * uDensity);
        mineralCol += fineGrain * (0.055 * uDensity);

        // Optical glaze interaction over any faint underlying film (indigo + ochre -> rich olive/emerald undertone)
        vec3 safeUnder = clamp(under.rgb, 0.02, 0.999);
        vec3 kmBlend = exp(log(clamp(mineralCol, 0.02, 0.999)) + log(safeUnder) * (0.22 * under.a));
        vec3 blended = mix(mineralCol, kmBlend, under.a * 0.52);
        dropPixel = vec4(clamp(blended, 0.0, 1.0), filmThickness);
      }

      if (dist <= effR - aa) {
        gl_FragColor = dropPixel;
        return;
      }

      // Smooth anti-aliased edge transition to the displaced fluid outside
      float rSq = effR * effR;
      float distSq = max(dist * dist, rSq + 1e-6);
      vec2 srcP = c + d * sqrt(1.0 - rSq / distSq);
      vec4 displaced = sampleSharp(uSource, vec2(srcP.x / uAspect, srcP.y), uTexSize);
      float edgeT = smoothstep(effR - aa, effR + aa, dist);
      gl_FragColor = mix(dropPixel, displaced, edgeT);
      return;
    }

    // Outside the drop: exact area-preserving inverse diffeomorphism
    float rSq = effR * effR;
    float distSq = dist * dist;
    float scale = sqrt(max(0.0, 1.0 - rSq / distSq));
    vec2 srcP = c + d * scale;
    vec4 displaced = sampleSharp(uSource, vec2(srcP.x / uAspect, srcP.y), uTexSize);

    // Subtle Battal compression darkening right where the pushed pigment piles up against the new drop
    float prox = exp(-max(0.0, dist - effR) / max(0.004, effR * 0.18));
    float compress = prox * displaced.a * 0.085;
    displaced.rgb = clamp(displaced.rgb * (1.0 - compress), 0.0, 1.0);
    displaced.a = clamp(displaced.a + compress * 0.35, 0.0, 1.0);

    gl_FragColor = displaced;
  }
`;

/**
 * Viscous Biz (Stylus) Shader for Gelgit, Şal, Hatip & Çiçekli Ebru:
 * Analytical exponential drag + delicate curl-noise fluid micro-turbulence.
 */
const TINE_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uSource;
  uniform vec2 uTexSize;
  uniform float uAspect;
  uniform vec2 uStart;
  uniform vec2 uEnd;
  uniform float uWidth;
  uniform float uStrength;

  ${COMMON_GLSL}

  void main() {
    vec2 p = vec2(vUv.x * uAspect, vUv.y);
    vec2 a = vec2(uStart.x * uAspect, uStart.y);
    vec2 b = vec2(uEnd.x * uAspect, uEnd.y);
    vec2 seg = b - a;
    float segLen = length(seg);

    if (segLen < 1e-5) {
      gl_FragColor = texture2D(uSource, vUv);
      return;
    }

    vec2 dir = seg / segLen;
    vec2 rel = p - a;
    float along = dot(rel, dir);
    vec2 perpVec = rel - dir * along;
    float perpDist = length(perpVec);

    float clampedAlong = clamp(along, 0.0, segLen);
    float endDist = abs(along - clampedAlong);
    float longFalloff = exp(-endDist / max(0.012, uWidth * 1.7));

    // Smooth viscous Gaussian-exponential hybrid profile (softer, more liquid than sharp cusp)
    float profile = pow(2.0, -perpDist / max(0.004, uWidth)) * longFalloff;
    float disp = uStrength * segLen * profile;

    // Delicate viscous curl-noise eddy in the wake of the stylus
    vec2 microEddy = curlOffset(p, 9.5) * (disp * 0.14);

    vec2 srcP = p - dir * disp + microEddy;
    vec2 srcUv = vec2(srcP.x / uAspect, srcP.y);
    gl_FragColor = sampleSharp(uSource, srcUv, uTexSize);
  }
`;

/**
 * Authentic Localized Ebru Comb (Tarak / Nonpareil) Shader:
 * - 19 fine brass tines anchored to the tray rails (no lateral jitter on hand wobble)
 * - Strictly localized longitudinal envelope along [0, segLen] so un-swept areas stay untouched
 * - Physical comb width bounds matching the 3D ToolModel comb
 */
const COMB_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uSource;
  uniform vec2 uTexSize;
  uniform float uAspect;
  uniform vec2 uStart;
  uniform vec2 uEnd;
  uniform float uTineCount;
  uniform float uWidth;
  uniform float uStrength;

  ${COMMON_GLSL}

  void main() {
    vec2 p = vec2(vUv.x * uAspect, vUv.y);
    vec2 a = vec2(uStart.x * uAspect, uStart.y);
    vec2 b = vec2(uEnd.x * uAspect, uEnd.y);
    vec2 seg = b - a;
    float segLen = length(seg);

    if (segLen < 1e-5) {
      gl_FragColor = texture2D(uSource, vUv);
      return;
    }

    vec2 dir = seg / segLen;
    vec2 normal = vec2(-dir.y, dir.x);

    // Longitudinal localization: only deform along the actual swept segment [0, segLen]
    float along = dot(p - a, dir);
    float clampedAlong = clamp(along, 0.0, segLen);
    float endDist = abs(along - clampedAlong);
    float longFalloff = exp(-endDist / max(0.012, uWidth * 2.2));
    if (longFalloff < 0.002) {
      gl_FragColor = texture2D(uSource, vUv);
      return;
    }

    // Anchor comb teeth symmetrically to the tray center along the perpendicular axis
    vec2 trayCenter = vec2(uAspect * 0.5, 0.5);
    float span = (abs(normal.x) * uAspect + abs(normal.y)) * 0.88;
    float combHalfW = span * 0.5;
    float projN = dot(p - trayCenter, normal);

    // Stay within physical comb bar width
    float widthMask = 1.0 - smoothstep(combHalfW - 0.015, combHalfW + 0.005, abs(projN));
    if (widthMask <= 0.001) {
      gl_FragColor = texture2D(uSource, vUv);
      return;
    }

    float spacing = span / max(2.0, uTineCount - 1.0);
    float toothIdx = floor(projN / spacing + 0.5);
    float nearestN = projN - spacing * toothIdx;
    float perpDist = abs(nearestN);

    // Subtle handcrafted variation per brass tine
    float toothVar = 0.90 + 0.20 * hash21(vec2(toothIdx, 3.17));
    float disp = uStrength * toothVar * segLen *
                 pow(2.0, -perpDist / max(0.003, uWidth)) *
                 longFalloff * widthMask;

    vec2 microEddy = curlOffset(p, 14.0) * (disp * 0.11);
    vec2 srcP = p - dir * disp + microEddy;
    vec2 srcUv = vec2(srcP.x / uAspect, srcP.y);
    gl_FragColor = sampleSharp(uSource, srcUv, uTexSize);
  }
`;

const VORTEX_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uSource;
  uniform vec2 uTexSize;
  uniform float uAspect;
  uniform vec2 uCenter;
  uniform float uRadius;
  uniform float uAngle;

  ${COMMON_GLSL}

  void main() {
    vec2 p = vec2(vUv.x * uAspect, vUv.y);
    vec2 c = vec2(uCenter.x * uAspect, uCenter.y);
    vec2 d = p - c;
    float r = length(d);

    float theta = -uAngle * exp(-(r * r) / max(1e-4, 2.0 * uRadius * uRadius));
    float cs = cos(theta);
    float sn = sin(theta);
    vec2 rotD = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
    vec2 srcP = c + rotD;
    vec2 srcUv = vec2(srcP.x / uAspect, srcP.y);
    gl_FragColor = sampleSharp(uSource, srcUv, uTexSize);
  }
`;

const BASE_KITRE_COLOR = new THREE.Vector3(0.955, 0.932, 0.884);
const MAX_UNDO_STEPS = 12;

export class MarblingEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly simScene: THREE.Scene;
  private readonly simCamera: THREE.OrthographicCamera;
  private readonly quad: THREE.Mesh;

  private targets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readIndex = 0;

  private readonly clearMat: THREE.ShaderMaterial;
  private readonly copyMat: THREE.ShaderMaterial;
  private readonly dropMat: THREE.ShaderMaterial;
  private readonly tineMat: THREE.ShaderMaterial;
  private readonly combMat: THREE.ShaderMaterial;
  private readonly vortexMat: THREE.ShaderMaterial;

  private readonly undoBuffer = new UndoRingBuffer<THREE.WebGLRenderTarget>(MAX_UNDO_STEPS);
  private readonly texSize = new THREE.Vector2(SIM_WIDTH, SIM_HEIGHT);
  private dropCounter = 0;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.simScene = new THREE.Scene();
    this.simCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.targets = [this.createTarget(), this.createTarget()];

    this.clearMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: CLEAR_FRAGMENT,
      uniforms: {
        uBaseColor: { value: BASE_KITRE_COLOR.clone() },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.copyMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: COPY_FRAGMENT,
      uniforms: {
        uSource: { value: null },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.dropMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: DROP_FRAGMENT,
      uniforms: {
        uSource: { value: null },
        uTexSize: { value: this.texSize },
        uAspect: { value: TRAY_ASPECT },
        uCenter: { value: new THREE.Vector2(0.5, 0.5) },
        uRadius: { value: 0.045 },
        uColor: { value: new THREE.Vector3(0.11, 0.22, 0.36) },
        uDensity: { value: 0.84 },
        uIsNeft: { value: 0.0 },
        uSeed: { value: 0.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.tineMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: TINE_FRAGMENT,
      uniforms: {
        uSource: { value: null },
        uTexSize: { value: this.texSize },
        uAspect: { value: TRAY_ASPECT },
        uStart: { value: new THREE.Vector2() },
        uEnd: { value: new THREE.Vector2() },
        uWidth: { value: 0.024 },
        uStrength: { value: 0.85 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.combMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: COMB_FRAGMENT,
      uniforms: {
        uSource: { value: null },
        uTexSize: { value: this.texSize },
        uAspect: { value: TRAY_ASPECT },
        uStart: { value: new THREE.Vector2() },
        uEnd: { value: new THREE.Vector2() },
        uTineCount: { value: 19 },
        uWidth: { value: 0.011 },
        uStrength: { value: 0.62 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.vortexMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: VORTEX_FRAGMENT,
      uniforms: {
        uSource: { value: null },
        uTexSize: { value: this.texSize },
        uAspect: { value: TRAY_ASPECT },
        uCenter: { value: new THREE.Vector2(0.5, 0.5) },
        uRadius: { value: 0.11 },
        uAngle: { value: 0.3 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.clearMat);
    this.simScene.add(this.quad);

    this.clear(false);
  }

  private createTarget(): THREE.WebGLRenderTarget {
    const rt = new THREE.WebGLRenderTarget(SIM_WIDTH, SIM_HEIGHT, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
    });
    rt.texture.colorSpace = THREE.NoColorSpace;
    return rt;
  }

  private get readTarget(): THREE.WebGLRenderTarget {
    return this.targets[this.readIndex];
  }

  private get writeTarget(): THREE.WebGLRenderTarget {
    return this.targets[1 - this.readIndex];
  }

  private runPass(material: THREE.ShaderMaterial, target?: THREE.WebGLRenderTarget): void {
    const prevTarget = this.renderer.getRenderTarget();
    this.quad.material = material;
    this.renderer.setRenderTarget(target ?? this.writeTarget);
    this.renderer.render(this.simScene, this.simCamera);
    this.renderer.setRenderTarget(prevTarget);
    if (!target) {
      this.readIndex = 1 - this.readIndex;
    }
  }

  public getTexture(): THREE.Texture {
    return this.readTarget.texture;
  }

  public get canUndo(): boolean {
    return this.undoBuffer.size > 0;
  }

  public saveUndoSnapshot(): void {
    const snap = this.createTarget();
    this.copyMat.uniforms.uSource.value = this.readTarget.texture;
    this.runPass(this.copyMat, snap);
    this.undoBuffer.push(snap, (evicted) => evicted.dispose());
  }

  public undo(): boolean {
    const snap = this.undoBuffer.pop();
    if (!snap) return false;
    this.copyMat.uniforms.uSource.value = snap.texture;
    this.runPass(this.copyMat);
    snap.dispose();
    return true;
  }

  public clear(saveUndo = true): void {
    if (saveUndo) {
      this.saveUndoSnapshot();
    }
    this.runPass(this.clearMat, this.readTarget);
    this.runPass(this.clearMat, this.writeTarget);
  }

  public addDrop(
    u: number,
    v: number,
    radius: number,
    rgb: [number, number, number],
    density: number,
    isNeft = false
  ): void {
    this.dropCounter += 1;
    this.dropMat.uniforms.uSource.value = this.readTarget.texture;
    this.dropMat.uniforms.uCenter.value.set(u, v);
    this.dropMat.uniforms.uRadius.value = radius;
    this.dropMat.uniforms.uColor.value.set(rgb[0], rgb[1], rgb[2]);
    this.dropMat.uniforms.uDensity.value = density;
    this.dropMat.uniforms.uIsNeft.value = isNeft ? 1.0 : 0.0;
    this.dropMat.uniforms.uSeed.value = (this.dropCounter * 0.6180339887) % 100.0;
    this.runPass(this.dropMat);
  }

  public dragTine(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    width = 0.024,
    strength = 0.85
  ): void {
    this.tineMat.uniforms.uSource.value = this.readTarget.texture;
    this.tineMat.uniforms.uStart.value.set(x0, y0);
    this.tineMat.uniforms.uEnd.value.set(x1, y1);
    this.tineMat.uniforms.uWidth.value = width;
    this.tineMat.uniforms.uStrength.value = strength;
    this.runPass(this.tineMat);
  }

  public dragComb(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    tineCount = 19,
    width = 0.011,
    strength = 0.62
  ): void {
    this.combMat.uniforms.uSource.value = this.readTarget.texture;
    this.combMat.uniforms.uStart.value.set(x0, y0);
    this.combMat.uniforms.uEnd.value.set(x1, y1);
    this.combMat.uniforms.uTineCount.value = tineCount;
    this.combMat.uniforms.uWidth.value = width;
    this.combMat.uniforms.uStrength.value = strength;
    this.runPass(this.combMat);
  }

  public applyVortex(u: number, v: number, radius = 0.11, angle = 0.24): void {
    this.vortexMat.uniforms.uSource.value = this.readTarget.texture;
    this.vortexMat.uniforms.uCenter.value.set(u, v);
    this.vortexMat.uniforms.uRadius.value = radius;
    this.vortexMat.uniforms.uAngle.value = angle;
    this.runPass(this.vortexMat);
  }

  public readPixels(): Uint8Array {
    const pixels = new Uint8Array(SIM_WIDTH * SIM_HEIGHT * 4);
    this.renderer.readRenderTargetPixels(this.readTarget, 0, 0, SIM_WIDTH, SIM_HEIGHT, pixels);
    return pixels;
  }

  public dispose(): void {
    this.targets[0].dispose();
    this.targets[1].dispose();
    this.undoBuffer.clear((rt) => rt.dispose());
    this.clearMat.dispose();
    this.copyMat.dispose();
    this.dropMat.dispose();
    this.tineMat.dispose();
    this.combMat.dispose();
    this.vortexMat.dispose();
    this.quad.geometry.dispose();
  }
}
